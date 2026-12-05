import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { updateSettings } from '../../core/settings';
import { resetTo } from '../../core/router';

describe('App shell', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the splash, then routes to onboarding on first launch', async () => {
    vi.useFakeTimers();
    updateSettings({ onboardingDone: false, language: 'uz' });
    render(<App />);
    expect(screen.getByLabelText('USTA360')).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(location.hash).toBe('#/onboarding');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('shows exactly 5 bottom-nav tabs on home in the chosen language', async () => {
    vi.useFakeTimers();
    updateSettings({ onboardingDone: true, language: 'ru' });
    resetTo('home');
    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    const nav = screen.getByRole('navigation');
    const tabs = nav.querySelectorAll('button');
    expect(tabs).toHaveLength(5);
    expect([...tabs].map((b) => b.textContent)).toEqual(['Главная', 'Расчёты', '3D Studio', 'Проекты', 'Профиль']);
  });
});
