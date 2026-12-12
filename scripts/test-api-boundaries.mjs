import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";

async function freePort() {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const port = server.address().port;
  await new Promise((done) => server.close(done));
  return port;
}

const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const child = spawn(
  "pnpm",
  ["--filter", "demo", "start", "--port", String(port)],
  {
    cwd: `${import.meta.dirname}/..`,
    env: { ...process.env, OPENAI_API_KEY: "" },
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
    await new Promise((done) => setTimeout(done, 100));
  }
  if (!ready) throw new Error(`Demo server did not start: ${output}`);

  async function post(path, body, headers = {}) {
    return fetch(`${base}${path}`, {
      method: "POST",
      body,
      headers: { "content-type": "application/json", ...headers },
    });
  }
  const message = {
    id: "m1",
    role: "user",
    parts: [{ type: "text", text: "Synthetic check" }],
  };
  const valid = JSON.stringify({
    messages: [message],
    contextType: "portfolio",
    providerId: "legacy",
    modelId: "costly",
  });
  assert.equal((await post("/api/chat", "{")).status, 400);
  assert.equal(
    (
      await post(
        "/api/chat",
        JSON.stringify({ messages: [{ ...message, role: "system" }] }),
      )
    ).status,
    400,
  );
  assert.equal((await post("/api/chat", "x".repeat(65_537))).status, 413);
  assert.equal((await post("/api/chat", valid)).status, 503);
  assert.equal((await post("/api/page-qa", "{}")).status, 401);
  console.log(
    "API boundaries passed: malformed, role, size, missing key, and unauthenticated page-QA checks.",
  );
} finally {
  if (process.platform !== "win32") {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      /* already stopped */
    }
  } else child.kill("SIGTERM");
  child.stdout.destroy();
  child.stderr.destroy();
}
