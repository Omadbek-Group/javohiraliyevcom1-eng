import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { studioI18n } from './i18n';

/** Temporary stub — replaced by the studio feature agent. */
export default function Placeholder() {
  const t = useT(studioI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
