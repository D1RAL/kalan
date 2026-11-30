# Decision log

Short, dated records of technical choices. Newest last.

### 2026-11-22: Stack: React 19, Vite 8, TypeScript 6 (strict), Tailwind 4

TypeScript 7 (native) is out, but `typescript-eslint` 8.73 supports TypeScript `<6.1` only. Strict
typing and linting matter more than compiler speed here, so we use TypeScript 6.0.

### 2026-11-22: Firebase JS SDK 13.4, Gemini Developer API backend

Hybrid inference needs `firebase/ai` ≥ 12.5. Version 13 uses `gemini-3.5-flash-lite` as the default
cloud model for hybrid modes. The Gemini Developer API needs no billing account. The cloud model is set
explicitly and can be overridden with the Remote Config parameter `cloud_model`.

### 2026-11-22: The Smart Router is a pure function that also chooses the InferenceMode

The router returns a target, an `InferenceMode` and a reason code. `ONLY_*` is used when the other
backend is unacceptable, `PREFER_*` when an SDK fallback is fine. Being pure, it is exhaustively unit
tested. Reasons are codes with parameters, so the UI can translate them.

### 2026-11-22: Offline and Data Saver guarantees are enforced by Kalan, not delegated to the SDK

The SDK sends `ONLY_ON_DEVICE` requests to the cloud when the Prompt API is missing, because it creates
no adapter. The router never requests `ONLY_ON_DEVICE` without a local model, and `hybridClient`
refuses it as a second safeguard.

### 2026-11-22: One cached GenerativeModel per mode × output schema × languages × cloud model

A model's hybrid configuration is fixed for its lifetime, as the docs state. Creating instances lazily
and caching them keeps per-call routing cheap.

### 2026-11-22: On-device availability probed through Chrome's `LanguageModel.availability()`

The SDK exposes no public availability method; it calls `availability(createOptions)` internally. Kalan
calls the same API with the same options: text only, `en`+`fr`, falling back to `en`. Overriding the
SDK's default `expectedInputs` (text and image) avoids depending on multimodal support we don't use.

### 2026-11-22: Plain JSON Schema for `responseConstraint`

`Schema` instances compute `required` only in `toJSON()`. Serializing them gives the plain JSON Schema
the docs show as valid for both backends. Schemas use no min/max keywords, so on-device constrained
decoding stays compatible; zod enforces sizes instead.

### 2026-11-22: Instructions inside the user prompt; temperature left at the default

Hybrid mode ignores top-level model parameters, and on-device sessions handle system prompts
differently, so one self-contained prompt behaves the same on both backends. Gemini 3 guidance is to
keep the default temperature, so we don't override it.

### 2026-11-22: zod validation, one correction retry, then cloud escalation when allowed

Small models occasionally return truncated or empty JSON. A single retry with explicit problems fixes
most cases. If both on-device attempts fail and the cloud is allowed, the task is re-run in the cloud,
because the SDK does not fall back on on-device errors.

### 2026-11-22: Map-reduce chunking for long notes when the cloud is off-limits

Chunks are cut on paragraph and sentence boundaries and processed sequentially. Thresholds come from
Remote Config and are clamped so a bad value cannot break routing.

### 2026-11-22: Persistent queue in IndexedDB, re-routed on condition changes

A task that cannot run is stored, not dropped. Coming back online, turning Data Saver off or Nano
becoming available triggers `processQueue()`. With Data Saver on, the user can explicitly allow one
cloud run.

### 2026-11-22: App Check: reCAPTCHA Enterprise in production, debug provider only in dev builds

The debug branch is guarded by `import.meta.env.DEV`, which Vite strips from production bundles. In
dev without a site key, a no-op `CustomProvider` avoids loading reCAPTCHA with a fake key. Limited-use
tokens (replay protection) are planned behind Remote Config (ROADMAP).

### 2026-11-22: `idb` instead of Dexie; localStorage only for the Data Saver preference

`idb` is a thin, typed wrapper that is sufficient for four stores. Everything that matters is in
IndexedDB; only a per-device UI preference uses localStorage, wrapped in try/catch.

### 2026-11-22: PWA precache and system fonts

The app must reload with no connection, so the shell is precached. System fonts avoid a web-font
download on metered connections.

### 2026-11-22: Leitner boxes for review

The Leitner system is transparent, easy to explain to students and fully offline. Box intervals are
0, 1, 3, 7 and 16 days. SM-2 can come later if needed.

### 2026-11-22: Data savings are an explicit estimate

For on-device calls, bytes saved = UTF-8 size of the equivalent request and response bodies + 2 KB
overhead. It is shown as "~X saved" and never presented as a measurement.

### 2026-11-23: Detect the notes' language and state it in the prompt

First real runs on Gemini Nano: with an `en`+`fr` session and "write in the same language as the
notes", English notes produced a French flashcard. Kalan now detects English or French from frequent
function words (`language.ts`) and writes "Write everything in English/French" in the prompt.

### 2026-11-23: Warm Gemini Nano up as soon as it is available

The first on-device call took ~54 s against ~7 s for the next one, which is consistent with the model
loading into memory. Chrome unloads the model when no session is alive, and the SDK creates one
session per request, so Kalan opens one idle session through the Prompt API when the model is
available (`warmUpOnDevice`) and shows "Loading on-device AI…" meanwhile. Inference still goes
through Firebase AI Logic.

### 2026-11-23: Fewer, grounded flashcards on short notes

On 115 characters of notes, asking for at least 4 cards made Nano write cards about the notes'
language and output format. Prompts now put the notes before the rules, forbid questions about the
notes themselves and ask for "up to" N cards, with N ≈ 1 per 250 characters (2 to 15).

### 2026-11-30: Quiz answers are written as "answer + wrong answers", not "choices + index"

A small model asked for a list of choices plus the index of the right one can be off by one or point
at the wrong choice. The quiz schema asks for `answer` and `distractors` separately; the UI shuffles
them (on every attempt). Normalization drops wrong answers that repeat the right one, and a question
left with no wrong answer; a quiz with no usable question counts as invalid output, so the engine's
cloud recovery applies.

### 2026-11-30: "Explain simply" is answered, never queued

An explanation is wanted now, about a passage on screen, so it is not stored and not queued. When it
cannot run (offline without Nano), the UI says so; with Data Saver on, the student can allow one
cloud run. The language is detected on the whole material, since a short selection is often too
short to detect.

### 2026-11-30: Photos are routed on Chrome's image-input probe

Image input is a separate Chrome capability (`prompt-api-multimodal-input`): Nano can be ready for
text but not for images. Before reading photos, Kalan probes `availability()` with image
`expectedInputs` and gives that status to the router, so a photo goes to the cloud (or waits) instead
of failing on-device. Photos are decoded with their EXIF orientation, scaled to 1600 px and
re-encoded as JPEG (one of the two types the SDK sends to Nano). The base64 size counts in the
data-savings estimate: a photo read on the device is the largest upload Kalan avoids.

### 2026-11-30: The production bundle must not contain the App Check debug token

`loadFirebaseEnv()` used to receive `import.meta.env` whole, which made Vite inline every `VITE_*`
value, including the dev-only debug token, into the production bundle. The variables are now listed
one by one and the debug token is read only under `import.meta.env.DEV`. Checked by searching the
built bundle for the token before deploying.

### 2026-11-30: The study plan is built from on-device summaries, in the cloud

Planning several courses up to an exam is the one task worth sending to the cloud by choice
(`cloud-complex-task`). Its input is not the notes but a digest of what Gemini Nano already produced
(summaries, key points) plus progress signals (best quiz score, flashcards due), with an excerpt only
for a course that has no summary yet. Two courses come to about 2,300 characters. The plan is
written in the courses' shared language, English when they differ, and the UI shows the number of
characters sent. Offline or with Data Saver on, the request is stored as queued in a new `plans`
store (IndexedDB v2, with a migration test) and the existing queue drain runs it later.
