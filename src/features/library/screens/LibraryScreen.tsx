import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { NotFoundError } from '../../../core/db';
import { haptics } from '../../../core/haptics';
import { goBack, navigate, useQuery } from '../../../core/router';
import { confirmDialog, EmptyState, Notice, Screen, SearchField, Segmented, Tabs, showToast, toast } from '../../../core/ui';
import { getFurnitureCatalog, getMaterialCatalog } from '../api';
import { FURNITURE_CATEGORIES } from '../furniture/catalog';
import { ASSIGNMENT_TARGETS, MissingSiteFeatureError, NoFloorError, targetsFor, type MaterialTarget } from '../placement';
import type { MaterialKind } from '../types';
import { addFurnitureToProject, applyMaterialToProject, loadModelProject, MissingHouseError, overridesReplacedBy } from './actions';
import { DetailSheet, type Selection } from './DetailSheet';
import { ItemCard } from './ItemCard';
import { ProjectPicker } from './ProjectPicker';
import { normalizeSearch, useLibraryText } from './text';
import '../library.css';

type Mode = 'furniture' | 'material';
const ALL = 'all';

const MATERIAL_KINDS: readonly MaterialKind[] = [...new Set(getMaterialCatalog().map((m) => m.kind))];

/**
 * Library browser. Query params (all optional):
 *   tab=furniture|materials · projectId=<id> (opened from 3D Studio: add goes straight to it, then back)
 *   floorId=<id> (target floor) · target=facade|interiorWalls|floors|ceilings|roof (material slot)
 */
export default function LibraryScreen() {
  const query = useQuery();
  const { t, key, length } = useLibraryText();
  const fixedProjectId = query.projectId || null;
  const presetTarget = ASSIGNMENT_TARGETS.find((x) => x === query.target) ?? null;
  const [mode, setMode] = useState<Mode>(query.tab === 'materials' ? 'material' : 'furniture');
  const [category, setCategory] = useState<string>(ALL);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [picker, setPicker] = useState<{ open: boolean; selection: Selection | null }>({ open: false, selection: null });
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectMissing, setProjectMissing] = useState(false);

  useEffect(() => {
    if (!fixedProjectId) return;
    let alive = true;
    loadModelProject(fixedProjectId).then(
      (p) => alive && setProjectName(p.name),
      () => alive && setProjectMissing(true),
    );
    return () => {
      alive = false;
    };
  }, [fixedProjectId]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setCategory(ALL);
  };

  const items = useMemo(() => {
    const q = normalizeSearch(deferredSearch);
    const matches = (nameKey: string, group: string, id: string) => !q || normalizeSearch(`${key(nameKey)} ${group} ${id}`).includes(q);
    if (mode === 'furniture') {
      return getFurnitureCatalog()
        .filter((i) => category === ALL || i.category === category)
        .filter((i) => matches(i.nameKey, key(`categories.${i.category}`), i.id))
        .map((i) => ({ sel: { kind: 'furniture', item: i } as Selection, meta: `${length(i.size.w).value} × ${length(i.size.d).value} ${length(i.size.d).unit}`, icon: i.icon, swatch: undefined as string | undefined }));
    }
    return getMaterialCatalog()
      .filter((m) => category === ALL || m.kind === category)
      .filter((m) => matches(m.nameKey, key(`kinds.${m.kind}`), m.id))
      .map((m) => ({ sel: { kind: 'material', item: m } as Selection, meta: key(`kinds.${m.kind}`), icon: 'materials' as const, swatch: m.baseColor }));
  }, [mode, category, deferredSearch, key, length]);

  const categoryOptions = useMemo(() => {
    const groups: readonly string[] = mode === 'furniture' ? FURNITURE_CATEGORIES : MATERIAL_KINDS;
    const count = (g: string) =>
      mode === 'furniture' ? getFurnitureCatalog().filter((i) => i.category === g).length : getMaterialCatalog().filter((m) => m.kind === g).length;
    return [
      { value: ALL, label: t('all') },
      ...groups.map((g) => ({ value: g, label: key(mode === 'furniture' ? `categories.${g}` : `kinds.${g}`), count: count(g) })),
    ];
  }, [mode, t, key]);

  const open = (s: Selection) => {
    setSelection(s);
    setDetailOpen(true);
  };

  const commit = useCallback(
    async (s: Selection, projectId: string, target: MaterialTarget | null) => {
      const name = key(s.item.nameKey);
      try {
        const save =
          s.kind === 'furniture'
            ? () => addFurnitureToProject(projectId, s.item, query.floorId || null)
            : target
              ? () => applyMaterialToProject(projectId, s.item.id, target)
              : null;
        if (!save) return;
        // a whole-house finish wipes per-room / per-wall finishes of that slot: never without asking
        const replaced = target ? await overridesReplacedBy(projectId, target) : 0;
        if (replaced > 0 && target?.kind === 'house') {
          const ok = await confirmDialog({
            title: t('pick.replaceTitle'),
            message: t('pick.replaceOverrides', { count: replaced, target: t(`targets.${target.slot}`) }),
            confirmLabel: t('pick.replaceConfirm'),
            icon: 'warning',
          });
          if (!ok) return;
        }
        const project = await save();
        void haptics.success();
        setPicker((p) => ({ ...p, open: false }));
        setDetailOpen(false);
        const feature = target?.kind === 'site' ? project.house?.site.features.find((f) => f.id === target.featureId) : undefined;
        const where = !target ? '' : target.kind === 'house' ? t(`targets.${target.slot}`) : feature?.name || (feature ? t(`siteKinds.${feature.kind}`) : '');
        const message = s.kind === 'furniture' ? t('toast.added', { name, project: project.name }) : t('toast.applied', { name, target: where });
        if (fixedProjectId) {
          toast.success(message);
          goBack();
        } else {
          showToast({ message, tone: 'success', action: { label: t('toast.open'), onPress: () => navigate('studioEditor', { projectId: project.id }) } });
        }
      } catch (e) {
        void haptics.error();
        if (e instanceof NoFloorError) toast.error(t('pick.noFloors'));
        else if (e instanceof MissingSiteFeatureError) toast.error(t('pick.siteMissing'));
        else if (e instanceof MissingHouseError || e instanceof NotFoundError) toast.error(t('pick.projectMissing'));
        else toast.error(t('toast.saveFailed'));
      }
    },
    [key, t, query.floorId, fixedProjectId],
  );

  const startAdd = (s: Selection) => {
    const preset = s.kind === 'material' && presetTarget && targetsFor(s.item).includes(presetTarget) ? presetTarget : null;
    if (fixedProjectId && (s.kind === 'furniture' || preset)) {
      void commit(s, fixedProjectId, preset ? { kind: 'house', slot: preset } : null);
      return;
    }
    setPicker({ open: true, selection: s });
  };

  return (
    <Screen title={t('title')}>
      <div className="stack">
        {fixedProjectId && (projectMissing ? <Notice tone="warning" icon="warning">{t('pick.projectMissing')}</Notice> : projectName && <Notice icon="cube">{t('pick.target', { project: projectName })}</Notice>)}
        <Segmented
          block
          label={t('title')}
          value={mode}
          onChange={switchMode}
          options={[
            { value: 'furniture', label: t('tabs.furniture'), icon: 'sofa' },
            { value: 'material', label: t('tabs.materials'), icon: 'materials' },
          ]}
        />
        <SearchField value={search} onChange={setSearch} placeholder={mode === 'furniture' ? t('searchFurniture') : t('searchMaterials')} />
        <Tabs label={t('categoriesLabel')} value={category} onChange={setCategory} options={categoryOptions} />
        {items.length === 0 ? (
          <EmptyState icon="search" title={t('empty.title')} description={t('empty.body', { query: search.trim() || key(category === ALL ? 'all' : mode === 'furniture' ? `categories.${category}` : `kinds.${category}`) })} />
        ) : (
          <div className="lib-grid">
            {items.map(({ sel, meta, icon, swatch }) => (
              <ItemCard
                key={`${sel.kind}:${sel.item.id}`}
                kind={sel.kind}
                id={sel.item.id}
                name={key(sel.item.nameKey)}
                meta={meta}
                icon={icon}
                swatch={swatch}
                onPress={() => open(sel)}
              />
            ))}
          </div>
        )}
        <p className="text-caption text-muted lib-note">{t('note')}</p>
        <span className="visually-hidden" aria-live="polite">
          {t('count', { count: items.length })}
        </span>
      </div>
      <DetailSheet selection={selection} open={detailOpen} onClose={() => setDetailOpen(false)} onAdd={startAdd} />
      <ProjectPicker
        open={picker.open}
        onClose={() => setPicker((p) => ({ ...p, open: false }))}
        material={picker.selection?.kind === 'material' ? picker.selection.item : null}
        fixedProjectId={fixedProjectId}
        onConfirm={(pid, target) => (picker.selection ? commit(picker.selection, pid, target) : Promise.resolve())}
      />
    </Screen>
  );
}
