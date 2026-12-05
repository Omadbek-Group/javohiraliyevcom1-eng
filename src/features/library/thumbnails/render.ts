import * as THREE from 'three';
import { buildFurniture, findFurnitureDef, UnknownFurnitureError } from '../furniture/catalog';
import { disposeLibraryObject } from '../dispose';
import { findMaterialDef, type MaterialDef } from '../materials/catalog';
import { UnknownMaterialError } from '../materials/create';
import { hexToRgb } from '../textures/color';
import { generatePixels } from '../textures/generate';
import { createEnvironment, createStage } from '../viewer/stage';

export const THUMB_SIZE = 256;

export class ThumbnailUnavailableError extends Error {
  constructor(reason: string) {
    super(`Thumbnail unavailable: ${reason}`);
    this.name = 'ThumbnailUnavailableError';
  }
}

function canvas2d(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ThumbnailUnavailableError('2d canvas');
  return { canvas, ctx };
}

/**
 * Material swatch: the real procedural texture (about 1 m of surface), lit by its own normal map so
 * relief (mortar, grout, seams) reads like a photo of a sample board.
 */
export function renderMaterialSwatch(def: MaterialDef, size = THUMB_SIZE): string {
  const { canvas, ctx } = canvas2d(size);
  const img = ctx.createImageData(size, size);
  if (def.pattern.type === 'none') {
    const [r, g, b] = hexToRgb(def.baseColor);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const streak = Math.max(0, 1 - Math.abs(((x - y + size) % (size / 2)) - size / 4) / 10) * 0.35;
        const k = 0.82 + (1 - y / size) * 0.2 + streak;
        const o = (y * size + x) * 4;
        img.data[o] = Math.min(255, r * k);
        img.data[o + 1] = Math.min(255, g * k);
        img.data[o + 2] = Math.min(255, b * k);
        img.data[o + 3] = 255;
      }
    }
  } else {
    const reps = Math.max(1, Math.min(3, Math.round(1 / def.tileSizeM)));
    const tile = Math.max(8, Math.floor(size / reps));
    const px = generatePixels(def.pattern, def.baseColor, tile);
    const light = new THREE.Vector3(-0.45, 0.55, 0.7).normalize();
    const glossy = def.roughness < 0.4;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = ((y % tile) * tile + (x % tile)) * 4;
        const nx = (px.normal[i] ?? 128) / 127.5 - 1;
        const ny = -((px.normal[i + 1] ?? 128) / 127.5 - 1);
        const nz = (px.normal[i + 2] ?? 255) / 127.5 - 1;
        const lambert = Math.max(0, nx * light.x + ny * light.y + nz * light.z);
        const sheen = glossy ? Math.pow(Math.max(0, 1 - Math.abs(x + y - size) / size), 6) * 40 : 0;
        const k = 0.55 + 0.5 * lambert;
        const o = (y * size + x) * 4;
        img.data[o] = Math.min(255, (px.albedo[i] ?? 0) * k + sheen);
        img.data[o + 1] = Math.min(255, (px.albedo[i + 1] ?? 0) * k + sheen);
        img.data[o + 2] = Math.min(255, (px.albedo[i + 2] ?? 0) * k + sheen);
        img.data[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function renderMaterialThumbnail(id: string): Promise<string> {
  const def = findMaterialDef(id);
  if (!def) throw new UnknownMaterialError(id);
  await new Promise((r) => setTimeout(r, 0)); // yield so a grid of swatches does not block a frame
  return renderMaterialSwatch(def);
}

/* ------------------------------------------------------------------ furniture (one shared WebGL context) */

let renderer: THREE.WebGLRenderer | null = null;
let environment: THREE.Texture | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let queue: Promise<unknown> = Promise.resolve();
const IDLE_RELEASE_MS = 4000;

function getRenderer(): THREE.WebGLRenderer {
  if (idleTimer) clearTimeout(idleTimer);
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    throw new ThumbnailUnavailableError('webgl');
  }
  renderer.setPixelRatio(1);
  renderer.setSize(THUMB_SIZE, THUMB_SIZE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  environment = createEnvironment(renderer);
  return renderer;
}

function scheduleRelease(): void {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    environment?.dispose();
    environment = null;
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
  }, IDLE_RELEASE_MS);
}

function renderFurnitureNow(id: string): string {
  const def = findFurnitureDef(id);
  if (!def) throw new UnknownFurnitureError(id);
  const r = getRenderer();
  const stage = createStage(30);
  stage.scene.environment = environment;
  const obj = buildFurniture(def, 'medium');
  try {
    stage.show(obj, 0.86);
    r.render(stage.scene, stage.camera);
    return r.domElement.toDataURL('image/png');
  } finally {
    stage.dispose();
    disposeLibraryObject(obj);
  }
}

/** Renders furniture previews one at a time on a shared offscreen renderer (released when idle). */
export function renderFurnitureThumbnail(id: string): Promise<string> {
  const job = queue.then(() => {
    try {
      return renderFurnitureNow(id);
    } finally {
      scheduleRelease();
    }
  });
  queue = job.catch(() => undefined);
  return job;
}
