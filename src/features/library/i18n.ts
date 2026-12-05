import { defineNamespace } from '../../core/i18n';
import { en } from './locales/en';
import { ru } from './locales/ru';
import { uz } from './locales/uz';

/** "library" namespace — all user-visible strings of this feature (uz is the source of truth). */
export const libraryI18n = defineNamespace('library', { uz, ru, en });
