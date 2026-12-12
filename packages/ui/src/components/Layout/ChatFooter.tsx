"use client";

import { ChatInput } from "../Input/ChatInput";
import { useChatContext } from "../../providers/ChatProvider";
import { useEffect, useState } from "react";

interface ChatFooterProps {
  placeholder?: string;
}

export function ChatFooter({ placeholder }: ChatFooterProps) {
  const { quota, quotaUnavailable } = useChatContext();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!quota?.nextAt || quota.remaining > 0) return;
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [quota]);
  const waitSeconds = quota?.nextAt
    ? Math.max(0, Math.ceil((quota.nextAt - now) / 1000))
    : 0;
  const waitText =
    waitSeconds >= 3600
      ? `${Math.ceil(waitSeconds / 3600)} hours`
      : waitSeconds >= 60
        ? `${Math.ceil(waitSeconds / 60)} minutes`
        : "less than a minute";
  return (
    <div className="border-t border-chatbot-border bg-chatbot-background px-4 py-3">
      {quota !== undefined && (
        <p
          role="status"
          className="mb-2 text-chatbot-sm text-chatbot-text-secondary"
        >
          {quota === null
            ? quotaUnavailable
              ? "Demo temporarily unavailable. Please try again later."
              : "Checking demo availability…"
            : quota.remaining > 0
              ? `${quota.remaining} of ${quota.limit} demo prompts remaining`
              : `Demo limit reached. Another prompt is available in ${waitText}.`}
        </p>
      )}
      <ChatInput placeholder={placeholder} />
    </div>
  );
}
