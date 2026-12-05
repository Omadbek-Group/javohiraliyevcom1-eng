import { useEffect, useState } from 'react';
import { projectsRepo, useLiveQuery, type Project } from '../../../core/db';
import type { IconName } from '../../../core/icons';
import type { SiteFeature, SiteFeatureKind } from '../../../core/model';
import { navigate } from '../../../core/router';
import { Button, EmptyState, ListGroup, ListItem, Notice, Sheet, SkeletonList, Spinner } from '../../../core/ui';
import { useFormat } from '../../../core/format';
import { siteKindsFor, siteTargets, targetsFor, type AssignmentTarget, type MaterialTarget } from '../placement';
import type { MaterialCatalogItem } from '../types';
import { loadModelProject } from './actions';
import { useLibraryText } from './text';

const TARGET_ICONS: Readonly<Record<AssignmentTarget, IconName>> = {
  facade: 'building',
  interiorWalls: 'wall',
  floors: 'floor',
  ceilings: 'ceiling',
  roof: 'roof',
};

const SITE_ICONS: Readonly<Record<SiteFeatureKind, IconName>> = {
  yard: 'yard',
  garage: 'garage',
  garden: 'garden',
  pool: 'pool',
  driveway: 'land',
  terrace: 'floor',
  lawn: 'garden',
};

interface Props {
  open: boolean;
  onClose: () => void;
  /** Material being applied; null = furniture (no target step). */
  material: MaterialCatalogItem | null;
  /** Skip the project step (opened from 3D Studio for a known project). */
  fixedProjectId: string | null;
  onConfirm: (projectId: string, target: MaterialTarget | null) => Promise<void>;
}

function ProjectList({ onPick }: { onPick: (p: Project) => void }) {
  const { t, tc } = useLibraryText();
  const f = useFormat();
  const { data, loading, error, reload } = useLiveQuery(() => projectsRepo.findAll({ filter: (p) => Boolean(p.house) && !p.archived }), [projectsRepo]);
  if (loading && !data) return <SkeletonList rows={3} />;
  if (error) {
    return (
      <Notice tone="danger" icon="warning" title={t('pick.loadError')} action={<Button size="sm" variant="outline" onClick={reload}>{tc('action.retry')}</Button>}>
        {error.message}
      </Notice>
    );
  }
  if (!data?.length) {
    return (
      <EmptyState
        compact
        icon="cube"
        title={t('pick.noProjectsTitle')}
        description={t('pick.noProjectsBody')}
        action={<Button icon="cube" onClick={() => navigate('studioHub')}>{t('pick.openStudio')}</Button>}
      />
    );
  }
  return (
    <ListGroup title={t('pick.projectHint')}>
      {data.map((p) => (
        <ListItem
          key={p.id}
          title={p.name}
          subtitle={`${t('pick.floors', { count: p.house?.floors.length ?? 0 })} · ${f.date(p.updatedAt)}`}
          leading={p.thumbnail ? <img className="lib-pick__thumb" src={p.thumbnail} alt="" /> : undefined}
          icon="cube"
          onPress={() => onPick(p)}
        />
      ))}
    </ListGroup>
  );
}

/** Yard areas of the project a ground material suits (lawn, pool, driveway…). */
function useSiteFeatures(projectId: string, material: MaterialCatalogItem): { features: SiteFeature[] | null; failed: boolean } {
  const ground = siteKindsFor(material).length > 0;
  const [state, setState] = useState<{ features: SiteFeature[] | null; failed: boolean }>({ features: ground ? null : [], failed: false });
  useEffect(() => {
    if (!ground) return undefined;
    let alive = true;
    setState({ features: null, failed: false });
    loadModelProject(projectId).then(
      (p) => alive && setState({ features: siteTargets(p.house, material), failed: false }),
      () => alive && setState({ features: [], failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [projectId, material, ground]);
  return state;
}

function TargetList({ projectId, material, onPick }: { projectId: string; material: MaterialCatalogItem; onPick: (t: MaterialTarget) => void }) {
  const { t } = useLibraryText();
  const slots = targetsFor(material);
  const { features, failed } = useSiteFeatures(projectId, material);
  if (features === null) return <SkeletonList rows={2} />;
  return (
    <div className="stack">
      {slots.length > 0 && (
        <ListGroup title={slots.length && features.length ? t('pick.houseGroup') : undefined}>
          {slots.map((slot) => (
            <ListItem key={slot} icon={TARGET_ICONS[slot]} title={t(`targets.${slot}`)} onPress={() => onPick({ kind: 'house', slot })} />
          ))}
        </ListGroup>
      )}
      {features.length > 0 && (
        <ListGroup title={slots.length ? t('pick.siteGroup') : undefined}>
          {features.map((f) => (
            <ListItem key={f.id} icon={SITE_ICONS[f.kind]} title={f.name || t(`siteKinds.${f.kind}`)} onPress={() => onPick({ kind: 'site', featureId: f.id })} />
          ))}
        </ListGroup>
      )}
      {failed && <Notice tone="warning" icon="warning">{t('pick.projectMissing')}</Notice>}
      {!failed && slots.length === 0 && features.length === 0 && (
        <EmptyState compact icon="yard" title={t('pick.noSiteTitle')} description={t('pick.noSiteBody')} />
      )}
    </div>
  );
}

/** Bottom sheet: choose a project (and, for materials, which surface or yard area) to receive the item. */
export function ProjectPicker({ open, onClose, material, fixedProjectId, onConfirm }: Props) {
  const { t } = useLibraryText();
  const [projectId, setProjectId] = useState<string | null>(fixedProjectId);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setProjectId(fixedProjectId);
  }, [open, fixedProjectId]);

  const confirm = async (pid: string, target: MaterialTarget | null) => {
    setBusy(true);
    try {
      await onConfirm(pid, target);
    } finally {
      setBusy(false);
    }
  };

  const pickProject = (p: Project) => {
    if (material === null) void confirm(p.id, null);
    else setProjectId(p.id);
  };

  const targetProject = material !== null ? projectId : null;
  return (
    <Sheet open={open} onClose={onClose} title={targetProject ? t('pick.surfaceTitle') : t('pick.projectTitle')}>
      {busy ? (
        <div className="lib-pick__busy">
          <Spinner size={28} />
        </div>
      ) : targetProject && material ? (
        <TargetList projectId={targetProject} material={material} onPick={(target) => void confirm(targetProject, target)} />
      ) : (
        <ProjectList onPick={pickProject} />
      )}
    </Sheet>
  );
}
