import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { shellI18n } from './i18n';

/** Temporary stub — replaced by the shell feature agent. */
export default function Placeholder() {
  const t = useT(shellI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
