# Furniture & materials library (feature "library")

Route: `library` (`#/library`). Everything is **procedural and generated on the device** — no model/texture files,
no network, no licenses to track. Public API: `src/features/library/api.ts`.

## Opening from other features
`navigate('library', {}, { query })` with optional query params:

| Param | Meaning |
|---|---|
| `tab=materials` | open the materials tab (default: furniture) |
| `projectId` | "add to current project" mode: no project picker, goes back after adding |
| `floorId` | floor to place furniture on (default: ground floor / lowest level) |
| `target` | preselect material slot: `facade`, `interiorWalls`, `floors`, `ceilings`, `roof` |

Without `projectId` the user picks a project (only projects with a `house`, not archived). Adding writes
directly to `projectsRepo` (immutable `HouseModel` update):
- furniture → new `FurniturePlacement` at the centroid of the largest room on the floor (outdoor items 2 m in
  front of the footprint), `rotation 0`, `elevation = item.mountHeight ?? 0`. The user moves it in 3D Studio.
- material → `house.materials[target] = materialId`. Ground-only materials (grass, water, paving-only) have no
  whole-house slot; they are meant for site features chosen in 3D Studio.

## API
- `getFurnitureCatalog()` / `getMaterialCatalog()` — static, data-driven lists (`nameKey` → `library` i18n namespace).
- `createFurnitureObject(id, quality)` → `THREE.Group`, real meters, origin at floor-footprint center, front faces
  **+Z**, one merged mesh per finish (one draw call each). Low quality = fewer segments, no small details.
  `userData = { catalogId, quality, size }`. Throws `UnknownFurnitureError`.
- `createMaterial(id, quality)` → NEW `MeshStandardMaterial` (dispose it yourself). Textures are shared and cached:
  **never mutate `map`/`normalMap`/`roughnessMap` in place** — `clone()` first (e.g. to change `repeat`).
  UV convention: textures repeat every `item.tileSizeM` meters, so geometry UVs must be **in meters**.
  Low = albedo only, medium + normal map, high + roughness map; texture size = `GRAPHICS_PRESETS[q].textureSize`.
  `user:` refs and unknown ids throw `UnknownMaterialError`.
- `disposeLibraryObject(obj)` — disposes geometries and materials, keeps cached textures.
- `clearLibraryCaches()` — drops cached textures (call on low-memory / quality change).
- `getMaterialThumbnail(id)` / `getFurnitureThumbnail(id)` → data URL. Memory + IndexedDB (`usta360-library-cache`,
  not part of backups). Furniture thumbnails need WebGL (shared offscreen renderer, released after 4 s idle);
  callers should show an icon fallback when the promise rejects.

## Adding items
- **Furniture**: add `item(id, category, icon, [w, d, h], build, extra?)` to a module in `furniture/` (e.g.
  `seating.ts`). `build(kit)` uses `Kit` primitives (`box` is bottom-based, `cyl`, `lathe`, `rod`, `blob`…) and
  finishes from `furniture/finishes.ts`. Add the name to `locales/{uz,ru,en}.ts` under `furniture.<camelCaseId>`.
  `extra`: `wallMounted`, `outdoor`, `mountHeight` (m above floor where the object's origin sits).
- **Material**: add an entry to `MATERIAL_DEFS` in `materials/catalog.ts` with a `Pattern` from
  `textures/patterns.ts` (all patterns are seamless by construction) and the name under `materials.<camelCaseId>`.
- Bump `THUMB_VERSION` in `thumbnails/cache.ts` when existing models/textures change visually.

## Tests (`npx vitest run src/features/library`)
Every furniture builder at every quality: bounding box within ±10 % of declared size, on the floor, centered,
finite geometry, one mesh per finish, low has fewer triangles than high, disposal. Every material: builds at
all tiers, correct maps per tier, real texture sizes, seamless edges, shared textures. Placement helpers and
i18n coverage (every catalog key in uz/ru/en, no ASCII apostrophes in Uzbek).
