# USTA360 — Architecture & shared contract

> 10 feature agents build on this in parallel. Read it fully, then skim `src/core` before writing code.
> Authoritative product spec: `docs/SPEC.md` (Uzbek). Design reference: `docs/design-reference.webp` (numbers in it are examples only).

## 1. Stack

| Layer | Choice |
|---|---|
| App | Vite 8 + React 19 + TypeScript 7 (strict, `noUncheckedIndexedAccess`) |
| Native shell | Capacitor 8 (Android only), `appId uz.usta360.app`, `androidScheme https` |
| 3D | three.js 0.187 (lazy-loaded, only inside 3D screens) |
| Storage | IndexedDB via `idb` (typed repositories), settings in `localStorage` |
| Export | `jspdf` (PDF), `write-excel-file` (XLSX), `mediabunny` (MP4 via WebCodecs) |
| Font | Manrope Variable (`@fontsource-variable/manrope`, bundled, Latin-ext + Cyrillic) |
| Tests | Vitest 5 + jsdom + @testing-library/react + fake-indexeddb |
| Backend | Python 3.14 FastAPI (`backend/`), secrets only in `backend/.env` |

No UI framework, router, state or chart library — we own them (`src/core`). **Do not add dependencies**; ask via `coreChangeRequests`.

Scripts: `npm run dev | build | typecheck | test | cap:sync`. Backend: `backend/.venv/Scripts/python -m pytest` (from `backend/`).

## 2. Folder layout

```
src/
  main.tsx                 entry: fonts, CSS, theme before first paint, <App/>
  app/App.tsx              providers-free shell: OfflineBanner, RouterOutlet, BottomNav, ToastHost, DialogHost, Splash
  app/global.css           base styles, page transitions, layout utilities (.stack, .row, .grid-2, .text-*)
  core/                    SHARED CONTRACT (foundation-owned; request changes, don't edit)
    routes.ts              route table + typed params
    router/                stack router, Outlet with transitions, back handling, hooks
    i18n/                  engine (defineNamespace/useT/translate) + common namespace
    theme/                 tokens.css (design tokens light/dark), theme.ts (apply/sync/cssVar)
    settings.ts            persisted settings store
    store.ts               createStore/useStore/createPersistedStore/storage
    db/                    IndexedDB schema, repositories, useLiveQuery, backup/restore
    model.ts geometry.ts   HouseModel types + pure geometry helpers
    ui/                    UI kit (+ ui.css, ui-forms.css, ui-overlays.css)
    icons/                 the single stroke icon set (<Icon name=…/>)
    brand/                 <Logo/>, <LogoMark/>
    api.ts                 backend client + typed errors
    format.ts units.ts validation.ts haptics.ts share.ts files.ts network.ts permissions.ts native.ts graphics.ts feature.ts
    __tests__/             core unit tests
  features/
    registry.ts            imports every feature's index.ts → SCREENS map
    <feature>/index.ts     FeatureModule { id, screens, i18n }
    <feature>/i18n.ts      the feature's namespace
    <feature>/__tests__/   the feature's vitest tests
  test/setup.ts            vitest setup (fake-indexeddb, matchMedia)
backend/                   FastAPI app (see §14)
android/                   Capacitor Android project (native agent)
scripts/gen-android-assets.mjs   launcher/splash PNGs via headless Chrome
```

## 3. Ownership (edit ONLY your files)

| Agent | Owns |
|---|---|
| **foundation** | `src/core/**`, `src/app/**`, `src/main.tsx`, `src/features/registry.ts`, root configs, `docs/ARCHITECTURE.md`, `scripts/` |
| **shell** | `src/features/shell/**` — splash (`Splash.tsx`, keep `onDone` contract), onboarding ×4, language, role, home, search, notifications, profile, settings, backup/restore, help, privacy, about |
| **calc** | `src/features/calc/**` — Usta PRO hub, 35 calculators, result, saved calculations |
| **studio** | `src/features/studio/**` — 3D Studio hub, 2D plan editor, 3D editor, templates; public API `studio/api.ts` |
| **library** | `src/features/library/**` — 3D furniture + materials library; public API `library/api.ts` |
| **tour** | `src/features/tour/**` — virtual walk, panorama, screenshot, MP4 export, saved videos; public API `tour/api.ts` |
| **scan** | `src/features/scan/**`, `backend/app/scan/**`, `backend/app/routers/scan.py` |
| **ai** | `src/features/ai/**`, `backend/app/routers/ai.py`, `backend/app/ai/**` |
| **estimate** | `src/features/estimate/**`, `src/features/materials/**` — smeta, charts, PDF/Excel, materials market, `quantities.ts`, `api.ts` |
| **projects** | `src/features/projects/**`, `src/features/masters/**`, `backend/app/routers/masters.py`, `backend/app/routers/auth.py`, `backend/app/masters/**` |
| **native** | `android/**`, `capacitor.config.ts`, `src/core/native.ts`, `src/features/measure/**` (Aqlli metr) |

Every agent appends its own section to `docs/INTEGRATIONS.md` for external services it needs. Backend shared files (`backend/app/main.py`, `config.py`, `storage.py`, `requirements.txt`, `.env.example`) are foundation-owned: add settings/requirements via `coreChangeRequests` (new env vars: say name + purpose).

## 4. Routes (`src/core/routes.ts`)

Hash routes. `nav: true` = tab root (bottom nav visible). Owner = feature id providing the screen.

| name | path | owner | tab |
|---|---|---|---|
| home | `/` | shell | home (nav) |
| search | `/search` | shell | home |
| notifications | `/notifications` | shell | home |
| onboarding | `/onboarding` | shell | home |
| language | `/language` | shell | profile |
| role | `/role` | shell | profile |
| profile | `/profile` | shell | profile (nav) |
| settings | `/settings` | shell | profile |
| backup | `/backup` | shell | profile |
| help | `/help` | shell | profile |
| privacy | `/privacy` | shell | profile |
| about | `/about` | shell | profile |
| calcHub | `/calc` | calc | calc (nav) |
| calcDetail | `/calc/:id` | calc | calc |
| calcResult | `/calc/:id/result` | calc | calc |
| savedCalculations | `/calculations` | calc | profile |
| studioHub | `/studio` | studio | studio (nav) |
| studioEditor | `/studio/editor/:projectId` | studio | studio |
| studioTemplates | `/studio/templates` | studio | studio |
| library | `/library` | library | studio |
| tour | `/tour/:projectId` | tour | studio |
| savedVideos | `/videos` | tour | profile |
| scanHub | `/scan` | scan | home |
| scanRecord | `/scan/record` | scan | home |
| scanUpload | `/scan/upload` | scan | home |
| scanJob | `/scan/job/:jobId` | scan | home |
| scanResult | `/scan/result/:jobId` | scan | home |
| aiArchitect | `/ai/architect` | ai | home |
| aiArchitectResult | `/ai/architect/result` | ai | home |
| aiRemont | `/ai/remont` | ai | home |
| estimates | `/estimates` | estimate | home |
| estimateDetail | `/estimates/:id` | estimate | home |
| materials | `/materials` | estimate | home |
| materialDetail | `/materials/:id` | estimate | home |
| projects | `/projects` | projects | projects (nav) |
| projectNew | `/projects/new` (step 1: type) | projects | projects |
| projectNewDetails | `/projects/new/:type` (step 2: name/area/floors) | projects | projects |
| projectNewSuccess | `/projects/created/:id` (step 3) | projects | projects |
| projectDetail | `/project/:id` | projects | projects |
| progress | `/progress/:projectId` | projects | projects |
| masters | `/masters` | projects | home |
| masterDetail | `/master/:id` | projects | home |
| masterRegister | `/masters/register` | projects | home |
| login | `/login` | projects | profile |
| measure | `/measure` | native | calc |
| measureManual | `/measure/manual` | native | calc |
| measurements | `/measurements` | native | calc |

Extra state goes in the query string (`navigate('aiArchitectResult', {}, { query: { id } })`) or in IndexedDB — never in memory only, because only the top screen stays mounted.

## 5. Router (`src/core/router`)

```ts
import { navigate, goBack, resetTo, switchTab, useParams, useQuery, useRoute, useBackHandler } from '../../core/router';
navigate('calcDetail', { id: 'brick' });                 // typed params (required when the path has :params)
navigate('projectNewSuccess', { id }, { replace: true }); // wizard steps: replace
navigate('aiArchitectResult', {}, { query: { id } });
resetTo('home');                                          // clear stack (after onboarding)
const { id } = useParams<'calcDetail'>();
useBackHandler(() => { if (dirty) { askSave(); return; } return false; }, enabled); // return false = not handled
```

- Stack in memory; URL mirrors the top via `history.replaceState` (no reload state). Screens receive `{ params, query }` props too.
- **Only the top screen is mounted.** Form drafts that must survive navigation → keep in a `createStore` module store or IndexedDB.
- Transitions: push = slide from right, pop = reverse, tab/reset/replace = fade. `prefers-reduced-motion` → none.
- Scroll position of each stack entry is restored automatically (the scrolling element is `section.page`).
- **Android back** (`@capacitor/app` `backButton`) and browser back both call `handleBack()`: registered back handlers (newest first: sheets, modals, dialogs auto-register) → pop stack → non-home root goes to home → on home/onboarding the "exit?" dialog (`App.exitApp`).
- `switchTab(tab)` makes the stack `[home, tabRoot]`, so back from any tab lands on home.
- Pages create a containing block (`will-change: transform`): use `Screen`'s `footer` (sticky) instead of `position: fixed` inside screens; overlays use portals (Sheet/Modal) and are fine.

## 6. Feature module contract

```ts
// src/features/<f>/index.ts
export const calcFeature: FeatureModule = {
  id: 'calc',
  i18n: [calcI18n],
  screens: { calcHub: lazy(() => import('./screens/CalcHubScreen')), calcDetail: lazy(...), ... },
};
```
- Screens are `default` exports, lazy-loaded (`React.lazy`). A unit test enforces: every route has exactly one screen, registered by its `owner`.
- Feature-internal code imports only `src/core/**` and other features' **public API files** (`studio/api.ts`, `library/api.ts`, `estimate/api.ts`, `estimate/quantities.ts`, `tour/api.ts`) — never their internals.
- The stub `Placeholder.tsx` in every feature must disappear once all its routes are implemented.
- Adding a feature: create the folder with `index.ts` + `i18n.ts`, add routes to `routes.ts` (core change request), list it in `features/registry.ts`.

## 7. i18n (`src/core/i18n`)

```ts
// features/calc/i18n.ts
export const calcI18n = defineNamespace('calc', {
  uz: { title: 'Usta PRO', brick: { count: { other: '{count} ta gʻisht' } } },
  ru: { title: 'Usta PRO', brick: { count: { one: '{count} кирпич', few: '{count} кирпича', many: '{count} кирпичей', other: '{count} кирпича' } } },
  en: { title: 'Usta PRO', brick: { count: { one: '{count} brick', other: '{count} bricks' } } },
});
const t = useT(calcI18n);           // typed keys: t('brick.count', { count: 12 })
const tc = useT(common);            // shared: actions, validation, errors, units, disclaimers
translate(calcI18n, 'title');       // outside React
```
- `uz` (default, **Latin with ʻ U+02BB** in oʻ/gʻ, and ʼ U+02BC for tutuq belgisi: maʼlumot) is the source of truth; TypeScript forces ru/en to have the same keys.
- `{param}` interpolation; plurals = object with Intl.PluralRules categories (`other` required), chosen by `params.count`.
- Fallback uz → key. No hardcoded UI strings anywhere (aria-labels too).
- `common` namespace (`src/core/i18n/common.ts`): `nav.*`, `action.*` (save, cancel, delete, edit, add, back, close, done, next, retry, share, confirm, search, create, open, apply, reset, copy, archive, unarchive, export, exportPdf, exportExcel, saveToDevice, settings, …), `state.*`, `validation.*`, `error.*`, `exit.*`, `confirmDelete.{title,message}`, `offline.*`, `permission.*`, `disclaimer.{engineering,measurement,ai}`, `unit.*`, `currency.*`, `theme.*`, `quality.*`, `lang.*`, `time.*`, `a11y.*`.
- Language lives in settings (`useLang()`); `<html lang>` follows it.

## 8. Formatting, units, validation

- `useFormat()` → `{ number, integer, percent, money, date, dateTime, relative, fileSize, duration }` bound to the language/currency. Non-React: `formatNumber`, `formatMoney`, … from `core/format.ts`. Non-finite → "—".
- **Money is stored in UZS everywhere.** `formatMoney(uzs)` shows the user's display currency only when the user entered a rate (`settings.rates`); otherwise so'm. There are no live/fake rates.
- `core/units.ts`: internal values are SI (m, m², m³, kg). `convert(v, from, to)` (throws on mismatched quantities), `displayUnit/toDisplay/fromDisplay(…, settings.units)`. Units: mm cm m km in ft yd mi · cm2 m2 ha **sotix** ft2 yd2 acre · cm3 l m3 ft3 yd3 gal · g kg t lb. Labels: `t('unit.m2')` from common.
- `core/validation.ts`: `parseDecimal` (comma or point, spaces), `validateNumber(raw, { required, allowNegative, allowZero, integer, min, max })` → `{ ok, value } | { ok: false, error }`, `safeDivide` (null on /0), `validateUrl`, `validateText`, `validatePhoneUz`, `validationMessage(error)` (localized).

## 9. Settings (`src/core/settings.ts`)

`useSettings()` / `useSettings(s => s.language)`, `getSettings()`, `updateSettings(patch)`; persisted in localStorage (`usta360.settings.v1`, sanitized on load).

| key | type | default |
|---|---|---|
| language | `'uz' \| 'ru' \| 'en'` | `uz` |
| theme | `'light' \| 'dark' \| 'system'` | `system` |
| units | `'metric' \| 'imperial'` | `metric` |
| currency | `'UZS' \| 'USD' \| 'RUB'` | `UZS` |
| rates | `{ USD: number\|null, RUB: number\|null }` (UZS per unit, user-entered) | nulls |
| graphics | `'auto' \| 'low' \| 'medium' \| 'high'` | `auto` → `useGraphicsQuality()` resolves by device memory/cores |
| offlineMode | boolean (no network calls; `api.ts` throws OfflineError) | false |
| haptics | boolean | true |
| serverUrl | string (empty = backend not configured) | `''` |
| role | `'builder' \| 'homeowner' \| 'architect' \| 'renovator' \| null` | null |
| onboardingDone | boolean | false (App routes to onboarding on boot) |

Graphics budget: `GRAPHICS_PRESETS[quality]` in `core/graphics.ts` (`maxPixelRatio, antialias, shadows, shadowMapSize, textureSize, curveSegments, anisotropy, maxVideoHeight`). Every three.js feature must use it.

## 10. Data model & repositories (`src/core/db`)

IndexedDB `usta360`, version `DB_VERSION = 1`. Migrations: append `migrations[n]` in `db.ts` (never edit old ones) — core change request.

| repo | store | record (see `db/types.ts`) | indexes |
|---|---|---|---|
| `projectsRepo` | projects | `Project { name, type: house\|apartment\|outbuilding\|yard, status: planning\|in_progress\|completed, archived, totalArea, floorsCount, address?, budget?, notes?, thumbnail?, house?: HouseModel }` | updatedAt, status |
| `calculationsRepo` | calculations | `Calculation { projectId\|null, calculatorId, title, inputs, result }` | projectId, calculatorId, updatedAt |
| `estimatesRepo` | estimates | `Estimate { projectId\|null, title, plannedBudget, items: EstimateItem[] }`; `EstimateItem { id, category: material\|labor\|transport\|delivery\|other, name, quantity, unit, unitPrice\|null, spent, materialId?, source?, note? }` | projectId, updatedAt |
| `materialsRepo` | materials | `Material { name, category, unit, price\|null, size?, manufacturer?, seller?, priceUpdatedAt?, photoMediaId?, notes? }` (user-entered only) | category, updatedAt |
| `measurementsRepo` | measurements | `Measurement { projectId\|null, name, kind, method: ar\|manual, values{lengthM,widthM,heightM,areaM2,volumeM3,points}, accuracyM, photoMediaId? }` | projectId, updatedAt |
| `mediaRepo` | media | `MediaItem { projectId\|null, kind: video\|screenshot\|photo\|panorama\|document, source, name, mimeType, size, blob: Blob, width?, height?, durationSec?, thumbnail? }` | projectId, kind, updatedAt |
| `stagesRepo` | stages | `Stage { projectId, key (preparation…final_check\|custom), title?, order, status, startDate, endDate, tasks[], cost, photoMediaIds[], note? }` | projectId |
| `notificationsRepo` | notifications | `AppNotification { kind, title, body, read, link?: { route, params } }` | updatedAt |
| `profileRepo` | profile | `Profile { id: 'me', name, phone?, city?, role, avatarMediaId? }` (use `put`) | — |

All records: `id, createdAt, updatedAt` (epoch ms). API (`Repository`): `findAll({ where: { index, value }, filter, sortBy, order, limit })` (default updatedAt desc), `findById`, `count`, `create(input)`, `put(record)`, `update(id, patch | (cur) => patch)` (immutable merge; throws `NotFoundError`), `delete`, `deleteWhere(index, value)`, `subscribe/watch(listener)`.
- `null` is not indexable: query "no project" with `filter: r => r.projectId === null`.
- React: `const { data, loading, error, reload } = useLiveQuery(() => projectsRepo.findAll(), [projectsRepo], [deps])` — re-runs on any write to the listed repos. Show `SkeletonList` while `loading && !data`.
- `deleteProjectCascade(projectId)` removes a project with its stages/media/calculations/measurements/estimates.
- Backup: `exportBackup()` → `{ blob (JSON, blobs base64), summary }`; `restoreBackup(file, { restoreSettings })` validates (format, versions, ids) then replaces everything in ONE transaction; throws `BackupError(code)` (`invalid_json | wrong_format | newer_version | invalid_record | write_failed`).

## 11. HouseModel (`src/core/model.ts`, `src/core/geometry.ts`)

Plain JSON, meters/radians, plan `(x, y)` → three.js `(x, z)`, up = +Y. Update immutably (undo/redo = array of models).
`HouseModel { version: 1, id, name, floors[], walls[], openings[], rooms[], stairs[], balconies[], roof|null, site{plot, features[], fences[]}, furniture[], materials{facade,interiorWalls,floors,ceilings,roof}, meta{source: manual|template|ai|scan, templateId?, confidence?, unknownRegions[], scaleMethod?, createdAt, updatedAt} }`
- `Floor { id, name, level, elevation, height (clear), slabThickness }`
- `Wall { id, floorId, start, end (centerline), thickness, height|null (=floor), kind: exterior|interior|partition, materials{left,right}, structure?, confidence? }`
- `Opening { id, wallId, kind: door|window, type, offset (wall start → CENTER), width, height, sillHeight, flip?, materialId?, confidence? }`
- `Room { id, floorId, name, kind: RoomKind, polygon (no repeated last point), floorMaterial?, ceilingMaterial?, wallMaterial? }`
- `Stair`, `Balcony`, `Roof { type: flat|gable|hip|shed|mansard, pitchDeg, overhang, ridgeAxis: x|y, thickness, materialId? }`, `SiteFeature { kind: yard|garage|garden|pool|driveway|terrace|lawn, polygon, height?, materialId? }`, `Fence { points, height, gates[] }`
- `FurniturePlacement { id, catalogId (library), floorId, position, elevation, rotation, scale{x,y,z}, materials? }`
- `UnknownRegion { id, floorId, polygon, reason: not_observed|low_confidence|occluded }` — scan/AI must mark unobserved geometry; studio renders it distinctly and lets the user fix it.
- Cross-feature inputs: `RoomScanResult` (scan → studio) and `AiLayout` (ai → studio).
- MaterialRef = library catalog id, or `user:<materialId>` for user materials.

Geometry helpers (pure, tested): `uid, distance, wallLength, lerp, polygonSignedArea, polygonArea, polygonPerimeter, polylineLength, polygonCentroid, boundingBox, pointInPolygon, rectPolygon, wallDirection, wallNormal, pointOnWall, projectOnSegment, wallHeight, openingSpan, openingArea, openingFits, wallGrossArea, wallNetArea, wallVolume, snap, snapPoint, createFloor, createEmptyHouse, isHouseModel`.

## 12. Cross-feature public APIs (final signatures)

```ts
// src/features/library/api.ts   (imports three)
getFurnitureCatalog(): readonly FurnitureCatalogItem[]            // { id, category, nameKey, icon, size{w,d,h}, wallMounted?, outdoor? }
createFurnitureObject(id: string, quality: GraphicsQuality): THREE.Object3D   // new object, origin at footprint center on floor, facing +Z; caller disposes
getMaterialCatalog(): readonly MaterialCatalogItem[]              // { id, kind, nameKey, surfaces[], baseColor, roughness, metalness, tileSizeM }
createMaterial(id: string, quality: GraphicsQuality): THREE.Material          // new material; caller disposes
getMaterialThumbnail(id: string): Promise<string>                 // data URL (cached)
getFurnitureThumbnail(id: string): Promise<string>

// src/features/studio/api.ts   (imports three)
buildHouseObject3D(house: HouseModel, opts: BuildOptions): THREE.Group  // opts { quality, floorId?, hideWalls?, showRoof?, showFurniture?, showSite?, highlightUnknown? }
disposeObject3D(root: THREE.Object3D): void
getTemplates(): readonly HouseTemplate[]                          // { id, nameKey, descriptionKey, projectType, areaM2, floors, rooms }
createHouseFromTemplate(id: string): HouseModel                   // throws for unknown id
renderHouseThumbnail(house: HouseModel, size: number): Promise<string>  // PNG data URL
mountHouseViewer(container: HTMLElement, house: HouseModel, opts: ViewerOptions): () => void  // read-only orbit viewer; returns dispose
houseFromRoomScan(scan: RoomScanResult): HouseModel
houseFromLayout(layout: AiLayout): HouseModel

// src/features/estimate/quantities.ts   (pure, no three)
computeQuantities(house: HouseModel, params: QuantityParams): QuantityReport
//   params { brick?: {lengthMm,widthMm,heightMm,jointMm}|null, wastePct, paint?: {coverageM2PerL, coats}|null, prices?: {brick, floorCovering, paint, roofing} (UZS) }
//   report { wallsGrossArea, wallsNetArea, openingsArea, doorsCount, windowsCount, wallsVolume, exteriorWallLength, bricks|null,
//            floorArea, ceilingArea, paintArea, paintLiters|null, roofArea|null, costs[], totalCost|null, missingParams[] }
bricksPerCubicMeter(brick): number | null

// src/features/estimate/api.ts
addToEstimate(projectId: string | null, items: readonly EstimateItemInput[]): Promise<Estimate>  // appends to latest estimate of the project (creates one)

// src/features/tour/api.ts
openTour(projectId: string): void
```
Only lazy 3D screens may import `library/api.ts` / `studio/api.ts` (they pull three.js). Use `missingParams` to ASK the user — never guess values.

## 13. UI kit (`src/core/ui`, import from `'../../core/ui'`)

| Component | Notes |
|---|---|
| `Screen` | TopBar + centered content column (max 720px, 16px gutter, 20px vertical rhythm) + sticky `footer`; `bleed` for canvases; `noTopBar` |
| `TopBar` | `title, subtitle, back (default true → handleBack), onBack, actions, large, transparent`; safe-area aware, sticky, blurred |
| `BottomNav` | exactly 5 tabs; rendered by App on `nav` routes only |
| `Button` | `variant: primary\|secondary\|outline\|ghost\|danger\|navy`, `size: sm\|md\|lg`, `icon, iconRight, loading, block, haptic` (press scale + haptic) |
| `IconButton` | required `label` (aria + tooltip), `variant: plain\|soft\|solid\|outline\|overlay`, `badge`, `active`; 44px target |
| `Card` | `onPress` makes it a pressable button; `tone: default\|navy\|primary\|soft\|outline`; `padding` |
| `ListItem`, `ListGroup`, `SectionHeader` | settings-style rows with icon/leading/trailing/chevron/danger |
| `TextField`, `NumberField`, `SearchField`, `Select` | labels wired, `error`/`hint`; NumberField keeps raw text, `unit` suffix, decimal keyboard |
| `Segmented`, `Tabs` (`pill`\|`underline`), `Slider`, `Switch`, `Chip`, `Badge` | keyboard arrows, haptic `select` |
| `Sheet` (swipe-down, back closes), `Modal`, `ConfirmDialog`, `confirmDialog(opts): Promise<boolean>` | portals; focus management; auto back-handler |
| `toast.success/error/info/warning(msg)`, `showToast({ message, tone, action })` | |
| `Skeleton`, `SkeletonList`, `PageSkeleton`, `EmptyState`, `ProgressBar` (**determinate only, real progress**), `AnimatedNumber`, `Notice`, `Disclaimer kind=engineering\|measurement\|ai`, `OfflineBanner`, `ErrorBoundary`, `Spinner`, `cx` | |

Layout utilities (global.css): `.stack(--sm|--lg) .row(--between|--wrap) .grid-2 .grid-3 (.grid-2--wide/.grid-3--wide on ≥600px) .text-display/title/subtitle/body/small/caption/muted/primary/danger/success .visually-hidden .num`.
Design rules: colors only via tokens (`var(--c-*)`, see `core/theme/tokens.css`; dark mode is automatic), radii `--r-*`, spacing `--s-*`, motion `--dur-* --ease*`. Hub banners use `Card tone="navy"`. No emoji as icons, no lorem ipsum, 320px-wide phones must work, touch targets ≥ 44px.

## 14. Icons & brand

`<Icon name="brick" size={24} />` — one stroke family (24 grid, 1.75 stroke, round caps, currentColor). Names (`IconName`):
home calculator cube folder user users userPlus bell search sun moon plus minus back arrowRight close check checkCircle xCircle chevronRight chevronLeft chevronDown chevronUp more moreH info warning help settings filter sort grid list globe shield lock logout phone mail message star heart mapPin calendar clock refresh external link offline wifi server · brick block concrete cement sand gravel tile laminate parquet linoleum paint wallpaper drywall plaster putty roof insulation foundation wall floor ceiling room land fence baseboard pipe hammer wrench bolt drop flame · area volume perimeter ruler convert percent crosshair compass · price wallet coins worker truck briefcase chartBar chartPie · camera video image mic upload download scan screenshot play pause record stop panorama joystick sunSim · sparkles magic estimate pdf excel document materials masters templates plan · share save trash copy archive edit undo redo backup restore · layers eye eyeOff move rotate orbit maximize minimize zoomIn zoomOut hand magnet viewTop viewInside viewOutside unknownRegion door window stairs balcony garage garden pool tree · building warehouse yard · sofa chair table bed wardrobe kitchen tv fridge ac lamp curtain rug plant bath.
Need another icon → core change request (same style rules). Brand: `<Logo textSize={24} />`, `<LogoMark size={40} tone="auto|onDark" />`; `public/app-icon.svg`.

## 15. Platform helpers

- `haptics.tap|medium|heavy|select|success|warning|error()` — respects settings; Button/IconButton/Card/Tabs already call them.
- `files.ts`: `saveBlob(blob, name)` → Android `Documents/USTA360/…` (Filesystem) or browser download; returns `{ uri, displayPath }`. `pickFile(accept, { capture })`, `blobToBase64`, `base64ToBlob`, `readAsDataUrl`, `safeFileName`, `writeCacheFile`.
- `share.ts`: `shareFile(blob, name, title)` / `shareText(text, title, url)` → `'shared' | 'saved' | 'cancelled'`.
- `network.ts`: `useOnline()`, `useNetworkAvailable()` (online && !offlineMode), `canUseNetwork()`.
- `permissions.ts`: `ensurePermission('camera'|'microphone'|'storage'|'photos')` → explains first (in-app dialog), then the system prompt; `'granted'|'denied'|'cancelled'`; `permissionDeniedMessage()`. Call only at the moment of use.
- `native.ts` (native agent implements Android side): `getMeasureAvailability()`, `startNativeMeasure(mode, units)` → `NativeMeasureResult | null` (cancel), `installArCore()`, `saveToGallery(blob, name, 'image'|'video')` (MediaStore via plugin `UstaGallery`, fallback Documents). Plugin names: `UstaMeasure`, `UstaGallery`.
- `theme/theme.ts`: `useResolvedTheme()`, `cssVar('--c-canvas')` for three.js clear colors, `prefersReducedMotion()`.

## 16. Backend client (`src/core/api.ts`)

```ts
const res = await apiRequest<T>('/api/ai/architect', { body, timeoutMs, signal });
await apiUpload<T>('/api/scan/upload', form, { onProgress: (f) => setProgress(f), signal });  // REAL XHR upload progress
try { … } catch (e) { toast.error(apiErrorMessage(e)); }
```
Errors are `ApiError` with `kind`: `not_configured` (serverUrl empty → show "configure server" state, link to settings), `offline` (device offline or offline mode), `timeout`, `server` (status), `validation` (400/413/415/422; message from FastAPI `detail`), `network`, `aborted`, `unauthorized`. Classes: `NotConfiguredError, OfflineError, ServerError, ValidationApiError`. `isBackendConfigured()`, `checkHealth()` → `{ status, version, integrations: { ai_text, ai_image, scan_local, scan_gpu, auth, sms } }` (booleans). `authToken.get/set` for masters auth (our own session token, never a third-party key). The app contains NO API keys.

## 17. Backend (`backend/`)

`app/main.py` (CORS: capacitor://localhost, http://localhost, https://localhost + `USTA_CORS_ORIGINS`; body-size limit `USTA_MAX_UPLOAD_MB` → 413; `GET /api/health`), `app/config.py` (`get_settings()`; `integrations()` booleans), `app/storage.py` (`area_dir('scan'|'ai'|'masters'|'tmp')`, `safe_child(area, id)` rejects path traversal). Routers mounted at `/api/scan`, `/api/ai`, `/api/masters`, `/api/auth` (each owner replaces its stub). Errors: raise `HTTPException(status, detail="…")`. Run: `cd backend && .venv/Scripts/python -m uvicorn app.main:app --port 8000`. Tests: `backend/tests/`.

## 18. Testing conventions

- Vitest: `src/features/<f>/__tests__/*.test.ts(x)`; core tests in `src/core/__tests__`. jsdom by default; IndexedDB tests that store Blobs add `// @vitest-environment node` as the first line.
- Test formulas with hand-checked values, validation edge cases (empty, negative, zero, NaN, wrong units), and repository flows. Never assert on random data.
- `npm run typecheck && npm test && npm run build` must pass before you finish.

## 19. Non-negotiables (recap)

No demo/fake data, AI, 3D, progress, prices, shops, masters, ratings; no dead buttons; honest "not configured" states + `docs/INTEGRATIONS.md` section; no secrets in the app; all text via i18n (uz/ru/en); tokens only; dark mode; skeletons; haptics on key actions; dispose three.js on unmount; respect graphics quality; disclaimers (engineering, measurement, AI); files ≤ 400 lines typical, 800 max; no `console.log`.
