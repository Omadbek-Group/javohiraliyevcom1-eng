import { stagesRepo, type Stage, type StageKey, type StageStatus } from '../../../core/db';
import { uid } from '../../../core/geometry';

/** SPEC 18 — the construction stages every project starts with (names only; dates are set by the user). */
export const DEFAULT_STAGE_KEYS: readonly Exclude<StageKey, 'custom'>[] = [
  'preparation',
  'earthwork',
  'foundation',
  'walls',
  'roof',
  'doors_windows',
  'utilities',
  'interior',
  'exterior',
  'final_check',
];

export const STAGE_STATUSES: readonly StageStatus[] = ['not_started', 'in_progress', 'done'];

export type StageInput = Omit<Stage, 'id' | 'createdAt' | 'updatedAt'>;

export function defaultStages(projectId: string): StageInput[] {
  return DEFAULT_STAGE_KEYS.map((key, order) => ({
    projectId,
    key,
    order,
    status: 'not_started',
    startDate: null,
    endDate: null,
    tasks: [],
    cost: null,
    photoMediaIds: [],
  }));
}

const inFlight = new Map<string, Promise<Stage[]>>();

/** Creates the default stages that are missing for a project (idempotent, safe under double effects). */
export function ensureStages(projectId: string): Promise<Stage[]> {
  const running = inFlight.get(projectId);
  if (running) return running;
  const job = (async () => {
    const existing = await stagesRepo.findAll({ where: { index: 'projectId', value: projectId } });
    const have = new Set(existing.map((s) => s.key));
    const missing = defaultStages(projectId).filter((s) => !have.has(s.key));
    const created = await Promise.all(missing.map((s) => stagesRepo.create(s)));
    return sortStages([...existing, ...created]);
  })().finally(() => inFlight.delete(projectId));
  inFlight.set(projectId, job);
  return job;
}

export const sortStages = (stages: readonly Stage[]): Stage[] => [...stages].sort((a, b) => a.order - b.order);

/**
 * Completion of one stage, 0..1: "done" → 1; otherwise the share of finished tasks;
 * a stage without tasks counts 0 until it is marked done (no guessed partial credit).
 */
export function stageFraction(stage: Pick<Stage, 'status' | 'tasks'>): number {
  if (stage.status === 'done') return 1;
  if (stage.tasks.length === 0) return 0;
  return stage.tasks.filter((t) => t.done).length / stage.tasks.length;
}

export interface OverallProgress {
  /** 0..1, equal weight per stage. */
  fraction: number;
  doneStages: number;
  totalStages: number;
  doneTasks: number;
  totalTasks: number;
  /** Sum of entered stage costs (UZS). */
  spent: number;
}

export function computeProgress(stages: readonly Pick<Stage, 'status' | 'tasks' | 'cost'>[]): OverallProgress {
  const total = stages.length;
  const sum = stages.reduce((acc, s) => acc + stageFraction(s), 0);
  return {
    fraction: total === 0 ? 0 : sum / total,
    doneStages: stages.filter((s) => s.status === 'done').length,
    totalStages: total,
    doneTasks: stages.reduce((acc, s) => acc + s.tasks.filter((t) => t.done).length, 0),
    totalTasks: stages.reduce((acc, s) => acc + s.tasks.length, 0),
    spent: stages.reduce((acc, s) => acc + (s.cost ?? 0), 0),
  };
}

/** Local calendar date as "YYYY-MM-DD". */
export function isoDay(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return isoDay(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days));
}

export type DueState = 'overdue' | 'due_soon' | null;

/** Unfinished stage whose end date has passed (overdue) or is within `soonDays` (due soon). */
export function dueState(stage: Pick<Stage, 'status' | 'endDate'>, today: string, soonDays = 3): DueState {
  if (stage.status === 'done' || !stage.endDate) return null;
  if (stage.endDate < today) return 'overdue';
  if (stage.endDate <= addDays(today, soonDays)) return 'due_soon';
  return null;
}

/** Start must not be after end (both optional). */
export const datesInOrder = (start: string | null, end: string | null): boolean => !start || !end || start <= end;

export type StagePatch = Partial<Pick<Stage, 'status' | 'startDate' | 'endDate' | 'tasks' | 'cost' | 'note'>>;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Saves user edits of one stage. Validates against the stored record so a lone end date
 * cannot land before an existing start date. Throws 'datesOrder' | 'invalidDate' | 'invalidCost'.
 */
export async function saveStage(id: string, patch: StagePatch): Promise<Stage> {
  const current = await stagesRepo.findById(id);
  if (!current) throw new Error('stageNotFound');
  const next = { ...current, ...patch };
  for (const d of [next.startDate, next.endDate]) if (d !== null && !DAY_RE.test(d)) throw new Error('invalidDate');
  if (!datesInOrder(next.startDate, next.endDate)) throw new Error('datesOrder');
  if (next.cost !== null && (!Number.isFinite(next.cost) || next.cost < 0)) throw new Error('invalidCost');
  return stagesRepo.update(id, patch);
}

// --- immutable task helpers -------------------------------------------------------------------------

export const addTask = (stage: Stage, text: string): Stage['tasks'] => [...stage.tasks, { id: uid('task'), text: text.trim(), done: false }];
export const toggleTask = (stage: Stage, id: string): Stage['tasks'] => stage.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
export const removeTask = (stage: Stage, id: string): Stage['tasks'] => stage.tasks.filter((t) => t.id !== id);
