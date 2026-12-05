import { createPersistedStore } from '../../../core/store';
import { parseDecimal } from '../../../core/validation';
import type { QuantityParams, QuantityPriceKey } from '../../estimate/quantities';

/**
 * User inputs for the approximate estimate of an AI concept. Everything is typed by the user
 * (raw field text, persisted on this device). Nothing is pre-filled with prices.
 */

export const PRICE_KEYS: readonly QuantityPriceKey[] = ['brick', 'mortar', 'floorCovering', 'paint', 'roofing'];

export interface EstimateInputs {
  brickLength: string;
  brickWidth: string;
  brickHeight: string;
  joint: string;
  paintCoverage: string;
  paintCoats: string;
  wastePct: number;
  prices: Record<QuantityPriceKey, string>;
}

export const DEFAULT_ESTIMATE_INPUTS: EstimateInputs = {
  brickLength: '',
  brickWidth: '',
  brickHeight: '',
  joint: '',
  paintCoverage: '',
  paintCoats: '',
  wastePct: 5,
  prices: { brick: '', mortar: '', floorCovering: '', paint: '', roofing: '', foundation: '' },
};

/** Common single clay brick (GOST 530 "odinarniy") with a 10 mm joint — offered as a one-tap preset, never applied silently. */
export const STANDARD_BRICK = { brickLength: '250', brickWidth: '120', brickHeight: '65', joint: '10' } as const;

const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, 32) : '');

export function sanitizeEstimateInputs(raw: unknown, d: EstimateInputs): EstimateInputs {
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<Record<keyof EstimateInputs, unknown>>;
  const prices = (r.prices && typeof r.prices === 'object' ? r.prices : {}) as Partial<Record<QuantityPriceKey, unknown>>;
  const waste = typeof r.wastePct === 'number' && Number.isFinite(r.wastePct) ? Math.min(30, Math.max(0, r.wastePct)) : d.wastePct;
  return {
    brickLength: str(r.brickLength),
    brickWidth: str(r.brickWidth),
    brickHeight: str(r.brickHeight),
    joint: str(r.joint),
    paintCoverage: str(r.paintCoverage),
    paintCoats: str(r.paintCoats),
    wastePct: waste,
    prices: { brick: str(prices.brick), mortar: str(prices.mortar), foundation: str(prices.foundation), floorCovering: str(prices.floorCovering), paint: str(prices.paint), roofing: str(prices.roofing) },
  };
}

export const estimateInputsStore = createPersistedStore('usta360.ai.estimate.v1', DEFAULT_ESTIMATE_INPUTS, sanitizeEstimateInputs);

/** Positive finite number from field text, or null (empty, malformed, zero or negative). */
const positive = (raw: string): number | null => {
  const n = parseDecimal(raw);
  return n !== null && n > 0 ? n : null;
};

/** Field text → computeQuantities params. Invalid/empty values become "missing" (never guessed). */
export function toQuantityParams(i: EstimateInputs): QuantityParams {
  const l = positive(i.brickLength);
  const w = positive(i.brickWidth);
  const h = positive(i.brickHeight);
  const joint = parseDecimal(i.joint);
  const brick = l && w && h && joint !== null && joint >= 0 ? { lengthMm: l, widthMm: w, heightMm: h, jointMm: joint } : null;
  const coverage = positive(i.paintCoverage);
  const coats = positive(i.paintCoats);
  const prices: Partial<Record<QuantityPriceKey, number>> = {};
  for (const key of PRICE_KEYS) {
    const n = parseDecimal(i.prices[key]);
    if (n !== null && n >= 0) prices[key] = n;
  }
  return {
    brick,
    wastePct: i.wastePct,
    paint: coverage && coats ? { coverageM2PerL: coverage, coats: Math.round(coats) } : null,
    prices,
  };
}

/** Field-level problem for inline errors: 'invalid' when text is present but unusable. */
export const fieldProblem = (raw: string, allowZero = false): 'invalid' | null => {
  if (!raw.trim()) return null;
  const n = parseDecimal(raw);
  return n === null || n < 0 || (!allowZero && n === 0) ? 'invalid' : null;
};
