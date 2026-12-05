import { useState } from 'react';
import { projectsRepo, useLiveQuery, type ProjectType } from '../../../core/db';
import { createEmptyHouse, polygonArea } from '../../../core/geometry';
import { useT } from '../../../core/i18n';
import type { HouseModel } from '../../../core/model';
import { navigate } from '../../../core/router';
import { Button, Card, EmptyState, ListGroup, ListItem, Screen, toast } from '../../../core/ui';
import { createHouseFromTemplate, getTemplates } from '../api';
import { studioI18n } from '../i18n';

const houseArea = (h: HouseModel): number => Math.round(h.rooms.reduce((s, r) => s + polygonArea(r.polygon), 0) * 10) / 10;

async function openNew(house: HouseModel, type: ProjectType): Promise<void> {
  const project = await projectsRepo.create({
    name: house.name, type, status: 'planning', archived: false,
    totalArea: houseArea(house) || null, floorsCount: house.floors.length, house,
  });
  navigate('studioEditor', { projectId: project.id }, { replace: true });
}

export function StudioHub() {
  const t = useT(studioI18n);
  const { data } = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo]);
  const withHouse = (data ?? []).filter((p) => !p.archived && p.house).sort((a, b) => b.updatedAt - a.updatedAt);
  return (
    <Screen title={t('title')} back={false} large>
      <div className="stack">
        <Card tone="navy">
          <Button block icon="plan" onClick={() => void openNew(createEmptyHouse(t('hub.blankName')), 'house')}>{t('hub.blank')}</Button>
          <Button block variant="secondary" icon="templates" onClick={() => navigate('studioTemplates')}>{t('hub.templates')}</Button>
        </Card>
        <ListGroup title={t('hub.mine')}>
          {withHouse.length === 0 ? <EmptyState compact icon="cube" title={t('hub.empty')} description={t('hub.emptyBody')} />
            : withHouse.map((p) => (
              <ListItem key={p.id} icon="cube" title={p.name} chevron onPress={() => navigate('studioEditor', { projectId: p.id })}
                subtitle={`${t('templates.floors', { count: p.floorsCount })}${p.totalArea ? ` · ${t('hub.area', { area: p.totalArea })}` : ''}`} />
            ))}
        </ListGroup>
      </div>
    </Screen>
  );
}

export function StudioTemplates() {
  const t = useT(studioI18n);
  const [busy, setBusy] = useState<string | null>(null);
  const use = async (id: string, type: ProjectType) => {
    setBusy(id);
    try { await openNew(createHouseFromTemplate(id), type); } catch { toast.error(t('editor.errors.generic')); } finally { setBusy(null); }
  };
  return (
    <Screen title={t('templates.title')}>
      <div className="stack">
        {getTemplates().map((tpl) => (
          <Card key={tpl.id}>
            <h3>{t(tpl.nameKey as never)}</h3>
            <p>{t(tpl.descriptionKey as never)}</p>
            <p className="text-muted">{t('hub.area', { area: tpl.areaM2 })} · {t('templates.floors', { count: tpl.floors })} · {t('templates.rooms', { count: tpl.rooms })}</p>
            <Button loading={busy === tpl.id} disabled={busy !== null} onClick={() => void use(tpl.id, tpl.projectType)}>{t('templates.use')}</Button>
          </Card>
        ))}
      </div>
    </Screen>
  );
}
