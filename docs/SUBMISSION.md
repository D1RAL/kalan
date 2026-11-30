# Devpost submission — Kalan

Copy-ready text for the #BuildHybridAI 2026 submission form, plus the demo video script.

## Project name

Kalan — offline-first AI study companion

## Elevator pitch (≤ 200 characters)

Turn notes, PDFs and notebook photos into summaries, flashcards and quizzes with AI on your own
device. A Smart Router picks on-device or cloud per task: works offline, saves data.

## About the project

### Inspiration

Students in West Africa revise on connections that are slow, unstable and paid by the megabyte. AI
study tools are cloud-only: they stop working when the network drops, every request eats into a
prepaid data bundle, and personal course notes leave the device. _Kalan_ means "to study" in Dioula
and Bambara. We wanted an assistant that treats the network as a bonus, not a requirement.

### What it does

- Paste notes, **import a PDF** (text extracted on the device with pdf.js) or **snap a photo of a
  handwritten notebook page**: Gemini Nano reads the photo on the device when Chrome supports image
  input, so the heaviest upload of all never leaves the computer.
- Kalan generates a **summary** (title, summary, key points), **flashcards** and a **multiple-choice
  quiz** where every answer is explained.
- **"Explain simply"**: select any passage of the notes and get a plain-language explanation with an
  everyday example, on-device and offline when possible.
- **Study plan across courses**, day by day up to the exam, planned by Gemini in the cloud from the
  summaries Gemini Nano already made: the cloud never sees the notes.
- **Review flashcards and replay quizzes fully offline** (Leitner boxes, best score).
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
- **The device compresses, the cloud reasons.** Six tasks prefer the device; the multi-course study
  plan goes to the cloud on purpose, but its input is a digest of the summaries Nano produced (about
  2,300 characters for two courses), plus quiz scores and due flashcards. The personal notes stay
  on the laptop, and the UI says how many characters were sent.
- **Multimodal on-device**: photos of handwritten notes are sent as `inlineData` to an on-device
  session created with image `expectedInputs`. Because Chrome can have Nano ready for text but not
  for images, photos are routed on a separate image-input probe instead of failing on-device.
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
Remote Config, Hosting), IndexedDB (`idb`) for local-first storage, pdf.js, zod, Vitest (115 tests
on the router, engine, parsing, prompts, quiz logic, storage and review scheduling).

### Challenges we ran into

Reading the SDK source revealed behaviors that shaped the design: without Chrome's Prompt API, even
`ONLY_ON_DEVICE` silently uses the cloud, so Kalan's offline and Data Saver guarantees had to live in
the router; and in `PREFER_ON_DEVICE`, errors thrown by the on-device model don't fall back. Testing on
a real laptop also showed a small model's pitfalls: on very short notes it wrote flashcards about the
instructions, and it sometimes answered in the wrong language. We fixed both in the prompts (notes
before rules, explicit detected language, "up to N" cards). For the quiz, we ask for the right
answer and the wrong ones separately instead of "choices + index of the right one", which a small
model can get off by one. Photos needed their own capability check: Chrome can have Nano ready for
text but not for images, so photos are routed on a separate image-input probe.

### Accomplishments that we're proud of

A complete study loop rather than a demo: notes, PDF or notebook photo in; summary, flashcards and an
explained quiz out; "explain simply" on any passage; a study plan across courses; and offline
review. In our demo, everything but the study plan ran on Gemini Nano, with the network off for
half of it. Around it: routing preview
while typing, a Router log that compares planned and actual inference, an offline queue, imports
that never upload the file, and an honest data-savings counter.

### What we learned

Hybrid AI is a product decision per task, not a global switch. Small on-device models need short,
explicit prompts and strict validation, and the UI must always tell the user where their data went.

### What's next for Kalan

Firebase Auth and Firestore sync (IndexedDB stays the source of truth), a French UI, reading scanned
PDFs page by page with the same on-device image path as photos, and study-plan reminders.

## Built with

`firebase-ai-logic` `gemini-nano` `gemini` `chrome-prompt-api` `firebase-app-check`
`firebase-remote-config` `firebase-hosting` `react` `typescript` `vite` `tailwindcss` `indexeddb`
`pdf.js` `zod` `vitest` `pwa` `multimodal`

## Links

- Code: https://github.com/D1RAL/kalan
- Live app: https://kalan-f5bb0.web.app
- Demo video: https://youtu.be/XyUwzIL8hZc

## Form questions

### Explain how your project meets the main technology requirement

```text
Kalan is built on Firebase AI Logic hybrid inference for web (firebase/ai, Firebase JS SDK 13). Every AI call goes through getGenerativeModel, and a Smart Router (src/lib/ai/router.ts, pure and unit-tested) picks the InferenceMode for each task from five signals: on-device model availability, connectivity, input size versus Gemini Nano's context window, task complexity, and the Data Saver switch.

- ONLY_ON_DEVICE when the cloud is not acceptable (offline, Data Saver), so nothing can silently fall back to the cloud.
- PREFER_ON_DEVICE for summaries, flashcards, quizzes, "Explain simply" and reading photos of notes, when a cloud fallback is fine.
- PREFER_IN_CLOUD for the multi-course study plan, which needs the larger model.
- ONLY_IN_CLOUD for notes too long for a single on-device pass.

On the device, it uses Gemini Nano through Chrome's Prompt API. In the cloud, it uses Gemini (gemini-3.5-flash-lite by default) through the Gemini Developer API. Each result shows where it really ran, read from the SDK's inferenceSource, and a Router log compares planned and actual inference.

Both backends are used in depth:
- Structured output on both: one Schema.object is sent as responseSchema to Gemini and as responseConstraint to Gemini Nano, then validated with zod.
- Multimodal on-device: photos of handwritten notes are sent as inlineData to an on-device session created with image expectedInputs, so the photo is never uploaded.
- The two models cooperate: Nano summarizes the notes on the device, and the cloud plans revision from those summaries only (about 2,300 characters for two courses). The personal notes stay on the laptop.

Around it, Firebase App Check (reCAPTCHA Enterprise) protects the Gemini API, Remote Config tunes the router thresholds and the cloud model, and Firebase Hosting serves the installable PWA. All SDK calls are in src/lib/ai/hybridClient.ts.
```

### URL to a working demo

```text
https://kalan-f5bb0.web.app
```

### Testing instructions or credentials

```text
No account or credentials are needed. Open https://kalan-f5bb0.web.app in Chrome on a desktop or laptop. Your data stays in your browser (IndexedDB).

There are two ways to test:
- Without Gemini Nano (most machines): every task runs in the cloud, and each result says "Cloud" and why ("On-device AI is not installed..."). Everything below still works.
- With Gemini Nano (Chrome 139+): in chrome://flags, enable #prompt-api and #prompt-api-multimodal-input (on Chrome 139 to 14x, the flag is #prompt-api-for-gemini-nano-multimodal-input). Relaunch Chrome, then click "Install" in Kalan's status bar. This is a one-time download that needs about 22 GB of free disk space. Results then say "On-device", and you can go offline (DevTools > Network > Offline) and keep working.

3-minute tour:
1. New notes > Try a sample: the "Where this will run" box shows the router's decision before anything runs.
2. Create summary & flashcards: each result has an On-device or Cloud badge, the real duration and the reason.
3. Create a quiz, then Start quiz: every answer is explained.
4. Original notes: select a sentence, then click "Explain simply".
5. New notes > Photo of notes: a photo of handwritten notes becomes editable text.
6. Study plan > Create my plan: the one task sent to the cloud by choice. Only the on-device summaries are sent, and the page shows how many characters.
7. Router log (top right): every decision, planned vs. actual, with its InferenceMode.
8. Turn on Data Saver: nothing goes to the cloud without your OK, and cloud work waits in a queue.

The cloud is protected by App Check (reCAPTCHA Enterprise, invisible). If a privacy extension blocks reCAPTCHA, cloud tasks can fail; on-device tasks are not affected.

Demo video: https://youtu.be/XyUwzIL8hZc
Code: https://github.com/D1RAL/kalan (see "For judges" in the README)
```

## Demo video (2 min 51, captioned, no voice-over, original background music)

Recorded in Chrome 158 on a laptop with Gemini Nano (RTX 3060), on the real app. AI waits are
sped up and labelled as such; the real durations are shown on screen.

1. **Title, problem, solution (25 s).** Kalan; fragile networks, data paid by the megabyte, notes
   leaving the device; the Smart Router and its three outcomes (on-device, cloud, later).
2. **On-device, online (40 s).** _Online_ and _On-device AI ready_. A sample course: the routing
   preview says where and why. Summary and flashcards with the ⚡ On-device badge. A quiz, also
   on-device, with a right answer and a wrong one explained.
3. **Offline (45 s).** The network drops. Select a passage, **Explain simply**: ⚡ on-device.
   A photo of a handwritten page is read by Gemini Nano on the device, then becomes a second course.
4. **Cloud by choice (25 s).** The study plan needs the larger model: offline it waits in the
   queue; back online it runs in the cloud automatically, from the on-device summaries only.
5. **Proof (20 s).** Router log (planned vs. actual, `ONLY_ON_DEVICE` offline, `PREFER_IN_CLOUD`
   for the plan), the data-savings counter, Data Saver deferring cloud work.
6. **Under the hood and close (17 s).** Firebase AI Logic hybrid SDK, both models, App Check,
   Remote Config; links to the live app and the code.

## YouTube upload

- **Visibility:** Public (the rules ask for a public video of at most 3 minutes; this one is 2:51).
- **Title:** Kalan — offline-first AI study companion (Firebase AI Logic hybrid inference) #BuildHybridAI
- **Description:**

  > Kalan turns course notes, PDFs and photos of a notebook into summaries, flashcards and quizzes
  > with Gemini Nano running on the device, and plans revision across courses with Gemini in the
  > cloud. A Smart Router built on Firebase AI Logic hybrid inference decides, task by task, where
  > each request runs: on the device, in the cloud, or later.
  >
  > Recorded on the real app in Chrome 158, on a laptop with Gemini Nano. AI waits are sped up and
  > labelled; real durations are shown on screen. No voice-over: captions explain each step. The
  > background music is original, synthesized in code for this video.
  >
  > Live app: https://kalan-f5bb0.web.app
  > Code (Apache-2.0): https://github.com/D1RAL/kalan
  >
  > #BuildHybridAI #Firebase #GeminiNano
