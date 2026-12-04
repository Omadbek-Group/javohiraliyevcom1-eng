import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { getSettings } from './settings';

/**
 * Haptic feedback for key actions. Silently no-ops when disabled in settings or unsupported.
 * Use: tap (buttons), select (chips/tabs/switches), success/warning/error (results), heavy (destructive confirms).
 */
const enabled = (): boolean => getSettings().haptics;
const native = (): boolean => Capacitor.isNativePlatform();

function vibrate(ms: number | number[]): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

async function impact(style: ImpactStyle, webMs: number): Promise<void> {
  if (!enabled()) return;
  try {
    if (native()) await Haptics.impact({ style });
    else vibrate(webMs);
  } catch {
    /* device without vibrator */
  }
}

async function notify(type: NotificationType, webPattern: number[]): Promise<void> {
  if (!enabled()) return;
  try {
    if (native()) await Haptics.notification({ type });
    else vibrate(webPattern);
  } catch {
    /* device without vibrator */
  }
}

export const haptics = {
  tap: (): Promise<void> => impact(ImpactStyle.Light, 8),
  medium: (): Promise<void> => impact(ImpactStyle.Medium, 14),
  heavy: (): Promise<void> => impact(ImpactStyle.Heavy, 22),
  async select(): Promise<void> {
    if (!enabled()) return;
    try {
      if (native()) await Haptics.selectionChanged();
      else vibrate(5);
    } catch {
      /* unsupported */
    }
  },
  success: (): Promise<void> => notify(NotificationType.Success, [10, 40, 16]),
  warning: (): Promise<void> => notify(NotificationType.Warning, [18, 60, 18]),
  error: (): Promise<void> => notify(NotificationType.Error, [24, 50, 24, 50, 24]),
};
