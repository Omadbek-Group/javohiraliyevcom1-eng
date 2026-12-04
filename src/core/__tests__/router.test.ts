import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentEntry, goBack, handleBack, navigate, pushBackHandler, resetTo, routerStore, setRootBackHandler, switchTab } from '../router/router';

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
