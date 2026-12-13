import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";

const redisCalls = [];
let failRedis = false;
const redis = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const parsed = JSON.parse(Buffer.concat(chunks).toString());
  const command = Array.isArray(parsed[0]) ? parsed[0] : parsed;
  redisCalls.push(command);
  assert.equal(command[0].toUpperCase(), "EVAL");
  assert.match(command[1], /ZREMRANGEBYSCORE/);
  assert.equal(command[4], "5");
  assert.equal(command[5], String(5 * 3_600_000));
  const fullKey = createHmac("sha256", "synthetic-test-token")
    .update("203.0.113.10")
    .digest("hex");
  const full = command[3].endsWith(fullKey);
  response.setHeader("content-type", "application/json");
  if (failRedis) {
    const error = { error: "synthetic storage failure" };
    response.end(JSON.stringify(Array.isArray(parsed[0]) ? [error] : error));
    return;
  }
  const result = { result: full ? [0, 0, Date.now() + 60_000] : [1, 5, 0] };
  response.end(JSON.stringify(Array.isArray(parsed[0]) ? [result] : result));
});
await new Promise((resolve) => redis.listen(0, "127.0.0.1", resolve));
const redisPort = redis.address().port;
const probe = createServer();
await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(
  "pnpm",
  ["--filter", "demo", "start", "--port", String(port)],
  {
    cwd: `${import.meta.dirname}/..`,
    env: {
      ...process.env,
      VERCEL: "1",
      OPENAI_API_KEY: "synthetic-test-key",
      UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${redisPort}`,
      UPSTASH_REDIS_REST_TOKEN: "synthetic-test-token",
      PUBLIC_CHAT_PROMPT_LIMIT: "5",
      PUBLIC_CHAT_WINDOW_HOURS: "5",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  },
);
let output = "";
child.stdout.on("data", (chunk) => {
  output += chunk;
});
child.stderr.on("data", (chunk) => {
  output += chunk;
});
try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) break;
    try {
      if ((await fetch(`${base}/ecommerce`)).ok) {
        ready = true;
        break;
      }
    } catch {
      /* starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Demo server did not start: ${output}`);
  const headers = { "x-forwarded-for": "203.0.113.10" };
  const status = await fetch(`${base}/api/chat/quota`, { headers });
  assert.equal(status.status, 200);
  const quota = await status.json();
  assert.equal(quota.remaining, 0);
  assert.equal(quota.limit, 5);
  assert.ok(quota.nextAt > Date.now());
  const body = JSON.stringify({
    messages: [
      {
        id: "m1",
        role: "user",
        parts: [{ type: "text", text: "Synthetic check" }],
      },
    ],
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const blocked = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body,
    });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.headers.get("x-quota-remaining"), "0");
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  }
  const fresh = await fetch(`${base}/api/chat/quota`, {
    headers: { "x-forwarded-for": "203.0.113.11" },
  });
  assert.equal((await fresh.json()).remaining, 5);
  assert.equal(redisCalls.length, 4);
  failRedis = true;
  assert.equal(
    (await fetch(`${base}/api/chat/quota`, { headers })).status,
    503,
  );
  assert.equal(
    (
      await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body,
      })
    ).status,
    503,
  );
  console.log(
    "Public chat quota API passed: persistent IP key, blocked POST, retry metadata, separate IP, storage failure closes access.",
  );
} finally {
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* stopped */
    }
  } else child.kill("SIGTERM");
  child.stdout.destroy();
  child.stderr.destroy();
  await new Promise((resolve) => redis.close(resolve));
}
