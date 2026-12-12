import { createOpenAI } from "@ai-sdk/openai";
import type { ProviderConfig, ProviderInfo } from "@chatbot/core/server";
import { ProviderError } from "@chatbot/core/server";
import type { LanguageModel } from "ai";
import { BaseProvider } from "../base/base-provider";

export const OPENAI_MODEL = "gpt-6-luna";

export class OpenAIProvider extends BaseProvider {
  get info(): ProviderInfo {
    return {
      id: "openai",
      name: "OpenAI",
      description: "OpenAI's cost-efficient Luna model",
      capabilities: {
        streaming: true,
        sources: false,
        images: true,
        toolCalls: true,
      },
      defaultModel: OPENAI_MODEL,
      availableModels: [OPENAI_MODEL],
    };
  }

  createModel(): LanguageModel {
    const modelId = this.getModelId();
    if (!this.validateModel(modelId)) {
      throw new ProviderError(`Unsupported OpenAI model: ${modelId}`, "openai");
    }
    const openai = createOpenAI({ apiKey: this.config.apiKey });
    return openai.responses(modelId);
  }
}

export function createOpenAIProvider(config: ProviderConfig): OpenAIProvider {
  return new OpenAIProvider(config);
}
