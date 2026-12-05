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
import { averageRay, cameraRay, ceilingHeight, floorPoint, roomFromCorners, type Vec3 } from './quick';
import './quick.css';

const SMOOTH_SAMPLES = 8;
const LIVE_REFRESH_MS = 100;
const SENSOR_WAIT_MS = 2500;
const DEFAULT_CEILING_M = 2.7;
const CEILING_RANGE_M = { min: 1.8, max: 6 } as const;
const PLAN_PX = 180;

type SensorState = 'waiting' | 'ok' | 'none';

/**
 * Smoothed camera ray from DeviceOrientation. Locks to the first event type that delivers angles, so every corner
 * of one scan shares the same heading reference (relative gyro vs. compass-based absolute).
 */
function useCameraRay(active: boolean): { live: Vec3 | null; sensors: SensorState; read: () => Vec3 | null } {
  const samples = useRef<Vec3[]>([]);
  const [live, setLive] = useState<Vec3 | null>(null);
  const [sensors, setSensors] = useState<SensorState>('waiting');
  useEffect(() => {
    if (!active) return;
    let source: string | null = null;
    const onEvent = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      source ??= e.type;
      if (e.type !== source) return;
      samples.current = [...samples.current.slice(1 - SMOOTH_SAMPLES), cameraRay(e.alpha, e.beta, e.gamma)];
    };
    const events = ['deviceorientation', 'deviceorientationabsolute'] as const;
    events.forEach((n) => window.addEventListener(n, onEvent as EventListener));
    const tick = setInterval(() => setLive(averageRay(samples.current)), LIVE_REFRESH_MS);
    const giveUp = setTimeout(() => setSensors(samples.current.length ? 'ok' : 'none'), SENSOR_WAIT_MS);
    return () => {
      events.forEach((n) => window.removeEventListener(n, onEvent as EventListener));
      clearInterval(tick);
      clearTimeout(giveUp);
      samples.current = [];
    };
  }, [active]);
  return { live, sensors: live ? 'ok' : sensors, read: () => averageRay(samples.current) };
}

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

export function QuickScanScreen() {
  const t = useT(scanI18n);
  const tc = useT(common);
  const f = useFormat();
  const video = useRef<HTMLVideoElement>(null);
  const [raw, setRaw] = useState('1,4');
  const [scanning, setScanning] = useState(false);
  const [mode, setMode] = useState<'corners' | 'ceiling'>('corners');
  const [corners, setCorners] = useState<Vec2[]>([]);
  const [ceiling, setCeiling] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const { live, sensors, read } = useCameraRay(scanning);
  useCamera(video, scanning, () => {
    toast.error(t('quick.noCamera'));
    setScanning(false);
  });

  const parsed = validateNumber(raw, { min: 0.5, max: 2.5 });
  const h = parsed.ok ? parsed.value : 0;
  const liveFloor = live && mode === 'corners' ? floorPoint(live, h) : null;
  const liveCeiling = live && mode === 'ceiling' ? ceilingHeight(live, h, corners) : null;
  const area = corners.length > 2 ? polygonArea(corners) : 0;

  const start = async () => {
    const p = await ensurePermission('camera');
    if (p === 'granted') setScanning(true);
    else if (p === 'denied') toast.error(permissionDeniedMessage());
  };
  const addCorner = () => {
    const ray = read();
    const p = ray && floorPoint(ray, h);
    if (p) setCorners((c) => [...c, p]);
    else toast.info(t('quick.aimLower'));
  };
  const markCeiling = () => {
    const ray = read();
    const value = ray && ceilingHeight(ray, h, corners);
    if (value === null) return toast.info(t('quick.aimHigher'));
    if (value < CEILING_RANGE_M.min || value > CEILING_RANGE_M.max) return toast.error(t('quick.badCeiling', { h: f.number(value, 2) }));
    setCeiling(value);
    setMode('corners');
  };
  const finish = async () => {
    const room = roomFromCorners(corners, ceiling ?? DEFAULT_CEILING_M);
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

  const hint = mode === 'corners'
    ? liveFloor ? t('quick.distance', { d: f.number(Math.hypot(liveFloor.x, liveFloor.y), 2) }) : t('quick.aimLower')
    : liveCeiling !== null ? t('quick.height', { h: f.number(liveCeiling, 2) }) : t('quick.aimHigher');

  return (
    <Screen
      title={t('quick.title')}
      footer={
        <div className="stack stack--sm">
          {mode === 'corners' ? (
            <Button block icon="plus" onClick={addCorner} disabled={sensors !== 'ok'}>{t('quick.addCorner')}</Button>
          ) : (
            <Button block icon="ruler" onClick={markCeiling} disabled={sensors !== 'ok'}>{t('quick.markCeiling')}</Button>
          )}
          <div className="qscan__row">
            <Button variant="outline" onClick={() => setCorners((c) => c.slice(0, -1))} disabled={corners.length === 0 || mode !== 'corners'}>{t('quick.undo')}</Button>
            <Button variant="outline" onClick={() => setMode(mode === 'corners' ? 'ceiling' : 'corners')} disabled={corners.length === 0}>
              {mode === 'corners' ? t('quick.measureCeiling') : t('quick.backToCorners')}
            </Button>
          </div>
          <Button block variant="secondary" icon="cube" loading={busy} onClick={() => void finish()} disabled={corners.length < 3}>{t('quick.finish')}</Button>
        </div>
      }
    >
      <div className="stack stack--sm">
        {sensors === 'none' && <Notice tone="danger">{t('quick.noSensors')}</Notice>}
        {mode === 'ceiling' && <Notice icon="info">{t('quick.ceilingTip')}</Notice>}
        <div className="qscan__view">
          <video ref={video} className="qscan__video" autoPlay muted playsInline />
          <div className="qscan__cross" aria-hidden="true" />
          <div className="qscan__hint" role="status">{hint}</div>
        </div>
        <div className="qscan__info">
          <MiniPlan corners={corners} live={liveFloor} />
          <div className="stack stack--sm text-body">
            <span>{t('quick.corners', { n: corners.length })}</span>
            {area > 0 && <span>{t('quick.area', { a: f.number(area, 2) })}</span>}
            <span>{t('quick.height', { h: f.number(ceiling ?? DEFAULT_CEILING_M, 2) })}</span>
          </div>
        </div>
      </div>
    </Screen>
  );
}
