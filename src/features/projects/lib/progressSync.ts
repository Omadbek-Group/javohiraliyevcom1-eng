import { estimatesRepo, notificationsRepo, type AppNotification, type Estimate, type Stage } from '../../../core/db';
import { addToEstimate } from '../../estimate/api';
import { dueState, type DueState } from './stages';

export interface DueNotice {
  stage: Stage;
  state: Exclude<DueState, null>;
  title: string;
  body: string;
}

const linkMatches = (n: AppNotification, stageId: string, endDate: string, state: string): boolean =>
  n.link?.route === 'progress' && n.link.params?.stageId === stageId && n.link.params?.due === endDate && n.link.params?.state === state;

/**
 * Writes one in-app notification per (stage, due date, state) for unfinished stages that are overdue or due
 * within 3 days. Re-running is a no-op; changing the date produces a new notice. Returns how many were added.
 */
export async function syncDueNotifications(
  projectId: string,
  stages: readonly Stage[],
  today: string,
  text: (stage: Stage, state: Exclude<DueState, null>) => { title: string; body: string },
): Promise<number> {
  const due = stages.flatMap((stage) => {
    const state = dueState(stage, today);
    return state && stage.endDate ? [{ stage, state, endDate: stage.endDate }] : [];
  });
  if (due.length === 0) return 0;
  const existing = await notificationsRepo.findAll({ filter: (n) => n.link?.route === 'progress' });
  const fresh = due.filter(({ stage, state, endDate }) => !existing.some((n) => linkMatches(n, stage.id, endDate, state)));
  await Promise.all(
    fresh.map(({ stage, state, endDate }) => {
      const { title, body } = text(stage, state);
      return notificationsRepo.create({
        kind: state === 'overdue' ? 'warning' : 'project',
        title,
        body,
        read: false,
        link: { route: 'progress', params: { projectId, stageId: stage.id, due: endDate, state } },
      });
    }),
  );
  return fresh.length;
}

export type CostSyncResult = 'added' | 'updated';

/** Estimate item linked to a stage (source.refId = stage id) in any estimate of the project. */
export function findStageItem(estimates: readonly Estimate[], stageId: string): { estimate: Estimate; itemId: string } | null {
  for (const estimate of estimates) {
    const item = estimate.items.find((i) => i.source?.kind === 'manual' && i.source.refId === stageId);
    if (item) return { estimate, itemId: item.id };
  }
  return null;
}

/**
 * Records the stage cost in the project's estimate as money already spent. One line per stage:
 * the first call appends it, later calls update the same line instead of duplicating it.
 */
export async function syncStageCost(projectId: string, stage: Stage, name: string): Promise<CostSyncResult> {
  const cost = stage.cost;
  if (cost === null || !Number.isFinite(cost) || cost < 0) throw new Error('stage cost is not set');
  const estimates = await estimatesRepo.findAll({ where: { index: 'projectId', value: projectId } });
  const found = findStageItem(estimates, stage.id);
  if (found) {
    await estimatesRepo.update(found.estimate.id, (cur) => ({
      items: cur.items.map((i) => (i.id === found.itemId ? { ...i, name, quantity: 1, unitPrice: cost, spent: cost } : i)),
    }));
    return 'updated';
  }
  await addToEstimate(projectId, [
    { category: 'other', name, quantity: 1, unit: 'pcs', unitPrice: cost, spent: cost, source: { kind: 'manual', refId: stage.id } },
  ]);
  return 'added';
}
