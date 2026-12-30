import { Archive, Edit, Link2, Logout, Notification, Star, TickCircle } from 'reicon-react'
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import type { NotifyLevel } from '@/features/chat/api/types'
import type { ConversationActions } from './useConversationActions'
import { useTranslation } from '@/lib/i18n'

/**
 * The items of a conversation's `…` menu, inside a `DropdownMenuContent`. The sidebar row (`placement="row"`) also has
 * "Mark as read"; the header does not.
 */
export function ConversationMenuItems({ actions, placement, onEdit }: { actions: ConversationActions; placement: 'row' | 'header'; onEdit: () => void }) {
  const { t } = useTranslation()
  const { state } = actions
  const row = placement === 'row'
  return (
    <>
      {state ? (
        <>
          {row ? (
            <DropdownMenuItem disabled={state.unreadCount === 0 && state.mentionCount === 0} onClick={actions.markRead}>
              <TickCircle />
              {t('chat.sidebar.menu.markAsRead')}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={actions.toggleFavorite}>
            <Star weight={state.favorite ? 'Filled' : 'Outline'} />
            {state.favorite ? t('chat.sidebar.menu.removeStar') : t('chat.sidebar.menu.star')}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Notification />
              {t('chat.sidebar.menu.notifications')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-auto min-w-40">
              <DropdownMenuRadioGroup value={state.notify} onValueChange={(value) => actions.setNotify(value as NotifyLevel)}>
                <DropdownMenuRadioItem value="all">{t('chat.sidebar.menu.allMessages')}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="mentions">{t('chat.sidebar.menu.mentionsOnly')}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="muted">{t('chat.sidebar.menu.muted')}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </>
      ) : null}
      <DropdownMenuItem onClick={actions.copyLink}>
        <Link2 />
        {t('chat.sidebar.menu.copyLink')}
      </DropdownMenuItem>
      {actions.canManage ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={onEdit}>
            <Edit />
            {t('chat.sidebar.menu.editChannel')}
          </DropdownMenuItem>
        </>
      ) : null}
      {actions.canLeave || actions.canArchive ? <DropdownMenuSeparator /> : null}
      {actions.canLeave ? (
        <DropdownMenuItem onClick={() => void actions.leave()}>
          <Logout />
          {t('chat.sidebar.menu.leaveChannel')}
        </DropdownMenuItem>
      ) : null}
      {actions.canArchive ? (
        <DropdownMenuItem variant="destructive" onClick={() => void actions.archive()}>
          <Archive />
          {t('chat.sidebar.menu.archiveChannel')}
        </DropdownMenuItem>
      ) : null}
    </>
  )
}
