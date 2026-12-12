import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import { createServer as createNetServer } from "node:net";

const visitors = new Set();
let total = 0;
let writes = 0;
let failRedis = false;
const redis = createHttpServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const parsed = JSON.parse(Buffer.concat(chunks).toString());
  const command = Array.isArray(parsed[0]) ? parsed[0] : parsed;
  if (failRedis) {
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify(
        Array.isArray(parsed[0])
          ? [{ error: "synthetic storage failure" }]
          : { error: "synthetic storage failure" },
      ),
    );
    return;
  }
  let result;
  if (command[0].toUpperCase() === "GET") {
    assert.equal(command[1], "showcase:a11ystream:views:v1");
    result = total || null;
  } else {
    assert.equal(command[0].toUpperCase(), "EVAL");
    assert.match(command[1], /INCR/);
    assert.equal(command[4], "showcase:a11ystream:views:v1");
    assert.equal(command[5], "1800");
    writes++;
    if (!visitors.has(command[3])) {
      visitors.add(command[3]);
      total++;
    }
    result = total;
  }
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify(Array.isArray(parsed[0]) ? [{ result }] : { result }),
  );
});
await new Promise((resolve) => redis.listen(0, "127.0.0.1", resolve));
const redisPort = redis.address().port;
const probe = createNetServer();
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
      UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${redisPort}`,
      UPSTASH_REDIS_REST_TOKEN: "synthetic-view-token",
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
      if ((await fetch(`${base}/a11ystream`)).ok) {
        ready = true;
        break;
      }
    } catch {
      /* starting */
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Demo server did not start: ${output}`);
  const page = await fetch(`${base}/a11ystream`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Accessibility testing for AI that streams/);
  const endpoint = `${base}/api/a11ystream/views`;
  assert.equal((await (await fetch(endpoint)).json()).views, 0);
  async function record(ip, headers = {}) {
    return fetch(endpoint, {
      method: "POST",
      headers: {
        origin: base,
        "sec-fetch-site": "same-origin",
        "user-agent": "Mozilla/5.0 Chrome/130.0 Safari/537.36",
        "x-forwarded-for": ip,
        ...headers,
      },
    });
  }
  const first = await record("203.0.113.10");
  if (!first.ok)
    console.log(
      "first view rejected",
      first.status,
      await first.clone().text(),
    );
  assert.equal((await first.json()).views, 1);
  assert.equal((await (await record("203.0.113.10")).json()).views, 1);
  assert.equal((await (await record("203.0.113.11")).json()).views, 2);
  const key = createHmac("sha256", "synthetic-view-token")
    .update("203.0.113.10")
    .digest("hex");
  assert.ok([...visitors].some((visitor) => visitor.endsWith(key)));
  assert.equal(
    (await record("203.0.113.12", { "user-agent": "Googlebot" })).status,
    403,
  );
  assert.equal(
    (await record("203.0.113.12", { origin: "https://example.com" })).status,
    403,
  );
  assert.equal((await (await fetch(endpoint)).json()).views, 2);
  assert.equal(writes, 3);
  failRedis = true;
  assert.equal((await fetch(endpoint, { cache: "no-store" })).status, 503);
  assert.equal((await record("203.0.113.12")).status, 503);
  console.log(
    "Showcase views passed: rendered page, persistent total, refresh deduplication, separate IP, bot/cross-origin rejection, storage failure.",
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
