import type { IconName } from '../../../core/icons';
import type { StaticRoute } from '../../../core/routes';
import type { UserRole } from '../../../core/settings';

export type ToolId = 'scan' | 'aiArchitect' | 'aiRemont' | 'measure' | 'estimate' | 'materials' | 'masters' | 'templates';

export interface ToolDef {
  id: ToolId;
  icon: IconName;
  route: StaticRoute;
}

/** The 8 extra tools from SPEC §4, in the spec's own order (used when no role is chosen). */
export const TOOLS: readonly ToolDef[] = [
  { id: 'scan', icon: 'scan', route: 'scanHub' },
  { id: 'aiArchitect', icon: 'sparkles', route: 'aiArchitect' },
  { id: 'aiRemont', icon: 'magic', route: 'aiRemont' },
  { id: 'measure', icon: 'ruler', route: 'measure' },
  { id: 'estimate', icon: 'estimate', route: 'estimates' },
  { id: 'materials', icon: 'materials', route: 'materials' },
  { id: 'masters', icon: 'masters', route: 'masters' },
  { id: 'templates', icon: 'templates', route: 'studioTemplates' },
];

/** Tools each role reaches for most, first. Remaining tools keep the spec order. */
const ROLE_PRIORITY: Readonly<Record<UserRole, readonly ToolId[]>> = {
  builder: ['measure', 'estimate', 'materials', 'scan'],
  homeowner: ['templates', 'aiArchitect', 'estimate', 'masters'],
  architect: ['aiArchitect', 'scan', 'templates', 'measure'],
  renovator: ['aiRemont', 'measure', 'materials', 'estimate'],
};

/** Tools ordered for the user's role (always all 8, never duplicated). */
export function toolsForRole(role: UserRole | null): readonly ToolDef[] {
  if (!role) return TOOLS;
  const priority = ROLE_PRIORITY[role];
  const rank = (t: ToolDef): number => {
    const i = priority.indexOf(t.id);
    return i === -1 ? priority.length + TOOLS.indexOf(t) : i;
  };
  return [...TOOLS].sort((a, b) => rank(a) - rank(b));
}
