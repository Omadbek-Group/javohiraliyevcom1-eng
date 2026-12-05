import { defineNamespace } from '../../core/i18n';
import { en } from './locales/en';
import { ru } from './locales/ru';
import { uz } from './locales/uz';

/** Shell namespace: splash, onboarding, home, search, notifications, profile, settings, backup, privacy, help, about. */
export const shellI18n = defineNamespace('shell', { uz, ru, en });
