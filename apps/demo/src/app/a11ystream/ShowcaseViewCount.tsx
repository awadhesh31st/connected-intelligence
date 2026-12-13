"use client";

import { useEffect, useRef, useState } from "react";

export function ShowcaseViewCount() {
  const [views, setViews] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const requested = useRef(false);

  useEffect(() => {
    const record = () => {
      if (document.visibilityState !== "visible" || requested.current) return;
      requested.current = true;
      void fetch("/api/a11ystream/views", { method: "POST", cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("View counter unavailable");
          const data = (await response.json()) as { views: number };
          if (!Number.isSafeInteger(data.views) || data.views < 0)
            throw new Error("Invalid view count");
          setViews(data.views);
        })
        .catch(() => setUnavailable(true));
    };
    record();
    document.addEventListener("visibilitychange", record);
    return () => document.removeEventListener("visibilitychange", record);
  }, []);

  return (
    <p
      className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium tracking-wide text-white/70"
      role="status"
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-[#CDA9EE]"
        aria-hidden="true"
      />
      {unavailable
        ? "View count unavailable"
        : views === null
          ? "Loading views…"
          : `${new Intl.NumberFormat().format(views)} verified visits`}
    </p>
  );
}
