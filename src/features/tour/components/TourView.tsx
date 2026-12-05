import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { MediaItem } from '../../../core/db';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import { haptics } from '../../../core/haptics';
import { common, useT } from '../../../core/i18n';
import type { HouseModel, Room } from '../../../core/model';
import { navigate } from '../../../core/router';
import { useGraphicsQuality } from '../../../core/settings';
import { useStore } from '../../../core/store';
import { Button, EmptyState, IconButton, Screen, Spinner, toast } from '../../../core/ui';
import { floorLabel, roomLabel } from '../floorLabel';
import { tourI18n } from '../i18n';
import { roomAt, roomInteriorPoint, spawnPoint, stairMoveAt, type Spawn } from '../lib/navigation';
import { findCity, localToUtcMs, solarPosition } from '../lib/solar';
import { saveTourMedia, storageErrorMessage } from '../media';
import { loadPrefs, pathStore, savePrefs, type TourPrefs } from '../state';
import { TourEngine, type WalkState } from '../three/engine';
import { Joystick } from './Joystick';
import { LightingSheet } from './LightingSheet';
import { MediaSheet } from './MediaSheet';
import { RoomsSheet } from './RoomsSheet';
import { useCameraPath } from './useCameraPath';
import { VideoSheet } from './VideoSheet';
import { ExportProgress, useVideoExport } from './useVideoExport';

interface TourViewProps {
  projectId: string;
  projectName: string;
  house: HouseModel;
}

type SheetName = 'rooms' | 'lighting' | 'video' | null;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function TourView({ projectId, projectName, house }: TourViewProps) {
  const t = useT(tourI18n);
  const tc = useT(common);
  const quality = useGraphicsQuality();
  const stageRef = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<TourEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [walk, setWalk] = useState<WalkState | null>(null);
  const walkRef = useRef<WalkState | null>(null);
  const [prefs, setPrefs] = useState<TourPrefs>(() => loadPrefs(projectId));
  const [sheet, setSheet] = useState<SheetName>(null);
  const [busy, setBusy] = useState<'screenshot' | 'panorama' | null>(null);
  const [result, setResult] = useState<{ item: MediaItem; title: string } | null>(null);
  const path = useStore(pathStore, (s) => s[projectId] ?? null);
  const houseKey = `${house.id}:${house.meta.updatedAt}`;
  const houseRef = useRef(house);
  houseRef.current = house;

  // engine lifecycle (rebuilt when the model or graphics quality changes; walk position is kept)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const h = houseRef.current;
    const prev = walkRef.current;
    const spawn: Spawn | null = prev && h.floors.some((f) => f.id === prev.floorId) ? { ...prev } : spawnPoint(h);
    if (!spawn) {
      setFailed(true);
      return undefined;
    }
    let eng: TourEngine;
    try {
      eng = new TourEngine(stage, h, spawn, quality, (s) => {
        walkRef.current = s;
        setWalk(s);
      });
    } catch {
      setFailed(true);
      return undefined;
    }
    setFailed(false);
    setEngine(eng);
    walkRef.current = eng.walkState();
    setWalk(eng.walkState());
    // the browser may drop this context (GPU reset, too many contexts): show the error state, not a black canvas
    const canvas = eng.renderer.domElement;
    const onLost = (): void => {
      setEngine(null);
      setFailed(true);
    };
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      setEngine(null);
      eng.dispose();
    };
  }, [houseKey, quality]);

  const city = findCity(prefs.cityId);
  const sun = useMemo(() => {
    const ms = localToUtcMs(prefs.dateIso, prefs.minutes, city.utcOffset);
    return ms === null ? null : solarPosition(ms, city.lat, city.lon);
  }, [prefs.dateIso, prefs.minutes, city]);

  useEffect(() => {
    engine?.setLighting({
      mode: prefs.mode,
      sunAzimuthDeg: sun?.azimuthDeg ?? 180,
      sunElevationDeg: sun?.elevationDeg ?? 45,
      northDeg: prefs.northDeg,
      interiorOn: prefs.interiorOn,
      interiorLevel: prefs.interiorLevel,
    });
  }, [engine, prefs, sun]);

  const updatePrefs = useCallback(
    (patch: Partial<TourPrefs>) => {
      setPrefs((p) => {
        const next = { ...p, ...patch };
        savePrefs(projectId, next);
        return next;
      });
    },
    [projectId],
  );

  const camPath = useCameraPath(engine, projectId, path);
  const exporter = useVideoExport(engine, projectId);
  const locked = camPath.mode !== 'idle' || exporter.running;

  const floor = walk ? house.floors.find((f) => f.id === walk.floorId) : undefined;
  const room = walk ? roomAt(house, walk.floorId, walk.pos) : null;
  const stair = walk && !locked ? stairMoveAt(house, walk.floorId, walk.pos) : null;

  const jump = (r: Room) => {
    setSheet(null);
    engine?.teleport(r.floorId, roomInteriorPoint(r));
    void haptics.tap();
  };

  const capture = async (kind: 'screenshot' | 'panorama') => {
    if (!engine || busy) return;
    setBusy(kind);
    try {
      await nextFrame();
      const img = kind === 'screenshot' ? await engine.screenshot() : await engine.panorama();
      let item: MediaItem;
      try {
        item = await saveTourMedia({ projectId, kind, blob: img.blob, ext: kind === 'screenshot' ? 'png' : 'jpg', width: img.width, height: img.height });
      } catch (e) {
        toast.error(storageErrorMessage(e));
        return;
      }
      void haptics.success();
      toast.success(t(kind === 'screenshot' ? 'capture.screenshotSaved' : 'capture.panoramaSaved'));
      setResult({ item, title: t(kind === 'screenshot' ? 'result.screenshot' : 'result.panorama') });
    } catch {
      void haptics.error();
      toast.error(t('capture.failed'));
    } finally {
      setBusy(null);
    }
  };

  // drag anywhere on the view (outside the joystick) to look around
  const lookPtr = useRef<{ id: number; x: number; y: number } | null>(null);
  const onLookDown = (e: PointerEvent<HTMLDivElement>) => {
    if (lookPtr.current || e.target !== e.currentTarget.querySelector('canvas')) return;
    lookPtr.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onLookMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = lookPtr.current;
    if (!p || p.id !== e.pointerId) return;
    engine?.look(e.clientX - p.x, e.clientY - p.y);
    lookPtr.current = { ...p, x: e.clientX, y: e.clientY };
  };
  const onLookUp = (e: PointerEvent<HTMLDivElement>) => {
    if (lookPtr.current?.id === e.pointerId) lookPtr.current = null;
  };

  const subtitle = [floor ? floorLabel(t, floor) : null, room ? roomLabel(t, house, room) : t('hud.outside')].filter(Boolean).join(' · ');

  return (
    <Screen
      title={projectName}
      subtitle={walk ? subtitle : t('title')}
      bleed
      actions={
        <>
          <IconButton icon="room" label={t('actions.rooms')} onClick={() => setSheet('rooms')} disabled={!engine || locked} />
          <IconButton icon="sunSim" label={t('actions.lighting')} onClick={() => setSheet('lighting')} disabled={!engine} />
        </>
      }
    >
      <div
        ref={stageRef}
        className="tour-stage"
        role="application"
        aria-label={t('hud.lookArea')}
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
      >
        {failed && (
          <div className="tour-stage__overlay">
            <EmptyState tone="danger" icon="cube" title={t('webglError.title')} description={t('webglError.body')} action={<Button variant="secondary" icon="settings" onClick={() => navigate('settings')}>{tc('action.settings')}</Button>} />
          </div>
        )}
        {!engine && !failed && (
          <div className="tour-stage__overlay">
            <Spinner size={32} />
          </div>
        )}
        {engine && (
          <>
            {camPath.banner}
            <Joystick label={t('hud.joystick')} disabled={camPath.mode === 'preview' || exporter.running} onChange={(x, y) => engine.setMove(x, y)} />
            {stair && (
              <Button
                className="tour-stairs"
                variant="navy"
                icon="stairs"
                onClick={() => {
                  void haptics.medium();
                  engine.teleport(stair.targetFloorId, stair.target);
                }}
              >
                {t(stair.direction === 'up' ? 'hud.stairsUp' : 'hud.stairsDown')}
              </Button>
            )}
            <div className="tour-tools" role="toolbar" aria-label={t('title')}>
              <IconButton icon="screenshot" variant="overlay" size="lg" label={t('actions.screenshot')} disabled={!!busy || locked} onClick={() => void capture('screenshot')} />
              <IconButton icon="panorama" variant="overlay" size="lg" label={t('actions.panorama')} disabled={!!busy || locked} onClick={() => void capture('panorama')} />
              <IconButton icon="video" variant="overlay" size="lg" label={t('actions.video')} disabled={!!busy || locked} onClick={() => setSheet('video')} />
            </div>
            {busy === 'panorama' && (
              <div className="tour-stage__overlay tour-stage__overlay--dim" role="status">
                <Spinner size={32} />
                <span>{t('capture.panoramaBusy')}</span>
              </div>
            )}
          </>
        )}
      </div>

      {walk && (
        <RoomsSheet open={sheet === 'rooms'} onClose={() => setSheet(null)} house={house} currentFloorId={walk.floorId} currentRoomId={room?.id ?? null} onJump={jump} />
      )}
      <LightingSheet open={sheet === 'lighting'} onClose={() => setSheet(null)} prefs={prefs} sun={sun} onChange={updatePrefs} />
      <VideoSheet
        open={sheet === 'video'}
        onClose={() => setSheet(null)}
        path={path}
        maxVideoHeight={GRAPHICS_PRESETS[quality].maxVideoHeight}
        onRecord={() => {
          setSheet(null);
          camPath.startRecording();
        }}
        onOrbit={() => camPath.applyPreset('orbit')}
        onWalkthrough={() => camPath.applyPreset('walkthrough')}
        onPreview={() => {
          setSheet(null);
          camPath.startPreview();
        }}
        onClear={camPath.clear}
        onExport={(option, caps) => {
          if (!path) return;
          setSheet(null);
          void exporter.start(path, option, caps).then((item) => item && setResult({ item, title: t('result.video') }));
        }}
      />
      <ExportProgress state={exporter} />
      <MediaSheet item={result?.item ?? null} title={result?.title} onClose={() => setResult(null)} />
    </Screen>
  );
}
