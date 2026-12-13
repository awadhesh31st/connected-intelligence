import assert from "node:assert/strict";

const target = new URL(process.argv[2] ?? "");
assert.equal(target.protocol, "https:");
assert.ok(
  target.hostname === "connected-intelligence-demo.vercel.app" ||
    (target.hostname.startsWith("connected-intelligence-demo-git-") &&
      target.hostname.endsWith("-awadhesh31sts-projects.vercel.app")),
);
const headers = { "content-type": "application/json" };
if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) {
  headers["x-vercel-protection-bypass"] =
    process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
}
const response = await fetch(new URL("/api/chat", target), {
  method: "POST",
  headers,
  body: JSON.stringify({
    messages: [
      {
        id: "synthetic-live-check",
        role: "user",
        parts: [
          {
            type: "text",
            text: "What is the store name? Answer in one short sentence.",
          },
        ],
      },
    ],
    contextType: "ecommerce",
    providerId: "client-cannot-select",
    modelId: "client-cannot-select",
  }),
});
const body = await response.text();
const events = body
  .split("\n")
  .filter((line) => line.startsWith("data: "))
  .flatMap((line) => {
    try {
      return [JSON.parse(line.slice(6))];
    } catch {
      return [];
    }
  });
const answer = events
  .filter((event) => event.type === "text-delta")
  .map((event) => event.delta)
  .join("");
const summary = {
  status: response.status,
  contentType: response.headers.get("content-type"),
  eventTypes: [...new Set(events.map((event) => event.type))],
  answerLength: answer.length,
  mentionsStore: /TechStore/i.test(answer),
  protectedPreview: response.status === 401 && body.includes('"protection"'),
};
console.log(JSON.stringify(summary));
if (summary.protectedPreview) {
  throw new Error(
    "Vercel Preview authentication blocked the automated live API test.",
  );
}
assert.equal(response.status, 200);
assert.match(summary.contentType ?? "", /text\/event-stream/);
assert.ok(summary.eventTypes.includes("finish"));
assert.ok(summary.mentionsStore);
