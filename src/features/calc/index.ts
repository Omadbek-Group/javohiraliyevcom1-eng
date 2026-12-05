import type { FeatureModule } from '../../core/feature';
import { calcI18n } from './i18n';
import { CalcDetail, CalcHub, CalcResult, SavedCalculations } from './Placeholder';

export const calcFeature: FeatureModule = {
  id: 'calc',
  i18n: [calcI18n],
  screens: {
    calcHub: CalcHub,
    calcDetail: CalcDetail,
    calcResult: CalcResult,
    savedCalculations: SavedCalculations,
  },
};
