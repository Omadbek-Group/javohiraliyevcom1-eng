import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { estimateI18n } from './i18n';

/** Temporary stub — replaced by the estimate feature agent. */
export default function Placeholder() {
  const t = useT(estimateI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
