import type { NativeMeasureResult } from '../../core/native';
import type { RoomScanResult } from '../../core/model';

const CONFIDENCE = { good: 0.9, fair: 0.75, poor: 0.5 } as const;

/**
 * Native 'scan' result → the app's room scan. Points are the floor corners (ARCore world, +Y up) followed by
 * the ceiling point; plan = world (x, z), centered on the origin. Returns null without 3 corners and a height.
 */
export function roomFromLiveScan(r: NativeMeasureResult): RoomScanResult | null {
  const corners = r.points.slice(0, -1);
  if (corners.length < 3 || !r.heightM) return null;
  const cx = corners.reduce((s, p) => s + p.x, 0) / corners.length;
  const cz = corners.reduce((s, p) => s + p.z, 0) / corners.length;
  const confidence = CONFIDENCE[r.trackingQuality ?? 'fair'];
  return {
    jobId: 'live',
    polygon: corners.map((p) => ({ x: p.x - cx, y: p.z - cz })),
    height: r.heightM,
    openings: (r.openings ?? []).filter((o) => o.edgeIndex < corners.length).map((o) => ({ ...o, confidence })),
    edgeConfidence: corners.map(() => confidence),
    confidence,
    unknownRegions: [],
    scaleMethod: 'ar',
  };
}

/** Native AR screen label keys → keys of the scan i18n `ar` group. */
export const AR_LABELS: Readonly<Record<string, string>> = {
  title: 'title', 'action.done': 'done', 'action.step': 'step', 'action.close': 'close', 'action.undo': 'undo',
  'action.clear': 'clear', 'action.add': 'add', 'track.initializing': 'initializing', 'track.motion': 'motion',
  'track.light': 'light', 'track.features': 'features', 'track.camera': 'camera', 'track.bad': 'bad',
  'track.searching': 'searching', 'track.noSurface': 'noSurface', 'hint.point': 'point', 'hint.next': 'next',
  'hint.roomFloor': 'roomFloor', 'hint.roomStep': 'roomStep', 'hint.roomHeight': 'roomHeight', 'hint.complete': 'complete',
  'hint.openingStart': 'openingStart', 'hint.openingEnd': 'openingEnd', 'total.area': 'area', 'total.perimeter': 'perimeter',
  'total.height': 'totalHeight', 'total.openings': 'openings', accuracy: 'accuracy', unitCm: 'cm', unitM: 'm', unitM2: 'm2',
  'discard.title': 'discardTitle', 'discard.message': 'discardMessage', 'discard.confirm': 'discardConfirm', 'discard.keep': 'discardKeep',
};

export const DIMS_LIMITS = { side: { min: 1, max: 30 }, height: { min: 1.8, max: 6 }, openings: { min: 0, max: 4 } } as const;
const DOOR = { width: 0.9, height: 2.1, sillHeight: 0 };
const WINDOW = { width: 1.2, height: 1.4, sillHeight: 0.9 };
const OPENING_GAP_M = 0.3;

/**
 * Rectangular room from tape-measured length × width × height. Doors go round the walls from the front (wall 0),
 * windows from the back (wall 2), each wall's openings evenly spaced; one that no longer fits its wall is skipped.
 */
export function roomFromDimensions(length: number, width: number, height: number, doors: number, windows: number): RoomScanResult {
  const polygon = [{ x: -length / 2, y: -width / 2 }, { x: length / 2, y: -width / 2 }, { x: length / 2, y: width / 2 }, { x: -length / 2, y: width / 2 }];
  const sides = [length, width, length, width];
  const perWall: { kind: 'door' | 'window'; size: typeof DOOR }[][] = [[], [], [], []];
  for (let i = 0; i < doors; i += 1) perWall[i % 4]!.push({ kind: 'door', size: DOOR });
  for (let i = 0; i < windows; i += 1) perWall[(i + 2) % 4]!.push({ kind: 'window', size: { ...WINDOW, height: Math.min(WINDOW.height, height - WINDOW.sillHeight - 0.2) } });
  const openings = perWall.flatMap((items, edgeIndex) => {
    const fits = items.filter((_, k) => items.slice(0, k + 1).reduce((s, o) => s + o.size.width + OPENING_GAP_M, OPENING_GAP_M) <= sides[edgeIndex]!);
    return fits.map((o, k) => ({ edgeIndex, kind: o.kind, ...o.size, offset: (sides[edgeIndex]! * (k + 1)) / (fits.length + 1), confidence: 1 }));
  });
  return { jobId: 'manual', polygon, height, openings, edgeConfidence: [1, 1, 1, 1], confidence: 1, unknownRegions: [], scaleMethod: 'known_length' };
}
