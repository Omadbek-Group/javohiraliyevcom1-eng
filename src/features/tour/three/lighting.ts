import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import { polygonArea } from '../../../core/geometry';
import type { HouseModel } from '../../../core/model';
import type { GraphicsQuality } from '../../../core/settings';
import { roomInteriorPoint } from '../lib/navigation';
import { sunDirection } from '../lib/solar';

export interface LightingSettings {
  mode: 'day' | 'night';
  /** Sun position from the solar formula (used in day mode). */
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  /** Bearing of true north, clockwise from the plan's up direction. */
  northDeg: number;
  interiorOn: boolean;
  /** 0..1 slider; 0.5 = nominal lamp power. */
  interiorLevel: number;
}

/** Interior lamps per floor (point lights are costly on weak GPUs). */
const LAMP_CAP: Record<GraphicsQuality, number> = { low: 4, medium: 8, high: 14 };

// Scene (not UI) colors: sky, sunlight and lamp tints.
const SKY_DAY = new THREE.Color(0xbcd6ee);
const SKY_DUSK = new THREE.Color(0xf0b583);
const SKY_NIGHT = new THREE.Color(0x0b1424);
const SUN_LOW = new THREE.Color(0xffa560);
const SUN_HIGH = new THREE.Color(0xfff3e0);
const LAMP = 0xffdcae;

const smooth = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export class TourLighting {
  private readonly hemi = new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2);
  private readonly lamps = new THREE.Group();
  private readonly lampGeo: THREE.CircleGeometry;
  private readonly lampMat = new THREE.MeshBasicMaterial({ color: LAMP, side: THREE.DoubleSide });
  private readonly center: THREE.Vector3;
  private readonly radius: number;
  private lampFloorId: string | null = null;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly house: HouseModel,
    private readonly quality: GraphicsQuality,
    bounds: THREE.Box3,
  ) {
    const preset = GRAPHICS_PRESETS[quality];
    this.center = bounds.isEmpty() ? new THREE.Vector3() : bounds.getCenter(new THREE.Vector3());
    this.radius = bounds.isEmpty() ? 10 : bounds.getBoundingSphere(new THREE.Sphere()).radius + 2;
    this.lampGeo = new THREE.CircleGeometry(0.16, preset.curveSegments);
    this.lampGeo.rotateX(Math.PI / 2);

    const s = this.sun;
    s.castShadow = preset.shadows;
    s.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    s.shadow.bias = -0.0004;
    s.shadow.normalBias = 0.03;
    const cam = s.shadow.camera;
    cam.left = -this.radius;
    cam.right = this.radius;
    cam.top = this.radius;
    cam.bottom = -this.radius;
    cam.near = 0.5;
    cam.far = this.radius * 2 + 30;
    s.target.position.copy(this.center);
    scene.add(this.hemi, s, s.target, this.lamps);
  }

  apply(cfg: LightingSettings, floorId: string): void {
    const day = cfg.mode === 'day';
    const el = cfg.sunElevationDeg;
    const bg = this.scene.background instanceof THREE.Color ? this.scene.background : new THREE.Color();
    if (day) {
      const up = smooth(-6, 18, el);
      bg.copy(SKY_NIGHT).lerp(SKY_DUSK, smooth(-8, 2, el)).lerp(SKY_DAY, smooth(2, 20, el));
      this.hemi.color.set(0xffffff);
      this.hemi.groundColor.set(0xb9b2a6);
      this.hemi.intensity = 0.12 + 1.15 * up;
      const dir = sunDirection(cfg.sunAzimuthDeg, el, cfg.northDeg);
      this.sun.visible = el > -1;
      this.sun.intensity = 2.6 * smooth(-1, 12, el);
      this.sun.color.copy(SUN_LOW).lerp(SUN_HIGH, smooth(0, 30, el));
      this.sun.position.set(this.center.x + dir.x * (this.radius + 10), this.center.y + dir.y * (this.radius + 10), this.center.z + dir.z * (this.radius + 10));
    } else {
      bg.copy(SKY_NIGHT);
      this.hemi.color.set(0x6f7fa8);
      this.hemi.groundColor.set(0x1a1f2b);
      this.hemi.intensity = 0.12;
      this.sun.visible = false;
    }
    this.scene.background = bg;
    this.updateLamps(cfg, floorId);
  }

  private updateLamps(cfg: LightingSettings, floorId: string): void {
    if (this.lampFloorId !== floorId) this.rebuildLamps(floorId);
    const level = Math.min(1, Math.max(0, cfg.interiorLevel)) * 2;
    this.lamps.visible = cfg.interiorOn && level > 0;
    this.lamps.children.forEach((o) => {
      if (o instanceof THREE.PointLight) o.intensity = (o.userData.base as number) * level;
    });
    this.lampMat.color.set(cfg.interiorOn ? LAMP : 0x8a8a8a);
  }

  private rebuildLamps(floorId: string): void {
    this.clearLamps();
    this.lampFloorId = floorId;
    const floor = this.house.floors.find((f) => f.id === floorId);
    if (!floor) return;
    const rooms = this.house.rooms
      .filter((r) => r.floorId === floorId && r.polygon.length >= 3)
      .sort((a, b) => polygonArea(b.polygon) - polygonArea(a.polygon))
      .slice(0, LAMP_CAP[this.quality]);
    const y = floor.elevation + floor.height - 0.12;
    for (const r of rooms) {
      const p = roomInteriorPoint(r);
      const light = new THREE.PointLight(LAMP, 1, 14, 2);
      light.userData.base = 7 + Math.min(40, polygonArea(r.polygon)) * 0.25;
      light.position.set(p.x, y - 0.05, p.y);
      const disc = new THREE.Mesh(this.lampGeo, this.lampMat);
      disc.position.set(p.x, y, p.y);
      this.lamps.add(light, disc);
    }
  }

  private clearLamps(): void {
    this.lamps.children.forEach((o) => {
      if (o instanceof THREE.PointLight) o.dispose();
    });
    this.lamps.clear();
  }

  dispose(): void {
    this.clearLamps();
    this.lampGeo.dispose();
    this.lampMat.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    this.hemi.dispose();
    this.scene.remove(this.hemi, this.sun, this.sun.target, this.lamps);
  }
}
