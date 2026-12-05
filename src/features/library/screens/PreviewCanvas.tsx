import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import { useGraphicsQuality } from '../../../core/settings';
import { prefersReducedMotion } from '../../../core/theme/theme';
import { IconButton, Notice, Spinner } from '../../../core/ui';
import { createFurnitureObject, createMaterial, disposeLibraryObject } from '../api';
import { createEnvironment, createStage } from '../viewer/stage';
import { useLibraryText } from './text';

export interface PreviewTarget {
  kind: 'furniture' | 'material';
  id: string;
}

/** UVs in meters (catalog materials repeat every tileSizeM meters). */
function scaleUv(geo: THREE.BufferGeometry, su: number, sv: number): THREE.BufferGeometry {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return geo;
}

/** Sample board for a material: a 60 cm cube and a 70 cm sphere, both with real-scale texture. */
function materialSample(id: string, quality: Parameters<typeof createMaterial>[1]): THREE.Group {
  const mat = createMaterial(id, quality);
  const group = new THREE.Group();
  const seg = GRAPHICS_PRESETS[quality].curveSegments * 2;
  const cube = new THREE.Mesh(scaleUv(new THREE.BoxGeometry(0.6, 0.6, 0.6), 0.6, 0.6), mat);
  cube.position.set(-0.42, 0.3, 0);
  const r = 0.35;
  const sphere = new THREE.Mesh(scaleUv(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.6)), 2 * Math.PI * r, Math.PI * r), mat);
  sphere.position.set(0.45, r, 0.05);
  group.add(cube, sphere);
  return group;
}

interface Props {
  target: PreviewTarget;
  label: string;
}

/** Interactive orbit preview of one library item. Disposes every GPU resource on unmount/change. */
export function PreviewCanvas({ target, label }: Props) {
  const { t } = useLibraryText();
  const quality = useGraphicsQuality();
  const hostRef = useRef<HTMLDivElement>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    setState('loading');
    const preset = GRAPHICS_PRESETS[quality];
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: preset.antialias, alpha: true });
    } catch {
      setState('failed');
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.domElement.className = 'lib-preview__canvas';
    host.appendChild(renderer.domElement);
    const stage = createStage(35);
    const env = createEnvironment(renderer);
    stage.scene.environment = env;
    const controls = new OrbitControls(stage.camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = !prefersReducedMotion();
    controls.autoRotateSpeed = 1.2;
    const stopSpin = () => {
      controls.autoRotate = false;
    };
    controls.addEventListener('start', stopSpin);

    let obj: THREE.Object3D | null = null;
    // build on the next frame so the sheet animation starts first
    const raf = requestAnimationFrame(() => {
      try {
        obj = target.kind === 'furniture' ? createFurnitureObject(target.id, quality) : materialSample(target.id, quality);
        const center = stage.show(obj);
        const home = stage.camera.position.clone();
        controls.target.copy(center);
        const radius = stage.camera.position.distanceTo(center);
        controls.minDistance = radius * 0.35;
        controls.maxDistance = radius * 2.5;
        controls.update();
        resetRef.current = () => {
          stage.camera.position.copy(home);
          controls.target.copy(center);
          controls.update();
        };
        setState('ready');
      } catch {
        setState('failed');
      }
    });

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      stage.camera.aspect = w / h;
      stage.camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    const loop = () => {
      controls.update();
      renderer.render(stage.scene, stage.camera);
    };
    const onVisibility = () => renderer.setAnimationLoop(document.hidden ? null : loop);
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.removeEventListener('start', stopSpin);
      controls.dispose();
      stage.dispose();
      if (obj) disposeLibraryObject(obj);
      env.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      resetRef.current = null;
    };
  }, [target.kind, target.id, quality]);

  if (state === 'failed') {
    return (
      <Notice tone="warning" icon="cube" title={t('preview.unavailableTitle')}>
        {t('preview.unavailableBody')}
      </Notice>
    );
  }

  return (
    <div className="lib-preview">
      <div ref={hostRef} className="lib-preview__host" role="img" aria-label={t('preview.label', { name: label })} />
      {state === 'loading' && (
        <div className="lib-preview__loading" aria-hidden="true">
          <Spinner size={28} />
        </div>
      )}
      <IconButton className="lib-preview__reset" icon="refresh" variant="overlay" size="sm" label={t('preview.reset')} onClick={() => resetRef.current?.()} disabled={state !== 'ready'} />
      <p className="lib-preview__hint">{t('preview.hint')}</p>
    </div>
  );
}
