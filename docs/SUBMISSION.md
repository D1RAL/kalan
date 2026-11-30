# Devpost submission — Kalan

Copy-ready text for the #BuildHybridAI 2026 submission form, plus the demo video script.

## Project name

Kalan — offline-first AI study companion

## Elevator pitch (≤ 200 characters)

Turn course notes and PDFs into summaries and flashcards with AI that runs on your own device. A Smart
Router picks on-device or cloud per task: works offline, saves mobile data.

## About the project

### Inspiration

Students in West Africa revise on connections that are slow, unstable and paid by the megabyte. AI
study tools are cloud-only: they stop working when the network drops, every request eats into a
prepaid data bundle, and personal course notes leave the device. _Kalan_ means "to study" in Dioula
and Bambara. We wanted an assistant that treats the network as a bonus, not a requirement.

### What it does

- Paste notes or **import a PDF** (text extracted on the device with pdf.js): Kalan generates a
  **summary** (title, summary, key points) and **flashcards**.
- **Review flashcards fully offline** with Leitner boxes.
- Every result shows **where it was generated** (⚡ On-device / ☁️ Cloud), read from Firebase AI
  Logic's `inferenceSource`, and **why** the router chose that path.
- A **Data Saver** switch keeps AI on the device and never falls back to the cloud silently.
- Tasks that cannot run (e.g. offline without the on-device model) are **queued** and run
  automatically when the connection returns.
- A counter shows how many requests stayed on the device and the mobile data this saved (estimate).
- Works with **English and French** notes; installable PWA that reloads with no network.

### How we used Firebase AI Logic (hybrid inference)

The heart of Kalan is a **Smart Router**: a pure, unit-tested function that decides, for every task,
where it runs and which `InferenceMode` to use, from five signals: on-device model availability,
connectivity, input size versus Gemini Nano's context window, task complexity, and Data Saver.

- `ONLY_ON_DEVICE` when the cloud is not acceptable (offline, Data Saver); `PREFER_ON_DEVICE` when a
  fallback is fine; `ONLY_IN_CLOUD` for notes too long for a single on-device pass;
  `PREFER_IN_CLOUD` for cloud-first tasks that the device can rescue.
- **Structured output on both backends**: one `Schema.object` sent as `responseSchema` to Gemini and
  as `responseConstraint` to Gemini Nano, then validated with zod, with one correction retry.
- **Long notes offline**: split on paragraph and sentence boundaries, summarized chunk by chunk on the
  device, then merged (map-reduce).
- **Recovery the SDK doesn't do**: if the on-device attempt fails and the cloud is allowed, the task
  is re-run in the cloud; if the network drops mid-request, it is queued instead of failing.
- **Firebase App Check** protects the Gemini API (debug provider in development only), and
  **Remote Config** tunes the router's thresholds and the cloud model without a redeploy.
- The model is warmed up as soon as it is available, so the first task doesn't pay the cold start.

### How we built it

React 19, TypeScript (strict), Vite, Tailwind CSS 4, Firebase JS SDK 13 (`firebase/ai`, App Check,
Remote Config, Hosting), IndexedDB (`idb`) for local-first storage, pdf.js, zod, Vitest (91 tests on
the router, engine, parsing, prompts, storage and review scheduling).

### Challenges we ran into

Reading the SDK source revealed behaviors that shaped the design: without Chrome's Prompt API, even
`ONLY_ON_DEVICE` silently uses the cloud, so Kalan's offline and Data Saver guarantees had to live in
the router; and in `PREFER_ON_DEVICE`, errors thrown by the on-device model don't fall back. Testing on
a real laptop also showed a small model's pitfalls: on very short notes it wrote flashcards about the
instructions, and it sometimes answered in the wrong language. We fixed both in the prompts (notes
before rules, explicit detected language, "up to N" cards).

### Accomplishments that we're proud of

A complete, coherent product rather than a demo: routing preview while typing, a Router log that
compares planned and actual inference, offline queue, offline review, PDF import that never uploads
the file, and an honest data-savings counter.

### What we learned

Hybrid AI is a product decision per task, not a global switch. Small on-device models need short,
explicit prompts and strict validation, and the UI must always tell the user where their data went.

### What's next for Kalan

Quiz and "explain simply" (already in the routing policy), multi-chapter study plans in the cloud,
Firebase Auth and Firestore sync, a French UI, photos of handwritten notes, and an Impact page that
converts saved data into local data-bundle prices.

## Built with

`firebase-ai-logic` `gemini-nano` `gemini` `chrome-prompt-api` `firebase-app-check`
`firebase-remote-config` `firebase-hosting` `react` `typescript` `vite` `tailwindcss` `indexeddb`
`pdf.js` `zod` `vitest` `pwa`

## Links

- Code: https://github.com/D1RAL/kalan
- Live app: https://kalan-f5bb0.web.app
- Demo video: _(add the YouTube link)_

## Demo video script (≈ 2 min 30)

1. **Problem (15 s).** "Students in West Africa revise on slow, expensive, unstable connections.
   Cloud AI tools stop when the network drops and burn mobile data."
2. **Hybrid in action (40 s).** Open Kalan: status bar shows _Online_ and _On-device AI ready_. Click
   **Try a sample**, point at the routing preview (⚡ On-device). Create the summary and flashcards;
   show the ⚡ badges and the reason line.
3. **Offline (30 s).** DevTools › Network › Offline. Import a PDF (text read on the device), create
   again: still ⚡ On-device. Review flashcards with no connection.
4. **Smart Router (30 s).** Open the **Router log**: planned vs. actual inference, `ONLY_ON_DEVICE`
   vs `PREFER_ON_DEVICE`. Paste long notes online: the router picks ☁️ Cloud for one high-quality pass.
5. **Data Saver and queue (20 s).** Turn Data Saver on: nothing goes to the cloud silently; a
   cloud-only task waits with "Run in the cloud now".
6. **Close (15 s).** Savings counter, open source (Apache-2.0), "Kalan: study anywhere, even offline."
