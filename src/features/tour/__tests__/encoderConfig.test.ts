import { describe, expect, it, vi } from 'vitest';
import { detectExportCapabilities, estimateBytes, findAvcConfig, frameCount, pickRecorderFormat, VIDEO_PRESETS, type EncoderSupportApi } from '../lib/encoderConfig';
import { sanitizePrefs, defaultPrefs } from '../state';

/** Mock VideoEncoder.isConfigSupported: accepts the listed codecs up to a maximum height. */
function mockEncoder(codecs: string[], maxHeight: number, throwsFor: string[] = []): EncoderSupportApi & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    isConfigSupported: vi.fn(async (c: VideoEncoderConfig) => {
      calls.push(`${c.codec}@${c.height}`);
      if (throwsFor.includes(c.codec)) throw new TypeError('bad codec');
      return { supported: codecs.includes(c.codec) && c.height <= maxHeight, config: c };
    }),
  };
}

const preset = (id: string) => VIDEO_PRESETS.find((p) => p.id === id) as (typeof VIDEO_PRESETS)[number];

describe('findAvcConfig', () => {
  it('returns the first supported H.264 profile with avc (mp4) bitstream format', async () => {
    const enc = mockEncoder(['avc1.4D401F'], 2000);
    const cfg = await findAvcConfig(enc, preset('720p'));
    expect(cfg?.codec).toBe('avc1.4D401F');
    expect(cfg?.width).toBe(1280);
    expect(cfg?.avc).toEqual({ format: 'avc' });
    expect(enc.calls).toEqual(['avc1.42E01F@720', 'avc1.4D401F@720']);
  });

  it('treats a throwing probe as unsupported and moves on', async () => {
    const enc = mockEncoder(['avc1.4D4028'], 2000, ['avc1.640028']);
    expect((await findAvcConfig(enc, preset('1080p')))?.codec).toBe('avc1.4D4028');
  });

  it('returns null when nothing is supported', async () => {
    expect(await findAvcConfig(mockEncoder([], 2000), preset('480p'))).toBeNull();
  });
});

describe('detectExportCapabilities', () => {
  const all = ['avc1.42E01F', 'avc1.640028'];

  it('offers only sizes the encoder accepts', async () => {
    const caps = await detectExportCapabilities({ encoder: mockEncoder(all, 720), canCaptureStream: true }, 1080);
    expect(caps.method).toBe('webcodecs');
    expect(caps.options.map((o) => [o.id, o.status])).toEqual([
      ['480p', 'ok'],
      ['720p', 'ok'],
      ['1080p', 'unsupported'],
    ]);
  });

  it('marks sizes above the graphics-quality cap as capped', async () => {
    const caps = await detectExportCapabilities({ encoder: mockEncoder(all, 1080), canCaptureStream: true }, 480);
    expect(caps.options.map((o) => o.status)).toEqual(['ok', 'capped', 'capped']);
  });

  it('falls back to MediaRecorder MP4, then WebM, when WebCodecs has no H.264', async () => {
    const mp4 = await detectExportCapabilities(
      { encoder: mockEncoder([], 0), recorderIsTypeSupported: (t) => t.startsWith('video/mp4'), canCaptureStream: true },
      720,
    );
    expect(mp4.method).toBe('recorder');
    expect(mp4.recorder).toEqual({ mimeType: 'video/mp4;codecs=avc1', container: 'mp4' });
    expect(mp4.options.map((o) => o.status)).toEqual(['ok', 'ok', 'capped']);

    const webm = await detectExportCapabilities({ recorderIsTypeSupported: (t) => t === 'video/webm;codecs=vp8', canCaptureStream: true }, 720);
    expect(webm.recorder?.container).toBe('webm');
  });

  it('reports none when neither API exists', async () => {
    const caps = await detectExportCapabilities({ recorderIsTypeSupported: () => true, canCaptureStream: false }, 1080);
    expect(caps.method).toBe('none');
    expect(caps.options.every((o) => o.status === 'unsupported')).toBe(true);
  });
});

describe('helpers', () => {
  it('pickRecorderFormat survives throwing probes and missing API', () => {
    expect(pickRecorderFormat(undefined)).toBeNull();
    expect(pickRecorderFormat(() => {
      throw new Error('x');
    })).toBeNull();
  });

  it('frame count and size estimate', () => {
    expect(frameCount(16)).toBe(480);
    expect(frameCount(0)).toBe(0);
    expect(frameCount(Number.NaN)).toBe(0);
    expect(estimateBytes(8_000_000, 10)).toBe(10_000_000);
    expect(estimateBytes(8_000_000, -1)).toBe(0);
  });

  it('sanitizes stored tour preferences', () => {
    const d = defaultPrefs(Date.UTC(2024, 5, 21));
    expect(sanitizePrefs(null, d)).toEqual(d);
    const p = sanitizePrefs({ mode: 'night', cityId: 'nowhere', dateIso: '2024-13-01', minutes: -5, northDeg: 90, interiorOn: 'yes', interiorLevel: 2 }, d);
    expect(p).toEqual({ ...d, mode: 'night', northDeg: 90 });
  });
});
