# Roadmap

Deadline: **30 November 2026, 14:00 PST (22:00 GMT, Abidjan)**.

## ✅ Phase 1: Foundations and first end-to-end feature (22 Nov)

- Vite + React + TypeScript strict, Tailwind, ESLint, Prettier, Vitest, PWA
- Firebase: app, App Check (reCAPTCHA Enterprise and debug provider), Remote Config
- Firebase AI Logic hybrid client, Smart Router, engine (chunking, map-reduce, retry, cloud recovery)
- Notes → summary + flashcards, source badges, routing preview, Router log, Data Saver, offline queue
- Offline flashcard review (Leitner), usage and data-savings counter
- README, architecture, decisions

## Phase 2: More study tasks (23–24 Nov)

- [x] **Quiz (MCQ with explanations)**, on-device preferred, played offline with a best score. _(30 Nov)_
- [x] **"Explain simply"** on a passage selected in the notes, on-device preferred (`explain`, not chunkable). _(30 Nov)_
- [x] **PDF import** with text extracted locally by pdf.js. The file never leaves the device. _(29 Nov)_
- [x] **Multi-chapter study plan**, a cloud task (`study-plan`) built from on-device summaries, with queue and Data Saver deferral. _(30 Nov)_

## Phase 3: Accounts and sync (25–26 Nov)

- [ ] Firebase Auth: anonymous sign-in by default, optional Google account upgrade.
- [ ] Firestore sync of materials and flashcards when online, with IndexedDB as the source of truth and security rules per user.
- [ ] App Check limited-use tokens (replay protection) behind a Remote Config flag.

## Phase 4: Reach and impact (27 Nov)

- [ ] French UI (`src/i18n/fr.ts`, typed against the English catalog) and a language switch.
- [ ] **Impact page**: on-device vs. cloud requests, estimated data saved (and its cost in local data-bundle prices), offline study sessions.
- [x] Photo of handwritten notes (JPEG input, read on-device when Chrome supports image input). _(30 Nov)_

## Phase 5: Ship (28–30 Nov)

- [x] Deploy to Firebase Hosting with production App Check (reCAPTCHA Enterprise key for the hosting domains). _(30 Nov)_
- [ ] Verify the full flow on a machine with Gemini Nano: on-device, offline, Data Saver, queue.
- [ ] Demo video, screenshots and GIF in the README, Devpost write-up (English).
- [ ] Final accessibility and performance pass (Lighthouse), bundle splitting for the Firebase SDK.

## Backlog

- Streaming display of on-device summaries (`generateContentStream`), once the JSON can be validated progressively.
- Export flashcards (CSV / Anki).
- Spaced-repetition reminders (notifications) when cards are due.
