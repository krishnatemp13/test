import {
  Inject,
  Injectable,
  Logger,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from "@nestjs/common";
import type { Queue, Worker } from "bullmq";
import { SEARCH_CONFIG, type SearchConfig } from "./search-config";
import { SearchIndexProcessor } from "./search-index.processor";

@Injectable()
export class SearchWorker implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly logger = new Logger(SearchWorker.name);
  private queue: Queue | undefined;
  private worker: Worker | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private enqueuing = false;
  private closing = false;
  private warnedAt = 0;

  constructor(
    @Inject(SEARCH_CONFIG) private readonly config: SearchConfig | null,
    private readonly processor: SearchIndexProcessor,
  ) {}

  onApplicationBootstrap() {
    if (this.config) void this.start(this.config);
  }

  private async start(config: SearchConfig) {
    try {
      const { Queue, Worker } = await import("bullmq");
      if (this.closing) return;
      const queueName = `bns-search-${config.index}`;
      const connection = config.redis;
      this.queue = new Queue(queueName, {
        connection: { ...connection, maxRetriesPerRequest: 1 },
      });
      this.queue.on("error", () => this.warn());
      this.worker = new Worker(queueName, () => this.processor.tick(), {
        connection: { ...connection, maxRetriesPerRequest: null },
        concurrency: 1,
      });
      this.worker.on("error", () => this.warn());
      this.worker.on("failed", () => this.warn());

      // Bull is only a wake-up mechanism. Re-enqueue after restarts/Redis loss; PostgreSQL owns all work.
      this.timer = setInterval(() => void this.enqueue(), 2_000);
      this.timer.unref();
      void this.enqueue();
    } catch {
      this.warn();
      await this.beforeApplicationShutdown();
    }
  }

  private async enqueue() {
    if (!this.queue || this.enqueuing) return;
    this.enqueuing = true;
    try {
      await this.queue.add(
        "drain",
        {},
        { jobId: "drain", removeOnComplete: true, removeOnFail: true },
      );
    } catch {
      this.warn();
    } finally {
      this.enqueuing = false;
    }
  }

  private warn() {
    if (Date.now() - this.warnedAt < 60_000) return;
    this.warnedAt = Date.now();
    this.logger.warn("Search background work failed; pending work will be retried.");
  }

  async beforeApplicationShutdown() {
    this.closing = true;
    clearInterval(this.timer);
    await Promise.allSettled([this.worker?.close(), this.queue?.close()]);
  }
}
