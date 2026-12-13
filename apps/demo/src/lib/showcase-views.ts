import { createHmac } from "node:crypto";
import { Redis } from "@upstash/redis";

const COUNT_KEY = "showcase:a11ystream:views:v1";
const DEDUP_SECONDS = 30 * 60;
const RECORD_SCRIPT = `
local marker = KEYS[1]
local total = KEYS[2]
if redis.call('EXISTS', marker) == 0 then
  redis.call('SET', marker, '1', 'EX', tonumber(ARGV[1]))
  return redis.call('INCR', total)
end
return tonumber(redis.call('GET', total) or '0')
`;

export class ViewCounterUnavailableError extends Error {}

let redis: Redis | undefined;
function getRedis(): Redis {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token)
    throw new ViewCounterUnavailableError("View storage is unavailable.");
  redis ??= new Redis({ url, token });
  return redis;
}

function visitorKey(request: Request): string {
  if (process.env.VERCEL !== "1")
    throw new ViewCounterUnavailableError(
      "Trusted client address is unavailable.",
    );
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!ip || !/^[a-fA-F0-9:.]+$/.test(ip))
    throw new ViewCounterUnavailableError(
      "Trusted client address is unavailable.",
    );
  const secret = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!secret)
    throw new ViewCounterUnavailableError("View storage is unavailable.");
  return `showcase:a11ystream:visitor:${createHmac("sha256", secret).update(ip).digest("hex")}`;
}

export function isEligibleView(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const source = new URL(origin);
    if (source.host !== host) return false;
  } catch {
    return false;
  }
  if (request.headers.get("sec-fetch-site") !== "same-origin") return false;
  const agent = request.headers.get("user-agent") ?? "";
  if (
    !agent ||
    /bot|crawler|spider|headless|lighthouse|playwright|puppeteer|curl|wget/i.test(
      agent,
    )
  )
    return false;
  return true;
}

export async function readShowcaseViews(): Promise<number> {
  try {
    const value = await getRedis().get<number>(COUNT_KEY);
    return Number(value ?? 0);
  } catch {
    throw new ViewCounterUnavailableError("View storage is unavailable.");
  }
}

export async function recordShowcaseView(request: Request): Promise<number> {
  const key = visitorKey(request);
  try {
    const value = await getRedis().eval(
      RECORD_SCRIPT,
      [key, COUNT_KEY],
      [String(DEDUP_SECONDS)],
    );
    const count = Number(value);
    if (!Number.isSafeInteger(count) || count < 0)
      throw new Error("Invalid view count");
    return count;
  } catch {
    throw new ViewCounterUnavailableError("View storage is unavailable.");
  }
}
