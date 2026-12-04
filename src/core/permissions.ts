import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { common, translate } from './i18n';
import { confirmDialog } from './ui/dialogs';

export type PermissionKind = 'camera' | 'microphone' | 'storage' | 'photos';
export type PermissionResult = 'granted' | 'denied' | 'cancelled';

const ICON = { camera: 'camera', microphone: 'mic', storage: 'download', photos: 'image' } as const;

/** Explains WHY first (in-app dialog), then triggers the system prompt. Call only at the moment of use. */
async function explain(kind: PermissionKind): Promise<boolean> {
  return confirmDialog({
    title: translate(common, `permission.${kind}.title`),
    message: translate(common, `permission.${kind}.body`),
    confirmLabel: translate(common, 'permission.allow'),
    cancelLabel: translate(common, 'permission.notNow'),
    icon: ICON[kind],
  });
}

async function viaGetUserMedia(constraints: MediaStreamConstraints): Promise<PermissionResult> {
  if (!navigator.mediaDevices?.getUserMedia) return 'denied';
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    stream.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch {
    return 'denied';
  }
}

async function alreadyGranted(kind: PermissionKind): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform() && (kind === 'camera' || kind === 'photos')) {
      const s = await Camera.checkPermissions();
      return (kind === 'camera' ? s.camera : s.photos) === 'granted';
    }
    if (kind === 'camera' || kind === 'microphone') {
      const status = await navigator.permissions?.query({ name: kind as PermissionName });
      return status?.state === 'granted';
    }
  } catch {
    /* permissions API not available — fall through to asking */
  }
  return false;
}

/**
 * Ensures a runtime permission: returns immediately when granted, otherwise explains and asks.
 * - camera/photos on native: @capacitor/camera permissions
 * - camera/microphone for in-WebView capture (getUserMedia): the WebView forwards to Android's prompt
 * - storage: Android 10+ needs no permission for files the app creates in Documents → 'granted'
 */
export async function ensurePermission(kind: PermissionKind): Promise<PermissionResult> {
  if (kind === 'storage') return 'granted';
  if (await alreadyGranted(kind)) return 'granted';
  if (!(await explain(kind))) return 'cancelled';
  try {
    if (Capacitor.isNativePlatform() && (kind === 'camera' || kind === 'photos')) {
      const s = await Camera.requestPermissions({ permissions: [kind] });
      const state = kind === 'camera' ? s.camera : s.photos;
      if (state !== 'granted' && state !== 'limited') return 'denied';
      if (kind === 'photos') return 'granted';
      // the WebView also needs its own grant to open getUserMedia streams
      return viaGetUserMedia({ video: true });
    }
    if (kind === 'camera') return viaGetUserMedia({ video: true });
    if (kind === 'microphone') return viaGetUserMedia({ audio: true });
    return 'granted';
  } catch {
    return 'denied';
  }
}

/** Localized message to show after 'denied' (tells the user where to enable it). */
export const permissionDeniedMessage = (): string =>
  `${translate(common, 'error.permissionDenied')} ${translate(common, 'permission.openSettings')}`;
