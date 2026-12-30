import { useState } from 'react'
import { Copy, Edit, Link2, MoreH, Trash } from 'reicon-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { ApiProblem } from '@orbit/api/problem'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/common/Tip'
import { useDeleteView, type SavedView } from '../api/views'
import { confirmDeleteView, copyViewLink } from '../viewActions'
import { useTranslation } from '@/lib/i18n'

export interface ViewActionsMenuProps {
  workspaceId: string
  view: Pick<SavedView, 'id' | 'name' | 'visibility' | 'can_edit'>
  onEdit: () => void
  onDuplicate: () => void
  /** Called once the view is gone (after the confirm and a successful DELETE). */
  onDeleted?: () => void
  /** Put the view's name in the trigger label, for lists with one menu per row. */
  named?: boolean
  align?: 'start' | 'end'
  className?: string
}

/** Edit, Duplicate, Copy link, and Delete view for a saved view (view header, Views page rows). */
export function ViewActionsMenu({ workspaceId, view, onEdit, onDuplicate, onDeleted, named = false, align = 'start', className }: ViewActionsMenuProps) {
  const { t } = useTranslation()
  const deleteView = useDeleteView(workspaceId)
  const [open, setOpen] = useState(false)

  const remove = async () => {
    if (!(await confirmDeleteView(view))) return
    try {
      await deleteView.mutateAsync(view.id)
      onDeleted?.()
    } catch (error) {
      toast.error(error instanceof ApiProblem ? error.detail : t('tasks.views.actions.deleteFailed'))
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <Tip label={t('tasks.views.actions.viewOptions')}>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={named ? t('tasks.views.actions.viewOptionsNamed', { name: view.name }) : t('tasks.views.actions.viewOptions')}
              className={cn('text-muted-foreground', className)}
            >
              <MoreH />
            </Button>
          }
        />
      </Tip>
      <DropdownMenuContent align={align} className="w-auto min-w-44">
        {view.can_edit ? <DropdownMenuItem onClick={onEdit}><Edit />{t('tasks.views.actions.editView')}</DropdownMenuItem> : null}
        <DropdownMenuItem onClick={onDuplicate}><Copy />{t('tasks.views.actions.duplicate')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => void copyViewLink(workspaceId, view.id)}><Link2 />{t('tasks.views.actions.copyLink')}</DropdownMenuItem>
        {view.can_edit ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => void remove()}><Trash />{t('tasks.views.actions.deleteView')}</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
