import "server-only";

/**
 * Fixed-window rate limiter. Uses Upstash Redis REST when configured (shared
 * across Vercel instances), otherwise an in-memory map (single instance only).
 */
const memory = new Map<string, { count: number; reset: number }>();

export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; remaining: number }> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const bucket = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
  if (url && token) {
    try {
      const res = await fetch(`${url}/pipeline`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", bucket], ["EXPIRE", bucket, String(windowSeconds)]]),
        cache: "no-store",
      });
      const json = (await res.json()) as { result: number }[];
      const count = Number(json[0]?.result ?? 0);
      return { ok: count <= limit, remaining: Math.max(0, limit - count) };
    } catch {
      // fall through to memory
    }
  }
  const now = Date.now();
  const entry = memory.get(bucket);
  if (!entry || entry.reset < now) {
    memory.set(bucket, { count: 1, reset: now + windowSeconds * 1000 });
    if (memory.size > 5000) for (const [k, v] of memory) if (v.reset < now) memory.delete(k);
    return { ok: true, remaining: limit - 1 };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count) };
}

export async function clientIp(): Promise<string> {
  const { headers } = await import("next/headers");
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}
