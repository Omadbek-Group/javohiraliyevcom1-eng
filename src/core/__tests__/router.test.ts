import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentEntry, goBack, handleBack, navigate, pushBackHandler, resetTo, routerStore, setRootBackHandler, startBrowserHistory, switchTab } from '../router/router';

describe('router', () => {
  beforeEach(() => resetTo('home'));

  it('pushes, pops and mirrors the hash', () => {
    navigate('calcDetail', { id: 'brick' }, { query: { from: 'home' } });
    expect(currentEntry()).toMatchObject({ name: 'calcDetail', params: { id: 'brick' }, query: { from: 'home' } });
    expect(location.hash).toBe('#/calc/brick?from=home');
    expect(routerStore.get().action).toBe('push');
    expect(goBack()).toBe(true);
    expect(currentEntry().name).toBe('home');
    expect(goBack()).toBe(false);
  });

  it('replace swaps the top entry', () => {
    navigate('projectNew');
    navigate('projectNewSuccess', { id: 'p1' }, { replace: true });
    expect(routerStore.get().stack.map((e) => e.name)).toEqual(['home', 'projectNewSuccess']);
  });

  it('tab switch keeps home underneath', () => {
    navigate('settings');
    switchTab('studio');
    expect(routerStore.get().stack.map((e) => e.name)).toEqual(['home', 'studioHub']);
    switchTab('home');
    expect(routerStore.get().stack.map((e) => e.name)).toEqual(['home']);
  });

  it('back: newest handler first, then stack, then root handler', () => {
    const root = vi.fn();
    setRootBackHandler(root);
    navigate('settings');
    const calls: string[] = [];
    const offA = pushBackHandler(() => void calls.push('a'));
    const offB = pushBackHandler(() => {
      calls.push('b');
      return false; // not handled → continue to the next one
    });
    handleBack();
    expect(calls).toEqual(['b', 'a']);
    expect(currentEntry().name).toBe('settings');
    offA();
    offB();
    handleBack();
    expect(currentEntry().name).toBe('home');
    handleBack();
    expect(root).toHaveBeenCalledTimes(1);
  });

  it('onboarding is a standalone root', () => {
    resetTo('onboarding');
    expect(routerStore.get().stack).toHaveLength(1);
    expect(goBack()).toBe(false);
  });
});

describe('browser history (web build)', () => {
  /** Browsers fire popstate (state = null) and then hashchange when the user edits the hash or opens a link. */
  const editHash = (hash: string): void => {
    history.pushState(null, '', hash);
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  it('a manual hash edit opens that screen instead of acting as back', () => {
    resetTo('home');
    const stop = startBrowserHistory();
    navigate('settings');
    editHash('#/calc');
    expect(currentEntry().name).toBe('calcHub');
    expect(routerStore.get().stack.map((e) => e.name)).toEqual(['home', 'settings', 'calcHub']);
    expect(location.hash).toBe('#/calc');
    stop();
  });

  it('the browser back button still pops one screen', () => {
    resetTo('home');
    const stop = startBrowserHistory();
    navigate('settings');
    navigate('backup');
    window.dispatchEvent(new PopStateEvent('popstate', { state: { usta: 'guard' } }));
    expect(currentEntry().name).toBe('settings');
    window.dispatchEvent(new PopStateEvent('popstate', { state: { usta: 'base' } }));
    expect(currentEntry().name).toBe('home');
    stop();
  });
});
