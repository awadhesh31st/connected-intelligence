import { streamText, convertToModelMessages, type UIMessage } from "ai";
import {
  ProviderRegistry,
  createOpenAIProvider,
  OPENAI_MODEL,
} from "@chatbot/providers";
import {
  ContextEngine,
  createEcommerceContext,
  createPortfolioContext,
} from "@chatbot/core/server";
import { products, projects, portfolioOwner } from "@/lib/demo-data";
import {
  getPublicChatIp,
  publicChatQuota,
  quotaHeaders,
  QuotaUnavailableError,
} from "@/lib/public-chat-quota";

// The server selects the only supported provider and model. Client hints are ignored.
const registry = ProviderRegistry.getInstance();
if (!registry.has("openai")) {
  registry.register("openai", createOpenAIProvider);
}

// Pre-build context engines
const contexts: Record<string, ContextEngine> = {
  ecommerce: new ContextEngine(
    createEcommerceContext("TechStore", { products }),
  ),
  portfolio: new ContextEngine(
    createPortfolioContext(portfolioOwner.name, {
      projects,
      skills: portfolioOwner.skills,
      bio: portfolioOwner.summary,
      title: portfolioOwner.title,
      experience: portfolioOwner.experience,
      education: portfolioOwner.education,
      totalExperienceMonths: portfolioOwner.totalExperienceMonths,
      contact: {
        email: portfolioOwner.email,
        phone: portfolioOwner.phone,
        linkedin: portfolioOwner.linkedin,
        github: portfolioOwner.github,
      },
    }),
  ),
};

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 65_536) {
      return Response.json({ error: "Request is too large." }, { status: 413 });
    }
    const raw = await request.text();
    if (raw.length > 65_536) {
      return Response.json({ error: "Request is too large." }, { status: 413 });
    }
    let body: { messages?: unknown; contextType?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Invalid JSON request." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Invalid request." }, { status: 400 });
    }
    const messages = body.messages;
    if (
      !Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 20
    ) {
      return Response.json(
        { error: "Provide between one and twenty messages." },
        { status: 400 },
      );
    }
    if (
      !messages.every(
        (message) =>
          message &&
          typeof message === "object" &&
          (message.role === "user" || message.role === "assistant") &&
          typeof message.id === "string" &&
          message.id.length <= 128 &&
          Array.isArray(message.parts) &&
          message.parts.length <= 20 &&
          message.parts.every(
            (part: unknown) =>
              part &&
              typeof part === "object" &&
              "type" in part &&
              part.type === "text" &&
              "text" in part &&
              typeof part.text === "string" &&
              part.text.length <= 8_000,
          ),
      )
    ) {
      return Response.json(
        { error: "Unsupported message format." },
        { status: 400 },
      );
    }
    const contextType =
      body.contextType === "portfolio" ? "portfolio" : "ecommerce";
    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      return Response.json(
        {
          error: "The AI provider is not configured. Please check the API key.",
        },
        { status: 503 },
      );
    }

    // Get context engine
    const contextEngine = contexts[contextType] ?? contexts.ecommerce;
    const systemPrompt = contextEngine.buildSystemPrompt();

    // Create model from provider registry
    const model = registry.createModel({
      providerId: "openai",
      modelId: OPENAI_MODEL,
      apiKey,
    });

    const modelMessages = await convertToModelMessages(messages as UIMessage[]);

    // Atomic, persistent reservation before the provider is called. The quota
    // is shared across tabs, sessions, and serverless instances.
    const quota = await publicChatQuota(getPublicChatIp(request), true);
    if (!quota.allowed) {
      return Response.json(
        {
          error:
            "You have used all demo prompts. Try again when an attempt becomes available.",
          ...quota,
        },
        { status: 429, headers: quotaHeaders(quota) },
      );
    }

    const result = streamText({
      model,
      system: systemPrompt,
      messages: modelMessages,
      maxOutputTokens: 750,
      providerOptions: { openai: { reasoningEffort: "none", store: false } },
    });

    return result.toUIMessageStreamResponse({
      headers: quotaHeaders(quota),
      onError: (error) => {
        console.error(
          "[chat/route] Stream failed:",
          error instanceof Error ? error.name : "UnknownError",
        );
        return "The answer could not be generated. Please try again.";
      },
    });
  } catch (err) {
    if (err instanceof QuotaUnavailableError) {
      return Response.json(
        {
          error: "The demo is temporarily unavailable. Please try again later.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    const message =
      err instanceof Error ? err.message : "An unexpected error occurred.";

    // Map known error patterns to appropriate status codes
    const lowerMsg = message.toLowerCase();
    if (lowerMsg.includes("rate limit") || lowerMsg.includes("quota")) {
      return Response.json(
        { error: "Too many requests. Please wait a moment and try again." },
        { status: 429 },
      );
    }
    if (
      lowerMsg.includes("api key") ||
      lowerMsg.includes("unauthorized") ||
      lowerMsg.includes("authentication")
    ) {
      return Response.json(
        { error: "Authentication failed. Please check the API configuration." },
        { status: 401 },
      );
    }
    if (lowerMsg.includes("not found") || lowerMsg.includes("invalid model")) {
      return Response.json(
        { error: "The configured AI model is unavailable." },
        { status: 404 },
      );
    }

    console.error(
      "[chat/route] Unhandled error:",
      err instanceof Error ? err.name : "UnknownError",
    );
    return Response.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 },
    );
  }
}
