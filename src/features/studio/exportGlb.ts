import type { HouseModel } from '../../core/model';
import type { GraphicsQuality } from '../../core/settings';
import { buildHouseObject3D, disposeObject3D } from './build3d';

/** The house as a binary glTF (.glb): walls with door/window cut-outs, glass panes, room floors; meters, Y up. */
export async function houseToGlb(house: HouseModel, quality: GraphicsQuality): Promise<Blob> {
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const group = buildHouseObject3D(house, { quality });
  try {
    const data = await new GLTFExporter().parseAsync(group, { binary: true });
    if (!(data instanceof ArrayBuffer)) throw new Error('GLB export returned JSON');
    return new Blob([data], { type: 'model/gltf-binary' });
  } finally {
    disposeObject3D(group);
  }
}
