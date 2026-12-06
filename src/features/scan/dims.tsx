import { useState } from 'react';
import { common, useT } from '../../core/i18n';
import { Notice, NumberField, Screen } from '../../core/ui';
import { validateNumber, validationMessage } from '../../core/validation';
import { scanI18n } from './i18n';
import { DIMS_LIMITS, roomFromDimensions } from './live';
import { SaveScanActions } from './SaveScan';

type Field = 'length' | 'width' | 'height' | 'doors' | 'windows';
const LIMITS: Record<Field, { min: number; max: number }> = {
  length: DIMS_LIMITS.side, width: DIMS_LIMITS.side, height: DIMS_LIMITS.height, doors: DIMS_LIMITS.openings, windows: DIMS_LIMITS.openings,
};
const FIELDS: readonly Field[] = ['length', 'width', 'height', 'doors', 'windows'];

/** Room from tape-measured dimensions — works on every phone, no camera or server. */
export function ScanDimsScreen() {
  const t = useT(scanI18n);
  const tc = useT(common);
  const [raw, setRaw] = useState<Record<Field, string>>({ length: '', width: '', height: '2,7', doors: '1', windows: '1' });
  const parsed = Object.fromEntries(FIELDS.map((k) => [k, validateNumber(raw[k], LIMITS[k])])) as Record<Field, ReturnType<typeof validateNumber>>;
  const value = (k: Field) => { const p = parsed[k]; return p.ok ? p.value : null; };
  const ok = FIELDS.every((k) => parsed[k].ok);
  const room = () => (ok ? roomFromDimensions(value('length')!, value('width')!, value('height')!, Math.round(value('doors')!), Math.round(value('windows')!)) : null);
  return (
    <Screen title={t('dims.title')}>
      <div className="stack">
        <p className="text-body">{t('dims.intro')}</p>
        {FIELDS.map((k) => {
          const p = parsed[k];
          return (
            <NumberField key={k} label={t(`dims.${k}`)} unit={k === 'doors' || k === 'windows' ? undefined : tc('unit.m')} value={raw[k]}
              onChange={(v) => setRaw((r) => ({ ...r, [k]: v }))} error={raw[k] && !p.ok ? validationMessage(p.error) : undefined} />
          );
        })}
        <Notice icon="info">{t('dims.note')}</Notice>
        <SaveScanActions getRoom={room} disabled={!ok} />
      </div>
    </Screen>
  );
}
