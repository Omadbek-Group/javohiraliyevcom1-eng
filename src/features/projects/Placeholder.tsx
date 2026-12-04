import { useT } from '../../core/i18n';
import { ScreenPlaceholder } from '../../core/ui';
import { projectsI18n } from './i18n';

/** Temporary stub — replaced by the projects feature agent. */
export default function Placeholder() {
  const t = useT(projectsI18n);
  return <ScreenPlaceholder title={t('title')} />;
}
