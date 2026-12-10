// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDB, estimatesRepo, notificationsRepo, projectsRepo, stagesRepo, type Project, type Stage } from '../../../core/db';
import { applyProjectList, countByFilter } from '../lib/listFilters';
import { syncDueNotifications, syncStageCost } from '../lib/progressSync';
import { createProject, deleteProject, duplicateProject, emptyHouse, setArchived, updateProjectDetails } from '../lib/projectActions';
import { addDays, computeProgress, dueState, ensureStages, saveStage } from '../lib/stages';
import { validateDetails } from '../lib/wizard';

async function wipe(): Promise<void> {
  await closeDB();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('usta360');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
  });
}

const details = { name: 'Oilaviy uy', totalArea: 120, floorsCount: 2, address: undefined };
const make = (name = 'Oilaviy uy'): Promise<Project> => createProject('house', { ...details, name }, emptyHouse(name, 2));
const stagesOf = async (projectId: string): Promise<Stage[]> =>
  (await stagesRepo.findAll({ where: { index: 'projectId', value: projectId } })).sort((a, b) => a.order - b.order);

describe('wizard validation', () => {
  it('accepts valid details and trims', () => {
    const r = validateDetails('house', { name: '  Uy ', area: '120,5', floors: '2', address: '' });
    expect(r).toEqual({ ok: true, value: { name: 'Uy', totalArea: 120.5, floorsCount: 2, address: undefined } });
  });

  it('reports each bad field', () => {
    const r = validateDetails('yard', { name: '', area: '0', floors: '2', address: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['area', 'floors', 'name']);
  });
});

describe('project actions', () => {
  beforeEach(wipe);

  it('creates the project with 10 default stages and the requested floors', async () => {
    const p = await make();
    expect(p.house?.floors).toHaveLength(2);
    expect(await stagesOf(p.id)).toHaveLength(10);
  });

  it('duplicates the model with a new id and fresh stages', async () => {
    const p = await make();
    const copy = await duplicateProject(p, 'Nusxa');
    expect(copy.id).not.toBe(p.id);
    expect(copy.house?.id).not.toBe(p.house?.id);
    expect(copy.name).toBe('Nusxa');
    expect(await stagesOf(copy.id)).toHaveLength(10);
  });

  it('archives and lists archived separately', async () => {
    const a = await make('Alfa');
    await make('Beta');
    await setArchived(a.id, true);
    const all = await projectsRepo.findAll();
    const opts = { query: '', sort: 'name' as const, lang: 'uz' };
    expect(applyProjectList(all, { ...opts, filter: 'all' }).map((p) => p.name)).toEqual(['Beta']);
    expect(applyProjectList(all, { ...opts, filter: 'archived' }).map((p) => p.name)).toEqual(['Alfa']);
    expect(countByFilter(all)).toMatchObject({ all: 1, house: 1, archived: 1 });
  });

  it('search ignores the Uzbek apostrophe', async () => {
    await make('Gʻishtli uy');
    const all = await projectsRepo.findAll();
    expect(applyProjectList(all, { filter: 'all', query: "g'isht", sort: 'updated', lang: 'uz' })).toHaveLength(1);
  });

  it('edits details and budget, keeping the model name in sync', async () => {
    const p = await make();
    const next = await updateProjectDetails(p.id, { name: 'Yangi nom', totalArea: 150, floorsCount: 1, address: 'Toshkent' }, 500_000_000);
    expect(next).toMatchObject({ name: 'Yangi nom', totalArea: 150, floorsCount: 1, address: 'Toshkent', budget: 500_000_000 });
    expect(next.house?.name).toBe('Yangi nom');
  });

  it('delete removes linked records and the notifications that point at the project', async () => {
    const p = await make();
    const other = await make('Boshqa');
    await notificationsRepo.create({ kind: 'project', title: 'x', body: '', read: false, link: { route: 'progress', params: { projectId: p.id } } });
    await notificationsRepo.create({ kind: 'project', title: 'y', body: '', read: false, link: { route: 'progress', params: { projectId: other.id } } });
    await deleteProject(p.id);
    expect(await projectsRepo.findById(p.id)).toBeFalsy();
    expect(await stagesOf(p.id)).toHaveLength(0);
    expect((await notificationsRepo.findAll()).map((n) => n.title)).toEqual(['y']);
  });
});

describe('stages', () => {
  beforeEach(wipe);

  it('ensureStages fills missing defaults once', async () => {
    const p = await make();
    const [a, b] = await Promise.all([ensureStages(p.id), ensureStages(p.id)]);
    expect(a).toHaveLength(10);
    expect(b).toHaveLength(10);
    expect(await stagesOf(p.id)).toHaveLength(10);
  });

  it('progress: done stages count fully, tasks count proportionally', async () => {
    const p = await make();
    const [first, second] = await stagesOf(p.id);
    await saveStage(first!.id, { status: 'done' });
    await saveStage(second!.id, { tasks: [{ id: 't1', text: 'Qazish', done: true }, { id: 't2', text: 'Tekislash', done: false }] });
    const prog = computeProgress(await stagesOf(p.id));
    expect(prog.fraction).toBeCloseTo(0.15);
    expect(prog).toMatchObject({ doneStages: 1, doneTasks: 1, totalTasks: 2 });
  });

  it('saveStage rejects end before start and negative cost', async () => {
    const p = await make();
    const [s] = await stagesOf(p.id);
    await expect(saveStage(s!.id, { startDate: '2026-05-10', endDate: '2026-05-01' })).rejects.toThrow('datesOrder');
    await expect(saveStage(s!.id, { cost: -1 })).rejects.toThrow('invalidCost');
    const ok = await saveStage(s!.id, { startDate: '2026-05-01', endDate: '2026-05-10', cost: 2_000_000 });
    expect(ok).toMatchObject({ startDate: '2026-05-01', endDate: '2026-05-10', cost: 2_000_000 });
  });

  it('saveStage checks the new dates against the stored ones', async () => {
    const p = await make();
    const [s] = await stagesOf(p.id);
    await saveStage(s!.id, { startDate: '2026-05-10' });
    await expect(saveStage(s!.id, { endDate: '2026-05-01' })).rejects.toThrow('datesOrder');
  });

  it('due state: overdue, due soon, or nothing', () => {
    const today = '2026-12-10';
    expect(dueState({ status: 'in_progress', endDate: '2026-12-09' }, today)).toBe('overdue');
    expect(dueState({ status: 'not_started', endDate: addDays(today, 2) }, today)).toBe('due_soon');
    expect(dueState({ status: 'done', endDate: '2026-12-01' }, today)).toBeNull();
  });

  it('stage cost goes to the estimate once and is updated after', async () => {
    const p = await make();
    const [s] = await stagesOf(p.id);
    const withCost = await saveStage(s!.id, { cost: 1_000_000 });
    expect(await syncStageCost(p.id, withCost, 'Tayyorgarlik')).toBe('added');
    const changed = await saveStage(s!.id, { cost: 1_500_000 });
    expect(await syncStageCost(p.id, changed, 'Tayyorgarlik')).toBe('updated');
    const [est] = await estimatesRepo.findAll({ where: { index: 'projectId', value: p.id } });
    expect(est!.items).toHaveLength(1);
    expect(est!.items[0]).toMatchObject({ unitPrice: 1_500_000, spent: 1_500_000 });
  });

  it('due notifications are written once per stage and date', async () => {
    const p = await make();
    const [s] = await stagesOf(p.id);
    await saveStage(s!.id, { status: 'in_progress', endDate: '2026-12-01' });
    const stages = await stagesOf(p.id);
    const text = () => ({ title: 'Muddat oʻtdi', body: '' });
    expect(await syncDueNotifications(p.id, stages, '2026-12-10', text)).toBe(1);
    expect(await syncDueNotifications(p.id, stages, '2026-12-10', text)).toBe(0);
  });
});
