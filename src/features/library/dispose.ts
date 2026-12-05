import type * as THREE from 'three';

/**
 * Disposes the geometries and materials of a library object. Cached procedural textures are kept
 * (they are shared); call `clearLibraryCaches()` to free those too.
 */
export function disposeLibraryObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const m = mesh.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m.dispose();
  });
}
