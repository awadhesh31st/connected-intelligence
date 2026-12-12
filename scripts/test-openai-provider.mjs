import assert from "node:assert/strict";
import {
  createOpenAIProvider,
  OPENAI_MODEL,
} from "../packages/providers/dist/index.mjs";

const provider = createOpenAIProvider({
  providerId: "openai",
  modelId: OPENAI_MODEL,
  apiKey: "synthetic-test-key",
});
assert.equal(provider.info.defaultModel, "gpt-6-luna");
assert.deepEqual(provider.info.availableModels, ["gpt-6-luna"]);
assert.throws(
  () =>
    createOpenAIProvider({
      providerId: "openai",
      modelId: "unknown-model",
      apiKey: "synthetic-test-key",
    }).createModel(),
  /Unsupported OpenAI model/,
);

const originalFetch = globalThis.fetch;
let call;
try {
  globalThis.fetch = async (input, init) => {
    call = {
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(init?.body),
    };
    throw new Error("synthetic fetch stop");
  };
  const model = provider.createModel();
  await assert.rejects(
    model.doGenerate({
      prompt: [
        { role: "user", content: [{ type: "text", text: "Synthetic check" }] },
      ],
      maxOutputTokens: 750,
      providerOptions: { openai: { reasoningEffort: "none", store: false } },
    }),
  );
} finally {
  globalThis.fetch = originalFetch;
}
assert.ok(call?.url.endsWith("/responses"));
assert.equal(call.headers.get("authorization"), "Bearer synthetic-test-key");
assert.equal(call.body.model, OPENAI_MODEL);
assert.equal(call.body.reasoning.effort, "none");
assert.equal(call.body.store, false);
assert.equal(call.body.max_output_tokens, 750);
console.log(
  "OpenAI adapter selected the Responses API and fixed model; no network request was sent.",
);
