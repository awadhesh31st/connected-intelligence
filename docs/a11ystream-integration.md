# A11yStream integration

Connected Intelligence keeps its chat widget, AI SDK transport, provider routing, extension, and backend. The private A11yStream repository independently tests the packaged chat widget. No A11yStream code runs in the product bundle, and the test sends no request to a model provider.

The A11yStream integration intercepts `/api/chat` in Chromium with a validated synthetic AI SDK UI-message stream. It tests the ecommerce widget's completion announcement, keyboard cancellation, focus on opening and Escape, error/retry, and the portfolio widget at a mobile viewport. Axe scans cover serious and critical findings inside the widget. Redacted JSON and HTML reports include the target Git commit and browser version. Automated evidence is not screen reader speech or a WCAG compliance claim.

To reproduce locally, build this repository:

```sh
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm build
```

Then run `npm run test:connected` from the sibling A11yStream checkout. It starts this production build on an ephemeral loopback port. Set `CONNECTED_INTELLIGENCE_ROOT` if this checkout is elsewhere, or `CONNECTED_INTELLIGENCE_URL` to use an already-running local server. No API key, database, or extension backend is needed for these tests.

The product UI now keeps streamed message text out of a live message log and announces completion separately. The chat exposes **Stop response** during generation, announces cancellation, and restores focus to the composer. Opening the widget focuses its composer; Escape closes it and returns focus to the trigger. Error text has an alert role and a named keyboard-operable Retry button. These choices still need human VoiceOver listening validation.

The Chrome extension uses a complete structured `/api/page-qa` response rather than a stream. It needs separate loading, error, citation, and cross-surface focus contracts. The current test does not exercise live providers, device authentication, quotas, or deployment.

CI checks the production build, type errors, changed widget lint surface, and high/critical dependency advisories. As of 2026-12-12, the audit reports three low and five moderate advisories. Whole-source Biome adoption and extension browser contracts remain separate work.
