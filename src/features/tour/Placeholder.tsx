import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { tourI18n } from './i18n';

/** Temporary stub — replaced by the tour feature agent. */
export default function Placeholder() {
  const t = useT(tourI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
