import { useEffect, useState } from 'react';
import { useFormat } from '../../../core/format';
import { useT } from '../../../core/i18n';
import { ListGroup, ListItem, Notice, Segmented, Select, Sheet, Slider, Switch, TextField } from '../../../core/ui';
import { tourI18n } from '../i18n';
import { CITIES, formatClock, localToUtcMs, type SunPosition } from '../lib/solar';
import type { TourPrefs } from '../state';

interface LightingSheetProps {
  open: boolean;
  onClose: () => void;
  prefs: TourPrefs;
  sun: SunPosition | null;
  onChange: (patch: Partial<TourPrefs>) => void;
}

type CityKey = `cities.${'tashkent' | 'samarkand' | 'bukhara' | 'fergana' | 'namangan' | 'andijan' | 'karshi' | 'termez' | 'nukus' | 'urgench'}`;

export function LightingSheet({ open, onClose, prefs, sun, onChange }: LightingSheetProps) {
  const t = useT(tourI18n);
  const f = useFormat();
  const [dateRaw, setDateRaw] = useState(prefs.dateIso);
  useEffect(() => setDateRaw(prefs.dateIso), [prefs.dateIso]);
  const dateValid = localToUtcMs(dateRaw, 0, 0) !== null;
  const day = prefs.mode === 'day';

  return (
    <Sheet open={open} onClose={onClose} title={t('lighting.title')}>
      <div className="stack">
        <Segmented
          label={t('lighting.mode')}
          block
          value={prefs.mode}
          onChange={(mode) => onChange(mode === 'night' ? { mode, interiorOn: true } : { mode })}
          options={[
            { value: 'day', label: t('lighting.day'), icon: 'sun' },
            { value: 'night', label: t('lighting.night'), icon: 'moon' },
          ]}
        />
        <ListGroup>
          <ListItem
            icon="lamp"
            title={t('lighting.interior')}
            trailing={<Switch checked={prefs.interiorOn} onChange={(interiorOn) => onChange({ interiorOn })} label={t('lighting.interior')} />}
          />
        </ListGroup>
        {prefs.interiorOn && (
          <Slider
            label={t('lighting.level')}
            min={0}
            max={100}
            step={5}
            value={Math.round(prefs.interiorLevel * 100)}
            valueText={f.percent(prefs.interiorLevel)}
            onChange={(v) => onChange({ interiorLevel: v / 100 })}
          />
        )}
        {!day && <Notice tone="info" icon="moon">{t('lighting.nightHint')}</Notice>}
        {day && (
          <section className="stack" aria-label={t('lighting.sun')}>
            <h3 className="text-subtitle">{t('lighting.sun')}</h3>
            <Select
              label={t('lighting.city')}
              value={prefs.cityId}
              onChange={(cityId) => onChange({ cityId })}
              options={CITIES.map((c) => ({ value: c.id, label: t(`cities.${c.id}` as CityKey) }))}
            />
            <TextField
              label={t('lighting.date')}
              type="date"
              icon="calendar"
              value={dateRaw}
              error={dateValid ? undefined : t('lighting.invalidDate')}
              onChange={(v) => {
                setDateRaw(v);
                if (localToUtcMs(v, 0, 0) !== null) onChange({ dateIso: v });
              }}
            />
            <Slider label={t('lighting.time')} min={0} max={1439} step={15} value={prefs.minutes} valueText={formatClock(prefs.minutes)} onChange={(minutes) => onChange({ minutes })} />
            <Slider
              label={t('lighting.north')}
              min={0}
              max={355}
              step={5}
              value={prefs.northDeg}
              valueText={`${prefs.northDeg}°`}
              hint={t('lighting.northHint')}
              onChange={(northDeg) => onChange({ northDeg })}
            />
            {sun && (
              <div className="tour-sun-info">
                <span className="tour-compass" style={{ transform: `rotate(${prefs.northDeg}deg)` }} aria-hidden="true">
                  {t('lighting.northShort')}
                </span>
                <span className="text-small">
                  {t('lighting.sunInfo', { az: f.number(sun.azimuthDeg, 0), el: f.number(sun.elevationDeg, 1) })}
                </span>
              </div>
            )}
            {sun && sun.elevationDeg <= 0 && <Notice tone="warning" icon="moon">{t('lighting.belowHorizon')}</Notice>}
            <p className="text-caption text-muted">{t('lighting.formula')}</p>
          </section>
        )}
      </div>
    </Sheet>
  );
}
