import type { ExportCapabilities, ResolutionOption } from '../lib/encoderConfig';
import { samplePath, type CameraPath } from '../lib/path';
import { encodeWithWebCodecs, recordWithMediaRecorder, type EncodeResult } from '../lib/videoEncode';
import { makeThumbnail } from '../media';
import type { TourEngine } from './engine';

export interface ExportedVideo extends EncodeResult {
  width: number;
  height: number;
  thumbnail: string | null;
}

/**
 * Renders `path` offscreen at the chosen size and encodes it. The live view is paused meanwhile so the
 * GPU works only on export frames. Throws ExportAbortedError when `signal` aborts.
 */
export async function exportPathVideo(
  engine: TourEngine,
  path: CameraPath,
  option: ResolutionOption,
  caps: ExportCapabilities,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<ExportedVideo> {
  const out = engine.createExportRenderer(option.width, option.height);
  engine.setPaused(true);
  engine.litFloor(path.floorId ?? null);
  try {
    const job = {
      canvas: out.canvas,
      durationSec: path.duration,
      renderFrame: (t: number) => out.render(samplePath(path.samples, t)),
      onProgress,
      signal,
    };
    job.renderFrame(0);
    const thumbnail = await makeThumbnail(out.canvas);
    let result: EncodeResult;
    if (caps.method === 'webcodecs' && option.config) result = await encodeWithWebCodecs(job, option.config);
    else if (caps.method === 'recorder' && caps.recorder) result = await recordWithMediaRecorder(job, caps.recorder, option.bitrate);
    else throw new Error('video encoding unavailable');
    return { ...result, width: option.width, height: option.height, thumbnail };
  } finally {
    out.dispose();
    engine.litFloor(null);
    engine.setPaused(false);
  }
}
