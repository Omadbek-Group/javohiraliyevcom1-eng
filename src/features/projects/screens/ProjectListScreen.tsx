import { useMemo, useState } from 'react';
import { projectsRepo, useLiveQuery, type Project } from '../../../core/db';
import { useFormat } from '../../../core/format';
import { Icon } from '../../../core/icons';
import { useLang, useT } from '../../../core/i18n';
import { navigate } from '../../../core/router';
import { Badge, Button, EmptyState, ListGroup, ListItem, Screen, SearchField, Select, SkeletonList, Tabs } from '../../../core/ui';
import { projectsI18n } from '../i18n';
import { applyProjectList, countByFilter, PROJECT_FILTERS, PROJECT_SORTS, type ProjectFilter, type ProjectSort } from '../lib/listFilters';
import { PROJECT_TYPE_ICON } from '../lib/wizard';

function ProjectThumb({ project }: { project: Project }) {
  if (project.thumbnail) return <img className="project-thumb" src={project.thumbnail} alt="" width={48} height={48} />;
  return (
    <span className="list-item__icon" aria-hidden="true">
      <Icon name={PROJECT_TYPE_ICON[project.type]} size={20} />
    </span>
  );
}

export function ProjectListScreen() {
  const t = useT(projectsI18n);
  const fmt = useFormat();
  const lang = useLang();
  const { data, loading } = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo]);
  const [filter, setFilter] = useState<ProjectFilter>('all');
  const [sort, setSort] = useState<ProjectSort>('updated');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => (data ? countByFilter(data) : null), [data]);
  const shown = useMemo(() => (data ? applyProjectList(data, { filter, query, sort, lang }) : []), [data, filter, query, sort, lang]);

  const filterLabel = (f: ProjectFilter): string => (f === 'all' || f === 'archived' ? t(`filter.${f}`) : t(f));
  const newButton = <Button size="sm" icon="plus" onClick={() => navigate('projectNew')}>{t('new')}</Button>;

  if (loading && !data) {
    return (
      <Screen title={t('title')}>
        <SkeletonList />
      </Screen>
    );
  }

  if (data && data.length === 0) {
    return (
      <Screen title={t('title')}>
        <EmptyState icon="folder" title={t('empty')} action={<Button icon="plus" onClick={() => navigate('projectNew')}>{t('new')}</Button>} />
      </Screen>
    );
  }

  const emptyTitle = query ? t('noResults') : filter === 'archived' ? t('emptyArchived') : t('empty');

  return (
    <Screen title={t('title')} actions={newButton}>
      <div className="stack">
        <SearchField value={query} onChange={setQuery} placeholder={t('search')} />
        <Tabs
          label={t('title')}
          value={filter}
          onChange={setFilter}
          options={PROJECT_FILTERS.map((f) => ({ value: f, label: filterLabel(f), count: counts?.[f] }))}
        />
        <Select label={t('sort.label')} value={sort} onChange={setSort} options={PROJECT_SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))} />
        {shown.length === 0 ? (
          <EmptyState compact icon={filter === 'archived' ? 'archive' : 'search'} title={emptyTitle} />
        ) : (
          <ListGroup>
            {shown.map((p) => (
              <ListItem
                key={p.id}
                leading={<ProjectThumb project={p} />}
                title={p.name}
                subtitle={[t(p.type), p.totalArea ? `${fmt.number(p.totalArea)} m²` : null, t('floorsShort', { count: p.floorsCount })]
                  .filter(Boolean)
                  .join(' · ')}
                trailing={p.archived ? <Badge tone="neutral">{t('archivedBadge')}</Badge> : undefined}
                chevron
                onPress={() => navigate('projectDetail', { id: p.id })}
              />
            ))}
          </ListGroup>
        )}
      </div>
    </Screen>
  );
}
