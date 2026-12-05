import { common, useT } from '../../../core/i18n';
import type { IconName } from '../../../core/icons';
import { LANGS, USER_ROLES, type Lang, type UserRole } from '../../../core/settings';
import { shellI18n } from '../i18n';
import { ChoiceList, type ChoiceItem } from './ChoiceList';

const LANG_MARK: Readonly<Record<Lang, string>> = { uz: 'UZ', ru: 'RU', en: 'EN' };

export const ROLE_ICON: Readonly<Record<UserRole, IconName>> = {
  builder: 'hammer',
  homeowner: 'home',
  architect: 'plan',
  renovator: 'paint',
};

export function LanguagePicker({ value, onChange }: { value: Lang; onChange: (lang: Lang) => void }) {
  const tc = useT(common);
  const t = useT(shellI18n);
  // language names are always shown in their own language (common.lang.* is identical in every locale)
  const items: ChoiceItem<Lang>[] = LANGS.map((lang) => ({ value: lang, title: tc(`lang.${lang}`), mark: LANG_MARK[lang] }));
  return <ChoiceList label={t('language.title')} items={items} value={value} onChange={onChange} />;
}

export function RolePicker({ value, onChange }: { value: UserRole | null; onChange: (role: UserRole) => void }) {
  const t = useT(shellI18n);
  const items: ChoiceItem<UserRole>[] = USER_ROLES.map((role) => ({
    value: role,
    title: t(`roles.${role}.title`),
    subtitle: t(`roles.${role}.body`),
    icon: ROLE_ICON[role],
  }));
  return <ChoiceList label={t('role.title')} items={items} value={value} onChange={onChange} />;
}
