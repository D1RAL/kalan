import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDbConnection } from './db';
import {
  addStats,
  createMaterial,
  deleteMaterial,
  enqueueJob,
  getPlan,
  getStats,
  listDueFlashcards,
  listFlashcards,
  listJobs,
  listMaterials,
  replaceFlashcards,
  savePlan,
} from './repositories';

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  resetDbConnection();
});

describe('storage', () => {
  it('lists materials most recently updated first', async () => {
    const first = await createMaterial('First', 'a');
    await new Promise((r) => setTimeout(r, 2));
    const second = await createMaterial('Second', 'b');
    expect((await listMaterials()).map((m) => m.id)).toEqual([second.id, first.id]);
  });

  it('replaces a deck and makes new cards due immediately', async () => {
    const m = await createMaterial('Bio', 'notes');
    await replaceFlashcards(m.id, [{ front: 'Q1', back: 'A1' }]);
    await replaceFlashcards(m.id, [
      { front: 'Q2', back: 'A2' },
      { front: 'Q3', back: 'A3' },
    ]);
    const cards = await listFlashcards(m.id);
    expect(cards.map((c) => c.front)).toEqual(['Q2', 'Q3']);
    expect(cards.every((c) => c.box === 1)).toBe(true);
    expect(await listDueFlashcards(Date.now(), m.id)).toHaveLength(2);
  });

  it('keeps a single queued job per material and task', async () => {
    const m = await createMaterial('Bio', 'notes');
    await enqueueJob({ materialId: m.id, task: 'summary', reasonCode: 'queue-offline' });
    await enqueueJob({ materialId: m.id, task: 'summary', reasonCode: 'queue-data-saver' });
    await enqueueJob({ materialId: m.id, task: 'flashcards', reasonCode: 'queue-offline' });
    const jobs = await listJobs(m.id);
    expect(jobs).toHaveLength(2);
    expect(jobs.find((j) => j.task === 'summary')?.reasonCode).toBe('queue-data-saver');
  });

  it('deletes a material with its cards and jobs', async () => {
    const keep = await createMaterial('Keep', 'x');
    const drop = await createMaterial('Drop', 'y');
    await replaceFlashcards(drop.id, [{ front: 'Q', back: 'A' }]);
    await replaceFlashcards(keep.id, [{ front: 'K', back: 'A' }]);
    await enqueueJob({ materialId: drop.id, task: 'summary', reasonCode: 'queue-offline' });

    await deleteMaterial(drop.id);

    expect((await listMaterials()).map((m) => m.id)).toEqual([keep.id]);
    expect(await listFlashcards(drop.id)).toEqual([]);
    expect(await listFlashcards(keep.id)).toHaveLength(1);
    expect(await listJobs()).toEqual([]);
  });

  it('accumulates usage stats', async () => {
    await addStats({ onDeviceRequests: 2, cloudRequests: 0, bytesSaved: 5000 });
    await addStats({ onDeviceRequests: 1, cloudRequests: 1, bytesSaved: 2500 });
    expect(await getStats()).toEqual({ onDeviceRequests: 3, cloudRequests: 1, bytesSaved: 7500 });
  });

  it('upgrades a version 1 database without losing notes, and adds the plan store', async () => {
    const v1 = await openDB('kalan', 1, {
      upgrade(db) {
        const materials = db.createObjectStore('materials', { keyPath: 'id' });
        materials.createIndex('by-updated', 'updatedAt');
        const flashcards = db.createObjectStore('flashcards', { keyPath: 'id' });
        flashcards.createIndex('by-material', 'materialId');
        flashcards.createIndex('by-due', 'dueAt');
        db.createObjectStore('jobs', { keyPath: 'id' }).createIndex('by-material', 'materialId');
        db.createObjectStore('stats');
      },
    });
    await v1.put('materials', { id: 'm1', title: 'Old', text: 't', createdAt: 1, updatedAt: 1 });
    v1.close();

    expect((await listMaterials()).map((m) => m.title)).toEqual(['Old']);
    expect(await getPlan()).toBeUndefined();
    const plan = {
      id: 'current' as const,
      status: 'queued' as const,
      request: { materialIds: ['m1'], examDate: '2026-12-07', minutesPerDay: 60 },
      createdAt: 1,
      startsAt: 1,
      days: 7,
      digestChars: 10,
    };
    await savePlan(plan);
    expect(await getPlan()).toEqual(plan);
  });
});
