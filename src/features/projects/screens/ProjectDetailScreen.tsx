import { useState } from 'react';
import { projectsRepo, stagesRepo, useLiveQuery, type Project } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { common, useT } from '../../../core/i18n';
import { navigate, useParams } from '../../../core/router';
import { Badge, Button, Card, confirmDialog, EmptyState, ListGroup, ListItem, NumberField, PageSkeleton, ProgressBar, Screen, Sheet, TextField, toast } from '../../../core/ui';
import { validateNumber, validationMessage, type ValidationError } from '../../../core/validation';
import { projectsI18n } from '../i18n';
import { countLinked, deleteProject, duplicateProject, setArchived, updateProjectDetails } from '../lib/projectActions';
import { computeProgress } from '../lib/stages';
import { BUDGET_MAX_UZS, validateDetails, type DetailsDraft, type DetailsErrors } from '../lib/wizard';

function EditSheet({ project, open, onClose }: { project: Project; open: boolean; onClose: () => void }) {
  const t = useT(projectsI18n);
  const tc = useT(common);
  const [draft, setDraft] = useState<DetailsDraft>({
    name: project.name,
    area: project.totalArea === null ? '' : String(project.totalArea),
    floors: String(project.floorsCount),
    address: project.address ?? '',
  });
  const [budget, setBudget] = useState(project.budget == null ? '' : String(project.budget));
  const [errors, setErrors] = useState<DetailsErrors & { budget?: ValidationError }>({});
  const set = (key: keyof DetailsDraft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    const details = validateDetails(project.type, draft);
    const money = validateNumber(budget, { required: false, max: BUDGET_MAX_UZS });
    const next: typeof errors = details.ok ? {} : { ...details.errors };
    if (!money.ok) next.budget = money.error;
    setErrors(next);
    if (!details.ok || !money.ok) return;
    try {
      await updateProjectDetails(project.id, details.value, money.value ?? null);
      toast.success(t('saved'));
      onClose();
    } catch {
      toast.error(t('saveFailed'));
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('edit')} footer={<Button block icon="save" onClick={() => void save()}>{tc('action.save')}</Button>}>
      <div className="stack">
        <TextField label={t('name')} value={draft.name} onChange={set('name')} error={validationMessage(errors.name)} required />
        <div className="grid-2">
          <NumberField label={t('area')} unit="m²" value={draft.area} onChange={set('area')} error={validationMessage(errors.area)} required />
          <NumberField label={t('floors')} integer value={draft.floors} onChange={set('floors')} error={validationMessage(errors.floors)} required />
        </div>
        <TextField label={t('address')} value={draft.address} onChange={set('address')} error={validationMessage(errors.address)} />
        <NumberField label={t('budget')} unit="UZS" value={budget} onChange={setBudget} error={validationMessage(errors.budget)} />
      </div>
    </Sheet>
  );
}

export function ProjectDetailScreen() {
  const t = useT(projectsI18n);
  const fmt = useFormat();
  const { id } = useParams<'projectDetail'>();
  const { data: project, loading } = useLiveQuery(() => projectsRepo.findById(id), [projectsRepo], [id]);
  const { data: stages } = useLiveQuery(() => stagesRepo.findAll({ where: { index: 'projectId', value: id } }), [stagesRepo], [id]);
  const [editing, setEditing] = useState(false);

  if (loading && !project) return <Screen title={t('title')}><PageSkeleton /></Screen>;
  if (!project) {
    return (
      <Screen title={t('title')}>
        <EmptyState icon="folder" title={t('notFound')} action={<Button onClick={() => navigate('projects')}>{t('title')}</Button>} />
      </Screen>
    );
  }

  const progress = computeProgress(stages ?? []);

  const duplicate = async () => {
    try {
      const copy = await duplicateProject(project, t('copyName', { name: project.name }));
      toast.success(t('duplicated'));
      navigate('projectDetail', { id: copy.id }, { replace: true });
    } catch {
      toast.error(t('saveFailed'));
    }
  };

  const toggleArchive = async () => {
    await setArchived(project.id, !project.archived);
    toast.success(project.archived ? t('unarchived') : t('archived'));
  };

  const remove = async () => {
    const linked = await countLinked(project.id);
    const ok = await confirmDialog({ title: t('deleteConfirm'), message: t('deleteLinked', { ...linked }), tone: 'danger', confirmLabel: t('delete'), icon: 'trash' });
    if (!ok) return;
    await deleteProject(project.id);
    navigate('projects', undefined, { replace: true });
  };

  return (
    <Screen title={project.name}>
      <div className="stack">
        {project.thumbnail && <img className="project-cover" src={project.thumbnail} alt="" />}
        <Card>
          <div className="stack stack--sm">
            <div className="row row--between">
              <span className="text-subtitle">{t(project.type)}</span>
              {project.archived && <Badge>{t('archivedBadge')}</Badge>}
            </div>
            <p className="text-body">
              {project.totalArea ? `${fmt.number(project.totalArea)} m² · ` : ''}
              {t('floorsShort', { count: project.floorsCount })}
            </p>
            {project.address && <p className="text-muted">{project.address}</p>}
            {project.budget != null && <p className="text-body">{t('budget')}: {fmt.money(project.budget)}</p>}
          </div>
        </Card>
        <Card onPress={() => navigate('progress', { projectId: project.id })}>
          <div className="stack stack--sm">
            <ProgressBar value={progress.fraction} label={t('progress')} />
            <p className="text-muted">
              {t('stagesDone', { done: progress.doneStages, total: progress.totalStages })}
              {progress.spent > 0 ? ` · ${t('stagesCost')}: ${fmt.money(progress.spent)}` : ''}
            </p>
          </div>
        </Card>
        <Button block icon="cube" onClick={() => navigate('studioEditor', { projectId: project.id })}>{t('open3d')}</Button>
        <ListGroup>
          <ListItem icon="edit" title={t('edit')} chevron onPress={() => setEditing(true)} />
          <ListItem icon="copy" title={t('duplicate')} onPress={() => void duplicate()} />
          <ListItem icon="archive" title={project.archived ? t('unarchive') : t('archive')} onPress={() => void toggleArchive()} />
          <ListItem icon="trash" title={t('delete')} danger onPress={() => void remove()} />
        </ListGroup>
      </div>
      {editing && <EditSheet project={project} open={editing} onClose={() => setEditing(false)} />}
    </Screen>
  );
}
