import { toast } from 'sonner'
import { confirmAction } from '@/components/common/confirmAction'
import { useTranslation } from '@/lib/i18n'
import { useBlockedIds, useSetBlocked } from '../../api/moderation'

/** Block and unblock, for the message menu and the profile popover. A block asks first; an unblock does not. */
export function useBlockPerson() {
  const { t } = useTranslation()
  const blocked = useBlockedIds()
  const { mutate: setBlocked, isPending } = useSetBlocked()

  async function block(userId: string, name: string) {
    const confirmed = await confirmAction({
      title: t('chat.messages.blockTitle', { name }),
      description: t('chat.messages.blockDescription'),
      confirmLabel: t('chat.messages.blockConfirm'),
      danger: true,
    })
    if (!confirmed) return
    setBlocked(
      { userId, blocked: true },
      { onSuccess: () => toast.success(t('chat.messages.blockSuccess', { name })), onError: () => toast.error(t('chat.messages.blockError', { name })) },
    )
  }

  function unblock(userId: string, name: string) {
    setBlocked(
      { userId, blocked: false },
      { onSuccess: () => toast.success(t('chat.messages.unblockSuccess', { name })), onError: () => toast.error(t('chat.messages.unblockError', { name })) },
    )
  }

  return { isBlocked: (userId: string) => blocked.has(userId), block, unblock, isPending }
}
