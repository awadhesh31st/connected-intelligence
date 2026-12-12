"use client";

import type React from "react";
import { createContext, useContext, useMemo, useState, useCallback } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import type { ChatbotConfig } from "@chatbot/core";
import { useChatState } from "@chatbot/core";
import { ThemeProvider } from "./ThemeProvider";

type ChatStatus = "ready" | "submitted" | "streaming" | "error";

interface ChatContextValue {
  messages: UIMessage[];
  input: string;
  status: ChatStatus;
  isLoading: boolean;
  error: Error | undefined;
  errorDismissed: boolean;
  announcement: string;
  setInput: (input: string) => void;
  sendMessage: (text: string) => void;
  regenerate: () => void;
  stop: () => void;
  dismissError: () => void;
  config: ChatbotConfig;
  systemPrompt: string;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChatContext(): ChatContextValue {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error("useChatContext must be used within a ChatProvider");
  }
  return context;
}

interface ChatProviderProps {
  config: ChatbotConfig;
  children: React.ReactNode;
}

export function ChatProvider({ config, children }: ChatProviderProps) {
  const chatState = useChatState({ config });
  const [input, setInput] = useState("");
  const [errorDismissed, setErrorDismissed] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: chatState.apiEndpoint,
        body: chatState.requestBody,
      }),
    [chatState.apiEndpoint, chatState.requestBody]
  );

  const chat = useChat({
    transport,
    onFinish: ({ message, isAbort, isDisconnect, isError }) => {
      const textContent = message.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join("");
      chatState.onMessageReceive({
        id: message.id,
        role: "assistant",
        content: textContent,
      });
      if (!isAbort && !isDisconnect && !isError) {
        setAnnouncement("Response complete");
      }
    },
    onError: (error) => {
      setErrorDismissed(false);
      setAnnouncement("");
      config.hooks?.onError?.(error);
    },
  });

  const dismissError = useCallback(() => {
    setErrorDismissed(true);
  }, []);

  const sendMessage = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      setErrorDismissed(false);
      setAnnouncement("");
      config.hooks?.onMessageSend?.(text);
      chat.sendMessage({ text });
      setInput("");
    },
    [chat, config.hooks]
  );

  const isLoading = chat.status === "submitted" || chat.status === "streaming";

  const value = useMemo<ChatContextValue>(
    () => ({
      messages: chat.messages,
      input,
      status: chat.status as ChatStatus,
      isLoading,
      error: chat.error,
      errorDismissed,
      announcement,
      setInput,
      sendMessage,
      regenerate: () => {
        setErrorDismissed(false);
        setAnnouncement("");
        chat.regenerate();
      },
      stop: () => {
        chat.stop();
        setAnnouncement("Response cancelled");
      },
      dismissError,
      config,
      systemPrompt: chatState.systemPrompt,
    }),
    [chat.messages, chat.status, chat.error, errorDismissed, announcement, input, isLoading, sendMessage, dismissError, chat, config, chatState.systemPrompt]
  );

  return (
    <ThemeProvider theme={config.theme}>
      <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
    </ThemeProvider>
  );
}
