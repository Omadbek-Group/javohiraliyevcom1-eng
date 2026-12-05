import { useMemo, useState } from 'react';
import { apiErrorMessage, checkHealth, type HealthResponse } from '../../core/api';
import { Logo, LogoMark } from '../../core/brand';
import {
  BackupError, STORE_NAMES, exportBackup, getDB, notificationsRepo, projectsRepo, restoreBackup, useLiveQuery,
  type BackupSummary,
} from '../../core/db';
import { pickFile, saveBlob } from '../../core/files';
import { formatDate, formatInteger } from '../../core/format';
import { Icon } from '../../core/icons';
import { common, useT } from '../../core/i18n';
import { goBack, navigate, resetTo } from '../../core/router';
import type { RouteName } from '../../core/routes';
import { shareFile } from '../../core/share';
import { currentBundleVersion } from '../../core/liveUpdate';
import { DEFAULT_SETTINGS, updateSettings, useSettings, type Lang, type UserRole } from '../../core/settings';
import {
  Button, Card, EmptyState, IconButton, ListGroup, ListItem, Notice, Screen, SearchField, SectionHeader, Select, Switch,
  TextField, confirmDialog, cx, toast,
} from '../../core/ui';
import { saveProfile, setAvatar, setUserRole, useAvatarUrl, useProfile } from './data/profile';
import { authToken } from '../../core/api';
import { ensurePermission, permissionDeniedMessage } from '../../core/permissions';
import { logout } from '../masters/api';
import { toolsForRole } from './home/tools';
import { CalcIllustration, CostsIllustration, ScanIllustration, StudioIllustration } from './illustrations/SlideIllustrations';
import { LanguagePicker, RolePicker } from './onboarding/pickers';
import { shellI18n } from './i18n';
import { uz } from './locales/uz';
import './shell.css';

const APP_VERSION = `1.0.0 (${currentBundleVersion()})`; // bundle stamp shows whether a live update arrived
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const SLIDES = [
  { id: 'calc', Art: CalcIllustration },
  { id: 'studio', Art: StudioIllustration },
  { id: 'scan', Art: ScanIllustration },
  { id: 'costs', Art: CostsIllustration },
] as const;
const CALC_IDS = Object.keys(uz.calculators) as (keyof typeof uz.calculators)[];
const FAQ_IDS = Object.keys(uz.help.faq) as (keyof typeof uz.help.faq)[];
const INTEGRATIONS = Object.keys(uz.settings.server.integration) as (keyof typeof uz.settings.server.integration)[];

const finishOnboarding = () => {
  updateSettings({ onboardingDone: true });
  resetTo('home');
};

/* ---------- onboarding: language → 4 slides → role → finish ---------- */

export function Onboarding() {
  const t = useT(shellI18n);
  const s = useSettings();
  const [step, setStep] = useState(0);
  const total = SLIDES.length + 2;
  const next = () => setStep((x) => x + 1);
  const back = step > 0 ? () => setStep((x) => x - 1) : undefined;
  const footer = (label = t('onboarding.next'), onClick = next) => (
    <div className="stack">
      <Button block onClick={onClick}>{label}</Button>
      {back && <Button block variant="ghost" onClick={back}>{t('onboarding.back')}</Button>}
    </div>
  );

  let body;
  if (step === 0) {
    body = (
      <div className="stack">
        <h1>{t('onboarding.language.title')}</h1>
        <p className="text-muted">{t('onboarding.language.subtitle')}</p>
        <LanguagePicker value={s.language} onChange={(language: Lang) => updateSettings({ language })} />
      </div>
    );
  } else if (step <= SLIDES.length) {
    const { id, Art } = SLIDES[step - 1]!;
    body = (
      <div className="shell-slide">
        <Art />
        <h1>{t(`onboarding.slides.${id}.title`)}</h1>
        <p className="text-muted">{t(`onboarding.slides.${id}.body`)}</p>
        <Button variant="ghost" onClick={() => setStep(SLIDES.length + 1)}>{t('onboarding.skip')}</Button>
      </div>
    );
  } else {
    body = (
      <div className="stack">
        <h1>{t('onboarding.finish.title')}</h1>
        <p className="text-muted">{t('onboarding.role.subtitle')}</p>
        <RolePicker value={s.role} onChange={(role: UserRole) => void setUserRole(role)} />
        <Button variant="ghost" onClick={() => { updateSettings({ onboardingDone: true }); resetTo('home'); navigate('login'); }}>
          {t('onboarding.finish.signIn')}
        </Button>
      </div>
    );
  }
  const last = step === total - 1;
  return (
    <Screen noTopBar footer={footer(last ? t('onboarding.finish.guest') : undefined, last ? finishOnboarding : next)}>
      <div className="shell-dots" role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label={t('onboarding.step', { current: step + 1, total })}>
        {Array.from({ length: total }, (_, i) => <span key={i} className={cx('shell-dot', i === step && 'is-active')} />)}
      </div>
      {body}
    </Screen>
  );
}

/* ---------- home ---------- */

export function Home() {
  const t = useT(shellI18n);
  const theme = useSettings((s) => s.theme);
  const role = useSettings((s) => s.role);
  const projects = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo]);
  const unread = useLiveQuery(() => notificationsRepo.findAll({ filter: (n) => !n.read }), [notificationsRepo]);
  const unreadCount = unread.data?.length ?? 0;
  const dark = theme === 'dark' || (theme === 'system' && matchMedia?.('(prefers-color-scheme: dark)').matches);
  const recent = projects.data?.slice(0, 3) ?? [];

  return (
    <Screen noTopBar>
      <header className="row row--between shell-home__head">
        <Logo textSize={26} />
        <div className="row">
          <IconButton icon="search" label={t('home.search')} onClick={() => navigate('search')} />
          <IconButton icon="bell" badge={unreadCount} label={unreadCount ? t('home.notificationsUnread', { count: unreadCount }) : t('home.notifications')} onClick={() => navigate('notifications')} />
          <IconButton icon={dark ? 'sun' : 'moon'} label={dark ? t('home.toLight') : t('home.toDark')} onClick={() => updateSettings({ theme: dark ? 'light' : 'dark' })} />
          <IconButton icon="user" label={t('home.profile')} onClick={() => navigate('profile')} />
        </div>
      </header>
      <Card tone="navy">
        <p className="text-muted">{t('home.banner.eyebrow')}</p>
        <h1>{t('home.banner.title')}</h1>
        <Button icon="plus" onClick={() => navigate('projectNew')}>{t('home.banner.newProject')}</Button>
      </Card>
      <SectionHeader title={t('home.directions.title')} />
      <div className="shell-grid">
        <Card tone="primary" onPress={() => navigate('calcHub')}>
          <Icon name="calculator" size={28} />
          <h2>{t('home.directions.pro.title')}</h2>
          <p>{t('home.directions.pro.body')}</p>
        </Card>
        <Card tone="soft" onPress={() => navigate('studioHub')}>
          <Icon name="cube" size={28} />
          <h2>{t('home.directions.studio.title')}</h2>
          <p>{t('home.directions.studio.body')}</p>
        </Card>
      </div>
      <SectionHeader title={role ? t('home.tools.forRole', { role: t(`roles.${role}.title`) }) : t('home.tools.title')} />
      <div className="shell-grid shell-grid--tools">
        {toolsForRole(role).map((tool) => (
          <Card key={tool.id} padding="sm" onPress={() => navigate(tool.route)}>
            <Icon name={tool.icon} size={24} />
            <strong>{t(`tools.${tool.id}.title`)}</strong>
            <small className="text-muted">{t(`tools.${tool.id}.body`)}</small>
          </Card>
        ))}
      </div>
      <SectionHeader title={t('home.recent.title')} action={recent.length ? t('home.recent.all') : undefined} onAction={() => navigate('projects')} />
      {projects.error && <Notice tone="danger">{t('home.recent.error')}</Notice>}
      {projects.data && recent.length === 0 && (
        <EmptyState compact icon="folder" title={t('home.recent.emptyTitle')} description={t('home.recent.emptyBody')} />
      )}
      {recent.length > 0 && (
        <ListGroup>
          {recent.map((p) => (
            <ListItem
              key={p.id}
              icon="building"
              title={p.name}
              subtitle={`${t('home.recent.floors', { count: p.floorsCount })} · ${p.totalArea ? `${formatInteger(p.totalArea)} m²` : t('home.recent.noArea')}`}
              chevron
              onPress={() => navigate('projectDetail', { id: p.id })}
            />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

/* ---------- search ---------- */

interface Hit { key: string; title: string; icon: Parameters<typeof Icon>[0]['name']; go: () => void }

export function Search() {
  const t = useT(shellI18n);
  const role = useSettings((s) => s.role);
  const [query, setQuery] = useState('');
  const projects = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo]);
  const q = query.trim().toLowerCase();

  const groups = useMemo(() => {
    const match = (h: Hit) => h.title.toLowerCase().includes(q);
    const settingRoutes: RouteName[] = ['settings', 'language', 'role', 'backup', 'privacy', 'help', 'about'];
    return [
      { id: 'tool', hits: toolsForRole(role).map((x): Hit => ({ key: x.id, title: t(`tools.${x.id}.title`), icon: x.icon, go: () => navigate(x.route) })) },
      { id: 'calculator', hits: CALC_IDS.map((id): Hit => ({ key: id, title: t(`calculators.${id}`), icon: 'calculator', go: () => navigate('calcDetail', { id }) })) },
      { id: 'project', hits: (projects.data ?? []).map((p): Hit => ({ key: p.id, title: p.name, icon: 'folder', go: () => navigate('projectDetail', { id: p.id }) })) },
      { id: 'setting', hits: settingRoutes.map((r): Hit => ({ key: r, title: t(`${r}.title` as 'settings.title'), icon: 'settings', go: () => navigate(r as 'settings') })) },
    ].map((g) => ({ ...g, hits: g.hits.filter(match) })).filter((g) => g.hits.length > 0);
  }, [q, role, projects.data, t]);

  const count = groups.reduce((n, g) => n + g.hits.length, 0);
  return (
    <Screen title={t('search.title')}>
      <SearchField value={query} onChange={setQuery} placeholder={t('search.placeholder')} autoFocus />
      {projects.error && <Notice tone="warning">{t('search.projectsError')}</Notice>}
      {!q && <EmptyState compact icon="search" title={t('search.hintTitle')} description={t('search.hintBody')} />}
      {q && count === 0 && <EmptyState compact icon="search" title={t('search.emptyTitle')} description={t('search.emptyBody', { query })} />}
      {q && count > 0 && <p className="text-muted">{t('search.results', { count })}</p>}
      {q && groups.map((g) => (
        <ListGroup key={g.id} title={t(`search.groups.${g.id}` as 'search.groups.tool')}>
          {g.hits.map((h) => <ListItem key={h.key} icon={h.icon} title={h.title} chevron onPress={h.go} />)}
        </ListGroup>
      ))}
    </Screen>
  );
}

/* ---------- notifications ---------- */

export function Notifications() {
  const t = useT(shellI18n);
  const { data, error } = useLiveQuery(() => notificationsRepo.findAll(), [notificationsRepo]);
  const list = data ?? [];

  const markAll = async () => {
    await Promise.all(list.filter((n) => !n.read).map((n) => notificationsRepo.update(n.id, { read: true })));
    toast.success(t('notifications.markedRead'));
  };
  const clearAll = async () => {
    const ok = await confirmDialog({ title: t('notifications.clearTitle'), message: t('notifications.clearMessage'), tone: 'danger', confirmLabel: t('notifications.clearAll') });
    if (!ok) return;
    await Promise.all(list.map((n) => notificationsRepo.delete(n.id)));
    toast.success(t('notifications.cleared'));
  };
  const open = (n: (typeof list)[number]) => {
    void notificationsRepo.update(n.id, { read: true });
    if (!n.link) return;
    try {
      navigate(n.link.route as 'home', n.link.params as never);
    } catch {
      toast.error(t('notifications.linkMissing'));
    }
  };

  return (
    <Screen
      title={t('notifications.title')}
      actions={list.length > 0 ? <IconButton icon="trash" label={t('notifications.clearAll')} onClick={() => void clearAll()} /> : undefined}
    >
      {error && <Notice tone="danger">{t('notifications.error')}</Notice>}
      {data && list.length === 0 && <EmptyState icon="bell" title={t('notifications.emptyTitle')} description={t('notifications.emptyBody')} />}
      {list.some((n) => !n.read) && <Button variant="ghost" onClick={() => void markAll()}>{t('notifications.markAllRead')}</Button>}
      {list.length > 0 && (
        <ListGroup>
          {list.map((n) => (
            <ListItem
              key={n.id}
              icon={n.read ? 'bell' : 'info'}
              title={n.read ? n.title : `${n.title} · ${t('notifications.unread')}`}
              subtitle={n.body}
              onPress={() => open(n)}
              trailing={<IconButton icon="close" size="sm" label={t('notifications.delete')} onClick={(e) => { e.stopPropagation(); void notificationsRepo.delete(n.id); }} />}
            />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}

/* ---------- profile ---------- */

export function Profile() {
  const t = useT(shellI18n);
  const tc = useT(common);
  const { data: profile } = useProfile();
  const theme = useSettings((s) => s.theme);
  const [form, setForm] = useState<{ name: string; phone: string; city: string } | null>(null);
  const [signedIn, setSignedIn] = useState(() => Boolean(authToken.get()));
  const avatarUrl = useAvatarUrl(profile?.avatarMediaId);

  const pickAvatar = async (camera: boolean) => {
    const permission = await ensurePermission(camera ? 'camera' : 'photos');
    if (permission === 'denied') toast.error(permissionDeniedMessage());
    if (permission !== 'granted') return;
    const file = await pickFile(AVATAR_TYPES.join(','), camera ? { capture: 'user' } : {});
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error(t('profile.avatar.invalid'));
      return;
    }
    try {
      await setAvatar(file);
      toast.success(t('profile.avatar.saved'));
    } catch {
      toast.error(t('profile.avatar.error'));
    }
  };

  const removeAvatar = async () => {
    try {
      await setAvatar(null);
      toast.success(t('profile.avatar.removed'));
    } catch {
      toast.error(t('profile.avatar.error'));
    }
  };

  const signOut = async () => {
    const ok = await confirmDialog({ title: t('profile.account.signOutTitle'), message: t('profile.account.signOutMessage'), confirmLabel: t('profile.account.signOut') });
    if (!ok) return;
    if (signedIn) logout();
    setSignedIn(false);
    toast.success(t('profile.account.signedOut'));
    // Local projects stay; the user returns to the welcome flow.
    updateSettings({ onboardingDone: false });
    resetTo('onboarding');
  };

  const save = async () => {
    if (!form) return;
    await saveProfile(form);
    setForm(null);
    toast.success(t('profile.saved'));
  };

  return (
    <Screen title={t('profile.title')}>
      <Card>
        <div className="row">
          {avatarUrl ? (
            <img src={avatarUrl} alt={t('profile.avatar.title')} width={48} height={48} style={{ borderRadius: '50%', objectFit: 'cover' }} />
          ) : (
            <LogoMark size={48} />
          )}
          <div>
            <h2>{profile?.name || t('profile.guest')}</h2>
            <small className="text-muted">{[profile?.phone, profile?.city].filter(Boolean).join(' · ') || t('profile.localOnly')}</small>
          </div>
        </div>
        <div className="row row--wrap">
          <Button size="sm" variant="outline" icon="camera" onClick={() => void pickAvatar(true)}>{t('profile.avatar.take')}</Button>
          <Button size="sm" variant="outline" icon="image" onClick={() => void pickAvatar(false)}>{t('profile.avatar.choose')}</Button>
          {profile?.avatarMediaId && <Button size="sm" variant="ghost" onClick={() => void removeAvatar()}>{t('profile.avatar.remove')}</Button>}
        </div>
        {form ? (
          <div className="stack">
            <TextField label={t('profile.name')} placeholder={t('profile.namePlaceholder')} value={form.name} onChange={(name) => setForm({ ...form, name })} />
            <TextField label={t('profile.phone')} placeholder={t('profile.phonePlaceholder')} type="tel" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
            <TextField label={t('profile.city')} placeholder={t('profile.cityPlaceholder')} value={form.city} onChange={(city) => setForm({ ...form, city })} />
            <div className="row">
              <Button onClick={() => void save()} disabled={!form.name.trim()}>{tc('action.save')}</Button>
              <Button variant="ghost" onClick={() => setForm(null)}>{tc('action.cancel')}</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" icon="edit" onClick={() => setForm({ name: profile?.name ?? '', phone: profile?.phone ?? '', city: profile?.city ?? '' })}>
            {t('profile.edit')}
          </Button>
        )}
      </Card>
      <ListGroup title={t('profile.sections.mine')}>
        <ListItem icon="folder" title={t('profile.links.projects')} chevron onPress={() => navigate('projects')} />
        <ListItem icon="calculator" title={t('profile.links.calculations')} chevron onPress={() => navigate('savedCalculations')} />
        <ListItem icon="video" title={t('profile.links.videos')} chevron onPress={() => navigate('savedVideos')} />
        <ListItem icon="bell" title={t('profile.links.notifications')} chevron onPress={() => navigate('notifications')} />
      </ListGroup>
      <ListGroup title={t('profile.sections.app')}>
        <ListItem icon="settings" title={t('profile.links.settings')} chevron onPress={() => navigate('settings')} />
        <ListItem icon="globe" title={t('profile.links.language')} chevron onPress={() => navigate('language')} />
        <ListItem icon="moon" title={t('profile.links.darkMode')} trailing={<Switch checked={theme === 'dark'} label={t('profile.links.darkMode')} onChange={(on) => updateSettings({ theme: on ? 'dark' : 'light' })} />} />
        <ListItem icon="users" title={t('profile.links.role')} chevron onPress={() => navigate('role')} />
        <ListItem icon="backup" title={t('profile.links.backup')} chevron onPress={() => navigate('backup')} />
      </ListGroup>
      <ListGroup title={t('profile.sections.support')}>
        <ListItem icon="help" title={t('profile.links.help')} chevron onPress={() => navigate('help')} />
        <ListItem icon="shield" title={t('profile.links.privacy')} chevron onPress={() => navigate('privacy')} />
        <ListItem icon="info" title={t('profile.links.about')} chevron onPress={() => navigate('about')} />
      </ListGroup>
      <ListGroup title={t('profile.sections.account')}>
        {!signedIn && (
          <ListItem icon="user" title={t('profile.account.signIn')} subtitle={t('profile.account.signInHint')} chevron onPress={() => navigate('login')} />
        )}
        <ListItem icon="logout" title={t('profile.account.signOut')} onPress={() => void signOut()} />

      </ListGroup>
    </Screen>
  );
}

/* ---------- settings ---------- */

export function Settings() {
  const t = useT(shellI18n);
  const tc = useT(common);
  const s = useSettings();
  const [server, setServer] = useState(s.serverUrl);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState('');
  const [usd, setUsd] = useState(s.rates.USD?.toString() ?? '');
  const [rub, setRub] = useState(s.rates.RUB?.toString() ?? '');

  const saveServer = () => {
    const url = server.trim().replace(/\/+$/, '');
    updateSettings({ serverUrl: url });
    setHealth(null);
    toast.success(url ? t('settings.server.saved') : t('settings.server.cleared'));
  };
  const test = async () => {
    setHealth(null);
    setHealthError('');
    if (!s.serverUrl) return setHealthError(t('settings.server.notSet'));
    try {
      setHealth(await checkHealth());
    } catch (e) {
      setHealthError(apiErrorMessage(e));
    }
  };
  const rate = (v: string) => (Number(v) > 0 ? Number(v) : null);
  const saveRates = () => {
    const rates = { USD: rate(usd), RUB: rate(rub) };
    updateSettings({ rates });
    toast.success(rates.USD || rates.RUB ? t('settings.rates.saved') : t('settings.rates.cleared'));
  };

  return (
    <Screen title={t('settings.title')}>
      <SectionHeader title={t('settings.sections.appearance')} />
      <Select label={t('settings.language')} value={s.language} onChange={(language) => updateSettings({ language })} options={(['uz', 'ru', 'en'] as const).map((v) => ({ value: v, label: tc(`lang.${v}`) }))} />
      <Select label={t('settings.theme')} value={s.theme} onChange={(theme) => updateSettings({ theme })} options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: tc(`theme.${v}`) }))} />
      <Select label={t('settings.graphics.label')} hint={t('settings.graphics.hint')} value={s.graphics} onChange={(graphics) => updateSettings({ graphics })} options={(['auto', 'low', 'medium', 'high'] as const).map((v) => ({ value: v, label: tc(`quality.${v}`) }))} />

      <SectionHeader title={t('settings.sections.units')} />
      <Select label={t('settings.units.label')} value={s.units} onChange={(units) => updateSettings({ units })} options={(['metric', 'imperial'] as const).map((v) => ({ value: v, label: t(`settings.units.${v}`) }))} />
      <Select label={t('settings.currency.label')} hint={t('settings.currency.hint')} value={s.currency} onChange={(currency) => updateSettings({ currency })} options={(['UZS', 'USD', 'RUB'] as const).map((v) => ({ value: v, label: tc(`currency.${v}`) }))} />
      <Card>
        <h3>{t('settings.rates.title')}</h3>
        <TextField label={t('settings.rates.usd')} type="number" inputMode="decimal" value={usd} onChange={setUsd} />
        <TextField label={t('settings.rates.rub')} type="number" inputMode="decimal" value={rub} onChange={setRub} />
        <p className="text-muted">{s.rates.USD || s.rates.RUB ? t('settings.rates.hint') : t('settings.rates.missing')}</p>
        <Button variant="outline" onClick={saveRates}>{t('settings.rates.save')}</Button>
      </Card>

      <SectionHeader title={t('settings.sections.behaviour')} />
      <ListGroup>
        <ListItem icon="offline" title={t('settings.offline.label')} subtitle={t('settings.offline.hint')} trailing={<Switch checked={s.offlineMode} label={t('settings.offline.label')} onChange={(offlineMode) => updateSettings({ offlineMode })} />} />
        <ListItem icon="phone" title={t('settings.haptics.label')} subtitle={t('settings.haptics.hint')} trailing={<Switch checked={s.haptics} label={t('settings.haptics.label')} onChange={(haptics) => updateSettings({ haptics })} />} />
      </ListGroup>

      <SectionHeader title={t('settings.sections.server')} />
      <Card>
        <TextField label={t('settings.server.label')} hint={t('settings.server.hint')} type="url" inputMode="url" placeholder="https://" value={server} onChange={setServer} />
        {server.trim().startsWith('http://') && <Notice tone="warning">{t('settings.server.httpWarning')}</Notice>}
        <div className="row">
          <Button variant="outline" onClick={saveServer}>{t('settings.server.save')}</Button>
          <Button variant="ghost" icon="server" onClick={() => void test()}>{t('settings.server.test')}</Button>
        </div>
        {healthError && <Notice tone="danger">{healthError}</Notice>}
        {health && (
          <>
            <Notice tone="success">{t('settings.server.ok', { version: health.version })}</Notice>
            <ListGroup title={t('settings.server.integrationsTitle')}>
              {INTEGRATIONS.map((k) => {
                const ok = Boolean(health.integrations[k]?.configured);
                return <ListItem key={k} icon={ok ? 'checkCircle' : 'xCircle'} title={t(`settings.server.integration.${k}`)} subtitle={ok ? t('settings.server.configured') : t('settings.server.notConfigured')} />;
              })}
            </ListGroup>
          </>
        )}
      </Card>

      <SectionHeader title={t('settings.sections.data')} />
      <ListGroup>
        <ListItem icon="backup" title={t('settings.links.backup')} chevron onPress={() => navigate('backup')} />
        <ListItem icon="shield" title={t('settings.links.privacy')} chevron onPress={() => navigate('privacy')} />
        <ListItem icon="users" title={t('settings.links.role')} chevron onPress={() => navigate('role')} />
      </ListGroup>
      <SectionHeader title={t('settings.sections.info')} />
      <ListGroup>
        <ListItem icon="help" title={t('settings.links.help')} chevron onPress={() => navigate('help')} />
        <ListItem icon="info" title={t('settings.links.about')} chevron onPress={() => navigate('about')} />
      </ListGroup>
    </Screen>
  );
}

export function Language() {
  const t = useT(shellI18n);
  const lang = useSettings((s) => s.language);
  return (
    <Screen title={t('language.title')}>
      <p className="text-muted">{t('language.subtitle')}</p>
      <LanguagePicker value={lang} onChange={(language) => { updateSettings({ language }); toast.success(t('language.changed')); }} />
    </Screen>
  );
}

export function Role() {
  const t = useT(shellI18n);
  const role = useSettings((s) => s.role);
  const pick = async (r: UserRole | null) => {
    await setUserRole(r);
    toast.success(t('role.changed'));
  };
  return (
    <Screen title={t('role.title')}>
      <p className="text-muted">{t('role.subtitle')}</p>
      <RolePicker value={role} onChange={(r) => void pick(r)} />
      {role && <Button variant="ghost" onClick={() => void pick(null)}>{t('role.clear')}</Button>}
    </Screen>
  );
}

/* ---------- backup ---------- */

const kb = (bytes: number) => `${formatInteger(Math.max(1, Math.round(bytes / 1024)))} KB`;

export function Backup() {
  const t = useT(shellI18n);
  const [ready, setReady] = useState<{ blob: Blob; summary: BackupSummary } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [withSettings, setWithSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileName = () => `usta360-backup-${new Date().toISOString().slice(0, 10)}.json`;

  const create = async () => {
    setBusy(true);
    try {
      setReady(await exportBackup());
    } catch {
      toast.error(t('backup.export.error'));
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    if (!ready) return;
    if ((await shareFile(ready.blob, fileName(), t('backup.title'))) === 'shared') toast.success(t('backup.export.shared'));
  };
  const save = async () => {
    if (!ready) return;
    const saved = await saveBlob(ready.blob, fileName());
    toast.success(saved.displayPath);
  };
  const restore = async () => {
    if (!file) return;
    const ok = await confirmDialog({ title: t('backup.restore.confirmTitle'), message: t('backup.restore.confirmMessage', { count: '…' }), tone: 'danger', confirmLabel: t('backup.restore.apply') });
    if (!ok) return;
    setBusy(true);
    try {
      const summary = await restoreBackup(file, { restoreSettings: withSettings });
      const count = Object.values(summary.counts).reduce((a, b) => a + b, 0);
      toast.success(t('backup.restore.done', { count }));
      setFile(null);
    } catch (e) {
      const code = e instanceof BackupError ? e.code : 'write_failed';
      toast.error(t(`backup.restore.errors.${code}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('backup.title')}>
      <p className="text-muted">{t('backup.intro')}</p>
      <Card>
        <h3>{t('backup.export.title')}</h3>
        <p className="text-muted">{t('backup.export.body')}</p>
        {!ready && <Button icon="backup" loading={busy} onClick={() => void create()}>{t('backup.export.create')}</Button>}
        {ready && (
          <>
            <Notice tone="success">{t('backup.export.ready', { size: kb(ready.blob.size) })}</Notice>
            <ListGroup>
              {(Object.keys(uz.backup.stores) as (keyof typeof uz.backup.stores)[]).map((k) => (
                <ListItem key={k} title={t(`backup.stores.${k}`)} trailing={formatInteger(ready.summary.counts[k] ?? 0)} />
              ))}
            </ListGroup>
            <div className="row">
              <Button icon="download" variant="outline" onClick={() => void save()}>{t('backup.export.save')}</Button>
              <Button icon="share" onClick={() => void share()}>{t('backup.export.share')}</Button>
            </div>
          </>
        )}
      </Card>
      <Card>
        <h3>{t('backup.restore.title')}</h3>
        <p className="text-muted">{t('backup.restore.body')}</p>
        <Button icon="restore" variant="outline" onClick={() => void pickFile('application/json,.json').then(setFile)}>{t('backup.restore.pick')}</Button>
        {file && (
          <>
            <p>{file.name} · {kb(file.size)} · {t('backup.restore.fileInfo', { date: formatDate(file.lastModified) })}</p>
            <ListItem title={t('backup.restore.restoreSettings')} subtitle={t('backup.restore.restoreSettingsHint')} trailing={<Switch checked={withSettings} label={t('backup.restore.restoreSettings')} onChange={setWithSettings} />} />
            <Button variant="danger" loading={busy} onClick={() => void restore()}>{t('backup.restore.apply')}</Button>
          </>
        )}
      </Card>
    </Screen>
  );
}

/* ---------- privacy / help / about ---------- */

async function wipeEverything(): Promise<void> {
  const db = await getDB();
  await Promise.all(STORE_NAMES.map((store) => db.clear(store)));
  updateSettings({ ...DEFAULT_SETTINGS });
}

export function Privacy() {
  const t = useT(shellI18n);
  const remove = async () => {
    const ok = await confirmDialog({ title: t('privacy.delete.confirmTitle'), message: t('privacy.delete.confirmMessage'), tone: 'danger', confirmLabel: t('privacy.delete.confirmLabel'), icon: 'warning' });
    if (!ok) return;
    try {
      await wipeEverything();
      toast.success(t('privacy.delete.done'));
      resetTo('onboarding');
    } catch {
      toast.error(t('privacy.delete.error'));
    }
  };
  return (
    <Screen title={t('privacy.title')}>
      <p>{t('privacy.intro')}</p>
      <Card>
        <h3>{t('privacy.local.title')}</h3>
        <p className="text-muted">{t('privacy.local.body')}</p>
        <ul>{(Object.keys(uz.backup.stores) as (keyof typeof uz.backup.stores)[]).map((k) => <li key={k}>{t(`backup.stores.${k}`)}</li>)}</ul>
      </Card>
      <Card><h3>{t('privacy.server.title')}</h3><p className="text-muted">{t('privacy.server.body')}</p></Card>
      <Card><h3>{t('privacy.permissions.title')}</h3><p className="text-muted">{t('privacy.permissions.body')}</p></Card>
      <Card>
        <h3>{t('privacy.delete.title')}</h3>
        <p className="text-muted">{t('privacy.delete.body')}</p>
        <Button variant="danger" icon="trash" onClick={() => void remove()}>{t('privacy.delete.button')}</Button>
      </Card>
    </Screen>
  );
}

export function Help() {
  const t = useT(shellI18n);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen title={t('help.title')}>
      <p className="text-muted">{t('help.intro')}</p>
      {FAQ_IDS.map((id) => (
        <Card key={id} onPress={() => setOpen(open === id ? null : id)} aria-expanded={open === id}>
          <strong>{t(`help.faq.${id}.q`)}</strong>
          {open === id && <p>{t(`help.faq.${id}.a`)}</p>}
        </Card>
      ))}
    </Screen>
  );
}

export function About() {
  const t = useT(shellI18n);
  const tc = useT(common);
  return (
    <Screen title={t('about.title')}>
      <Card>
        <Logo textSize={28} />
        <p>{t('about.tagline')}</p>
        <small className="text-muted">{t('about.version', { version: APP_VERSION })}</small>
      </Card>
      <p>{t('about.description')}</p>
      <Card><h3>{t('about.offline.title')}</h3><p className="text-muted">{t('about.offline.body')}</p></Card>
      <Card><h3>{t('about.online.title')}</h3><p className="text-muted">{t('about.online.body')}</p></Card>
      <SectionHeader title={t('about.disclaimers')} />
      <Notice tone="warning">{tc('disclaimer.engineering')}</Notice>
      <Notice tone="warning">{tc('disclaimer.measurement')}</Notice>
      <Notice tone="warning">{tc('disclaimer.ai')}</Notice>
      <Card><h3>{t('about.libraries.title')}</h3><p className="text-muted">{t('about.libraries.body')}</p></Card>
      <Button variant="ghost" onClick={goBack}>{tc('action.back')}</Button>
    </Screen>
  );
}
