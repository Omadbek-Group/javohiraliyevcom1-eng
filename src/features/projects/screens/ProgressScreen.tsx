import { useEffect, useState } from 'react';
import { projectsRepo, stagesRepo, useLiveQuery, type Stage, type StageStatus } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { Icon } from '../../../core/icons';
import { common, useT } from '../../../core/i18n';
import { useParams } from '../../../core/router';
import { Badge, type BadgeTone, Button, Card, EmptyState, IconButton, NumberField, PageSkeleton, ProgressBar, Screen, Segmented, Sheet, TextField, toast } from '../../../core/ui';
import { parseDecimal } from '../../../core/validation';
import { projectsI18n } from '../i18n';
import { syncDueNotifications, syncStageCost } from '../lib/progressSync';
import { addTask, computeProgress, dueState, ensureStages, isoDay, removeTask, saveStage, sortStages, stageFraction, STAGE_STATUSES, toggleTask, type StagePatch } from '../lib/stages';

const useProjectsT = () => useT(projectsI18n);
type T = ReturnType<typeof useProjectsT>;

const stageName = (t: T, s: Stage): string => (s.key === 'custom' ? s.title ?? '' : t(`stage.${s.key}`));
const statusTone = (s: StageStatus): BadgeTone => (s === 'done' ? 'success' : s === 'in_progress' ? 'primary' : 'neutral');

const ERROR_KEYS = { datesOrder: 'stageForm.datesOrder', invalidDate: 'stageForm.invalidDate', invalidCost: 'stageForm.invalidCost' } as const;

function StageSheet({ stage, projectId, onClose }: { stage: Stage; projectId: string; onClose: () => void }) {
  const t = useT(projectsI18n);
  const tc = useT(common);
  const [status, setStatus] = useState<StageStatus>(stage.status);
  const [start, setStart] = useState(stage.startDate ?? '');
  const [end, setEnd] = useState(stage.endDate ?? '');
  const [tasks, setTasks] = useState(stage.tasks);
  const [newTask, setNewTask] = useState('');
  const [cost, setCost] = useState(stage.cost === null ? '' : String(stage.cost));
  const [note, setNote] = useState(stage.note ?? '');
  const [error, setError] = useState<{ dates?: string; cost?: string }>({});

  const draft = (): StagePatch | null => {
    const parsedCost = cost.trim() === '' ? null : parseDecimal(cost);
    if (cost.trim() !== '' && (parsedCost === null || parsedCost < 0)) {
      setError({ cost: t('stageForm.invalidCost') });
      return null;
    }
    return { status, startDate: start || null, endDate: end || null, tasks, cost: parsedCost, note: note.trim() || undefined };
  };

  const persist = async (): Promise<Stage | null> => {
    const patch = draft();
    if (!patch) return null;
    try {
      const saved = await saveStage(stage.id, patch);
      setError({});
      return saved;
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'invalidCost') setError({ cost: t(ERROR_KEYS.invalidCost) });
      else if (code === 'datesOrder' || code === 'invalidDate') setError({ dates: t(ERROR_KEYS[code]) });
      else toast.error(t('saveFailed'));
      return null;
    }
  };

  const save = async () => {
    if (await persist()) {
      toast.success(t('saved'));
      onClose();
    }
  };

  const toEstimate = async () => {
    const saved = await persist();
    if (!saved || saved.cost === null) {
      if (saved) setError({ cost: t('stageForm.invalidCost') });
      return;
    }
    const result = await syncStageCost(projectId, saved, stageName(t, saved));
    toast.success(result === 'added' ? t('stageForm.costAdded') : t('stageForm.costUpdated'));
  };

  const add = () => {
    if (!newTask.trim()) return;
    setTasks(addTask({ ...stage, tasks }, newTask));
    setNewTask('');
  };

  return (
    <Sheet
      open
      onClose={onClose}
      height="full"
      title={stageName(t, stage)}
      footer={<Button block icon="save" onClick={() => void save()}>{tc('action.save')}</Button>}
    >
      <div className="stack">
        <Segmented block label={t('progress')} value={status} onChange={setStatus} options={STAGE_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))} />

        <div className="grid-2">
          <TextField type="date" label={t('stageForm.start')} value={start} onChange={setStart} />
          <TextField type="date" label={t('stageForm.end')} value={end} onChange={setEnd} error={error.dates} />
        </div>

        <h3 className="text-subtitle">{t('stageForm.tasks')}</h3>
        {tasks.length === 0 && <p className="text-muted">{t('stageForm.noTasks')}</p>}
        {tasks.map((task) => (
          <div key={task.id} className="row row--between task-row">
            <label className="row task-row__label">
              <input type="checkbox" checked={task.done} onChange={() => setTasks(toggleTask({ ...stage, tasks }, task.id))} />
              <span className={task.done ? 'text-muted task-row__done' : undefined}>{task.text}</span>
            </label>
            <IconButton icon="trash" label={tc('action.delete')} onClick={() => setTasks(removeTask({ ...stage, tasks }, task.id))} />
          </div>
        ))}
        <div className="row">
          <TextField className="grow" label={t('stageForm.addTask')} value={newTask} onChange={setNewTask} placeholder={t('stageForm.taskPlaceholder')} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <IconButton icon="plus" label={t('stageForm.addTask')} onClick={add} />
        </div>

        <NumberField label={t('stageForm.cost')} unit="UZS" value={cost} onChange={setCost} error={error.cost} />
        <Button variant="outline" icon="estimate" onClick={() => void toEstimate()}>{t('stageForm.toEstimate')}</Button>

        <TextField label={t('stageForm.note')} value={note} onChange={setNote} multiline rows={3} />
      </div>
    </Sheet>
  );
}

function StageCard({ stage, today, onOpen }: { stage: Stage; today: string; onOpen: () => void }) {
  const t = useT(projectsI18n);
  const fmt = useFormat();
  const due = dueState(stage, today);
  const doneTasks = stage.tasks.filter((x) => x.done).length;
  const meta = [
    stage.tasks.length ? t('stageForm.tasksCount', { done: doneTasks, total: stage.tasks.length }) : null,
    stage.startDate || stage.endDate ? `${stage.startDate ? fmt.date(stage.startDate, 'short') : '…'} – ${stage.endDate ? fmt.date(stage.endDate, 'short') : '…'}` : null,
    stage.cost !== null ? fmt.money(stage.cost) : null,
  ].filter(Boolean);
  return (
    <Card onPress={onOpen}>
      <div className="stack stack--sm">
        <div className="row row--between">
          <strong>{stage.order + 1}. {stageName(t, stage)}</strong>
          <Icon name="chevronRight" size={18} />
        </div>
        <div className="row row--wrap">
          <Badge tone={statusTone(stage.status)}>{t(`status.${stage.status}`)}</Badge>
          {due === 'overdue' && <Badge tone="danger" icon="warning">{t('stageForm.overdue')}</Badge>}
          {due === 'due_soon' && <Badge tone="warning" icon="clock">{t('stageForm.dueSoon')}</Badge>}
        </div>
        {stage.tasks.length > 0 && stage.status !== 'done' && <ProgressBar value={stageFraction(stage)} showPercent={false} />}
        {meta.length > 0 && <p className="text-muted">{meta.join(' · ')}</p>}
      </div>
    </Card>
  );
}

export function ProgressScreen() {
  const t = useT(projectsI18n);
  const fmt = useFormat();
  const { projectId } = useParams<'progress'>();
  const [ready, setReady] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: project } = useLiveQuery(() => projectsRepo.findById(projectId), [projectsRepo], [projectId]);
  const { data } = useLiveQuery(() => stagesRepo.findAll({ where: { index: 'projectId', value: projectId } }), [stagesRepo], [projectId]);
  const today = isoDay();

  // older projects may miss stages
  useEffect(() => {
    let alive = true;
    ensureStages(projectId)
      .catch(() => undefined)
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [projectId]);

  // due-date reminders: idempotent per (stage, end date, state), so re-running after every edit is safe
  const projectName = project?.name;
  useEffect(() => {
    if (!ready || !data || projectName === undefined) return;
    void syncDueNotifications(projectId, data, isoDay(), (stage, state) => ({
      title: t(state === 'overdue' ? 'due.overdue' : 'due.dueSoon', { stage: stageName(t, stage) }),
      body: t('due.body', { project: projectName, date: stage.endDate ?? '' }),
    })).catch(() => undefined);
  }, [ready, data, projectId, projectName, t]);

  if (project === undefined || (!ready && !data)) return <Screen title={t('progress')}><PageSkeleton /></Screen>;
  if (project === null) return <Screen title={t('progress')}><EmptyState icon="folder" title={t('notFound')} /></Screen>;

  const stages = sortStages(data ?? []);
  const progress = computeProgress(stages);
  const open = stages.find((s) => s.id === openId);

  return (
    <Screen title={t('progress')} subtitle={project?.name}>
      <div className="stack">
        <Card>
          <div className="stack stack--sm">
            <ProgressBar value={progress.fraction} label={t('stageProgress')} />
            <p className="text-muted">
              {t('stagesDone', { done: progress.doneStages, total: progress.totalStages })}
              {progress.spent > 0 ? ` · ${t('stagesCost')}: ${fmt.money(progress.spent)}` : ''}
            </p>
          </div>
        </Card>
        {stages.length === 0 && <EmptyState icon="folder" title={t('noStages')} />}
        {stages.map((s) => <StageCard key={s.id} stage={s} today={today} onOpen={() => setOpenId(s.id)} />)}
      </div>
      {open && <StageSheet key={open.id} stage={open} projectId={projectId} onClose={() => setOpenId(null)} />}
    </Screen>
  );
}
