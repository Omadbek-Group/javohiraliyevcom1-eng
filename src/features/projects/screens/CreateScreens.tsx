import { useEffect, useState } from 'react';
import { Icon } from '../../../core/icons';
import { useT } from '../../../core/i18n';
import { navigate, useParams } from '../../../core/router';
import { Button, Card, EmptyState, ListGroup, ListItem, Notice, NumberField, Screen, SectionHeader, TextField, toast } from '../../../core/ui';
import { validationMessage } from '../../../core/validation';
import { projectsI18n } from '../i18n';
import { createProject, emptyHouse } from '../lib/projectActions';
import { houseFromTemplate, refreshThumbnail, templatesFor, type TemplateOption } from '../lib/studioBridge';
import { isProjectType, PROJECT_TYPE_ICON, PROJECT_TYPES, validateDetails, type DetailsDraft, type DetailsErrors } from '../lib/wizard';

export function NewProjectScreen() {
  const t = useT(projectsI18n);
  return (
    <Screen title={t('type')}>
      <ListGroup>
        {PROJECT_TYPES.map((type) => (
          <ListItem key={type} icon={PROJECT_TYPE_ICON[type]} title={t(type)} chevron onPress={() => navigate('projectNewDetails', { type })} />
        ))}
      </ListGroup>
    </Screen>
  );
}

const BLANK = 'blank';

function TemplatePicker({ options, value, onChange }: { options: TemplateOption[] | null; value: string; onChange: (id: string) => void }) {
  const t = useT(projectsI18n);
  const check = (id: string) => (value === id ? <Icon name="checkCircle" size={20} className="text-primary" /> : undefined);
  return (
    <>
      <SectionHeader title={t('template.title')} />
      <ListGroup>
        <ListItem icon="plan" title={t('template.blank')} subtitle={t('template.blankDesc')} trailing={check(BLANK)} onPress={() => onChange(BLANK)} />
        {options === null && <ListItem icon="templates" title={t('template.loading')} />}
        {options?.map((o) => (
          <ListItem
            key={o.id}
            icon="templates"
            title={o.name}
            subtitle={t('template.rooms', { rooms: o.rooms, area: o.areaM2 })}
            trailing={check(o.id)}
            onPress={() => onChange(o.id)}
          />
        ))}
      </ListGroup>
    </>
  );
}

export function NewDetailsScreen() {
  const t = useT(projectsI18n);
  const { type } = useParams<'projectNewDetails'>();
  const [draft, setDraft] = useState<DetailsDraft>({ name: '', area: '', floors: '1', address: '' });
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [templates, setTemplates] = useState<TemplateOption[] | null>(null);
  const [template, setTemplate] = useState(BLANK);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isProjectType(type)) return;
    let alive = true;
    templatesFor(type)
      .then((list) => alive && setTemplates(list))
      .catch(() => alive && setTemplates([]));
    return () => {
      alive = false;
    };
  }, [type]);

  if (!isProjectType(type)) {
    return (
      <Screen title={t('details')}>
        <EmptyState icon="warning" title={t('notFound')} />
      </Screen>
    );
  }

  const set = (key: keyof DetailsDraft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const pickTemplate = (id: string) => {
    setTemplate(id);
    const tpl = templates?.find((o) => o.id === id);
    // a template brings its own size — prefill only what the user has not typed yet
    if (tpl) setDraft((d) => ({ ...d, area: d.area || String(tpl.areaM2), floors: String(tpl.floors), name: d.name || tpl.name }));
  };

  const create = async () => {
    const result = validateDetails(type, draft);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const house = template === BLANK ? emptyHouse(result.value.name, result.value.floorsCount) : await houseFromTemplate(template);
      const project = await createProject(type, result.value, house);
      void refreshThumbnail(project);
      navigate('projectNewSuccess', { id: project.id }, { replace: true });
    } catch {
      toast.error(t('saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={t('details')}
      footer={<Button block icon="check" loading={busy} onClick={() => void create()}>{t('create')}</Button>}
    >
      <div className="stack">
        <TextField label={t('name')} value={draft.name} onChange={set('name')} error={validationMessage(errors.name)} required />
        <div className="grid-2">
          <NumberField label={t('area')} unit="m²" value={draft.area} onChange={set('area')} error={validationMessage(errors.area)} required />
          <NumberField label={t('floors')} integer value={draft.floors} onChange={set('floors')} error={validationMessage(errors.floors)} required />
        </div>
        <TextField label={t('address')} value={draft.address} onChange={set('address')} error={validationMessage(errors.address)} />
        {type !== 'yard' && <TemplatePicker options={templates} value={template} onChange={pickTemplate} />}
      </div>
    </Screen>
  );
}

export function CreatedScreen() {
  const t = useT(projectsI18n);
  const { id } = useParams<'projectNewSuccess'>();
  return (
    <Screen title={t('success')} back={false}>
      <div className="stack">
        <Notice tone="success" title={t('saved')}>{t('success')}</Notice>
        <Card>
          <div className="stack">
            <Button block icon="cube" onClick={() => navigate('studioEditor', { projectId: id }, { replace: true })}>{t('open3d')}</Button>
            <Button block variant="secondary" icon="chartBar" onClick={() => navigate('progress', { projectId: id }, { replace: true })}>{t('progress')}</Button>
            <Button block variant="ghost" icon="folder" onClick={() => navigate('projectDetail', { id }, { replace: true })}>{t('details')}</Button>
          </div>
        </Card>
      </div>
    </Screen>
  );
}
