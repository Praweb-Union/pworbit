import { toast } from 'sonner'
import { i18n } from '@/lib/i18n'
import { confirmAction } from '@/components/common/confirmAction'
import { switchWorkspaceHref } from '@/features/workspaces/navigation'
import type { SavedView } from './api/views'
import { writeClipboard } from '@/lib/clipboard'

export function viewPath(viewId: string): string {
  return `/views/${viewId}`
}

/** Copies the view's URL with its workspace, so the link opens in the right workspace. */
export async function copyViewLink(workspaceId: string, viewId: string): Promise<void> {
  try {
    await writeClipboard(`${window.location.origin}${switchWorkspaceHref(viewPath(viewId), '', workspaceId)}`)
    toast(i18n.t('tasks.views.actions.linkCopied'))
  } catch {
    toast.error(i18n.t('tasks.views.actions.copyFailed'))
  }
}

export function confirmDeleteView(view: Pick<SavedView, 'name' | 'visibility'>): Promise<boolean> {
  return confirmAction({
    title: i18n.t('tasks.views.delete.title'),
    description: i18n.t(view.visibility === 'workspace' ? 'tasks.views.delete.forEveryone' : 'tasks.views.delete.confirm', { name: view.name }),
    confirmLabel: i18n.t('tasks.views.actions.deleteView'),
    danger: true,
  })
}
