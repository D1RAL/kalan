# Architecture

Kalan is a client-only web app (React + Vite, deployed on Firebase Hosting). The AI runs either
**on the device** (Gemini Nano through Chrome's Prompt API) or **in the cloud** (Gemini through
Firebase AI Logic), and the **Smart Router** chooses between them for every task.

## Layers

| Layer         | Path                                            | Responsibility                                                              |
| ------------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| UI            | `src/features/*`, `src/components/*`            | Screens, status bar, routing preview, Router log, review                    |
| App runtime   | `src/app/*`                                     | Boot sequence, live state stores, on-device model install                   |
| Orchestration | `src/features/study-material/generation.ts`     | Runs tasks for a material, persists results, manages the queue              |
| AI engine     | `src/lib/ai/engine.ts`                          | Route → run (single pass or map-reduce) → validate/retry → recover → report |
| Smart Router  | `src/lib/ai/router.ts`, `tasks.ts`, `config.ts` | Pure decision function and policy table                                     |
| Hybrid client | `src/lib/ai/hybridClient.ts`                    | The only module that calls `firebase/ai`                                    |
| Capabilities  | `src/lib/ai/capabilities.ts`                    | Probes `LanguageModel.availability()` with the SDK's options                |
| Firebase      | `src/lib/firebase/*`                            | App, App Check, Remote Config                                               |
| Storage       | `src/lib/storage/*`                             | IndexedDB repositories, live queries                                        |

The pure modules (`router`, `chunking`, `prompts`, `schemas`, `parse`, `structured`, `engine`,
`savings`, `config`, `leitner`) contain no browser or network calls and are covered by Vitest.

## Data flow: "notes → summary + flashcards"

```mermaid
sequenceDiagram
  actor S as Student
  participant UI as NewMaterialForm
  participant DB as IndexedDB
  participant O as generation.ts
  participant E as engine.runTask
  participant R as decideRoute
  participant C as hybridClient
  participant SDK as Firebase AI Logic

  S->>UI: paste notes, click "Create"
  UI->>DB: createMaterial()
  UI->>O: generateStudySet(id)
  loop summary, then flashcards
    O->>E: runTask(task, text, context)
    E->>R: decideRoute(task, size, online, Nano status, Data Saver, thresholds)
    R-->>E: target + InferenceMode + reason (logged)
    alt target = queue
      E-->>O: queued
      O->>DB: enqueueJob()
    else run
      E->>C: generate(prompt, mode, schema)
      C->>SDK: getGenerativeModel(mode).generateContent()
      SDK-->>C: text + inferenceSource
      C-->>E: CallRecord (source, duration)
      E->>E: zod validation, 1 correction retry, merge chunks
      E-->>O: result + source + decision
      O->>DB: save summary / replace flashcards, add usage stats
    end
  end
```

The UI never waits on the AI directly. Results, queue entries and statistics are written to
IndexedDB, and components re-render through live queries (`useLiveQuery`).

## Smart Router

### Inputs

| Input            | Source                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Task kind        | `summary`, `flashcards`, `quiz`, `explain`, `transcribe`, `study-plan`                                                    |
| Input size       | Characters of the material's text (the selected passage for `explain`, the course digest for `study-plan`, 0 for a photo) |
| Online           | `navigator.onLine` and `online`/`offline` events                                                                          |
| On-device status | `LanguageModel.availability(createOptions)`, or `unsupported` when the Prompt API is missing                              |
| Data Saver       | User switch (stored per device)                                                                                           |
| Thresholds       | Remote Config (`router_*`), clamped to safe ranges                                                                        |

### Policy table (`tasks.ts`)

| Task       | Preference | Chunkable | What it does                                                                     |
| ---------- | ---------- | --------- | -------------------------------------------------------------------------------- |
| summary    | on-device  | yes       | Title, summary, key points; long notes map-reduced on-device when offline        |
| flashcards | on-device  | yes       | Up to ~1 card per 250 characters, deduped                                        |
| quiz       | on-device  | yes       | Multiple choice: right answer + wrong answers + explanation, shuffled by the UI  |
| explain    | on-device  | no        | A selected passage in plain words with an everyday example; answered, not queued |
| transcribe | on-device  | no        | A photo of notes to text; routed on the **image-input** probe (see below)        |
| study-plan | cloud      | no        | Day-by-day plan across courses; input = digest of on-device summaries            |

**Photos.** Image input is a separate Chrome capability. Before reading photos, Kalan calls
`LanguageModel.availability()` with image `expectedInputs` and passes that status to the router
instead of the text status, so a photo goes to the cloud (or waits) rather than failing on a device
whose Nano reads text but not images. The on-device session for photos is created with
`expectedInputs: [text, image]`; the photo is sent as an `inlineData` part before the prompt.

**Study plan.** The one task sent to the cloud by choice. The cloud never receives the notes: it
receives `courseDigest()`, built from the summaries Gemini Nano already produced plus progress
signals (best quiz score, flashcards due). The device compresses, the cloud plans, and the UI shows
how many characters were sent. Offline or with Data Saver on, the request is stored as `queued`
and the queue drain runs it later.

### Decision table

"Cloud allowed" = online **and** Data Saver off. `fits` = input ≤ `maxLocalInputChars`.
`chunkable` = the task is chunkable and the input fits in ≤ `maxLocalChunks` chunks.

| #   | Task pref. | Nano                      | Online         | Data Saver | Size              | Target                         | Mode                                                           | Reason code                          |
| --- | ---------- | ------------------------- | -------------- | ---------- | ----------------- | ------------------------------ | -------------------------------------------------------------- | ------------------------------------ |
| 1   | cloud      | any                       | ✓              | off        | any               | cloud                          | `PREFER_IN_CLOUD` if Nano ready and fits, else `ONLY_IN_CLOUD` | `cloud-complex-task`                 |
| 2   | cloud      | any                       | ✗              | any        | any               | queue                          | —                                                              | `queue-offline`                      |
| 3   | cloud      | any                       | ✓              | on         | any               | queue                          | —                                                              | `queue-data-saver`                   |
| 4   | on-device  | available                 | ✓              | off        | fits              | on-device                      | `PREFER_ON_DEVICE`                                             | `local-ready`                        |
| 5   | on-device  | available                 | ✗ or DS        | —          | fits              | on-device                      | `ONLY_ON_DEVICE`                                               | `local-ready`                        |
| 6   | on-device  | available                 | ✓              | off        | too long          | cloud                          | `ONLY_IN_CLOUD`                                                | `cloud-long-input`                   |
| 7   | on-device  | available                 | ✗              | any        | chunkable         | on-device, chunked             | `ONLY_ON_DEVICE`                                               | `local-chunked-offline`              |
| 8   | on-device  | available                 | ✓              | on         | chunkable         | on-device, chunked             | `ONLY_ON_DEVICE`                                               | `local-chunked-data-saver`           |
| 9   | on-device  | available                 | ✗ or DS        | —          | not chunkable     | queue                          | —                                                              | `queue-offline` / `queue-data-saver` |
| 10  | on-device  | not ready                 | ✓              | off        | too long          | cloud                          | `ONLY_IN_CLOUD`                                                | `cloud-long-input`                   |
| 11  | on-device  | downloading               | ✓              | off        | fits              | cloud now, local when ready    | `PREFER_ON_DEVICE`                                             | `cloud-local-downloading`            |
| 12  | on-device  | downloadable              | ✓              | off        | fits              | cloud now, local when ready    | `PREFER_ON_DEVICE`                                             | `cloud-local-not-installed`          |
| 13  | on-device  | unavailable / unsupported | ✓              | off        | fits              | cloud                          | `ONLY_IN_CLOUD`                                                | `cloud-local-unavailable`            |
| 14  | on-device  | downloading               | ✓              | on         | fits or chunkable | on-device (waits for download) | `ONLY_ON_DEVICE`                                               | `local-waiting-download`             |
| 15  | on-device  | not ready                 | any other case |            |                   | queue                          | —                                                              | `queue-offline` / `queue-data-saver` |

Mode semantics: **`ONLY_*`** whenever the other side is unacceptable (offline, Data Saver, or input too
long for Nano); **`PREFER_*`** when a fallback by the SDK is legitimate. Every case is covered in
`src/lib/ai/router.test.ts`, including the invariant _"never `ONLY_ON_DEVICE` without a local model"_.

### Expected vs. actual

The router predicts a target. The **actual** source of each call comes from the SDK's
`response.inferenceSource`, and the badge always shows the actual source. When they differ, the Router
log says why: "The SDK fell back to the cloud" (`PREFER_ON_DEVICE` without a ready model), or
"Recovered in the cloud" when the engine escalated.

## AI engine

### Prompts for a small model

Each prompt handles one task, states its rules as a short numbered list, names the JSON fields
explicitly, and fences the notes in `<notes>` tags (any tags inside the notes are stripped). The same
prompt is sent to both backends, so results are consistent. Instructions are part of the user prompt
rather than `systemInstruction`, because in hybrid mode top-level model parameters are ignored and
on-device sessions take system prompts differently.

The notes come **before** the rules, so the rules are the last thing the model reads. Rules forbid
questions or summaries about the notes themselves; on very short input a small model otherwise
writes about the language, the format or the instructions. The output language is **detected**
(English or French, `language.ts`) and stated explicitly, which Nano follows far more reliably than
"the same language as the notes" when its session accepts both.

### Warm-up

The first on-device call pays the model's load into memory (~54 s observed versus ~7 s afterwards
on a laptop RTX 3060). When Nano is `available`, Kalan opens one idle Prompt API session
(`warmUpOnDevice`) to load it early and keep it loaded, and shows "Loading on-device AI…" meanwhile.

### Structured output on both backends

`Schema.object(...)` (from `firebase/ai`) is passed as:

- `inCloudParams.generationConfig.responseSchema` with `responseMimeType: 'application/json'` for Gemini;
- `onDeviceParams.promptOptions.responseConstraint` for Gemini Nano, as a **plain JSON Schema**
  (`JSON.parse(JSON.stringify(schema))`). The SDK's `Schema` classes compute `required` only in
  `toJSON()`, so the browser receives exactly the plain-JSON form the docs show for both backends.

Schemas stay minimal (objects, arrays, strings) to remain compatible with on-device constrained decoding.
Counts and lengths are enforced by zod and normalizers (deduplication, caps) instead.

### Validation and retry

`generateStructured()` parses the text, tolerating code fences and stray text, and validates it with zod.
If validation fails, it retries **once** with the original prompt plus the list of problems. On-device
inference is single-turn, so the correction is a new self-contained prompt. If the second attempt also
fails, it throws `invalid-output`.

### Chunking and map-reduce

`chunkText()` splits on paragraphs, then sentences, then whitespace, and cuts words only as a last
resort. A chunked summary runs one prompt per chunk sequentially (one on-device session at a time),
then a merge prompt over the partial summaries. Chunked flashcards generate cards per chunk, then
deduplicate them and cap the total. Flashcard count scales with the material: about 1 card per 500
characters, from 4 to 15.

### Error taxonomy and recovery

| Code                    | Typical cause                                                             | Handling                                                               |
| ----------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `on-device-unavailable` | Prompt API missing, `NotSupportedError`, `ONLY_ON_DEVICE` without a model | Re-run in the cloud if allowed                                         |
| `input-too-large`       | `QuotaExceededError` from the on-device context                           | Re-run in the cloud if allowed                                         |
| `invalid-output`        | Two invalid answers                                                       | Re-run in the cloud if allowed (on-device), otherwise show "Try again" |
| `offline`               | `Failed to fetch`, network drop                                           | Cloud task is **queued**, not failed                                   |
| `quota-exceeded`        | HTTP 429                                                                  | Message, suggest on-device                                             |
| `app-check`             | HTTP 401/403 App Check                                                    | Message pointing to the debug-token setup                              |
| `api-not-enabled`       | AI Logic API disabled, invalid API key                                    | Message pointing to the README                                         |
| `access-denied`         | Generic HTTP 403 (AI Logic not set up, App Check attestation missing)     | Message: check AI Logic setup and the App Check debug token            |

## SDK behaviors that shaped the design

These were verified in the `firebase/ai` 13.4 source (`callCloudOrDevice`, `ChromeAdapterImpl`):

1. **No Prompt API → no on-device adapter → every mode uses the cloud**, even `ONLY_ON_DEVICE`.
   Kalan's offline and Data Saver guarantees therefore live in the router, and `hybridClient.generate()`
   refuses `ONLY_ON_DEVICE` when `LanguageModel` is absent.
2. **`PREFER_ON_DEVICE` falls back only before running.** It falls back when `availability()` is not
   `available`, but errors thrown by the on-device session propagate. Kalan escalates to the cloud itself.
3. **`PREFER_IN_CLOUD` falls back to the device only on `fetch-error`, `error` or `api-not-enabled`.**
4. **The SDK calls `availability(createOptions)` before every on-device request** and creates a new
   session per request. Kalan probes with the **same** `createOptions` (text only, `en`+`fr`, falling back
   to `en`), so the router sees what the SDK will see.
5. **`initializeDeviceModel()` waits for the download** and requires user activation. Kalan calls it from
   the "Install" button and reports progress.
6. **App Check is bound when the AI service is created.** `getAI()` runs only after `initFirebase()`.
7. `inferenceSource` is `on_device` / `in_cloud`, compared with the exported `InferenceSource` constant.

## Offline storage

IndexedDB database `kalan` (v2), via `idb`. The upgrade runs per version, so v1 data is kept:

| Store        | Key         | Indexes                 | Content                                                               |
| ------------ | ----------- | ----------------------- | --------------------------------------------------------------------- |
| `materials`  | `id`        | `by-updated`            | Title, text, summary, quiz (+ best score), with generation metadata   |
| `flashcards` | `id`        | `by-material`, `by-due` | Front/back, Leitner box, due date, review count                       |
| `jobs`       | `id`        | `by-material`           | Queued tasks (one per material and task) with the reason              |
| `stats`      | `'usage'`   | —                       | On-device / cloud request counts, estimated bytes saved               |
| `plans`      | `'current'` | —                       | The study plan (or its queued request), with the characters sent (v2) |

Only the Data Saver preference lives in `localStorage`, because it is a per-device convenience.
Remote Config caches its last activated values itself, so router thresholds also work offline.

**Queue.** When a task cannot run, a job is stored. `processQueue()` re-routes every job when the
connection returns, Data Saver is turned off or Nano becomes available, and runs the ones that can now
run. A failed job is replaced by a visible error with "Try again". With Data Saver on, a queued
cloud task offers "Run in the cloud now" as an explicit, one-off override.

**App shell.** `vite-plugin-pwa` precaches the built assets, so the app reloads with no network.
Firebase and Gemini requests are never cached.

**Sync (planned).** Firestore sync behind Firebase Auth (anonymous first, then Google) will mirror
`materials` and `flashcards` when online. IndexedDB stays the source of truth on the device.
See [ROADMAP.md](ROADMAP.md).

## Data-savings estimate

For each call that ran on-device, `estimateCloudBytes()` computes the UTF-8 size of the equivalent
`generateContent` request (prompt and response schema) and response body, plus 2 KB of fixed overhead
(headers, App Check token, usage metadata). For a photo read on-device, the base64 image the cloud
call would have uploaded is added. TLS handshakes are ignored, so the estimate is conservative, and
the UI labels it as an estimate.
