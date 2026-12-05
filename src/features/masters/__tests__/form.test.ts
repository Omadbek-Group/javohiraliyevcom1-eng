import { describe, expect, it } from 'vitest';
import { toMasterInput } from '../screens';

const base = { name: ' Ali ', kind: 'individual', profession: 'tiler', experience: '7', region: 'samarkand', city: 'Urgut', serviceArea: '', bio: '', phone: '', telegram: '@ali_usta' } as const;

describe('toMasterInput', () => {
  it('trims fields, nulls empty contacts and strips @ from telegram', () => {
    expect(toMasterInput({ ...base })).toMatchObject({ name: 'Ali', experience_years: 7, phone: null, telegram: 'ali_usta' });
  });
  it('rejects missing name/city or invalid experience', () => {
    expect(toMasterInput({ ...base, city: ' ' })).toBeNull();
    expect(toMasterInput({ ...base, experience: '1.5' })).toBeNull();
    expect(toMasterInput({ ...base, experience: '71' })).toBeNull();
  });
});
