import { Inject, Injectable } from "@nestjs/common";
import type { Response } from "express";
import type Redis from "ioredis";
import { createHash, randomBytes } from "crypto";
import { REDIS } from "../core/redis/redis.constants";
import { EnvService } from "../core/config/env.service";
import type { AdminSession, TotpChallenge } from "./auth.types";

@Injectable()
export class SessionService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly env: EnvService,
  ) {}

  private hash(v: string) {
    return createHash("sha256").update(v).digest("hex");
  }
  private sessionKey(id: string) {
    return `admin:session:${this.hash(id)}`;
  }
  private challengeKey(t: string) {
    return `admin:challenge:${this.hash(t)}`;
  }

  createSession(res: Response, adminId: string, setupOnly = false): Promise<void> {
    return this.writeSession(res, adminId, { setupOnly });
  }

  createLocalPasswordSession(res: Response, adminId: string): Promise<void> {
    if (!this.env.allowLocalPasswordLogin) {
      throw new Error("Local password sign-in is disabled");
    }
    return this.writeSession(res, adminId, { setupOnly: false, localPasswordOnly: true });
  }

  private async writeSession(
    res: Response,
    adminId: string,
    flags: Pick<AdminSession, "setupOnly" | "localPasswordOnly">,
  ): Promise<void> {
    const id = randomBytes(32).toString("base64url");
    const now = new Date().toISOString();
    const s: AdminSession = { adminId, createdAt: now, lastSeenAt: now, ...flags };
    await this.redis.set(
      this.sessionKey(id),
      JSON.stringify(s),
      "EX",
      this.env.sessionTtlSeconds,
    );
    res.cookie(this.env.sessionCookieName, id, {
      httpOnly: true,
      secure: this.env.cookieSecure,
      sameSite: this.env.cookieSameSite,
      maxAge: this.env.sessionTtlSeconds * 1000,
      path: "/v1",
      signed: false,
    });
  }

  async readSession(id: string): Promise<AdminSession | null> {
    const raw = await this.redis.get(this.sessionKey(id));
    if (!raw) return null;
    const s = JSON.parse(raw) as AdminSession;
    if (s.localPasswordOnly && !this.env.allowLocalPasswordLogin) return null;
    s.lastSeenAt = new Date().toISOString();
    await this.redis.set(
      this.sessionKey(id),
      JSON.stringify(s),
      "EX",
      this.env.sessionTtlSeconds,
    );
    return s;
  }

  async destroySession(id: string | undefined, res: Response): Promise<void> {
    if (id) await this.redis.del(this.sessionKey(id));
    res.clearCookie(this.env.sessionCookieName, {
      httpOnly: true,
      secure: this.env.cookieSecure,
      sameSite: this.env.cookieSameSite,
      path: "/v1",
    });
  }

  async createChallenge(adminId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    const c: TotpChallenge = { adminId, createdAt: new Date().toISOString() };
    await this.redis.set(
      this.challengeKey(token),
      JSON.stringify(c),
      "EX",
      this.env.challengeTtlSeconds,
    );
    return token;
  }

  async consumeChallenge(token: string): Promise<TotpChallenge | null> {
    const raw = await this.redis.getdel(this.challengeKey(token));
    return raw ? (JSON.parse(raw) as TotpChallenge) : null;
  }
}
