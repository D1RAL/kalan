import type { FlashcardOutput } from '../ai/schemas';
import { getDb, newId, notifyChange } from './db';
import type {
  Flashcard,
  MaterialTask,
  QueuedJob,
  StudyMaterial,
  StudyPlan,
  UsageStats,
} from './types';

// ---- Study materials ---------------------------------------------------------------------

export async function listMaterials(): Promise<StudyMaterial[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex('materials', 'by-updated');
  return all.reverse();
}

export async function getMaterial(id: string): Promise<StudyMaterial | undefined> {
  return (await getDb()).get('materials', id);
}

export async function createMaterial(title: string, text: string): Promise<StudyMaterial> {
  const now = Date.now();
  const material: StudyMaterial = { id: newId(), title, text, createdAt: now, updatedAt: now };
  await (await getDb()).put('materials', material);
  notifyChange();
  return material;
}

/** Applies a change to a stored material atomically. */
export async function updateMaterial(
  id: string,
  change: (material: StudyMaterial) => StudyMaterial,
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('materials', 'readwrite');
  const current = await tx.store.get(id);
  if (current) await tx.store.put({ ...change(current), updatedAt: Date.now() });
  await tx.done;
  notifyChange();
}

/** Deletes a material with its flashcards and queued jobs. */
export async function deleteMaterial(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['materials', 'flashcards', 'jobs'], 'readwrite');
  await tx.objectStore('materials').delete(id);
  for (const store of ['flashcards', 'jobs'] as const) {
    const keys = await tx.objectStore(store).index('by-material').getAllKeys(id);
    await Promise.all(keys.map((key) => tx.objectStore(store).delete(key)));
  }
  await tx.done;
  notifyChange();
}

// ---- Flashcards --------------------------------------------------------------------------

export async function listFlashcards(materialId: string): Promise<Flashcard[]> {
  const cards = await (await getDb()).getAllFromIndex('flashcards', 'by-material', materialId);
  return cards.sort((a, b) => a.createdAt - b.createdAt);
}

/** All cards due for review, optionally for one material, most overdue first. */
export async function listDueFlashcards(now: number, materialId?: string): Promise<Flashcard[]> {
  const db = await getDb();
  const due = await db.getAllFromIndex('flashcards', 'by-due', IDBKeyRange.upperBound(now));
  return materialId ? due.filter((card) => card.materialId === materialId) : due;
}

/** Deck size and due-card count per material, for the library list. */
export async function flashcardCounts(
  now: number,
): Promise<Record<string, { total: number; due: number }>> {
  const counts: Record<string, { total: number; due: number }> = {};
  for (const card of await (await getDb()).getAll('flashcards')) {
    const entry = (counts[card.materialId] ??= { total: 0, due: 0 });
    entry.total += 1;
    if (card.dueAt <= now) entry.due += 1;
  }
  return counts;
}

/** Replaces a material's deck (regeneration resets review progress for that material). */
export async function replaceFlashcards(
  materialId: string,
  cards: readonly FlashcardOutput[],
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('flashcards', 'readwrite');
  const oldKeys = await tx.store.index('by-material').getAllKeys(materialId);
  await Promise.all(oldKeys.map((key) => tx.store.delete(key)));
  const now = Date.now();
  await Promise.all(
    cards.map((card, i) =>
      tx.store.put({
        ...card,
        id: newId(),
        materialId,
        createdAt: now + i,
        box: 1,
        dueAt: now,
        reviews: 0,
      }),
    ),
  );
  await tx.done;
  notifyChange();
}

export async function saveFlashcard(card: Flashcard): Promise<void> {
  await (await getDb()).put('flashcards', card);
  notifyChange();
}

// ---- Queue -------------------------------------------------------------------------------

/** Queues a task; a material never has two queued jobs for the same task. */
export async function enqueueJob(job: Omit<QueuedJob, 'id' | 'createdAt'>): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('jobs', 'readwrite');
  const existing = await tx.store.index('by-material').getAll(job.materialId);
  for (const old of existing.filter((j) => j.task === job.task)) await tx.store.delete(old.id);
  await tx.store.put({ ...job, id: newId(), createdAt: Date.now() });
  await tx.done;
  notifyChange();
}

export async function listJobs(materialId?: string): Promise<QueuedJob[]> {
  const db = await getDb();
  const jobs = materialId
    ? await db.getAllFromIndex('jobs', 'by-material', materialId)
    : await db.getAll('jobs');
  return jobs.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeJob(materialId: string, task: MaterialTask): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('jobs', 'readwrite');
  const jobs = await tx.store.index('by-material').getAll(materialId);
  await Promise.all(jobs.filter((j) => j.task === task).map((j) => tx.store.delete(j.id)));
  await tx.done;
  notifyChange();
}

// ---- Study plan --------------------------------------------------------------------------

export async function getPlan(): Promise<StudyPlan | undefined> {
  return (await getDb()).get('plans', 'current');
}

export async function savePlan(plan: StudyPlan): Promise<void> {
  await (await getDb()).put('plans', plan);
  notifyChange();
}

export async function deletePlan(): Promise<void> {
  await (await getDb()).delete('plans', 'current');
  notifyChange();
}

// ---- Usage stats -------------------------------------------------------------------------

export const EMPTY_STATS: UsageStats = { onDeviceRequests: 0, cloudRequests: 0, bytesSaved: 0 };

export async function getStats(): Promise<UsageStats> {
  return (await (await getDb()).get('stats', 'usage')) ?? EMPTY_STATS;
}

export async function addStats(delta: UsageStats): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('stats', 'readwrite');
  const current = (await tx.store.get('usage')) ?? EMPTY_STATS;
  await tx.store.put(
    {
      onDeviceRequests: current.onDeviceRequests + delta.onDeviceRequests,
      cloudRequests: current.cloudRequests + delta.cloudRequests,
      bytesSaved: current.bytesSaved + delta.bytesSaved,
    },
    'usage',
  );
  await tx.done;
  notifyChange();
}
