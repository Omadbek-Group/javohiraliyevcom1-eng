import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { measureI18n } from './i18n';

/** Temporary stub — replaced by the native feature agent. */
export default function Placeholder() {
  const t = useT(measureI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
