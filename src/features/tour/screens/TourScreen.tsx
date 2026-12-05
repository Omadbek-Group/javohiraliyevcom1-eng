import { projectsRepo, useLiveQuery } from '../../../core/db';
import { common, useT } from '../../../core/i18n';
import { navigate, useParams } from '../../../core/router';
import { Button, EmptyState, Screen, Skeleton } from '../../../core/ui';
import { TourView } from '../components/TourView';
import { tourI18n } from '../i18n';
import { isWalkable } from '../lib/navigation';
import '../tour.css';

/** Route "tour" (/tour/:projectId): loads the project, then the first-person walk. */
export default function TourScreen() {
  const t = useT(tourI18n);
  const tc = useT(common);
  const { projectId } = useParams<'tour'>();
  const { data: project, loading, error, reload } = useLiveQuery(() => projectsRepo.findById(projectId), [projectsRepo], [projectId]);

  if (loading && project === undefined) {
    return (
      <Screen title={t('title')} bleed>
        <div className="tour-stage tour-stage--skeleton" aria-busy="true" aria-label={tc('a11y.loading')}>
          <Skeleton height="100%" radius={0} />
        </div>
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen title={t('title')}>
        <EmptyState
          tone="danger"
          icon="warning"
          title={tc('error.title')}
          description={tc('error.storage')}
          action={<Button icon="refresh" onClick={reload}>{tc('action.retry')}</Button>}
        />
      </Screen>
    );
  }
  if (!project) {
    return (
      <Screen title={t('title')}>
        <EmptyState icon="folder" title={t('notFound.title')} description={t('notFound.body')} />
      </Screen>
    );
  }
  if (!isWalkable(project.house)) {
    return (
      <Screen title={t('title')} subtitle={project.name}>
        <EmptyState
          icon="cube"
          title={t('noModel.title')}
          description={t('noModel.body')}
          action={<Button icon="plan" onClick={() => navigate('studioEditor', { projectId: project.id })}>{t('noModel.action')}</Button>}
        />
      </Screen>
    );
  }
  return <TourView key={project.id} projectId={project.id} projectName={project.name} house={project.house} />;
}
