import { toast } from 'sonner'
import { useMarkAllRead, useRestoreRead } from '@/features/chat/api/mutations'
import { UNDO_TOAST_DURATION } from '@/lib/toast'
import { useTranslation } from '@/lib/i18n'

/** "Mark all as read" for the Unreads view and `Shift+Esc`: every conversation, every followed thread, and every thread with unread replies in a conversation that is not muted, with an Undo toast. */
export function useMarkAllReadWithUndo(): () => void {
  const { t } = useTranslation()
  const markAllRead = useMarkAllRead()
  const restoreRead = useRestoreRead()
  return () => {
    if (markAllRead.isPending) return
    markAllRead.mutate(undefined, {
      onSuccess: (previous) => {
        toast(t('chat.views.markAllRead.marked'), {
          duration: UNDO_TOAST_DURATION,
          action: {
            label: t('chat.views.markAllRead.undo'),
            onClick: () => restoreRead.mutate(previous, { onError: () => void toast.error(t('chat.views.markAllRead.undoFailed')) }),
          },
        })
      },
      onError: () => void toast.error(t('chat.views.markAllRead.failed')),
    })
  }
}
