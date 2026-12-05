import { describe, expect, it, vi } from 'vitest';

vi.mock('@capgo/capacitor-updater', () => ({ CapacitorUpdater: {} }));
const { isNewer, parseManifest } = await import('../liveUpdate');

const BASE = 'https://raw.githubusercontent.com/Omadbek-Group/javohiraliyevcom1-eng/updates/';
const GOOD = { version: '202612052130', url: `${BASE}bundle-202612052130.zip`, checksum: 'a'.repeat(64) };

describe('live update manifest', () => {
  it('accepts a well-formed manifest from our updates branch', () => {
    expect(parseManifest(GOOD)).toEqual(GOOD);
  });

  it('rejects other hosts, bad versions and missing checksums', () => {
    expect(parseManifest({ ...GOOD, url: 'https://evil.example/bundle.zip' })).toBeNull();
    expect(parseManifest({ ...GOOD, version: '1.0' })).toBeNull();
    expect(parseManifest({ ...GOOD, checksum: 'abc' })).toBeNull();
    expect(parseManifest(null)).toBeNull();
  });

  it('compares timestamp versions', () => {
    expect(isNewer('202612052130', '202612051900')).toBe(true);
    expect(isNewer('202612051900', '202612051900')).toBe(false);
    expect(isNewer('202612052130', '0')).toBe(true);
  });
});
