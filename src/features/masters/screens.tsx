import { useEffect, useState } from 'react';
import { ApiError, authToken, isBackendConfigured } from '../../core/api';
import { useFormat } from '../../core/format';
import { common, useT } from '../../core/i18n';
import { goBack, navigate, useParams } from '../../core/router';
import { Badge, Button, Card, EmptyState, ListGroup, ListItem, Notice, NumberField, PageSkeleton, Screen, SearchField, SectionHeader, Segmented, Select, TextField, toast } from '../../core/ui';
import { addReview, authStatus, deletePhoto, getMaster, MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_TYPES, photoUrl, uploadPhoto, getMe, getOwnMaster, listMasters, login, logout, mastersErrorMessage, PROFESSIONS, REGIONS, register, saveOwnMaster, type MasterDetail, type MasterFilter, type MasterInput, type MasterSort, type MasterSummary, type User } from './api';
import { mastersI18n } from './i18n';
import { pickFile } from '../../core/files';

const SORTS: readonly MasterSort[] = ['rating', 'experience', 'recent'];
const SEARCH_DEBOUNCE_MS = 350;

function NotConfigured() {
  const t = useT(mastersI18n);
  const tc = useT(common);
  return <EmptyState icon="server" tone="warning" title={t('title')} description={t('notConfigured')} action={<Button onClick={() => navigate('settings')}>{tc('action.settings')}</Button>} />;
}

function Rating({ m }: { m: MasterSummary }) {
  const t = useT(mastersI18n);
  const f = useFormat();
  return m.average_rating === null ? <Badge>{t('noRating')}</Badge> : <Badge tone="warning" icon="star">{`${f.number(m.average_rating, 1)} (${m.reviews_count})`}</Badge>;
}

export function MastersList() {
  const t = useT(mastersI18n);
  const [filter, setFilter] = useState<MasterFilter>({ q: '', profession: '', region: '', sort: 'rating' });
  const [state, setState] = useState<{ items: MasterSummary[] | null; error: unknown }>({ items: null, error: null });

  useEffect(() => {
    if (!isBackendConfigured()) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      listMasters(filter, ctrl.signal).then(
        (r) => setState({ items: r.items, error: null }),
        (error: unknown) => !ctrl.signal.aborted && setState({ items: [], error }),
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [filter]);

  if (!isBackendConfigured()) return <Screen title={t('title')}><NotConfigured /></Screen>;
  const set = (patch: Partial<MasterFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const registerBtn = <Button variant="outline" icon="userPlus" block onClick={() => navigate('masterRegister')}>{authToken.get() ? t('myProfile') : t('register')}</Button>;
  return (
    <Screen title={t('title')}>
      <div className="stack">
        <SearchField value={filter.q} onChange={(q) => set({ q })} placeholder={t('search')} />
        <div className="grid-2">
          <Select label={t('form.profession')} value={filter.profession} onChange={(profession) => set({ profession })} options={[{ value: '', label: t('allProfessions') }, ...PROFESSIONS.map((p) => ({ value: p, label: t(`profession.${p}`) }))]} />
          <Select label={t('form.region')} value={filter.region} onChange={(region) => set({ region })} options={[{ value: '', label: t('allRegions') }, ...REGIONS.map((r) => ({ value: r, label: t(`region.${r}`) }))]} />
        </div>
        <Segmented block label={t('sort.rating')} value={filter.sort} onChange={(sort) => set({ sort })} options={SORTS.map((s) => ({ value: s, label: t(`sort.${s}`) }))} />
        {state.error ? <Notice tone="danger">{mastersErrorMessage(state.error)}</Notice> : null}
        {state.items === null ? (
          <PageSkeleton />
        ) : state.items.length === 0 ? (
          <EmptyState icon="masters" title={t('empty')} description={t('emptyHint')} />
        ) : (
          <ListGroup>
            {state.items.map((m) => (
              <ListItem key={m.id} icon="worker" title={m.name} subtitle={`${t(`profession.${m.profession}`)} · ${m.city}, ${t(`region.${m.region}`)} · ${t('years', { n: m.experience_years })}`} trailing={<Rating m={m} />} chevron onPress={() => navigate('masterDetail', { id: m.id })} />
            ))}
          </ListGroup>
        )}
        {registerBtn}
      </div>
    </Screen>
  );
}

export function MasterDetailScreen() {
  const t = useT(mastersI18n);
  const f = useFormat();
  const { id } = useParams<'masterDetail'>();
  const [m, setM] = useState<MasterDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [rating, setRating] = useState<'1' | '2' | '3' | '4' | '5'>('5');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isBackendConfigured()) getMaster(id).then(setM, setError);
  }, [id]);

  const send = async () => {
    setBusy(true);
    try {
      setM(await addReview(id, Number(rating), text.trim()));
      setText('');
    } catch (e) {
      toast.error(mastersErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!isBackendConfigured()) return <Screen title={t('title')}><NotConfigured /></Screen>;
  if (!m) return <Screen title={t('title')}>{error ? <Notice tone="danger">{mastersErrorMessage(error)}</Notice> : <PageSkeleton />}</Screen>;
  const canReview = !m.is_own && !m.viewer_has_reviewed;
  return (
    <Screen title={m.name} subtitle={t(`profession.${m.profession}`)}>
      <div className="stack">
        <div className="row row--wrap">
          <Rating m={m} />
          <Badge>{t(`kind.${m.kind}`)}</Badge>
          <Badge>{t('years', { n: m.experience_years })}</Badge>
        </div>
        <ListGroup>
          <ListItem icon="mapPin" title={`${m.city}, ${t(`region.${m.region}`)}`} subtitle={m.service_area || undefined} />
          {m.phone && <ListItem icon="phone" title={t('call')} trailing={m.phone} onPress={() => window.open(`tel:${m.phone}`)} />}
          {m.telegram && <ListItem icon="message" title={t('telegram')} trailing={`@${m.telegram}`} onPress={() => window.open(`https://t.me/${encodeURIComponent(m.telegram!)}`)} />}
        </ListGroup>
        {m.bio && <Card><p className="text-body">{m.bio}</p></Card>}
        {m.is_own && <Button variant="outline" icon="edit" onClick={() => navigate('masterRegister')}>{t('myProfile')}</Button>}
        <Portfolio master={m} onChange={() => getMaster(id).then(setM, (e: unknown) => toast.error(mastersErrorMessage(e)))} />
        <SectionHeader title={t('reviews', { n: m.reviews_count })} />
        {m.reviews.length === 0 && <p className="text-muted">{t('noReviews')}</p>}
        {m.reviews.map((r) => (
          <Card key={r.id}>
            <p className="text-subtitle">{'★'.repeat(r.rating)} {r.author_name}</p>
            <p className="text-body">{r.text}</p>
            <p className="text-caption text-muted">{f.date(r.created_at)}</p>
          </Card>
        ))}
        {canReview &&
          (authToken.get() ? (
            <Card>
              <div className="stack stack--sm">
                <Segmented block label={t('rating')} value={rating} onChange={setRating} options={(['1', '2', '3', '4', '5'] as const).map((v) => ({ value: v, label: `${v}★` }))} />
                <TextField label={t('reviewText')} value={text} onChange={setText} multiline maxLength={2000} />
                <Button loading={busy} disabled={!text.trim()} onClick={() => void send()}>{t('send')}</Button>
              </div>
            </Card>
          ) : (
            <Button variant="outline" icon="user" onClick={() => navigate('login')}>{t('loginToReview')}</Button>
          ))}
      </div>
    </Screen>
  );
}

/** Portfolio photos; the owner can add (type/size checked before upload) and delete them. */
function Portfolio({ master, onChange }: { master: MasterDetail; onChange: () => void }) {
  const t = useT(mastersI18n);
  const [progress, setProgress] = useState<number | null>(null);
  const photos = master.photos ?? [];
  if (!master.is_own && photos.length === 0) return null;

  const add = async () => {
    const file = await pickFile(PHOTO_TYPES.join(','));
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return void toast.error(t('err.unsupported_image_type'));
    if (file.size > MAX_PHOTO_BYTES) return void toast.error(t('err.photo_too_large'));
    setProgress(0);
    try {
      await uploadPhoto(file, setProgress);
      toast.success(t('photoAdded'));
      onChange();
    } catch (e) {
      toast.error(mastersErrorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  const remove = async (photoId: string) => {
    try {
      await deletePhoto(photoId);
      onChange();
    } catch (e) {
      toast.error(mastersErrorMessage(e));
    }
  };

  return (
    <>
      <SectionHeader title={t('photos')} />
      {photos.length === 0 && <p className="text-muted">{t('noPhotos')}</p>}
      <div className="grid-2">
        {photos.map((p) => (
          <div key={p.id} className="stack stack--sm">
            <img src={photoUrl(p.id)} alt={t('photoAlt')} loading="lazy" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 12 }} />
            {master.is_own && <Button size="sm" variant="ghost" icon="trash" onClick={() => void remove(p.id)}>{t('deletePhoto')}</Button>}
          </div>
        ))}
      </div>
      {master.is_own && photos.length < MAX_PHOTOS && (
        <Button variant="outline" icon="image" loading={progress !== null} onClick={() => void add()}>{t('addPhoto')}</Button>
      )}
    </>
  );
}

const EMPTY_FORM = { name: '', kind: 'individual', profession: 'builder', experience: '', region: 'tashkent_city', city: '', serviceArea: '', bio: '', phone: '', telegram: '' } as const;
type Form = { -readonly [K in keyof typeof EMPTY_FORM]: K extends 'kind' ? MasterInput['kind'] : K extends 'profession' ? MasterInput['profession'] : K extends 'region' ? MasterInput['region'] : string };

/** Form → API body; null when required fields are missing. */
export function toMasterInput(f: Form): MasterInput | null {
  const years = Number(f.experience);
  if (!f.name.trim() || !f.city.trim() || !Number.isInteger(years) || years < 0 || years > 70) return null;
  const opt = (s: string) => s.trim() || null;
  return { name: f.name.trim(), kind: f.kind, profession: f.profession, experience_years: years, region: f.region, city: f.city.trim(), service_area: f.serviceArea.trim(), bio: f.bio.trim(), phone: opt(f.phone), telegram: opt(f.telegram.replace(/^@/, '')) };
}

export function MasterRegisterScreen() {
  const t = useT(mastersI18n);
  const tc = useT(common);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const loggedIn = Boolean(authToken.get());

  useEffect(() => {
    if (!isBackendConfigured() || !loggedIn) return;
    getOwnMaster().then(
      (m) => setForm({ name: m.name, kind: m.kind, profession: m.profession, experience: String(m.experience_years), region: m.region, city: m.city, serviceArea: m.service_area, bio: m.bio, phone: m.phone ?? '', telegram: m.telegram ?? '' }),
      (e: unknown) => {
        if (!(e instanceof ApiError && e.status === 404)) toast.error(mastersErrorMessage(e));
        setForm({ ...EMPTY_FORM });
      },
    );
  }, [loggedIn]);

  if (!isBackendConfigured()) return <Screen title={t('register')}><NotConfigured /></Screen>;
  if (!loggedIn) return <Screen title={t('register')}><EmptyState icon="user" title={t('register')} description={t('emptyHint')} action={<Button onClick={() => navigate('login')}>{t('login')}</Button>} /></Screen>;
  if (!form) return <Screen title={t('register')}><PageSkeleton /></Screen>;

  const body = toMasterInput(form);
  const set = <K extends keyof Form>(k: K) => (v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const submit = async () => {
    if (!body) return;
    setBusy(true);
    try {
      const m = await saveOwnMaster(body);
      toast.success(t('saved'));
      navigate('masterDetail', { id: m.id }, { replace: true });
    } catch (e) {
      toast.error(mastersErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t('myProfile')}>
      <div className="stack">
        <TextField label={t('form.name')} value={form.name} onChange={set('name')} required maxLength={120} />
        <Select label={t('form.kind')} value={form.kind} onChange={set('kind')} options={(['individual', 'team'] as const).map((k) => ({ value: k, label: t(`kind.${k}`) }))} />
        <Select label={t('form.profession')} value={form.profession} onChange={set('profession')} options={PROFESSIONS.map((p) => ({ value: p, label: t(`profession.${p}`) }))} />
        <NumberField label={t('form.experience')} integer value={form.experience} onChange={set('experience')} />
        <Select label={t('form.region')} value={form.region} onChange={set('region')} options={REGIONS.map((r) => ({ value: r, label: t(`region.${r}`) }))} />
        <TextField label={t('form.city')} value={form.city} onChange={set('city')} required maxLength={80} />
        <TextField label={t('form.serviceArea')} value={form.serviceArea} onChange={set('serviceArea')} maxLength={300} />
        <TextField label={t('form.bio')} value={form.bio} onChange={set('bio')} multiline maxLength={2000} />
        <TextField label={t('form.phone')} value={form.phone} onChange={set('phone')} type="tel" maxLength={32} />
        <TextField label={t('form.telegram')} value={form.telegram} onChange={set('telegram')} maxLength={40} />
        <Button block loading={busy} disabled={!body} onClick={() => void submit()}>{tc('action.save')}</Button>
      </div>
    </Screen>
  );
}

export function LoginScreen() {
  const t = useT(mastersI18n);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [f, setF] = useState({ email: '', password: '', name: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isBackendConfigured()) return;
    authStatus().then((s) => setConfigured(s.configured), () => setConfigured(false));
    if (authToken.get()) getMe().then(setUser, () => logout());
  }, []);

  if (!isBackendConfigured()) return <Screen title={t('login')}><NotConfigured /></Screen>;
  if (configured === null) return <Screen title={t('login')}><PageSkeleton /></Screen>;
  if (!configured) return <Screen title={t('login')}><Notice tone="warning">{t('authNotConfigured')}</Notice></Screen>;
  if (user)
    return (
      <Screen title={t('login')}>
        <div className="stack">
          <Notice tone="success">{t('loggedIn', { email: user.email })}</Notice>
          <Button variant="outline" icon="logout" onClick={() => { logout(); setUser(null); }}>{t('logout')}</Button>
        </div>
      </Screen>
    );

  const valid = f.email.includes('@') && f.password.length >= (mode === 'signup' ? 8 : 1) && (mode === 'login' || f.name.trim());
  const submit = async () => {
    setBusy(true);
    try {
      setUser(mode === 'login' ? await login(f.email, f.password) : await register(f.email, f.password, f.name.trim()));
      goBack();
    } catch (e) {
      toast.error(mastersErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen title={mode === 'login' ? t('login') : t('signup')}>
      <div className="stack">
        {mode === 'signup' && <TextField label={t('fullName')} value={f.name} onChange={(name) => setF({ ...f, name })} autoComplete="name" maxLength={120} />}
        <TextField label={t('email')} type="email" value={f.email} onChange={(email) => setF({ ...f, email })} autoComplete="email" maxLength={254} />
        <TextField label={t('password')} type="password" value={f.password} onChange={(password) => setF({ ...f, password })} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} maxLength={128} />
        <Button block loading={busy} disabled={!valid} onClick={() => void submit()}>{mode === 'login' ? t('login') : t('signup')}</Button>
        <Button variant="ghost" block onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? t('noAccount') : t('haveAccount')}</Button>
      </div>
    </Screen>
  );
}
