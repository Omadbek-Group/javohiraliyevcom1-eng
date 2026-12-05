import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Soft round contact shadow (radial alpha falloff) generated once. */
let shadowTexture: THREE.DataTexture | null = null;
function getShadowTexture(): THREE.DataTexture {
  if (shadowTexture) return shadowTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const a = Math.max(0, 1 - d);
      const o = (y * size + x) * 4;
      data[o + 3] = Math.round(a * a * 150);
    }
  }
  shadowTexture = new THREE.DataTexture(data, size, size);
  shadowTexture.magFilter = THREE.LinearFilter;
  shadowTexture.minFilter = THREE.LinearFilter;
  shadowTexture.needsUpdate = true;
  return shadowTexture;
}

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Places `obj` on the stage (sized contact shadow) and frames the camera; returns the orbit target. */
  show: (obj: THREE.Object3D, fit?: number) => THREE.Vector3;
  /** Removes the current object from the scene (the caller disposes it). */
  clear: () => void;
  dispose: () => void;
}

/** Studio-like lighting + contact shadow shared by the 3D preview and thumbnail renderer. */
export function createStage(fov = 35): Stage {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8d8478, 0.5));
  scene.environmentIntensity = 0.75;
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(3, 6, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  rim.position.set(-4, 3, -3);
  scene.add(rim);
  const shadowMat = new THREE.MeshBasicMaterial({ map: getShadowTexture(), transparent: true, depthWrite: false, color: 0x000000 });
  const shadowGeo = new THREE.PlaneGeometry(1, 1);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.renderOrder = -1;
  scene.add(shadow);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.01, 200);
  let current: THREE.Object3D | null = null;

  const clear = () => {
    if (current) scene.remove(current);
    current = null;
  };

  const show = (obj: THREE.Object3D, fit = 1.02): THREE.Vector3 => {
    clear();
    current = obj;
    scene.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    shadow.position.set(center.x, box.min.y + 0.002, center.z);
    shadow.scale.set(Math.max(size.x, 0.2) * 1.5, 1, Math.max(size.z, 0.2) * 1.5);
    const radius = Math.max(0.1, size.length() / 2);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(fov / 2)) * fit;
    const dir = new THREE.Vector3(0.75, 0.55, 1.3).normalize();
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.near = Math.max(0.01, dist / 100);
    camera.far = dist * 10;
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    return center;
  };

  const dispose = () => {
    clear();
    shadowGeo.dispose();
    shadowMat.dispose();
  };

  return { scene, camera, show, clear, dispose };
}

/**
 * Soft studio reflections (three.js RoomEnvironment through PMREM) so metal, glass and lacquer read
 * correctly. One texture per renderer; the caller disposes it together with the renderer.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });
  pmrem.dispose();
  return env;
}
