import { useMemo } from 'react';
import type { HouseModel } from '../../../core/model';
import { useFormat } from '../../../core/format';
import { common, useT } from '../../../core/i18n';
import { useStore } from '../../../core/store';
import { Button, ListGroup, ListItem, Notice, NumberField, SectionHeader } from '../../../core/ui';
import { computeQuantities, type QuantityPriceKey } from '../../estimate/quantities';
import { aiI18n } from '../i18n';
import { estimateInputsStore, fieldProblem, PRICE_KEYS, STANDARD_BRICK, toQuantityParams, type EstimateInputs } from './estimateParams';

/** Approximate material quantities and cost for an AI concept. Prices are never invented: missing ones are asked for. */
export function EstimateSection({ house }: { house: HouseModel }) {
  const t = useT(aiI18n);
  const tc = useT(common);
  const f = useFormat();
  const inputs = useStore(estimateInputsStore);
  const report = useMemo(() => computeQuantities(house, toQuantityParams(inputs)), [house, inputs]);

  const set = (key: Exclude<keyof EstimateInputs, 'prices' | 'wastePct'>) => (v: string) => estimateInputsStore.set({ [key]: v });
  const setPrice = (key: QuantityPriceKey) => (v: string) => estimateInputsStore.set((s) => ({ ...s, prices: { ...s.prices, [key]: v } }));
  const setWaste = (v: string) => {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n)) estimateInputsStore.set({ wastePct: Math.min(30, Math.max(0, n)) });
  };
  const err = (raw: string, allowZero = false) => (fieldProblem(raw, allowZero) ? t('estimate.invalid') : undefined);
  const missingPrices = report.missingParams.filter((m) => m.startsWith('price.'));
  const quantitiesReady = report.bricks !== null && report.paintLiters !== null;
  const qty = (v: number | null, unit: 'pcs' | 'm2' | 'l', digits = 1) => (v === null ? t('estimate.needsInput') : `${f.number(v, digits)} ${tc(`unit.${unit}`)}`);

  return (
    <>
      <SectionHeader title={t('estimate.title')} />
      <Notice tone="warning">{t('estimate.note')}</Notice>
      <div className="grid-2">
        <NumberField label={t('estimate.brickLength')} unit="mm" value={inputs.brickLength} onChange={set('brickLength')} error={err(inputs.brickLength)} />
        <NumberField label={t('estimate.brickWidth')} unit="mm" value={inputs.brickWidth} onChange={set('brickWidth')} error={err(inputs.brickWidth)} />
        <NumberField label={t('estimate.brickHeight')} unit="mm" value={inputs.brickHeight} onChange={set('brickHeight')} error={err(inputs.brickHeight)} />
        <NumberField label={t('estimate.joint')} unit="mm" value={inputs.joint} onChange={set('joint')} error={err(inputs.joint, true)} />
      </div>
      <Button size="sm" variant="ghost" onClick={() => estimateInputsStore.set(STANDARD_BRICK)}>{t('estimate.standardBrick')}</Button>
      <div className="grid-2">
        <NumberField label={t('estimate.paintCoverage')} unit="m²/l" value={inputs.paintCoverage} onChange={set('paintCoverage')} error={err(inputs.paintCoverage)} />
        <NumberField label={t('estimate.paintCoats')} integer value={inputs.paintCoats} onChange={set('paintCoats')} error={err(inputs.paintCoats)} />
      </div>
      <NumberField label={t('estimate.waste')} unit="%" value={String(inputs.wastePct)} onChange={setWaste} />
      <ListGroup>
        <ListItem title={t('estimate.bricks')} trailing={qty(report.bricks, 'pcs', 0)} />
        <ListItem title={t('estimate.floorCovering')} trailing={qty(report.floorCoveringArea, 'm2')} />
        <ListItem title={t('estimate.paint')} trailing={qty(report.paintLiters, 'l')} />
        <ListItem title={t('estimate.roofing')} trailing={qty(report.roofArea, 'm2')} />
      </ListGroup>
      <SectionHeader title={t('estimate.prices')} />
      {PRICE_KEYS.map((key) => (
        <NumberField key={key} label={t(`estimate.price.${key}`)} unit="UZS" value={inputs.prices[key]} onChange={setPrice(key)} error={err(inputs.prices[key], true)} />
      ))}
      {missingPrices.length > 0 ? (
        <Notice tone="info">{t('estimate.missingPrices', { list: missingPrices.map((m) => t(`estimate.price.${m.slice(6) as QuantityPriceKey}`)).join(', ') })}</Notice>
      ) : (
        quantitiesReady && report.totalCost !== null && <ListGroup><ListItem title={t('estimate.total')} trailing={f.money(report.totalCost)} /></ListGroup>
      )}
    </>
  );
}
