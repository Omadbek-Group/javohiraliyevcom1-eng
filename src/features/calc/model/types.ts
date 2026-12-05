import type { IconName } from '../../../core/icons';
import type { EstimateItemCategory } from '../../../core/db';
import type { UnitCode } from './units';

/** Calculator groups shown on the Usta PRO hub (in this order). */
export type CategoryId = 'walls' | 'mixes' | 'finish' | 'roof' | 'geometry' | 'costs' | 'units';

/** Form sections (cards on the input screen). */
export type SectionId = 'shape' | 'wall' | 'unit' | 'openings' | 'material' | 'mix' | 'extra' | 'price';

/** Parsed, metric (SI-compatible) input values. Optional empty numbers are null. */
export type Values = Readonly<Record<string, number | string | null>>;

/** Translatable message: key inside the calc namespace + interpolation params. */
export interface Msg {
  key: string;
  params?: Record<string, string | number>;
}

interface BaseSpec {
  id: string;
  section: SectionId;
  /** Shown only when this returns true (hidden inputs keep their default and are not validated). */
  showIf?: (v: Values) => boolean;
  /** There is a `help.<id>` text for this input. */
  help?: boolean;
}

export interface NumberSpec extends BaseSpec {
  kind: 'number';
  unit: UnitCode;
  /** Unit taken from a choice input instead (unit converter, material cost). Disables imperial conversion. */
  unitFrom?: string;
  default: number | null;
  /** Letter used in formulas and in the "used parameters" list. */
  symbol?: string;
  min?: number;
  max?: number;
  integer?: boolean;
  /** Default true. */
  allowZero?: boolean;
  /** Empty allowed (value null) — used for prices the user may not know yet. */
  optional?: boolean;
  /** Quick-pick values (metric) shown as chips under the field. */
  chips?: readonly number[];
  /** Render as a slider (percentages). */
  slider?: { min: number; max: number; step: number };
}

export interface ChoiceOption {
  value: string;
  /** Key under `opt.` */
  label: string;
}

export interface ChoiceSpec extends BaseSpec {
  kind: 'choice';
  options: readonly ChoiceOption[];
  default: string;
  /** Selecting an option fills these number inputs (metric). Editing them later switches to `custom` if present. */
  presets?: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

/** Multi-line text of "x; y" coordinate pairs (land polygon). */
export interface PointsSpec extends BaseSpec {
  kind: 'points';
  default: string;
}

export type InputSpec = NumberSpec | ChoiceSpec | PointsSpec;

export interface Output {
  id: string;
  /** null = cannot be computed from the given data (e.g. price not entered) — shown as "—" with a note. */
  value: number | null;
  unit: UnitCode;
  /** hero = the big number; main = key figures under it; default = detail list. */
  level?: 'hero' | 'main';
  decimals?: number;
  /** Never convert to imperial (converter results, counts). */
  fixedUnit?: boolean;
  /** Full label key override (default `out.<id>`). */
  labelKey?: string;
}

/** One formula line: "<label>: <expr with symbols> = <expr with numbers> = value unit". */
export interface Step {
  id: string;
  /** Uses {name} placeholders that are replaced by the symbol and by the formatted number. */
  expr: string;
  vars: Readonly<Record<string, number>>;
  value: number;
  unit: UnitCode;
  decimals?: number;
}

export interface EstimateLine {
  category: EstimateItemCategory;
  /** Output id whose label names the line. */
  outputId: string;
  quantity: number;
  /** One of the common `unit.*` codes understood by the estimate feature. */
  unit: 'pcs' | 'm' | 'm2' | 'm3' | 'kg' | 't' | 'l' | 'pack' | 'roll' | 'sheet' | 'day' | 'trip' | 'h';
  unitPrice: number | null;
}

export interface ComputeOutput {
  outputs: readonly Output[];
  steps: readonly Step[];
  /** Method and assumptions (always shown under the formula). */
  notes?: readonly Msg[];
  /** Non-blocking warnings about the inputs or result. */
  warnings?: readonly Msg[];
  estimate?: readonly EstimateLine[];
}

export interface CalcError extends Msg {
  /** Input the error belongs to (shown under that field); absent = form-level. */
  field?: string;
}

export interface ComputeFailure {
  errors: readonly CalcError[];
}

export interface Reader {
  /** Number input (null optional → 0). */
  n(id: string): number;
  /** Optional number (null when left empty). */
  opt(id: string): number | null;
  /** Choice / points input. */
  s(id: string): string;
}

export interface CalculatorDef {
  id: string;
  category: CategoryId;
  icon: IconName;
  inputs: readonly InputSpec[];
  compute: (r: Reader) => ComputeOutput | ComputeFailure;
}

export type RunResult =
  | ({ ok: true; values: Values } & ComputeOutput)
  | { ok: false; errors: readonly CalcError[] };

export const isFailure = (r: ComputeOutput | ComputeFailure): r is ComputeFailure => 'errors' in r;
