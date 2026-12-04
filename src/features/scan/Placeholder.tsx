import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { scanI18n } from './i18n';

/** Temporary stub — replaced by the scan feature agent. */
export default function Placeholder() {
  const t = useT(scanI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
