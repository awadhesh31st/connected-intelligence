import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ShowcaseViewCount } from "./ShowcaseViewCount";

export const metadata: Metadata = {
  title: "A11yStream — Accessibility testing for streamed AI",
  description:
    "Explore A11yStream, a deterministic browser testing tool for accessibility behavior in streaming AI interfaces.",
};

const capabilities = [
  {
    number: "01",
    title: "Replay the interaction",
    text: "Run a recorded stream on a real page with controlled timing, then inspect the behavior that follows each chunk.",
  },
  {
    number: "02",
    title: "Test the full journey",
    text: "Check keyboard cancellation, focus return, completion announcements, and recovery after an error.",
  },
  {
    number: "03",
    title: "Keep the evidence",
    text: "Save browser observations and contract results so a regression has a reproducible starting point.",
  },
];

export default function A11yStreamShowcase() {
  return (
    <div className="min-h-screen bg-[#F6F1E8] text-black">
      <SiteHeader />
      <main>
        <section className="mx-3 sm:mx-4 md:mx-6 lg:mx-auto lg:max-w-6xl overflow-hidden rounded-[20px] bg-gradient-to-br from-black via-[#111] to-[#1a1a1a] text-white">
          <div className="relative px-6 py-16 sm:px-10 sm:py-20 lg:px-16 lg:py-28">
            <div
              className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-[#CDA9EE]/10 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative max-w-3xl">
              <ShowcaseViewCount />
              <p className="mt-10 text-xs font-semibold uppercase tracking-[0.2em] text-[#CDA9EE]">
                A11yStream
              </p>
              <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Accessibility testing for AI that streams.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-relaxed text-white/60 sm:text-lg">
                A11yStream replays AI interactions in the browser and checks
                what happens between the first token and the final answer. It
                gives developers reproducible evidence for keyboard, focus,
                status, and recovery behavior.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/products"
                  className="rounded-full bg-[#CDA9EE] px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#dfc6f4] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Explore our products
                </Link>
                <a
                  href="#capabilities"
                  className="rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  See how it works
                </a>
              </div>
            </div>
          </div>
        </section>

        <section
          id="capabilities"
          aria-labelledby="capabilities-heading"
          className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-24"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-black/65">
              What it checks
            </p>
            <h2
              id="capabilities-heading"
              className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl"
            >
              The moments static scans miss.
            </h2>
            <p className="mt-4 leading-relaxed text-black/60">
              An AI answer changes while someone is reading it. A11yStream tests
              the interaction over time, including what happens when a person
              stops or retries a response.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {capabilities.map((item) => (
              <article
                key={item.number}
                className="rounded-2xl border border-black/5 bg-white/70 p-7 shadow-sm"
              >
                <span
                  className="text-sm font-semibold text-[#75529A]"
                  aria-hidden="true"
                >
                  {item.number}
                </span>
                <h3 className="mt-8 text-xl font-semibold tracking-tight">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-black/60">
                  {item.text}
                </p>
              </article>
            ))}
          </div>
          <p className="mt-8 text-sm leading-relaxed text-black/65">
            Browser checks provide evidence about the interface. A human screen
            reader review is still needed to confirm spoken output.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
