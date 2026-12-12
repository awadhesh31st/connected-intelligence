import { createHmac, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";

const SCRIPT = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local consume = ARGV[3] == '1'
local now = tonumber(ARGV[4])
redis.call('ZREMRANGEBYSCORE', key, '-inf', now - window)
local count = redis.call('ZCARD', key)
local allowed = count < limit
if consume and allowed then
  redis.call('ZADD', key, now, ARGV[5])
  redis.call('PEXPIRE', key, window)
  count = count + 1
end
local nextAt = 0
if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  nextAt = tonumber(oldest[2]) + window
end
return {allowed and 1 or 0, math.max(0, limit - count), nextAt}
`;

export type PublicChatQuota = {
  limit: number;
  remaining: number;
  nextAt: number | null;
  allowed: boolean;
};

export class QuotaUnavailableError extends Error {}

function positiveInteger(value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 100_000) {
    throw new QuotaUnavailableError("Invalid public chat quota configuration.");
  }
  return parsed;
}

export function getPublicChatQuotaConfig() {
  return {
    limit: positiveInteger(process.env.PUBLIC_CHAT_PROMPT_LIMIT, 5),
    windowMs:
      positiveInteger(process.env.PUBLIC_CHAT_WINDOW_HOURS, 5) * 3_600_000,
  };
}

export function getPublicChatIp(request: Request): string | null {
  // Vercel overwrites this header at its edge. Outside Vercel, do not trust
  // caller supplied forwarding headers unless a trusted proxy is configured.
  if (process.env.VERCEL !== "1") return null;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip && /^[a-fA-F0-9:.]+$/.test(ip) ? ip : null;
}

let client: Redis | undefined;
function getRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token)
    throw new QuotaUnavailableError(
      "Public chat quota storage is unavailable.",
    );
  client ??= new Redis({ url, token });
  return client;
}

export async function publicChatQuota(
  ip: string | null,
  consume: boolean,
): Promise<PublicChatQuota> {
  if (!ip) throw new QuotaUnavailableError("Client address is unavailable.");
  const { limit, windowMs } = getPublicChatQuotaConfig();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!token)
    throw new QuotaUnavailableError(
      "Public chat quota storage is unavailable.",
    );
  const key = `public-chat:v1:${createHmac("sha256", token).update(ip).digest("hex")}`;
  try {
    const result = (await getRedis().eval(
      SCRIPT,
      [key],
      [
        String(limit),
        String(windowMs),
        consume ? "1" : "0",
        String(Date.now()),
        randomUUID(),
      ],
    )) as number[];
    if (
      !Array.isArray(result) ||
      result.length !== 3 ||
      result.some((n) => !Number.isFinite(Number(n)))
    ) {
      throw new Error("Invalid quota response");
    }
    return {
      limit,
      allowed: Number(result[0]) === 1,
      remaining: Number(result[1]),
      nextAt: Number(result[2]) > 0 ? Number(result[2]) : null,
    };
  } catch {
    throw new QuotaUnavailableError(
      "Public chat quota storage is unavailable.",
    );
  }
}

export function quotaHeaders(quota: PublicChatQuota): Headers {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Quota-Limit": String(quota.limit),
    "X-Quota-Remaining": String(quota.remaining),
    "X-Quota-Next-At": String(quota.nextAt ?? 0),
  });
  if (!quota.allowed && quota.nextAt) {
    headers.set(
      "Retry-After",
      String(Math.max(1, Math.ceil((quota.nextAt - Date.now()) / 1000))),
    );
  }
  return headers;
}
