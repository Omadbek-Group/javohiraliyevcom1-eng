import * as THREE from 'three';
import type { GraphicsQuality } from '../../../core/settings';

/**
 * 360° panorama: a CubeCamera renders the six views at the camera position, then a shader unwraps the
 * cube map into a 2:1 equirectangular image (center = current view direction).
 */

const FACE_SIZE: Record<GraphicsQuality, number> = { low: 512, medium: 1024, high: 1536 };
const MAX_WIDTH = 4096;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const EQUIRECT_FRAG = /* glsl */ `
#define PI 3.141592653589793
uniform samplerCube cube;
uniform float yaw;
varying vec2 vUv;
vec3 toSRGB(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  float lon = (vUv.x - 0.5) * 2.0 * PI;
  float lat = (vUv.y - 0.5) * PI;
  float h = yaw - lon;
  vec3 dir = vec3(-sin(h) * cos(lat), sin(lat), -cos(h) * cos(lat));
  gl_FragColor = vec4(toSRGB(textureCube(cube, dir).rgb), 1.0);
}
`;

export interface PanoramaImage {
  blob: Blob;
  width: number;
  height: number;
}

export async function capturePanorama(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  position: THREE.Vector3,
  yaw: number,
  quality: GraphicsQuality,
): Promise<PanoramaImage> {
  const maxTex = renderer.capabilities.maxTextureSize;
  const face = Math.min(FACE_SIZE[quality], renderer.capabilities.maxCubemapSize);
  const width = Math.min(MAX_WIDTH, maxTex, face * 4);
  const height = width / 2;
  const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');

  const cubeTarget = new THREE.WebGLCubeRenderTarget(face, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: false });
  const cubeCam = new THREE.CubeCamera(0.05, 500, cubeTarget);
  const outTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType, depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: EQUIRECT_FRAG,
    uniforms: { cube: { value: cubeTarget.texture }, yaw: { value: yaw } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prevTarget = renderer.getRenderTarget();
  try {
    cubeCam.position.copy(position);
    scene.add(cubeCam);
    cubeCam.update(renderer, scene);
    scene.remove(cubeCam);
    renderer.setRenderTarget(outTarget);
    renderer.render(quadScene, ortho);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(outTarget, 0, 0, width, height, pixels);
    return { blob: await pixelsToJpeg(pixels, width, height), width, height };
  } finally {
    renderer.setRenderTarget(prevTarget);
    scene.remove(cubeCam);
    cubeTarget.dispose();
    outTarget.dispose();
    quad.geometry.dispose();
    material.dispose();
  }
}

/** GL rows are bottom-up: flip while copying into the canvas. */
async function pixelsToJpeg(pixels: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  const img = ctx.createImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y += 1) img.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  ctx.putImageData(img, 0, 0);
  return canvasToBlob(canvas, 'image/jpeg', 0.92);
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), type, quality));
}

const VIEW_FRAG = /* glsl */ `
#define PI 3.141592653589793
uniform sampler2D map;
uniform float yaw;
uniform float pitch;
uniform float tanHalf;
uniform float aspect;
varying vec2 vUv;
void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 d = normalize(vec3(ndc.x * tanHalf * aspect, ndc.y * tanHalf, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy);
  float h = atan(-d.x, -d.z);
  float u = fract(-h / (2.0 * PI) + 0.5);
  float v = asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5;
  gl_FragColor = texture2D(map, vec2(u, v));
}
`;

export interface PanoramaViewer {
  setView(yaw: number, pitch: number, fovDeg: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

/** Equirect viewer: one full-screen shader pass, so it is cheap even on weak phones. */
export function createPanoramaViewer(canvas: HTMLCanvasElement, image: HTMLImageElement, maxPixelRatio: number): PanoramaViewer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  const texture = new THREE.Texture(image);
  texture.wrapS = THREE.RepeatWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const material = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader: VIEW_FRAG,
    uniforms: { map: { value: texture }, yaw: { value: 0 }, pitch: { value: 0 }, tanHalf: { value: Math.tan((70 * Math.PI) / 360) }, aspect: { value: 1 } },
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = () => renderer.render(scene, cam);
  return {
    setView(yaw, pitch, fovDeg) {
      const u = material.uniforms as Record<string, THREE.IUniform<number>>;
      (u.yaw as THREE.IUniform<number>).value = yaw;
      (u.pitch as THREE.IUniform<number>).value = pitch;
      (u.tanHalf as THREE.IUniform<number>).value = Math.tan((fovDeg * Math.PI) / 360);
      draw();
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      ((material.uniforms as Record<string, THREE.IUniform<number>>).aspect as THREE.IUniform<number>).value = width / Math.max(1, height);
      draw();
    },
    dispose() {
      texture.dispose();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
