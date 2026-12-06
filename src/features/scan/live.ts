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
