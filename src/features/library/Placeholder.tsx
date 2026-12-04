import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { libraryI18n } from './i18n';

/** Temporary stub — replaced by the library feature agent. */
export default function Placeholder() {
  const t = useT(libraryI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
