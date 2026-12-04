import { describe, expect, it } from 'vitest';
import { buildHash, buildPath, matchPath, parseLocation, ROUTE_NAMES, ROUTES } from '../routes';
import { FEATURES } from '../../features/registry';

describe('routes', () => {
  it('builds and matches every route (round trip)', () => {
    for (const name of ROUTE_NAMES) {
      const params = Object.fromEntries((ROUTES[name].path.match(/:(\w+)/g) ?? []).map((p) => [p.slice(1), 'x y/1']));
      const path = buildPath(name, params);
      expect(matchPath(path)).toEqual({ name, params });
    }
  });
  it('prefers static segments over params', () => {
    expect(matchPath('/masters/register')?.name).toBe('masterRegister');
    expect(matchPath('/projects/new')?.name).toBe('projectNew');
    expect(matchPath('/projects/new/house')).toEqual({ name: 'projectNewDetails', params: { type: 'house' } });
  });
  it('parses query strings and rejects unknown paths', () => {
    expect(parseLocation('#/calc/brick?from=home')).toEqual({ name: 'calcDetail', params: { id: 'brick' }, query: { from: 'home' } });
    expect(parseLocation('#/nope/nope/nope')).toBeNull();
    expect(parseLocation('')?.name).toBe('home');
    expect(buildHash('calcDetail', { id: 'brick' }, { a: '1' })).toBe('#/calc/brick?a=1');
  });
  it('throws on missing params', () => {
    expect(() => buildPath('calcDetail', {})).toThrow();
  });
  it('has exactly 5 bottom-nav roots', () => {
    expect(ROUTE_NAMES.filter((n) => (ROUTES[n] as { nav?: boolean }).nav)).toEqual(['home', 'profile', 'calcHub', 'studioHub', 'projects']);
  });
  it('every route has exactly one screen, registered by its owner feature', () => {
    for (const name of ROUTE_NAMES) {
      const providers = FEATURES.filter((f) => f.screens[name]);
      expect(providers.map((f) => f.id), name).toEqual([ROUTES[name].owner]);
    }
  });
});
