import { Link } from 'react-router'
import { Layer } from 'reicon-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PaneTitle } from '@/components/common/Pane'
import { buttonVariants } from '@/components/ui/button'
import type { ViewStateController } from '../useViewState'
import { FavoriteStar } from './FavoriteStar'
import { ViewActionsMenu } from './ViewActionsMenu'
import { ViewIcon } from './ViewIcon'
import { useTranslation } from '@/lib/i18n'

export interface ViewHeaderProps {
  workspaceId: string
  controller: ViewStateController
  onEdit: () => void
  onDuplicate: () => void
  onDeleted: () => void
}

/** Replaces the project picker + title + spacer in the TasksPage header row on /views/:viewId. Unsaved edits are handled in the filter row (ViewChanges). */
export function ViewHeader({ workspaceId, controller, onEdit, onDuplicate, onDeleted }: ViewHeaderProps) {
  const { view } = controller
  if (!view) return null
  return (
    <>
      <div className="flex min-w-0 items-center gap-1.5 pl-1">
        <ViewIcon icon={view.icon} color={view.color} />
        <PaneTitle render={<h1 />}>{view.name}</PaneTitle>
        <FavoriteStar workspaceId={workspaceId} view={view} />
        <ViewActionsMenu workspaceId={workspaceId} view={view} onEdit={onEdit} onDuplicate={onDuplicate} onDeleted={onDeleted} />
      </div>
      <div className="flex-1" />
    </>
  )
}

/** Shown under the header when the stored state could not be parsed (spec § Errors). */
export function ViewStateBanner() {
  const { t } = useTranslation()
  return (
    <div role="status" className="shrink-0 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
      {t('tasks.views.header.stateBanner')}
    </div>
  )
}

/** Missing or forbidden /views/:viewId (the server answers 404 for both). */
export function ViewNotFound() {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background p-4 *:flex-1">
      <EmptyState
        icon={Layer}
        title={t('tasks.views.notFound.title')}
        description={t('tasks.views.notFound.description')}
        action={<Link to="/views" className={buttonVariants()}>{t('tasks.views.notFound.goToViews')}</Link>}
      />
    </div>
  )
}
