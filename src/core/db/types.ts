import type { HouseModel } from '../model';
import type { UserRole } from '../settings';

/** Every stored record. Timestamps are epoch milliseconds. Money is ALWAYS in UZS (so'm). */
export interface Entity {
  id: string;
  createdAt: number;
  updatedAt: number;
}

export type ProjectType = 'house' | 'apartment' | 'outbuilding' | 'yard';
export type ProjectStatus = 'planning' | 'in_progress' | 'completed';

export interface Project extends Entity {
  name: string;
  type: ProjectType;
  status: ProjectStatus;
  archived: boolean;
  /** Total floor area entered by the user or derived from the model (m²). */
  totalArea: number | null;
  floorsCount: number;
  address?: string;
  /** Planned budget (UZS). */
  budget?: number | null;
  notes?: string;
  /** Small JPEG/PNG data URL rendered from the 3D model (studio.renderHouseThumbnail). */
  thumbnail?: string | null;
  /** Editable 3D/2D model snapshot (autosaved by 3D Studio). */
  house?: HouseModel | null;
}

/** A saved calculator run (Usta PRO). */
export interface Calculation extends Entity {
  projectId: string | null;
  /** Calculator id from the calc feature (e.g. "brick", "concrete"). */
  calculatorId: string;
  title: string;
  inputs: Record<string, number | string | boolean | null>;
  /** Result values keyed by result field id (numbers in SI / UZS). */
  result: Record<string, number | string | null>;
}

export type EstimateItemCategory = 'material' | 'labor' | 'transport' | 'delivery' | 'other';

export interface EstimateItem {
  id: string;
  category: EstimateItemCategory;
  name: string;
  quantity: number;
  /** Unit code: one of the common i18n `unit.*` keys (m2, m3, pcs, kg, pack, …). */
  unit: string;
  /** Price per unit (UZS). null = not entered yet (shown as missing, never invented). */
  unitPrice: number | null;
  /** Actually paid so far (UZS). */
  spent: number;
  materialId?: string;
  source?: { kind: 'calculation' | 'model' | 'manual' | 'ai'; refId?: string };
  note?: string;
}

export interface Estimate extends Entity {
  projectId: string | null;
  title: string;
  plannedBudget: number | null;
  items: EstimateItem[];
}

export type MaterialCategory =
  | 'brick' | 'block' | 'concrete' | 'cement' | 'sand' | 'gravel' | 'rebar' | 'tile' | 'laminate' | 'parquet' | 'linoleum'
  | 'paint' | 'wallpaper' | 'drywall' | 'plaster' | 'putty' | 'roofing' | 'insulation' | 'wood' | 'metal' | 'glass'
  | 'plumbing' | 'electrical' | 'other';

/** User-entered material with their own price (no fake shops/prices). */
export interface Material extends Entity {
  name: string;
  category: MaterialCategory;
  unit: string;
  price: number | null;
  size?: string;
  manufacturer?: string;
  seller?: string;
  /** When the user last confirmed the price. */
  priceUpdatedAt?: number | null;
  photoMediaId?: string | null;
  notes?: string;
}

export type MeasurementKind = 'distance' | 'height' | 'area' | 'volume' | 'opening' | 'polyline' | 'room';

export interface Measurement extends Entity {
  projectId: string | null;
  name: string;
  kind: MeasurementKind;
  method: 'ar' | 'manual';
  values: {
    lengthM?: number;
    widthM?: number;
    heightM?: number;
    areaM2?: number;
    volumeM3?: number;
    points?: { x: number; y: number; z: number }[];
  };
  /** Estimated error in meters (AR) — null for manual entries. */
  accuracyM: number | null;
  photoMediaId?: string | null;
}

export type MediaKind = 'video' | 'screenshot' | 'photo' | 'panorama' | 'document';
export type MediaSource = 'tour' | 'scan' | 'ai' | 'camera' | 'import' | 'measure' | 'progress';

export interface MediaItem extends Entity {
  projectId: string | null;
  kind: MediaKind;
  source: MediaSource;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  width?: number;
  height?: number;
  durationSec?: number;
  /** Optional small preview (data URL) for lists. */
  thumbnail?: string | null;
}

export type StageKey =
  | 'preparation' | 'earthwork' | 'foundation' | 'walls' | 'roof' | 'doors_windows'
  | 'utilities' | 'interior' | 'exterior' | 'final_check' | 'custom';
export type StageStatus = 'not_started' | 'in_progress' | 'done';

export interface StageTask {
  id: string;
  text: string;
  done: boolean;
}

export interface Stage extends Entity {
  projectId: string;
  key: StageKey;
  /** Custom title (required for key 'custom'; otherwise the i18n name is used). */
  title?: string;
  order: number;
  status: StageStatus;
  /** ISO dates "YYYY-MM-DD". */
  startDate: string | null;
  endDate: string | null;
  tasks: StageTask[];
  /** Cost of this stage (UZS). */
  cost: number | null;
  photoMediaIds: string[];
  note?: string;
}

export type NotificationKind = 'info' | 'success' | 'warning' | 'project' | 'scan' | 'ai' | 'backup';

export interface AppNotification extends Entity {
  kind: NotificationKind;
  title: string;
  body: string;
  read: boolean;
  /** Where tapping it navigates: route name + params. */
  link?: { route: string; params?: Record<string, string> } | null;
}

export interface Profile extends Entity {
  /** Always "me" (single local profile). */
  id: 'me';
  name: string;
  phone?: string;
  city?: string;
  role: UserRole | null;
  avatarMediaId?: string | null;
}

/** Store name → record type. */
export interface StoreMap {
  projects: Project;
  calculations: Calculation;
  estimates: Estimate;
  materials: Material;
  measurements: Measurement;
  media: MediaItem;
  stages: Stage;
  notifications: AppNotification;
  profile: Profile;
}
export type StoreName = keyof StoreMap;
