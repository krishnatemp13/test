export const SEARCH_CONFIG = Symbol("SEARCH_CONFIG");

export interface SearchConfig {
  host: string;
  apiKey: string;
  index: string;
  redis: {
    host: string;
    port: number;
    username?: string;
    password?: string;
    db: number;
    tls?: { servername: string };
  };
}

export function readSearchConfig(
  env: NodeJS.ProcessEnv = process.env,
): SearchConfig | null {
  // Test apps can override SEARCH_CONFIG with an isolated fake; never use ambient dev services.
  if (env.NODE_ENV === "test") return null;
  const host = env.MEILI_HOST?.trim();
  const apiKey = env.MEILI_MASTER_KEY?.trim();
  const index = env.MEILI_INDEX_UID?.trim() || "products";
  if (!host || !apiKey || !/^[A-Za-z0-9_-]{1,64}$/.test(index) || !env.REDIS_URL)
    return null;

  try {
    const endpoint = new URL(host);
    if (
      !["http:", "https:"].includes(endpoint.protocol) ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    )
      return null;
    const redisUrl = new URL(env.REDIS_URL);
    if (
      !["redis:", "rediss:"].includes(redisUrl.protocol) ||
      !/^\/?\d*$/.test(redisUrl.pathname)
    )
      return null;
    const redisHost = redisUrl.hostname.replace(/^\[|\]$/g, "");
    return {
      host: endpoint.href.replace(/\/+$/, ""),
      apiKey,
      index,
      redis: {
        host: redisHost,
        port: Number(redisUrl.port || 6379),
        username: redisUrl.username ? decodeURIComponent(redisUrl.username) : undefined,
        password: redisUrl.password ? decodeURIComponent(redisUrl.password) : undefined,
        db: Number(redisUrl.pathname.slice(1) || 0),
        ...(redisUrl.protocol === "rediss:" ? { tls: { servername: redisHost } } : {}),
      },
    };
  } catch {
    return null;
  }
}
