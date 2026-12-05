import { useEffect, useRef, useState, type RefObject } from 'react';
import { projectsRepo } from '../../core/db';
import { useFormat } from '../../core/format';
import { polygonArea } from '../../core/geometry';
import { common, useT } from '../../core/i18n';
import type { Vec2 } from '../../core/model';
import { ensurePermission, permissionDeniedMessage } from '../../core/permissions';
import { navigate } from '../../core/router';
import { Button, Notice, NumberField, Screen, toast } from '../../core/ui';
import { validateNumber, validationMessage } from '../../core/validation';
import { houseFromRoomScan } from '../studio/convert';
import { scanI18n } from './i18n';
import { ceilingHeight, floorPoint, roomFromCorners, roomFromWalls, type WallDistances } from './quick';
import { useCameraRay } from './useCameraRay';
import './quick.css';

const DEFAULT_CEILING_M = 2.7;
const CEILING_RANGE_M = { min: 1.8, max: 6 } as const;
const PLAN_PX = 180;
const WALL_COUNT = 4;

/** Back-camera preview; reports failure once. */
function useCamera(video: RefObject<HTMLVideoElement | null>, active: boolean, onFail: () => void): void {
  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => !cancelled && onFail());
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
    // onFail is a fresh closure each render; the stream must only restart when `active` changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, video]);
}

interface MiniPlanProps {
  corners: readonly Vec2[];
  live: Vec2 | null;
}

/** Top view: the phone at the centre, marked corners joined in order, the live aim point. */
function MiniPlan({ corners, live }: MiniPlanProps) {
  const pts = live ? [...corners, live] : corners;
  const extent = Math.max(1, ...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
  const k = (PLAN_PX / 2 - 10) / extent;
  const sx = (p: Vec2) => PLAN_PX / 2 + p.x * k;
  const sy = (p: Vec2) => PLAN_PX / 2 - p.y * k;
  const path = corners.map((p) => `${sx(p)},${sy(p)}`).join(' ');
  return (
    <svg className="qscan__plan" viewBox={`0 0 ${PLAN_PX} ${PLAN_PX}`} aria-hidden="true">
      {corners.length > 2 && <polygon points={path} className="qscan__room" />}
      {corners.length > 1 && <polyline points={path} className="qscan__edge" />}
      {corners.map((p, i) => <circle key={i} cx={sx(p)} cy={sy(p)} r={4} className="qscan__corner" />)}
      {live && <circle cx={sx(live)} cy={sy(live)} r={4} className="qscan__aim" />}
      <circle cx={PLAN_PX / 2} cy={PLAN_PX / 2} r={3} className="qscan__phone" />
    </svg>
  );
}

interface SetupProps {
  raw: string;
  onChange: (raw: string) => void;
  error?: string;
  onStart: () => void;
}

function Setup({ raw, onChange, error, onStart }: SetupProps) {
  const t = useT(scanI18n);
  const tc = useT(common);
  return (
    <div className="stack">
      <p className="text-body">{t('quick.intro')}</p>
      <NumberField label={t('quick.phoneHeight')} unit={tc('unit.m')} value={raw} onChange={onChange} hint={t('quick.phoneHint')} error={error} />
      <Notice icon="info">{t('quick.keepStill')}</Notice>
      <Button block icon="scan" disabled={Boolean(error)} onClick={onStart}>{t('quick.start')}</Button>
    </div>
  );
}

interface ScanReadoutProps {
  plan: Vec2[];
  live: Vec2 | null;
  count: string;
  ceiling: number;
}

function ScanReadout({ plan, live, count, ceiling }: ScanReadoutProps) {
  const t = useT(scanI18n);
  const f = useFormat();
  const area = plan.length > 2 ? polygonArea(plan) : 0;
  return (
    <div className="qscan__info">
      <MiniPlan corners={plan} live={live} />
      <div className="stack stack--sm text-body">
        <span>{count}</span>
        {area > 0 && <span>{t('quick.area', { a: f.number(area, 2) })}</span>}
        <span>{t('quick.height', { h: f.number(ceiling, 2) })}</span>
      </div>
    </div>
  );
}

export function QuickScanScreen() {
  const t = useT(scanI18n);
  const tc = useT(common);
  const f = useFormat();
  const video = useRef<HTMLVideoElement>(null);
  const [raw, setRaw] = useState('1,4');
  const [scanning, setScanning] = useState(false);
  const [mode, setMode] = useState<'floor' | 'ceiling'>('floor');
  const [corners, setCorners] = useState<Vec2[]>([]);
  const [walls, setWalls] = useState<number[]>([]);
  const [ceiling, setCeiling] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { live, sensors, heading, read } = useCameraRay(scanning);
  useCamera(video, scanning, () => {
    toast.error(t('quick.noCamera'));
    setScanning(false);
  });

  const tiltOnly = !heading;
  const parsed = validateNumber(raw, { min: 0.5, max: 2.5 });
  const h = parsed.ok ? parsed.value : 0;
  const wallsDone = walls.length === WALL_COUNT;
  const wallRoom = wallsDone ? roomFromWalls(walls as unknown as WallDistances, ceiling ?? DEFAULT_CEILING_M) : null;
  const plan = tiltOnly ? (wallRoom?.polygon ?? []) : corners;
  // ceiling is measured above a marked corner, or above the first wall on tilt-only phones
  const ceilingRefs: Vec2[] = tiltOnly ? (walls[0] ? [{ x: 0, y: walls[0] }] : []) : corners;
  const liveFloor = live && mode === 'floor' ? floorPoint(live, h) : null;
  const liveCeiling = live && mode === 'ceiling' ? ceilingHeight(live, h, ceilingRefs) : null;
  const marked = tiltOnly ? walls.length : corners.length;
  const canFinish = tiltOnly ? wallsDone : corners.length >= 3;

  const start = async () => {
    const p = await ensurePermission('camera');
    if (p === 'granted') setScanning(true);
    else if (p === 'denied') toast.error(permissionDeniedMessage());
  };
  const markFloor = () => {
    const ray = read();
    const p = ray && floorPoint(ray, h);
    if (!p) return toast.info(t('quick.aimLower'));
    if (tiltOnly) setWalls((w) => (w.length < WALL_COUNT ? [...w, Math.hypot(p.x, p.y)] : w));
    else setCorners((c) => [...c, p]);
  };
  const markCeiling = () => {
    const ray = read();
    const value = ray && ceilingHeight(ray, h, ceilingRefs);
    if (value === null) return toast.info(t('quick.aimHigher'));
    if (value < CEILING_RANGE_M.min || value > CEILING_RANGE_M.max) return toast.error(t('quick.badCeiling', { h: f.number(value, 2) }));
    setCeiling(value);
    setMode('floor');
  };
  const undo = () => (tiltOnly ? setWalls((w) => w.slice(0, -1)) : setCorners((c) => c.slice(0, -1)));
  const finish = async () => {
    const room = tiltOnly ? wallRoom : roomFromCorners(corners, ceiling ?? DEFAULT_CEILING_M);
    if (!room) return toast.error(t('quick.tooSmall'));
    setBusy(true);
    try {
      const house = houseFromRoomScan(room);
      const project = await projectsRepo.create({ name: t('projectName'), type: 'apartment', status: 'planning', archived: false, totalArea: polygonArea(room.polygon), floorsCount: 1, house });
      navigate('studioEditor', { projectId: project.id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tc('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  if (!scanning)
    return (
      <Screen title={t('quick.title')}>
        <Setup raw={raw} onChange={setRaw} error={raw && !parsed.ok ? validationMessage(parsed.error) : undefined} onStart={() => void start()} />
      </Screen>
    );

  const step = tiltOnly && !wallsDone ? `${t(`quick.wall${walls.length + 1}` as 'quick.wall1')} · ` : '';
  const hint = mode === 'floor'
    ? liveFloor ? step + t('quick.distance', { d: f.number(Math.hypot(liveFloor.x, liveFloor.y), 2) }) : step + t('quick.aimLower')
    : liveCeiling !== null ? t('quick.height', { h: f.number(liveCeiling, 2) }) : t('quick.aimHigher');
  const ready = sensors === 'ok';

  return (
    <Screen
      title={t('quick.title')}
      footer={
        <div className="stack stack--sm">
          {mode === 'floor' ? (
            <Button block icon="plus" onClick={markFloor} disabled={!ready || (tiltOnly && wallsDone)}>{tiltOnly ? t('quick.markWall') : t('quick.addCorner')}</Button>
          ) : (
            <Button block icon="ruler" onClick={markCeiling} disabled={!ready}>{t('quick.markCeiling')}</Button>
          )}
          <div className="qscan__row">
            <Button variant="outline" onClick={undo} disabled={marked === 0 || mode !== 'floor'}>{t('quick.undo')}</Button>
            <Button variant="outline" onClick={() => setMode(mode === 'floor' ? 'ceiling' : 'floor')} disabled={ceilingRefs.length === 0}>
              {mode === 'floor' ? t('quick.measureCeiling') : t('quick.backToCorners')}
            </Button>
          </div>
          <Button block variant="secondary" icon="cube" loading={busy} onClick={() => void finish()} disabled={!canFinish}>{t('quick.finish')}</Button>
        </div>
      }
    >
      <div className="stack stack--sm">
        {sensors === 'none' && <Notice tone="danger">{t('quick.noSensors')}</Notice>}
        {ready && tiltOnly && <Notice icon="info">{t('quick.tiltOnly')}</Notice>}
        {mode === 'ceiling' && <Notice icon="info">{tiltOnly ? t('quick.ceilingTipWall') : t('quick.ceilingTip')}</Notice>}
        <div className="qscan__view">
          <video ref={video} className="qscan__video" autoPlay muted playsInline />
          <div className="qscan__cross" aria-hidden="true" />
          <div className="qscan__hint" role="status">{hint}</div>
        </div>
        <ScanReadout
          plan={plan}
          live={tiltOnly ? null : liveFloor}
          count={tiltOnly ? t('quick.walls', { n: walls.length }) : t('quick.corners', { n: corners.length })}
          ceiling={ceiling ?? DEFAULT_CEILING_M}
        />
      </div>
    </Screen>
  );
}
