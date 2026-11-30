import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Flashcard, QueuedJob, StudyMaterial, StudyPlan, UsageStats } from './types';

/**
 * Local-first storage. Everything a student creates lives in IndexedDB on their device and is
 * fully usable offline; cloud sync is a later, optional layer (see docs/ROADMAP.md).
 */
interface KalanDB extends DBSchema {
  materials: { key: string; value: StudyMaterial; indexes: { 'by-updated': number } };
  flashcards: {
    key: string;
    value: Flashcard;
    indexes: { 'by-material': string; 'by-due': number };
  };
  jobs: { key: string; value: QueuedJob; indexes: { 'by-material': string } };
  stats: { key: 'usage'; value: UsageStats };
  /** The current study plan (one per device), under the key `current`. */
  plans: { key: string; value: StudyPlan };
}

export type KalanDatabase = IDBPDatabase<KalanDB>;

const DB_NAME = 'kalan';
const DB_VERSION = 2;

let dbPromise: Promise<KalanDatabase> | null = null;

export function getDb(): Promise<KalanDatabase> {
  dbPromise ??= openDB<KalanDB>(DB_NAME, DB_VERSION, {
    // Each step runs once per device, so existing students keep their notes and cards.
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const materials = db.createObjectStore('materials', { keyPath: 'id' });
        materials.createIndex('by-updated', 'updatedAt');
        const flashcards = db.createObjectStore('flashcards', { keyPath: 'id' });
        flashcards.createIndex('by-material', 'materialId');
        flashcards.createIndex('by-due', 'dueAt');
        const jobs = db.createObjectStore('jobs', { keyPath: 'id' });
        jobs.createIndex('by-material', 'materialId');
        db.createObjectStore('stats');
      }
      if (oldVersion < 2) db.createObjectStore('plans', { keyPath: 'id' });
    },
  });
  return dbPromise;
}

/** Test helper: drops the cached connection so each test can start from a fresh database. */
export function resetDbConnection(): void {
  dbPromise = null;
}

type Listener = () => void;
const listeners = new Set<Listener>();

/** Notifies live queries (see `useLiveQuery`) that stored data changed. */
export function notifyChange(): void {
  listeners.forEach((listener) => listener());
}

export function onChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function newId(): string {
  return crypto.randomUUID();
}
