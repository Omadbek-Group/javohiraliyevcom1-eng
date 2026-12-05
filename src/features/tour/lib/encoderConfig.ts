/**
 * Video export capability detection (pure; WebCodecs / MediaRecorder are injected so it is testable).
 */

export type ResolutionId = '480p' | '720p' | '1080p';

export interface VideoPreset {
  id: ResolutionId;
  width: number;
  height: number;
  /** Target H.264 bitrate (bits/s). */
  bitrate: number;
}

export const VIDEO_FPS = 30;
/** Key frame every 2 seconds. */
export const KEYFRAME_INTERVAL = VIDEO_FPS * 2;

// Bitrates keep a 120 s (MAX_PATH_SEC) 1080p file near 90 MB: the in-memory MP4 must fit mid-range WebViews.
export const VIDEO_PRESETS: readonly VideoPreset[] = [
  { id: '480p', width: 854, height: 480, bitrate: 2_500_000 },
  { id: '720p', width: 1280, height: 720, bitrate: 4_000_000 },
  { id: '1080p', width: 1920, height: 1080, bitrate: 6_000_000 },
];

/** H.264 codec strings to try per size (Baseline → Main → High; level 3.1 for ≤720p, 4.0 for 1080p). */
export const AVC_CANDIDATES: Readonly<Record<ResolutionId, readonly string[]>> = {
  '480p': ['avc1.42E01F', 'avc1.4D401F', 'avc1.64001F'],
  '720p': ['avc1.42E01F', 'avc1.4D401F', 'avc1.64001F'],
  '1080p': ['avc1.640028', 'avc1.4D4028', 'avc1.42E028'],
};

export interface EncoderSupportApi {
  isConfigSupported(config: VideoEncoderConfig): Promise<{ supported?: boolean; config?: VideoEncoderConfig }>;
}

export type ResolutionStatus = 'ok' | 'unsupported' | 'capped';

export interface ResolutionOption extends VideoPreset {
  status: ResolutionStatus;
  /** Supported WebCodecs config (WebCodecs method only). */
  config: VideoEncoderConfig | null;
}

export type ExportMethod = 'webcodecs' | 'recorder' | 'none';

export interface RecorderFormat {
  mimeType: string;
  container: 'mp4' | 'webm';
}

export interface ExportCapabilities {
  method: ExportMethod;
  options: ResolutionOption[];
  recorder: RecorderFormat | null;
}

export const avcConfig = (p: VideoPreset, codec: string): VideoEncoderConfig => ({
  codec,
  width: p.width,
  height: p.height,
  bitrate: p.bitrate,
  framerate: VIDEO_FPS,
  avc: { format: 'avc' },
});

/** First H.264 config the encoder accepts for this preset, or null. Errors count as unsupported. */
export async function findAvcConfig(api: EncoderSupportApi, p: VideoPreset): Promise<VideoEncoderConfig | null> {
  for (const codec of AVC_CANDIDATES[p.id]) {
    try {
      const res = await api.isConfigSupported(avcConfig(p, codec));
      if (res.supported) return res.config ?? avcConfig(p, codec);
    } catch {
      /* invalid / unknown codec string on this browser: try the next one */
    }
  }
  return null;
}

const RECORDER_TYPES: readonly RecorderFormat[] = [
  { mimeType: 'video/mp4;codecs=avc1', container: 'mp4' },
  { mimeType: 'video/mp4', container: 'mp4' },
  { mimeType: 'video/webm;codecs=vp9', container: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', container: 'webm' },
  { mimeType: 'video/webm', container: 'webm' },
];

/** Best MediaRecorder format: MP4 when the WebView can record it, otherwise WebM. */
export function pickRecorderFormat(isTypeSupported: ((type: string) => boolean) | undefined): RecorderFormat | null {
  if (!isTypeSupported) return null;
  return RECORDER_TYPES.find((f) => {
    try {
      return isTypeSupported(f.mimeType);
    } catch {
      return false;
    }
  }) ?? null;
}

export interface CapabilityEnv {
  encoder?: EncoderSupportApi;
  recorderIsTypeSupported?: (type: string) => boolean;
  canCaptureStream: boolean;
}

/**
 * Which export method and resolutions this device offers. `maxHeight` is the graphics-quality cap
 * (GRAPHICS_PRESETS[q].maxVideoHeight): bigger sizes are reported as 'capped', not hidden silently.
 */
export async function detectExportCapabilities(env: CapabilityEnv, maxHeight: number): Promise<ExportCapabilities> {
  if (env.encoder) {
    const options: ResolutionOption[] = [];
    for (const p of VIDEO_PRESETS) {
      const config = await findAvcConfig(env.encoder, p);
      options.push({ ...p, config, status: !config ? 'unsupported' : p.height > maxHeight ? 'capped' : 'ok' });
    }
    if (options.some((o) => o.status === 'ok')) return { method: 'webcodecs', options, recorder: null };
  }
  const recorder = env.canCaptureStream ? pickRecorderFormat(env.recorderIsTypeSupported) : null;
  if (recorder) {
    const options = VIDEO_PRESETS.map((p) => ({ ...p, config: null, status: (p.height > maxHeight ? 'capped' : 'ok') as ResolutionStatus }));
    return { method: 'recorder', options, recorder };
  }
  return { method: 'none', options: VIDEO_PRESETS.map((p) => ({ ...p, config: null, status: 'unsupported' as const })), recorder: null };
}

/** Real browser environment (call from UI code only). */
export function browserCapabilityEnv(): CapabilityEnv {
  const g = globalThis as { VideoEncoder?: EncoderSupportApi; MediaRecorder?: { isTypeSupported?: (t: string) => boolean } };
  const canvasProto = typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement.prototype : null;
  return {
    encoder: typeof g.VideoEncoder?.isConfigSupported === 'function' && typeof VideoFrame !== 'undefined' ? g.VideoEncoder : undefined,
    recorderIsTypeSupported: g.MediaRecorder?.isTypeSupported?.bind(g.MediaRecorder),
    canCaptureStream: Boolean(canvasProto && 'captureStream' in canvasProto),
  };
}

export const frameCount = (durationSec: number, fps = VIDEO_FPS): number =>
  Number.isFinite(durationSec) && durationSec > 0 ? Math.max(1, Math.round(durationSec * fps)) : 0;

/** Approximate file size (bytes) from bitrate × duration. */
export const estimateBytes = (bitrate: number, durationSec: number): number => Math.round((bitrate * Math.max(0, durationSec)) / 8);
