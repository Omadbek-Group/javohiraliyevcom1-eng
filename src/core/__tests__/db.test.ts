// @vitest-environment node
// (node env: jsdom Blobs are not structured-cloneable by fake-indexeddb; real WebViews store Blobs fine)
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDB, deleteProjectCascade, exportBackup, getDB, mediaRepo, projectsRepo, restoreBackup, stagesRepo, BackupError } from '../db';

async function wipe() {
  await closeDB();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('usta360');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
  });
}

const newProject = () =>
  projectsRepo.create({ name: 'Oilaviy uy', type: 'house', status: 'planning', archived: false, totalArea: 120, floorsCount: 1 });

describe('repositories', () => {
  beforeEach(wipe);

  it('creates, reads, updates immutably and deletes', async () => {
    const p = await newProject();
    expect(p.id).toBeTruthy();
    const found = await projectsRepo.findById(p.id);
    expect(found?.name).toBe('Oilaviy uy');
    const updated = await projectsRepo.update(p.id, { name: 'Yangi nom' });
    expect(updated.name).toBe('Yangi nom');
    expect(updated.createdAt).toBe(p.createdAt);
    expect(p.name).toBe('Oilaviy uy');
    await projectsRepo.delete(p.id);
    expect(await projectsRepo.findById(p.id)).toBeNull();
  });

  it('notifies subscribers on writes', async () => {
    let calls = 0;
    const unsub = projectsRepo.subscribe(() => (calls += 1));
    await newProject();
    unsub();
    await newProject();
    expect(calls).toBe(1);
  });

  it('rejects updates of missing records', async () => {
    await expect(projectsRepo.update('missing', { name: 'x' })).rejects.toThrow(/not found/);
  });

  it('queries by index and cascades project deletion', async () => {
    const p = await newProject();
    const stage = { projectId: p.id, key: 'foundation' as const, order: 1, status: 'not_started' as const, startDate: null, endDate: null, tasks: [], cost: null, photoMediaIds: [] };
    await stagesRepo.create(stage);
    await stagesRepo.create({ ...stage, key: 'walls', order: 2 });
    expect(await stagesRepo.findAll({ where: { index: 'projectId', value: p.id }, sortBy: 'order', order: 'asc' })).toHaveLength(2);
    await deleteProjectCascade(p.id);
    expect(await stagesRepo.count()).toBe(0);
    expect(await projectsRepo.count()).toBe(0);
  });
});

describe('backup', () => {
  beforeEach(wipe);

  it('round-trips records including blobs', async () => {
    const p = await newProject();
    await mediaRepo.create({ projectId: p.id, kind: 'photo', source: 'camera', name: 'a.png', mimeType: 'image/png', size: 3, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }) });
    const { blob, summary } = await exportBackup();
    expect(summary.counts.projects).toBe(1);
    await projectsRepo.delete(p.id);
    const restored = await restoreBackup(blob, { restoreSettings: false });
    expect(restored.counts.media).toBe(1);
    const media = await mediaRepo.findAll();
    expect(media[0]?.blob.size).toBe(3);
    expect(new Uint8Array(await (media[0] as { blob: Blob }).blob.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(await projectsRepo.findById(p.id)).not.toBeNull();
  });

  it('rejects invalid backups without touching data', async () => {
    await newProject();
    await expect(restoreBackup(new Blob(['not json']))).rejects.toBeInstanceOf(BackupError);
    await expect(restoreBackup(new Blob([JSON.stringify({ format: 'other' })]))).rejects.toThrow('wrong_format');
    await expect(
      restoreBackup(new Blob([JSON.stringify({ format: 'usta360-backup', formatVersion: 1, dbVersion: 99, stores: {} })])),
    ).rejects.toThrow('newer_version');
    await expect(
      restoreBackup(new Blob([JSON.stringify({ format: 'usta360-backup', formatVersion: 1, dbVersion: 1, stores: { projects: [{ id: 5 }] } })])),
    ).rejects.toThrow('invalid_record');
    expect(await projectsRepo.count()).toBe(1);
    expect((await getDB()).objectStoreNames.length).toBe(9);
  });
});
