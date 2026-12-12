"use client";

import type React from "react";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
} from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import type { UIMessage } from "ai";
import type { ChatbotConfig } from "@chatbot/core";
import { useChatState } from "@chatbot/core";
import { ThemeProvider } from "./ThemeProvider";

type ChatStatus = "ready" | "submitted" | "streaming" | "error";
type DemoQuota = { limit: number; remaining: number; nextAt: number | null };

interface ChatContextValue {
  messages: UIMessage[];
  input: string;
  status: ChatStatus;
  isLoading: boolean;
  error: Error | undefined;
  errorDismissed: boolean;
  announcement: string;
  quota: DemoQuota | null | undefined;
  quotaUnavailable: boolean;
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
  const isPublicDemo = chatState.apiEndpoint === "/api/chat";
  const [quota, setQuota] = useState<DemoQuota | null | undefined>(
    isPublicDemo ? null : undefined,
  );
  const [quotaUnavailable, setQuotaUnavailable] = useState(false);

  const refreshQuota = useCallback(async () => {
    if (!isPublicDemo) return;
    try {
      const response = await fetch("/api/chat/quota", { cache: "no-store" });
      if (!response.ok) throw new Error("Quota unavailable");
      const next = (await response.json()) as DemoQuota;
      setQuota(next);
      setQuotaUnavailable(false);
    } catch {
      setQuota(null);
      setQuotaUnavailable(true);
    }
  }, [isPublicDemo]);

  useEffect(() => {
    void refreshQuota();
  }, [refreshQuota]);
  useEffect(() => {
    if (!isPublicDemo) return;
    const onFocus = () => {
      void refreshQuota();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshQuota();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isPublicDemo, refreshQuota]);
  useEffect(() => {
    if (!quota?.nextAt || quota.remaining > 0) return;
    const delay = Math.max(1000, quota.nextAt - Date.now() + 100);
    const timer = setTimeout(() => {
      void refreshQuota();
    }, delay);
    return () => clearTimeout(timer);
  }, [quota, refreshQuota]);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: chatState.apiEndpoint,
        body: chatState.requestBody,
        fetch: async (input, init) => {
          const response = await fetch(input, init);
          if (isPublicDemo) {
            const remaining = response.headers.get("X-Quota-Remaining");
            if (remaining !== null) {
              setQuota({
                limit: Number(response.headers.get("X-Quota-Limit")),
                remaining: Number(remaining),
                nextAt: Number(response.headers.get("X-Quota-Next-At")) || null,
              });
            } else if (response.status === 503) {
              setQuota(null);
              setQuotaUnavailable(true);
            }
          }
          return response;
        },
      }),
    [chatState.apiEndpoint, chatState.requestBody, isPublicDemo],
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
      if (isPublicDemo) void refreshQuota();
    },
  });

  const dismissError = useCallback(() => {
    setErrorDismissed(true);
  }, []);

  const sendMessage = useCallback(
    (text: string) => {
      if (!text.trim() || (isPublicDemo && (!quota || quota.remaining <= 0)))
        return;
      setErrorDismissed(false);
      setAnnouncement("");
      config.hooks?.onMessageSend?.(text);
      chat.sendMessage({ text });
      setInput("");
    },
    [chat, config.hooks, isPublicDemo, quota],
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
      quota,
      quotaUnavailable,
      setInput,
      sendMessage,
      regenerate: () => {
        if (isPublicDemo && (!quota || quota.remaining <= 0)) return;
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
    [
      chat.messages,
      chat.status,
      chat.error,
      errorDismissed,
      announcement,
      input,
      isLoading,
      sendMessage,
      dismissError,
      chat,
      config,
      chatState.systemPrompt,
      quota,
      quotaUnavailable,
      isPublicDemo,
    ],
  );

  return (
    <ThemeProvider theme={config.theme}>
      <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
    </ThemeProvider>
  );
}
