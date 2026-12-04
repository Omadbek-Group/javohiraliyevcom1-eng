import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { calcI18n } from './i18n';

/** Temporary stub — replaced by the calc feature agent. */
export default function Placeholder() {
  const t = useT(calcI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
