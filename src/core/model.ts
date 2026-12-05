/**
 * HouseModel — the single domain model shared by 3D Studio, Smart Scan, AI Architect, Tour and quantities.
 *
 * Coordinate system (all values in METERS, angles in RADIANS unless suffixed Deg):
 *   Plan (2D): x → right, y → "down" on the plan screen. 3D mapping: (x, y) → three.js (x, z), up = +Y.
 *   Elevation: floor.elevation is the top of that floor's slab; walls stand on it.
 * Models are plain JSON (stored inside Project.house) — never put class instances or three.js objects here.
 * Update immutably: produce a new HouseModel object for every change (undo/redo relies on it).
 */

export const HOUSE_MODEL_VERSION = 1;

export interface Vec2 {
  x: number;
  y: number;
}
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Material id from the library catalog (features/library) or a user Material (db 'materials' store, prefixed "user:"). */
export type MaterialRef = string;

export interface Floor {
  id: string;
  name: string;
  /** 0 = ground floor, 1 = first upper floor, -1 = basement. */
  level: number;
  /** Absolute height of the floor surface above ground (m). */
  elevation: number;
  /** Clear floor-to-ceiling height (m). */
  height: number;
  slabThickness: number;
}

export interface Wall {
  id: string;
  floorId: string;
  /** Centerline endpoints (m). */
  start: Vec2;
  end: Vec2;
  thickness: number;
  /** null → uses the floor height. */
  height: number | null;
  kind: 'exterior' | 'interior' | 'partition';
  /** Finish per side: "left"/"right" relative to the start→end direction. */
  materials: { left?: MaterialRef; right?: MaterialRef };
  /** Structural material for quantity takeoff (brick/gas block/…); catalog id. */
  structure?: MaterialRef;
  /** 0..1 confidence for scanned / AI walls. Omitted = user-drawn (certain). */
  confidence?: number;
  /** Measured surface color from a scan ('#rrggbb'); used when no material is assigned. */
  color?: string;
}

export type OpeningKind = 'door' | 'window';
export type OpeningType = 'single' | 'double' | 'sliding' | 'garage' | 'entrance' | 'casement' | 'fixed' | 'balcony' | 'arch';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  type: OpeningType;
  /** Distance along the wall from wall.start to the opening CENTER (m). */
  offset: number;
  width: number;
  height: number;
  /** Height of the bottom edge above the floor (0 for doors). */
  sillHeight: number;
  /** Door swing side / window hinge, when relevant. */
  flip?: boolean;
  materialId?: MaterialRef;
  confidence?: number;
}

export type RoomKind =
  | 'living' | 'bedroom' | 'kitchen' | 'dining' | 'bathroom' | 'toilet' | 'hall' | 'corridor'
  | 'office' | 'kids' | 'guest' | 'storage' | 'laundry' | 'garage' | 'balcony' | 'terrace' | 'other';

export interface Room {
  id: string;
  floorId: string;
  name: string;
  kind: RoomKind;
  /** Closed polygon (no repeated last point), counter-clockwise preferred; inner wall faces. */
  polygon: Vec2[];
  floorMaterial?: MaterialRef;
  ceilingMaterial?: MaterialRef;
  wallMaterial?: MaterialRef;
  /** Measured floor / ceiling colors from a scan ('#rrggbb'). */
  floorColor?: string;
  ceilingColor?: string;
}

export interface Stair {
  id: string;
  /** Floor the stair starts on; it leads to the next level up. */
  floorId: string;
  kind: 'straight' | 'l-shape' | 'u-shape' | 'spiral';
  /** Footprint center (m) and rotation around the vertical axis (rad). */
  position: Vec2;
  rotation: number;
  width: number;
  length: number;
  steps: number;
  materialId?: MaterialRef;
}

export interface Balcony {
  id: string;
  floorId: string;
  wallId?: string;
  polygon: Vec2[];
  railingHeight: number;
  materialId?: MaterialRef;
}

export type RoofType = 'flat' | 'gable' | 'hip' | 'shed' | 'mansard';

export interface Roof {
  type: RoofType;
  /** Slope in degrees (ignored for flat; flat roofs use ~2° drainage implicitly). */
  pitchDeg: number;
  overhang: number;
  /** Ridge runs along the plan x or y axis (gable/shed/mansard). */
  ridgeAxis: 'x' | 'y';
  thickness: number;
  materialId?: MaterialRef;
}

export type SiteFeatureKind = 'yard' | 'garage' | 'garden' | 'pool' | 'driveway' | 'terrace' | 'lawn';

export interface SiteFeature {
  id: string;
  kind: SiteFeatureKind;
  polygon: Vec2[];
  /** Structure height (garage) or depth (pool), m. */
  height?: number;
  materialId?: MaterialRef;
  name?: string;
}

export interface Fence {
  id: string;
  /** Polyline (open) along the plot boundary or anywhere. */
  points: Vec2[];
  height: number;
  materialId?: MaterialRef;
  /** Gate openings measured along the polyline from its start (m). */
  gates: { offset: number; width: number }[];
}

export interface Site {
  /** Plot boundary polygon, null when not specified. */
  plot: Vec2[] | null;
  features: SiteFeature[];
  fences: Fence[];
}

export interface FurniturePlacement {
  id: string;
  /** Library catalog id (features/library getFurnitureCatalog()). */
  catalogId: string;
  floorId: string;
  /** Plan position (m) of the object's footprint center; elevation above floor surface. */
  position: Vec2;
  elevation: number;
  /** Rotation around the vertical axis (rad). */
  rotation: number;
  scale: Vec3;
  /** Optional per-part material overrides (part name → material id). */
  materials?: Record<string, MaterialRef>;
}

/** House-wide default finishes; rooms/walls override them. */
export interface MaterialAssignments {
  facade?: MaterialRef;
  interiorWalls?: MaterialRef;
  floors?: MaterialRef;
  ceilings?: MaterialRef;
  roof?: MaterialRef;
}

export type HouseSource = 'manual' | 'template' | 'ai' | 'scan';

/** Area that was NOT observed / is uncertain (scan, AI). Must be rendered distinctly and be editable. */
export interface UnknownRegion {
  id: string;
  floorId: string;
  polygon: Vec2[];
  reason: 'not_observed' | 'low_confidence' | 'occluded';
  note?: string;
}

export interface HouseMeta {
  source: HouseSource;
  templateId?: string;
  /** Overall 0..1 confidence (scan/ai). Omitted for manual/template. */
  confidence?: number;
  unknownRegions: UnknownRegion[];
  /** Scale reference used by Smart Scan (e.g. "known_length", "ar"). */
  scaleMethod?: 'known_length' | 'ar' | 'none';
  createdAt: number;
  updatedAt: number;
}

export interface HouseModel {
  version: typeof HOUSE_MODEL_VERSION;
  id: string;
  name: string;
  floors: Floor[];
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  stairs: Stair[];
  balconies: Balcony[];
  roof: Roof | null;
  site: Site;
  furniture: FurniturePlacement[];
  materials: MaterialAssignments;
  meta: HouseMeta;
}

/* ------------------------------------------------------------------ cross-feature inputs */

/** Output of Smart Scan reconstruction (backend → app), consumed by studio.houseFromRoomScan. */
export interface RoomScanResult {
  jobId: string;
  /** Floor outline of the scanned room (m), after scaling. */
  polygon: Vec2[];
  /** Ceiling height (m) or null if it could not be determined. */
  height: number | null;
  openings: {
    /** Index of the polygon edge (edge i = polygon[i] → polygon[i+1]). */
    edgeIndex: number;
    kind: OpeningKind;
    offset: number;
    width: number;
    height: number;
    sillHeight: number;
    confidence: number;
  }[];
  /** 0..1 per polygon edge. */
  edgeConfidence: number[];
  confidence: number;
  unknownRegions: Omit<UnknownRegion, 'floorId'>[];
  scaleMethod: 'known_length' | 'ar' | 'none';
  /** Median colors of the reconstructed surfaces ('#rrggbb'); lighting shifts them, so they are approximate. */
  colors?: { wall: string | null; floor: string | null; ceiling: string | null };
}

/** Structured layout produced by AI Architect (backend validates the JSON), consumed by studio.houseFromLayout. */
export interface AiLayout {
  name: string;
  style?: string;
  floors: {
    level: number;
    height: number;
    rooms: { name: string; kind: RoomKind; polygon: Vec2[] }[];
    doors: { between: [string, string] | [string, 'outside']; width: number }[];
    windows: { room: string; wallSide: 'north' | 'south' | 'east' | 'west'; width: number; height: number }[];
  }[];
  roof: { type: RoofType; pitchDeg: number } | null;
  site?: { garage?: boolean; pool?: boolean; garden?: boolean; plot?: Vec2[] };
}
