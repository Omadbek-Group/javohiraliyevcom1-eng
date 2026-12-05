import type { Lang } from '../../core/settings';
import type { RoofType, RoomKind } from '../../core/model';

/**
 * Wire types of /api/ai (mirror backend/app/ai/schemas.py). Plan coordinates are meters,
 * x → east, y → south (north is y = 0), rooms are axis-aligned rectangles (top-left corner + size).
 */

export const HOUSE_STYLES = ['modern', 'minimalist', 'classic', 'national', 'scandinavian', 'hitech'] as const;
export type HouseStyle = (typeof HOUSE_STYLES)[number];

export const REMONT_STYLES = ['modern', 'minimalism', 'classic', 'loft', 'scandinavian', 'national', 'economy', 'luxury'] as const;
export type RemontStyle = (typeof REMONT_STYLES)[number];

export type WallSide = 'north' | 'south' | 'east' | 'west';
export type MaterialCategory =
  | 'walls' | 'roof' | 'facade' | 'floors' | 'ceilings' | 'insulation' | 'foundation' | 'windows_doors' | 'finishing';

export interface ArchitectHints {
  area_m2?: number;
  floors?: number;
  rooms?: number;
  style?: HouseStyle;
  garage?: boolean;
  balcony?: boolean;
  budget_uzs?: number;
}

export interface ArchitectRequest {
  description: string;
  language: Lang;
  hints: ArchitectHints;
  variants: 2 | 3;
}

export interface RoomRect {
  name: string;
  kind: RoomKind;
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface ConceptDoor {
  from_room: string;
  to_room: string;
  width: number;
}

export interface ConceptWindow {
  room: string;
  wall_side: WallSide;
  width: number;
  height: number;
}

export interface FloorPlan {
  level: number;
  height: number;
  footprint_width: number;
  footprint_depth: number;
  rooms: RoomRect[];
  doors: ConceptDoor[];
  windows: ConceptWindow[];
}

export interface PaletteColor {
  name: string;
  hex: string;
  usage: string;
}

export interface MaterialItem {
  name: string;
  category: MaterialCategory;
  note: string;
}

export interface Concept {
  title: string;
  summary: string;
  exterior_style: string;
  exterior_description: string;
  roof_type: RoofType;
  roof_pitch_deg: number;
  palette: PaletteColor[];
  interior_notes: string[];
  materials: MaterialItem[];
  has_garage: boolean;
  has_balcony: boolean;
  floors: FloorPlan[];
}

export interface ArchitectResponse {
  concepts: Concept[];
  model: string;
  repaired: boolean;
}

export interface RemontVariant {
  mime: string;
  data_base64: string;
}

export interface RemontResponse {
  variants: RemontVariant[];
  provider: string;
  style: RemontStyle;
}

export interface AiStatus {
  architect: boolean;
  remont: boolean;
}

/** Limits shared with the backend (schemas.py MAX_DESCRIPTION / MAX_NOTES, router MAX_IMAGE_BYTES). */
export const MAX_DESCRIPTION = 2000;
export const MIN_DESCRIPTION = 10;
export const MAX_NOTES = 500;
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
