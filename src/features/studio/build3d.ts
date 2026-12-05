import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRAPHICS_PRESETS } from '../../core/graphics';
import { wallLength } from '../../core/geometry';
import type { HouseModel } from '../../core/model';
import type { GraphicsQuality } from '../../core/settings';

export interface BuildOptions {
  quality: GraphicsQuality;
  /** Only this floor (null/undefined = all floors). */
  floorId?: string | null;
  /** Cutaway: hide walls (plan-like view from the top). */
  hideWalls?: boolean;
  showRoof?: boolean;
  showFurniture?: boolean;
  showSite?: boolean;
  /** Render unknown scan regions as translucent warning patches. */
  highlightUnknown?: boolean;
}

/**
 * Builds a NEW three.js group for the model (plan (x,y) → world (x,z), meters).
 * Minimal implementation (walls as boxes, room slabs); the studio agent extends it with openings,
 * roof, stairs, materials and furniture. Caller disposes via disposeObject3D().
 */
export function buildHouseObject3D(house: HouseModel, opts: BuildOptions): THREE.Group {
  const group = new THREE.Group();
  group.name = `house:${house.id}`;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1ede6, roughness: 0.9 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: 0.95 });
  // scanned surfaces carry measured colors; one shared material per distinct color
  const tinted = new Map<string, THREE.MeshStandardMaterial>();
  const tint = (color: string | undefined, base: THREE.MeshStandardMaterial) => {
    if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return base;
    const hit = tinted.get(color);
    if (hit) return hit;
    const m = new THREE.MeshStandardMaterial({ color, roughness: base.roughness });
    tinted.set(color, m);
    return m;
  };
  const castShadow = GRAPHICS_PRESETS[opts.quality].shadows;
  for (const floor of house.floors) {
    if (opts.floorId && floor.id !== opts.floorId) continue;
    if (!opts.hideWalls) {
      for (const w of house.walls.filter((x) => x.floorId === floor.id)) {
        const len = wallLength(w);
        if (len < 0.01) continue;
        const h = w.height ?? floor.height;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, w.thickness), tint(w.color, wallMat));
        mesh.position.set((w.start.x + w.end.x) / 2, floor.elevation + h / 2, (w.start.y + w.end.y) / 2);
        mesh.rotation.y = -Math.atan2(w.end.y - w.start.y, w.end.x - w.start.x);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = castShadow;
        mesh.userData = { kind: 'wall', id: w.id };
        group.add(mesh);
      }
    }
    for (const r of house.rooms.filter((x) => x.floorId === floor.id && x.polygon.length >= 3)) {
      // shape in (x, -y) then rotate -90° about X so plan y maps to world +z
      const shape = new THREE.Shape(r.polygon.map((p) => new THREE.Vector2(p.x, -p.y)));
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, tint(r.floorColor, slabMat));
      mesh.position.y = floor.elevation + 0.001;
      mesh.receiveShadow = castShadow;
      mesh.userData = { kind: 'room', id: r.id };
      group.add(mesh);
    }
  }
  return group;
}

/** Disposes geometries, materials and textures of an object tree (call on unmount). */
export function disposeObject3D(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((x) => mats.add(x));
    else if (m) mats.add(m);
  });
  mats.forEach((m) => {
    Object.values(m).forEach((v) => {
      if (v instanceof THREE.Texture) v.dispose();
    });
    m.dispose();
  });
}

export interface ViewerOptions {
  quality: GraphicsQuality;
  autoRotate?: boolean;
  /** CSS color for the clear color; default transparent. */
  background?: string | null;
  /** Allow orbit/zoom gestures (default true). */
  interactive?: boolean;
}

function frame(camera: THREE.PerspectiveCamera, controls: OrbitControls, obj: THREE.Object3D): void {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()).length();
  const center = box.getCenter(new THREE.Vector3());
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(size * 0.7, size * 0.55, size * 0.8));
  camera.near = Math.max(0.01, size / 200);
  camera.far = size * 20;
  camera.updateProjectionMatrix();
}

/** Read-only orbit viewer for other features (project detail, scan result, AI result). Returns dispose. */
export function mountHouseViewer(container: HTMLElement, house: HouseModel, opts: ViewerOptions): () => void {
  const preset = GRAPHICS_PRESETS[opts.quality];
  const renderer = new THREE.WebGLRenderer({ antialias: preset.antialias, alpha: !opts.background });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
  if (opts.background) renderer.setClearColor(new THREE.Color(opts.background));
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(8, 14, 6);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enabled = opts.interactive !== false;
  controls.autoRotate = Boolean(opts.autoRotate);
  const model = buildHouseObject3D(house, { quality: opts.quality });
  scene.add(model);
  frame(camera, controls, model);

  const resize = () => {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  return () => {
    renderer.setAnimationLoop(null);
    ro.disconnect();
    controls.dispose();
    disposeObject3D(scene);
    renderer.dispose();
    renderer.domElement.remove();
  };
}

/** Offscreen render of the model to a PNG data URL (project thumbnails). */
export async function renderHouseThumbnail(house: HouseModel, size: number): Promise<string> {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setSize(size, size, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(8, 14, 6);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
    const controls = new OrbitControls(camera, canvas);
    const model = buildHouseObject3D(house, { quality: 'medium' });
    scene.add(model);
    frame(camera, controls, model);
    controls.update();
    renderer.render(scene, camera);
    controls.dispose();
    disposeObject3D(scene);
    return canvas.toDataURL('image/png');
  } finally {
    renderer.dispose();
  }
}
