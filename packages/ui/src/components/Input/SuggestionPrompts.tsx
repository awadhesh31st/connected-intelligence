"use client";

import { useChatContext } from "../../providers/ChatProvider";

interface SuggestionPromptsProps {
  prompts: string[];
}

export function SuggestionPrompts({ prompts }: SuggestionPromptsProps) {
  const { sendMessage, isLoading, quota } = useChatContext();

  if (!prompts.length) return null;

  return (
    <fieldset
      className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      aria-label="Suggested prompts"
    >
      {prompts.map((prompt) => (
        <button
          type="button"
          key={prompt}
          onClick={() => sendMessage(prompt)}
          disabled={
            isLoading ||
            quota === null ||
            (quota !== undefined && quota.remaining <= 0)
          }
          className="rounded-chatbot border border-chatbot-border bg-chatbot-surface p-3 text-left text-chatbot-sm text-chatbot-text hover:bg-chatbot-surface-hover disabled:opacity-50 transition-colors"
        >
          {prompt}
        </button>
      ))}
    </fieldset>
  );
}
