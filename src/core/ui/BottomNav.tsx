import { haptics } from '../haptics';
import { common, useT } from '../i18n';
import { Icon, type IconName } from '../icons';
import { ROUTES, TAB_ORDER, type TabId } from '../routes';
import { switchTab } from '../router/router';
import { useTopRoute } from '../router/hooks';
import { cx } from './cx';

const TAB_ICONS: Readonly<Record<TabId, IconName>> = {
  home: 'home',
  calc: 'calculator',
  studio: 'cube',
  projects: 'folder',
  profile: 'user',
};
const TAB_LABEL_KEYS = { home: 'nav.home', calc: 'nav.calc', studio: 'nav.studio', projects: 'nav.projects', profile: 'nav.profile' } as const;

/** Exactly 5 tabs: Bosh sahifa, Hisoblash, 3D Studio, Loyihalar, Profil. */
export function BottomNav() {
  const t = useT(common);
  const top = useTopRoute();
  const active = ROUTES[top.name].tab;
  return (
    <nav className="bottom-nav" aria-label={t('nav.label')}>
      {TAB_ORDER.map((tab) => {
        const isActive = tab === active;
        return (
          <button
            key={tab}
            type="button"
            className={cx('bottom-nav__item', isActive && 'is-active')}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => {
              void haptics.select();
              switchTab(tab);
            }}
          >
            <span className="bottom-nav__icon">
              <Icon name={TAB_ICONS[tab]} size={24} strokeWidth={isActive ? 2 : 1.75} />
            </span>
            <span className="bottom-nav__label">{t(TAB_LABEL_KEYS[tab])}</span>
          </button>
        );
      })}
    </nav>
  );
}
