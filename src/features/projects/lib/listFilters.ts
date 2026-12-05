import type { Project, ProjectType } from '../../../core/db';

export type ProjectFilter = 'all' | ProjectType | 'archived';
export type ProjectSort = 'updated' | 'created' | 'name' | 'area';

export const PROJECT_FILTERS: readonly ProjectFilter[] = ['all', 'house', 'apartment', 'outbuilding', 'yard', 'archived'];
export const PROJECT_SORTS: readonly ProjectSort[] = ['updated', 'created', 'name', 'area'];

export interface ListOptions {
  filter: ProjectFilter;
  query: string;
  sort: ProjectSort;
  /** Locale for name comparison. */
  lang: string;
}

const normalize = (s: string): string => s.toLocaleLowerCase().replace(/[ʻʼ'`‘’]/g, '').trim();

function matchesFilter(p: Project, filter: ProjectFilter): boolean {
  if (filter === 'archived') return p.archived;
  if (p.archived) return false;
  return filter === 'all' || p.type === filter;
}

function compare(sort: ProjectSort, lang: string): (a: Project, b: Project) => number {
  switch (sort) {
    case 'created':
      return (a, b) => b.createdAt - a.createdAt;
    case 'name':
      return (a, b) => a.name.localeCompare(b.name, lang, { sensitivity: 'base' });
    case 'area':
      // projects without an area go last
      return (a, b) => (b.totalArea ?? -1) - (a.totalArea ?? -1);
    default:
      return (a, b) => b.updatedAt - a.updatedAt;
  }
}

/** Filter tab + search (name / address) + sort. Pure; returns a new array. */
export function applyProjectList(projects: readonly Project[], opts: ListOptions): Project[] {
  const q = normalize(opts.query);
  return projects
    .filter((p) => matchesFilter(p, opts.filter))
    .filter((p) => !q || normalize(p.name).includes(q) || normalize(p.address ?? '').includes(q))
    .sort(compare(opts.sort, opts.lang));
}

/** Number of projects per filter tab (badges). */
export function countByFilter(projects: readonly Project[]): Record<ProjectFilter, number> {
  const counts = Object.fromEntries(PROJECT_FILTERS.map((f) => [f, 0])) as Record<ProjectFilter, number>;
  return projects.reduce(
    (acc, p) => {
      const keys: ProjectFilter[] = p.archived ? ['archived'] : ['all', p.type];
      return { ...acc, ...Object.fromEntries(keys.map((k) => [k, acc[k] + 1])) };
    },
    counts,
  );
}
