import { KEYFRAME_INTERVAL, VIDEO_FPS, frameCount, type RecorderFormat } from './encoderConfig';

/**
 * Real video encoding of an offline-rendered canvas.
 * - WebCodecs: frame-by-frame H.264 (VideoEncoder) muxed to MP4 with mediabunny — faster or slower
 *   than real time depending on the device, progress = frames actually encoded.
 * - MediaRecorder fallback: plays the path in real time on the canvas and records its stream.
 */

export interface EncodeJob {
  canvas: HTMLCanvasElement;
  durationSec: number;
  /** Renders the scene at `timeSec` onto `canvas` (synchronously). */
  renderFrame: (timeSec: number) => void;
  onProgress: (done: number, total: number) => void;
  signal: AbortSignal;
}

export interface EncodeResult {
  blob: Blob;
  container: 'mp4' | 'webm';
  frames: number;
  /** Real length of the produced video (s). */
  durationSec: number;
}

export class ExportAbortedError extends Error {
  constructor() {
    super('aborted');
    this.name = 'ExportAbortedError';
  }
}

const yieldToUi = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const MAX_QUEUE = 3;

export async function encodeWithWebCodecs(job: EncodeJob, config: VideoEncoderConfig): Promise<EncodeResult> {
  const { Output, Mp4OutputFormat, BufferTarget, EncodedVideoPacketSource, EncodedPacket } = await import('mediabunny');
  const total = frameCount(job.durationSec);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource('avc');
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  await output.start();

  let failure: unknown = null;
  let encoded = 0;
  let chain: Promise<void> = Promise.resolve();
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      encoded += 1;
      job.onProgress(encoded, total);
      chain = chain.then(() => source.add(EncodedPacket.fromEncodedChunk(chunk), meta)).catch((e: unknown) => {
        failure = failure ?? e;
      });
    },
    error: (e) => {
      failure = failure ?? e;
    },
  });
  try {
    encoder.configure(config);
    const frameUs = 1_000_000 / VIDEO_FPS;
    for (let i = 0; i < total; i += 1) {
      if (job.signal.aborted) throw new ExportAbortedError();
      if (failure) throw failure;
      job.renderFrame(i / VIDEO_FPS);
      const frame = new VideoFrame(job.canvas, { timestamp: Math.round(i * frameUs), duration: Math.round(frameUs) });
      try {
        encoder.encode(frame, { keyFrame: i % KEYFRAME_INTERVAL === 0 });
      } finally {
        frame.close();
      }
      while (encoder.encodeQueueSize > MAX_QUEUE && !failure) await yieldToUi();
      await yieldToUi();
    }
    await encoder.flush();
    await chain;
    if (failure) throw failure;
    if (job.signal.aborted) throw new ExportAbortedError();
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('empty output');
    const blob = new Blob([buffer], { type: 'video/mp4' });
    // drop the muxer's copy at once so the file is not held twice in memory on weak phones
    output.target.buffer = null;
    return { blob, container: 'mp4', frames: total, durationSec: total / VIDEO_FPS };
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

type CaptureTrack = MediaStreamTrack & { requestFrame?: () => void };

/**
 * MediaRecorder stamps frames with wall-clock time, so the path is driven by the real elapsed time:
 * a phone that renders slower than VIDEO_FPS drops frames instead of producing slow motion.
 */
export async function recordWithMediaRecorder(job: EncodeJob, format: RecorderFormat, bitrate: number): Promise<EncodeResult> {
  const total = frameCount(job.durationSec);
  job.renderFrame(0);
  const stream = job.canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CaptureTrack | undefined;
  if (!track) throw new Error('no capture track');
  const manual = typeof track.requestFrame === 'function';
  const live = manual ? stream : job.canvas.captureStream(VIDEO_FPS);
  const recorder = new MediaRecorder(live, { mimeType: format.mimeType, videoBitsPerSecond: bitrate });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = (ev) => reject((ev as Event & { error?: unknown }).error ?? new Error('recorder error'));
  });
  recorder.start(1000);
  const startMs = performance.now();
  const frameMs = 1000 / VIDEO_FPS;
  let frames = 0;
  let recordedSec = 0;
  try {
    for (;;) {
      if (job.signal.aborted) throw new ExportAbortedError();
      const t = Math.min(job.durationSec, (performance.now() - startMs) / 1000);
      job.renderFrame(t);
      if (manual) track.requestFrame?.();
      frames += 1;
      job.onProgress(Math.min(total, Math.round(t * VIDEO_FPS)), total);
      if (t >= job.durationSec) break;
      const wait = startMs + frames * frameMs - performance.now();
      await new Promise((r) => setTimeout(r, Math.max(0, wait)));
    }
    recordedSec = (performance.now() - startMs) / 1000;
  } finally {
    if (recorder.state !== 'inactive') recorder.stop();
    live.getTracks().forEach((t) => t.stop());
    stream.getTracks().forEach((t) => t.stop());
  }
  await stopped;
  if (job.signal.aborted) throw new ExportAbortedError();
  const type = format.mimeType.split(';')[0] ?? format.mimeType;
  return { blob: new Blob(chunks, { type }), container: format.container, frames, durationSec: recordedSec };
}
