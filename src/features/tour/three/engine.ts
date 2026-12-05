import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import type { HouseModel, Vec2 } from '../../../core/model';
import type { GraphicsQuality } from '../../../core/settings';
import { buildHouseObject3D, disposeObject3D } from '../../studio/api';
import { EYE_HEIGHT, moveWithCollision, resolveCollision, wallSegments, type Segment } from '../lib/collision';
import { walkthroughWaypoints, type Spawn } from '../lib/navigation';
import { orbitPath, samplePath, waypointPath, type CameraPath, type Pose } from '../lib/path';
import { TourLighting, type LightingSettings } from './lighting';
import { canvasToBlob, capturePanorama, type PanoramaImage } from './panorama';

export interface WalkState {
  floorId: string;
  pos: Vec2;
  yaw: number;
}

const WALK_SPEED = 1.5; // m/s at full joystick deflection
const LOOK_RAD_PER_PX = 0.0042;
const PITCH_LIMIT = 1.35;
const FOV = 70;
const NOTIFY_MS = 150;

export function applyPose(camera: THREE.PerspectiveCamera, p: Pose): void {
  camera.position.set(p.x, p.y, p.z);
  camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
}

/** Owns the walk-through renderer, scene, first-person controller and all three.js resources. */
export class TourEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 600);
  private readonly model: THREE.Group;
  private readonly ground: THREE.Mesh;
  private readonly lighting: TourLighting;
  private readonly bounds: THREE.Box3;
  private readonly segments = new Map<string, Segment[]>();
  private readonly ro: ResizeObserver;
  private state: WalkState;
  private pitch = 0;
  private move = { x: 0, y: 0 };
  private playback: { path: CameraPath; startMs: number; onTick: (t: number) => void; onEnd: () => void } | null = null;
  private paused = false;
  private dirty = true;
  private lastMs = 0;
  private lastNotify = 0;
  private notifyPending = false;
  private lightingCfg: LightingSettings | null = null;
  /** Floor whose lamps are lit when set by litFloor (export); else the played path's floor, else the walker's. */
  private lampFloor: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly house: HouseModel,
    spawn: Spawn,
    private readonly quality: GraphicsQuality,
    private readonly onWalk: (s: WalkState) => void,
  ) {
    const preset = GRAPHICS_PRESETS[quality];
    this.renderer = new THREE.WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.renderer.domElement.className = 'tour-canvas';
    container.appendChild(this.renderer.domElement);

    this.model = buildHouseObject3D(house, { quality, showRoof: true, showFurniture: true, showSite: true });
    this.scene.add(this.model);
    this.bounds = new THREE.Box3().setFromObject(this.model);
    this.ground = this.createGround();
    this.scene.add(this.ground);
    this.lighting = new TourLighting(this.scene, house, quality, this.bounds);

    this.state = { floorId: spawn.floorId, pos: resolveCollision(spawn.pos, this.segmentsOf(spawn.floorId)), yaw: spawn.yaw };
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    this.renderer.setAnimationLoop((ms) => this.tick(ms));
  }

  private createGround(): THREE.Mesh {
    const size = this.bounds.isEmpty() ? 60 : Math.max(40, this.bounds.getSize(new THREE.Vector3()).length() * 4);
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9aa58a, roughness: 1 }));
    const c = this.bounds.isEmpty() ? new THREE.Vector3() : this.bounds.getCenter(new THREE.Vector3());
    mesh.position.set(c.x, -0.02, c.z);
    mesh.receiveShadow = GRAPHICS_PRESETS[this.quality].shadows;
    return mesh;
  }

  private segmentsOf(floorId: string): Segment[] {
    let s = this.segments.get(floorId);
    if (!s) {
      s = wallSegments(this.house, floorId);
      this.segments.set(floorId, s);
    }
    return s;
  }

  private eyeY(floorId: string): number {
    return (this.house.floors.find((f) => f.id === floorId)?.elevation ?? 0) + EYE_HEIGHT;
  }

  pose(): Pose {
    return { x: this.state.pos.x, y: this.eyeY(this.state.floorId), z: this.state.pos.y, yaw: this.state.yaw, pitch: this.pitch };
  }

  walkState(): WalkState {
    return this.state;
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private tick(ms: number): void {
    const dt = this.lastMs ? Math.min(0.1, (ms - this.lastMs) / 1000) : 0;
    this.lastMs = ms;
    if (this.paused) return;
    if (this.playback) {
      const t = (ms - this.playback.startMs) / 1000;
      applyPose(this.camera, samplePath(this.playback.path.samples, t));
      this.playback.onTick(Math.min(t, this.playback.path.duration));
      if (t >= this.playback.path.duration) {
        const end = this.playback.onEnd;
        this.stopPath();
        end();
      }
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if ((this.move.x || this.move.y) && dt > 0) {
      const { yaw } = this.state;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const rx = Math.cos(yaw);
      const rz = -Math.sin(yaw);
      const d = { x: (fx * this.move.y + rx * this.move.x) * WALK_SPEED * dt, y: (fz * this.move.y + rz * this.move.x) * WALK_SPEED * dt };
      this.state = { ...this.state, pos: moveWithCollision(this.state.pos, d, this.segmentsOf(this.state.floorId)) };
      this.dirty = true;
    }
    if (this.dirty) {
      this.dirty = false;
      this.notifyPending = true;
      applyPose(this.camera, this.pose());
      this.renderer.render(this.scene, this.camera);
    }
    if (this.notifyPending && ms - this.lastNotify > NOTIFY_MS) {
      this.notifyPending = false;
      this.lastNotify = ms;
      this.onWalk(this.state);
    }
  }

  /** Joystick input, each axis −1..1 (y = forward). */
  setMove(x: number, y: number): void {
    this.move = { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
  }

  look(dxPx: number, dyPx: number): void {
    if (this.playback) return;
    this.state = { ...this.state, yaw: this.state.yaw - dxPx * LOOK_RAD_PER_PX };
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dyPx * LOOK_RAD_PER_PX));
    this.dirty = true;
  }

  teleport(floorId: string, pos: Vec2, yaw = this.state.yaw): void {
    if (!this.house.floors.some((f) => f.id === floorId)) return;
    this.state = { floorId, pos: resolveCollision(pos, this.segmentsOf(floorId)), yaw };
    this.pitch = 0;
    if (this.lightingCfg) this.lighting.apply(this.lightingCfg, this.lampFloorId());
    this.dirty = true;
    this.lastNotify = 0;
    this.onWalk(this.state);
  }

  setLighting(cfg: LightingSettings): void {
    this.lightingCfg = cfg;
    this.lighting.apply(cfg, this.lampFloorId());
    this.dirty = true;
  }

  private lampFloorId(): string {
    return this.lampFloor ?? this.playback?.path.floorId ?? this.state.floorId;
  }

  /** Lights interior lamps of `floorId` (null = the walker's floor again), e.g. while exporting a path. */
  litFloor(floorId: string | null): void {
    this.lampFloor = floorId;
    if (this.lightingCfg) this.lighting.apply(this.lightingCfg, this.lampFloorId());
    this.dirty = true;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.dirty = true;
  }

  playPath(path: CameraPath, onTick: (t: number) => void, onEnd: () => void): void {
    this.playback = { path, startMs: performance.now(), onTick, onEnd };
    this.litFloor(this.lampFloor);
  }

  stopPath(): void {
    this.playback = null;
    this.litFloor(this.lampFloor);
  }

  /** Orbit around the whole house, above the roof line. */
  orbitPreset(): CameraPath | null {
    if (this.bounds.isEmpty()) return null;
    const c = this.bounds.getCenter(new THREE.Vector3());
    const size = this.bounds.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.z) * 0.85 + 5;
    return orbitPath({ x: c.x, y: c.y, z: c.z }, radius, this.bounds.max.y + 3);
  }

  /** Room-to-room walk on the current floor, through doors. */
  walkthroughPreset(): CameraPath | null {
    const { floorId, pos, yaw } = this.state;
    const pts = walkthroughWaypoints(this.house, floorId);
    const path = waypointPath(pts.length ? pts : [pos], this.eyeY(floorId), 1.1, 0.8, yaw);
    return path && { ...path, floorId };
  }

  async screenshot(): Promise<{ blob: Blob; width: number; height: number }> {
    this.renderer.render(this.scene, this.camera);
    const canvas = this.renderer.domElement;
    const blob = await canvasToBlob(canvas, 'image/png');
    return { blob, width: canvas.width, height: canvas.height };
  }

  panorama(): Promise<PanoramaImage> {
    return capturePanorama(this.renderer, this.scene, this.camera.position.clone(), this.camera.rotation.y, this.quality);
  }

  /** Separate offscreen renderer at the export size; caller disposes. */
  createExportRenderer(width: number, height: number): { canvas: HTMLCanvasElement; render: (p: Pose) => void; dispose: () => void } {
    const preset = GRAPHICS_PRESETS[this.quality];
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const r = new THREE.WebGLRenderer({ canvas, antialias: preset.antialias, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.setSize(width, height, false);
    r.shadowMap.enabled = preset.shadows;
    r.shadowMap.type = this.renderer.shadowMap.type;
    const cam = new THREE.PerspectiveCamera(FOV, width / height, 0.05, 600);
    return {
      canvas,
      render: (p) => {
        applyPose(cam, p);
        r.render(this.scene, cam);
      },
      dispose: () => {
        r.dispose();
        r.forceContextLoss();
      },
    };
  }

  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    this.lighting.dispose();
    disposeObject3D(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
