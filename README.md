# Kalan — offline-first AI study companion

**Kalan turns course notes, PDFs and photos of a notebook into summaries, flashcards and quizzes with
AI that runs on the student's own device**, and explains any passage simply.
It works offline, keeps notes private and saves mobile data. A **Smart Router** built on
**Firebase AI Logic hybrid inference** decides, task by task, whether to run on-device (Gemini Nano in
Chrome), in the cloud (Gemini), or later.

_Kalan_ means _to study_ in Dioula and Bambara, languages spoken across Côte d'Ivoire, Mali and Burkina Faso.

**Live app: https://kalan-f5bb0.web.app** · 🎬 **Demo video (2 min 51):** https://youtu.be/XyUwzIL8hZc

Screenshots from the demo, recorded on a laptop with Gemini Nano (Chrome 158):

| Summary generated on the device                                        | Quiz with explained answers                      |
| ---------------------------------------------------------------------- | ------------------------------------------------ |
| ![Summary with the On-device badge](docs/images/summary-on-device.png) | ![Quiz feedback](docs/images/quiz.png)           |
| **Offline: "Explain simply" on a selected passage**                    | **A photo of handwritten notes, read on-device** |
| ![Explain simply, offline](docs/images/explain-offline.png)            | ![Photo import](docs/images/photo-on-device.png) |
| **Study plan, planned in the cloud from on-device summaries**          | **Router log: planned vs. actual**               |
| ![Study plan](docs/images/study-plan.png)                              | ![Router log](docs/images/router-log.png)        |

## For judges: test it in 3 minutes

Open **https://kalan-f5bb0.web.app** in **Chrome desktop**. No account, no setup.

- **Without Gemini Nano** (most machines): every task runs in the cloud, and each result says
  ☁️ Cloud and _why_ ("On-device AI is not installed…"). Everything below still works.
- **With Gemini Nano** (Chrome 139+, see [step 5](#5-enable-gemini-nano-in-chrome)): results say
  ⚡ On-device, and you can turn the network off (DevTools › Network › Offline) and keep working.

1. **New notes › Try a sample**: the box _Where this will run_ shows the router's decision before anything runs.
2. **Create summary & flashcards**: each result carries a ⚡/☁️ badge, the real duration and the reason.
3. **Create a quiz**, then **Start quiz**: one right answer per question, explained after you choose.
4. **Original notes**: select a sentence, then **Explain simply**.
5. **New notes › Photo of notes**: any photo of handwritten notes becomes editable text.
6. **Study plan › Create my plan**: the one task sent to the cloud **by choice**; only the summaries
   made on the device are sent (the page shows how many characters).
7. **Router log** (top right): every decision, planned vs. actual, with its `InferenceMode`.
8. Switch on **Data Saver**: nothing goes to the cloud without your OK; cloud work waits.

The routing logic is in [`router.ts`](src/lib/ai/router.ts) (pure, unit-tested), the task engine in
[`engine.ts`](src/lib/ai/engine.ts), and every Firebase AI Logic call in
[`hybridClient.ts`](src/lib/ai/hybridClient.ts).

---

## The problem

Students in West Africa revise on connections that are slow, unstable and paid by the megabyte.
Mainstream AI assistants are cloud-only: they stop working when the network drops, every request
eats into a prepaid data bundle, and the student's notes, which are personal data, leave the device.

## The solution

Kalan runs as much AI as possible **on the device**, with Gemini Nano through Chrome's built-in Prompt API,
and uses the cloud only when it is **genuinely useful and possible**. Notes, summaries and flashcards
are stored locally and remain fully usable offline.

### The Smart Router

For every task, a pure, unit-tested function ([`decideRoute`](src/lib/ai/router.ts#L80)) chooses
**where** the task runs and **which Firebase AI Logic `InferenceMode`** to use, based on:

1. **On-device model availability**: `available`, `downloadable`, `downloading`, `unavailable`, or no Prompt API.
2. **Connectivity**: online or offline.
3. **Input size** compared with Gemini Nano's context window. Short notes run locally; long documents go to the cloud.
4. **Task complexity**: a per-task policy table. Summaries, flashcards, quizzes, explanations and photo reading prefer local; multi-chapter study plans need the cloud.
5. **Data Saver**: a user switch that keeps AI on the device, forbids silent cloud fallback and defers cloud-only work.

| Situation                                      | Runs                                                  | `InferenceMode`    |
| ---------------------------------------------- | ----------------------------------------------------- | ------------------ |
| Short notes, Nano ready, online                | ⚡ on-device (cloud allowed as backup)                | `PREFER_ON_DEVICE` |
| Short notes, Nano ready, offline or Data Saver | ⚡ on-device only                                     | `ONLY_ON_DEVICE`   |
| Long notes, online                             | ☁️ cloud, one high-quality pass                       | `ONLY_IN_CLOUD`    |
| Long notes, offline or Data Saver              | ⚡ on-device, chunked + merged                        | `ONLY_ON_DEVICE`   |
| Nano not installed or downloading, online      | ☁️ cloud now, ⚡ local as soon as ready               | `PREFER_ON_DEVICE` |
| Study plan across courses, online              | ☁️ cloud by choice: only on-device summaries are sent | `PREFER_IN_CLOUD`  |
| Photo, Nano reads text but not images, online  | ☁️ cloud (image input is probed separately)           | `ONLY_IN_CLOUD`    |
| Nothing can run (e.g. offline without Nano)    | 🕒 queued, runs when conditions change                | —                  |

Every result shows **where it was actually generated** (⚡ On-device / ☁️ Cloud / Hybrid, read from the
SDK's `response.inferenceSource`) and **why**. A counter shows how many requests stayed on the device
and an estimate of the mobile data this saved. The **Router log** panel lists each decision with the
planned vs. actual inference, SDK fallbacks and cloud recoveries.

Full decision table and design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

- **Paste notes, get a summary and flashcards.** One-click English and French samples are included.
- **Import a PDF, read on the device.** pdf.js extracts the text locally: the course file never leaves the computer. pdf.js is downloaded only on first use (no cost for students who never import a PDF), then cached for offline use.
- **Photo of handwritten notes.** Snap notebook pages (up to 6): Gemini Nano reads them **on the device** when Chrome supports image input, so the photo, the heaviest upload of all, never leaves the computer. Otherwise Gemini reads it in the cloud. Photos are scaled down to 1600 px JPEG first. The text stays editable before anything is generated.
- **Multiple-choice quiz with explanations**, generated on-device first and then played fully offline: shuffled choices, instant feedback with the reason, keyboard shortcuts (1-4, Enter) and a best score per set of notes. The model writes the right answer and the wrong ones separately, so a quiz can never point at the wrong choice.
- **"Explain simply"**: select any passage of your notes and get a plain-language explanation with an everyday example, on-device when possible (it works offline), in the language of the notes.
- **Study plan across courses**, day by day up to the exam date, planned by Gemini in the cloud. The device compresses, the cloud plans: only the summaries Gemini Nano made and progress signals (quiz scores, flashcards due) are sent, never the notes. Offline or with Data Saver on, the request waits in the queue and runs when allowed.
- **Live routing preview** while typing: see where the work will run before you start it.
- **On-device first** with Gemini Nano. A one-click install shows download progress (`initializeDeviceModel`).
- **Data Saver**, plus an **offline queue** persisted in IndexedDB. Queued tasks are re-routed automatically when the connection returns, Data Saver is switched off or Nano becomes ready.
- **Long notes work offline.** They are split on paragraph and sentence boundaries, summarized chunk by chunk on-device, then merged (map-reduce).
- **Reliable structured output.** JSON schemas on both backends, zod validation, one correction retry, and automatic recovery in the cloud when an on-device attempt fails and the cloud is allowed.
- **Flashcard review with Leitner boxes**, 100% offline, with keyboard shortcuts.
- **Installable PWA.** The app shell is cached, so Kalan reloads with no connection. It uses system fonts only, with no web-font download.
- **French and English notes** are handled by the on-device model. The UI is in English and the i18n catalog is ready for French.
- **Remote Config** tunes the router thresholds and the cloud model without a redeploy. Bad values are clamped.
- Light and dark themes, responsive layout, accessible controls.

## How Firebase AI Logic is used

Firebase AI Logic (`firebase/ai`, Firebase JS SDK **13.4**) is imported and **called at runtime** in these places:

| What                                                                                                       | Where                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `getAI(app, { backend: new GoogleAIBackend() })`, created only after App Check is initialized              | [`src/lib/ai/hybridClient.ts#L44`](src/lib/ai/hybridClient.ts#L44)                               |
| `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })`, one cached instance per mode × schema   | [`src/lib/ai/hybridClient.ts#L65`](src/lib/ai/hybridClient.ts#L65)                               |
| `model.generateContent(prompt)` (text, or a photo as `inlineData` + prompt) and `response.inferenceSource` | [`src/lib/ai/hybridClient.ts#L106-L113`](src/lib/ai/hybridClient.ts#L106-L113)                   |
| On-device **image input**: a session created with `expectedInputs: [text, image]`, probed separately       | [`src/lib/ai/capabilities.ts`](src/lib/ai/capabilities.ts)                                       |
| `model.initializeDeviceModel(onProgress)` (on-device model download)                                       | [`src/lib/ai/hybridClient.ts#L133`](src/lib/ai/hybridClient.ts#L133)                             |
| Structured output: `Schema.object` → `responseSchema` (cloud) and `responseConstraint` (on-device)         | [`src/lib/ai/responseSchemas.ts`](src/lib/ai/responseSchemas.ts)                                 |
| `InferenceMode` chosen per task by the Smart Router                                                        | [`src/lib/ai/router.ts#L80`](src/lib/ai/router.ts#L80)                                           |
| `AIError` / `AIErrorCode` mapped to user-facing errors and recovery                                        | [`src/lib/ai/errors.ts#L57`](src/lib/ai/errors.ts#L57)                                           |
| Runtime call path: UI → `runMaterialTask` / `explainPassage` / `readPhotos` → `runTask` → `generate`       | [`src/features/study-material/generation.ts#L55`](src/features/study-material/generation.ts#L55) |
| **App Check** (reCAPTCHA Enterprise, debug provider in dev builds only)                                    | [`src/lib/firebase/appCheck.ts`](src/lib/firebase/appCheck.ts)                                   |
| **Remote Config** (router thresholds, cloud model)                                                         | [`src/lib/firebase/remoteConfig.ts`](src/lib/firebase/remoteConfig.ts)                           |

**SDK behaviors we verified in the source, and how Kalan handles them** (details in [ARCHITECTURE.md](docs/ARCHITECTURE.md#sdk-behaviors-that-shaped-the-design)):

- Without Chrome's Prompt API the SDK creates no on-device adapter, so **even `ONLY_ON_DEVICE` silently goes to the cloud**. The router therefore never asks for `ONLY_ON_DEVICE` without a local model, and the client refuses it as a second safeguard.
- In `PREFER_ON_DEVICE`, an **error thrown by the on-device model does not fall back** to the cloud. Kalan's engine re-runs the task in the cloud when the cloud is allowed.
- `inferenceSource` values are `on_device` / `in_cloud`. Kalan compares them against the exported `InferenceSource` constant.
- The AI service binds to App Check when `getAI()` is **first called**, so Kalan's boot order is enforced in code.

## Architecture

```mermaid
flowchart LR
  UI["React UI<br/>(notes, results, review)"] --> ORCH["generation.ts<br/>orchestration + queue"]
  ORCH --> ENGINE["engine.ts<br/>runTask: chunking, retry, recovery"]
  ENGINE --> ROUTER["router.ts<br/>Smart Router (pure)"]
  PROBE["capabilities.ts<br/>LanguageModel.availability()"] --> ROUTER
  RC["Remote Config<br/>thresholds, cloud model"] --> ROUTER
  ENGINE --> CLIENT["hybridClient.ts<br/>getGenerativeModel(mode)"]
  CLIENT --> SDK{{"Firebase AI Logic<br/>hybrid SDK"}}
  SDK -- "on_device" --> NANO["Gemini Nano<br/>Chrome Prompt API"]
  SDK -- "in_cloud + App Check" --> GEMINI["Gemini 3.5 Flash-Lite"]
  ORCH <--> IDB[("IndexedDB<br/>notes, cards, queue, stats")]
  UI <--> IDB
```

## Getting started

### Prerequisites

- **Node.js 22+** and npm.
- **Chrome desktop 139+** for on-device inference. Without it, Kalan uses the cloud.
- A **Firebase project**. The Gemini Developer API free tier is enough: no billing account is required.

### 1. Create the Firebase project and web app

1. In the [Firebase console](https://console.firebase.google.com/), create a project. Google Analytics is not needed.
2. Go to **Project settings › General › Your apps** and add a **Web app**. Keep the `firebaseConfig` values.

### 2. Enable Firebase AI Logic

1. Go to **AI Services › AI Logic** and click **Get started**.
2. Choose the **Gemini Developer API** provider.
3. Finish the guided setup. It enables the required APIs and **enforces App Check** for AI Logic.

### 3. Set up App Check (required)

**Production (deployed app):**

1. In the Google Cloud console, open **Security › reCAPTCHA** and create a **Website** key for your
   hosting domains (`<project-id>.web.app`, `<project-id>.firebaseapp.com`). Leave the checkbox challenge off.
   Do **not** add `localhost`.
2. In Firebase, go to **Security › App Check › Apps**, select the web app and register it with
   **reCAPTCHA Enterprise** using that site key.
3. In the **APIs** tab, check that **Firebase AI Logic** is **Enforced**.

**Local development (debug token):**

1. Run the app (step 6). In development builds, Kalan enables the App Check **debug provider**, and the
   browser console prints `Firebase App Check debug token: …`.
2. In Firebase, go to **App Check › Apps** and open the overflow menu (⋮) next to your app.
   Choose **Manage debug tokens** and add the token.
3. Optional: paste the token into `VITE_APPCHECK_DEBUG_TOKEN` in `.env.local` to reuse it in another browser.

> The debug provider exists only in `npm run dev` builds and is stripped from production bundles.
> Never commit a debug token.

### 4. Remote Config (optional)

Kalan ships with safe defaults. To tune the router without redeploying, create these parameters in
**Remote Config** and publish them:

| Key                            | Type   | Default                 | Meaning                                        |
| ------------------------------ | ------ | ----------------------- | ---------------------------------------------- |
| `router_max_local_input_chars` | Number | `8000`                  | Max characters sent to Nano in a single prompt |
| `router_local_chunk_chars`     | Number | `6000`                  | Chunk size for on-device map-reduce            |
| `router_max_local_chunks`      | Number | `6`                     | Max chunks processed on-device                 |
| `cloud_model`                  | String | `gemini-3.5-flash-lite` | Cloud model used by Firebase AI Logic          |

### 5. Enable Gemini Nano in Chrome

1. Update Chrome (`chrome://settings/help`). Version 139 or later is required.
2. Enable the Prompt API flags, then click **Relaunch**:
   - Recent Chrome (e.g. 158): set `chrome://flags/#prompt-api` and
     `chrome://flags/#prompt-api-multimodal-input` to **Enabled**.
   - Older Chrome (139–14x), as in Firebase's guide: set
     `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` to **Enabled**.
3. Hardware needed for the one-time download: about **22 GB** of free disk space, plus a GPU with more than
   4 GB of VRAM or 16 GB of RAM and 4 CPU cores, on Windows 10/11, macOS 13+ or Linux.
4. In Kalan, click **Install** in the status bar. A progress bar shows the download, which can take
   several minutes. You can also run `await LanguageModel.availability()` in DevTools.

### 6. Run locally

```bash
npm install
cp .env.example .env.local   # then fill in your Firebase web app config and App Check site key
npm run dev                  # http://localhost:5173
```

If a Firebase value is missing, Kalan shows a setup screen that lists the missing keys.

### 7. Try it (2-minute demo)

1. Click **New notes**, then **Try a sample** (English or French). The **routing preview** shows where the work will run.
2. Click **Create summary & flashcards**. Each result carries a ⚡/☁️ badge and the router's reason.
3. Click **Create a quiz** and play it; open **Original notes**, select a sentence and click **Explain simply**.
   In **New notes**, **Photo of notes** turns a picture of a notebook page into editable text.
4. Open **Router log** to compare the planned and actual inference for each task.
5. Go offline (DevTools › Network › Offline): short notes still run on-device, and long notes are chunked locally.
   Without Nano, tasks are **queued** and run automatically when you are back online.
6. Switch on **Data Saver**: nothing goes to the cloud silently. Cloud-only work waits for your permission.
7. Click **Review** to study the flashcards, or replay the quiz, with no connection at all.

## Scripts

| Command             | What it does                                                 |
| ------------------- | ------------------------------------------------------------ |
| `npm run dev`       | Dev server with the App Check debug provider                 |
| `npm test`          | Vitest unit tests (router, parsing, engine, storage, review) |
| `npm run lint`      | ESLint (typescript-eslint, React Hooks)                      |
| `npm run typecheck` | TypeScript in strict mode                                    |
| `npm run build`     | Type-check and production build (PWA)                        |
| `npm run deploy`    | Build and deploy to Firebase Hosting                         |

## Deploy to Firebase Hosting

```bash
npx firebase-tools login
npx firebase-tools use --add      # select your project (writes .firebaserc, git-ignored)
npm run deploy
```

Make sure the hosting domains are listed on the reCAPTCHA key (step 3).

## Project structure

```
src/
  app/                 boot sequence, live state, app shell, setup screen
  lib/ai/              Smart Router, hybrid client, engine, prompts, schemas, parsing, chunking, errors
  lib/firebase/        app, App Check, Remote Config initialization
  lib/storage/         IndexedDB repositories and live queries
  features/
    study-material/    notes form, routing preview, orchestration and queue, library, home
    summary/           summary panel
    flashcards/        flashcards panel, Leitner scheduling, offline review session
    status/            connectivity, on-device model, Data Saver, savings counter
    router-log/        Router log panel
  components/          design-system primitives and icons
  i18n/                English message catalog (French planned)
docs/                  ARCHITECTURE.md, DECISIONS.md, ROADMAP.md
```

## Tech stack

React 19 · TypeScript 6 (strict) · Vite 8 · Tailwind CSS 4 · Firebase JS SDK 13 (`firebase/ai`,
`firebase/app-check`, `firebase/remote-config`) · zod 4 · idb (IndexedDB) · vite-plugin-pwa · Vitest.

## Roadmap

Firebase Auth and Firestore sync, a French UI and reading scanned PDFs page by page are planned. See [docs/ROADMAP.md](docs/ROADMAP.md). Technical decisions are logged in
[docs/DECISIONS.md](docs/DECISIONS.md).

## Hackathon checklist (#BuildHybridAI)

- [x] Firebase AI Logic **hybrid inference** SDK imported and called at runtime (see the table above)
- [x] On-device (Gemini Nano, Chrome Prompt API) with cloud fallback (Gemini)
- [x] **Firebase App Check** (reCAPTCHA Enterprise; debug token for local development)
- [x] Firebase Remote Config
- [x] Free, English UI, open source under **Apache-2.0**
- [x] No keys, secrets or personal data in the repository (`.env.local` is git-ignored)

## License

[Apache License 2.0](LICENSE)
