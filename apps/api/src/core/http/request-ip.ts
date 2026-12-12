import type { Request } from "express";

export function requestIp(req: Request): string {
  const f = req.headers["x-forwarded-for"];
  if (typeof f === "string" && f.length > 0) return f.split(",")[0]!.trim();
  return req.ip || req.socket.remoteAddress || "unknown";
}
