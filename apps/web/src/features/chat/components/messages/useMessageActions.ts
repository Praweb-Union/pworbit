import type { ComponentProps } from 'react'
import {
  Copy,
  Edit,
  Flag,
  Forward,
  Link2,
  Message as MessageIcon,
  Pin,
  PinOff,
  Reply,
  SmileCircle,
  TaskSquare,
  Trash,
  Unread,
  UserBlock,
  type IconComponent,
} from 'reicon-react'
import { toast } from 'sonner'
import { confirmAction } from '@/components/common/confirmAction'
import type { DropdownMenuContent } from '@/components/ui/dropdown-menu'
import { useChatContext } from '../../api/chatContext'
import { useDeleteMessage, useMarkUnread, useSetPinned, useToggleReaction } from '../../api/mutations'
import { useConversations } from '../../api/queries'
import type { Conversation, Message } from '../../api/types'
import { useChatHost } from '../../chatHost'
import { messagePath } from '../../chatRoutes'
import { isOwnMessage } from '../../lib/bot'
import { canEdit, canForward } from '../../lib/forward'
import { decodeMentions } from '../../lib/mentionTokens'
import { useChatNavigation } from '../../useChatNavigation'
import { useChatPeople } from './people'
import { writeClipboard } from '@/lib/clipboard'
import { useTranslation } from '@/lib/i18n'
import { useBlockPerson } from './useBlockPerson'

export type MenuAnchor = NonNullable<ComponentProps<typeof DropdownMenuContent>['anchor']>

/** A zero-size anchor at the pointer, so a right-click menu opens with its corner at the click. */
export function pointAnchor(x: number, y: number): MenuAnchor {
  return { getBoundingClientRect: () => DOMRect.fromRect({ x, y, width: 0, height: 0 }) }
}

export interface MessageAction {
  key: string
  label: string
  icon: IconComponent
  destructive?: boolean
  run: () => void
}

interface MessageActionOptions {
  /** In a thread there is no "Reply in Thread". */
  inThread: boolean
  /** Makes the message the composer's reply target. Absent where the user cannot write: no "Reply" then. */
  onReply?: (message: Message) => void
  /** Opens the forward dialog for the message. */
  onForward: (message: Message) => void
  onAddReaction: (message: Message) => void
  onEdit: (message: Message) => void
  /** Called before "Mark as unread" is sent, so the view stops marking itself read before the new state arrives. */
  onMarkUnread?: (message: Message) => void
  /** Opens the report dialog for the message. */
  onReport: (message: Message) => void
}

const NO_CONVERSATIONS: Conversation[] = []

/**
 * What a member can do with a message. The `…` menu, the right-click menu and the mobile action sheet all show
 * `actionsFor(message)`, so they never differ.
 */
export function useMessageActions({ inThread, onReply, onForward, onAddReaction, onEdit, onMarkUnread, onReport }: MessageActionOptions) {
  const { t } = useTranslation()
  const { currentUserId } = useChatContext()
  const people = useChatPeople()
  const host = useChatHost()
  const { openConversation, openThreadPane, showInThread } = useChatNavigation()
  const { mutate: toggleReaction } = useToggleReaction()
  const { mutate: setPinned } = useSetPinned()
  const { mutate: markUnread } = useMarkUnread()
  const { mutate: deleteMessage } = useDeleteMessage()
  const role = currentUserId ? people.byId.get(currentUserId)?.role : undefined
  const moderator = role === 'Owner' || role === 'Admin'
  const conversations = useConversations().data ?? NO_CONVERSATIONS
  const blocking = useBlockPerson()

  function react(message: Message, emoji: string) {
    toggleReaction({ message, emoji }, { onError: () => toast.error(t('chat.messages.reactionUpdateError')) })
  }

  /** Opens the thread of a root, or the thread a reply belongs to (at that reply). */
  function openThread(message: Message) {
    if (message.threadRootId) openThreadPane(message.conversationId, message.threadRootId, message.id)
    else openThreadPane(message.conversationId, message.id)
  }

  /** Jumps to the message that a reply quotes: in the open thread for one of its replies, else in the conversation. */
  function openQuoted(message: Message) {
    if (!message.replyToId) return
    if (inThread && message.threadRootId) showInThread(message.threadRootId, message.replyToId)
    else openConversation(message.conversationId, message.replyToId)
  }

  /** Jumps to the message that a forward is a copy of, in its own conversation. */
  function openOrigin(message: Message) {
    if (message.forwarded) openConversation(message.forwarded.conversationId, message.forwarded.messageId)
  }

  function copy(text: string, done: string) {
    writeClipboard(text).then(
      () => toast.success(done),
      () => toast.error(t('chat.messages.copyError')),
    )
  }

  async function remove(message: Message) {
    const confirmed = await confirmAction({
      title: t('chat.messages.deleteMessageTitle'),
      description: message.replyCount > 0 ? t('chat.messages.deleteMessageReplies') : t('chat.messages.deleteMessageIrreversible'),
      confirmLabel: t('chat.messages.delete'),
      danger: true,
    })
    if (confirmed) deleteMessage(message.id, { onError: () => toast.error(t('chat.messages.deleteMessageError')) })
  }

  function actionsFor(message: Message): MessageAction[] {
    // A message the server has not confirmed has no id to act on; its row offers retry and delete instead.
    if (message.sendState || message.kind !== 'message') return []
    const own = isOwnMessage(message, currentUserId)
    // An integration's message belongs to the channel: its managers delete it.
    const canDelete = message.bot ? moderator || conversations.find((item) => item.id === message.conversationId)?.createdBy === currentUserId : own || moderator
    const actions: MessageAction[] = []
    if (!message.deleted) {
      actions.push({ key: 'react', label: t('chat.messages.addReaction'), icon: SmileCircle, run: () => onAddReaction(message) })
    }
    if (onReply && !message.deleted) {
      actions.push({ key: 'reply', label: t('chat.messages.reply'), icon: Reply, run: () => onReply(message) })
    }
    if (!inThread) {
      actions.push({ key: 'thread', label: t('chat.messages.replyInThread'), icon: MessageIcon, run: () => openThread(message) })
    }
    if (canForward(message)) {
      actions.push({ key: 'forward', label: t('chat.messages.forward'), icon: Forward, run: () => onForward(message) })
    }
    actions.push({
      key: 'link',
      label: t('chat.messages.copyLink'),
      icon: Link2,
      run: () => copy(`${window.location.origin}${messagePath(message)}`, t('chat.messages.linkCopied')),
    })
    if (message.deleted) return actions
    actions.push(
      {
        key: 'text',
        label: t('chat.messages.copyText'),
        icon: Copy,
        run: () => copy(decodeMentions(message.body, people.members, people.channels), t('chat.messages.textCopied')),
      },
      ...(host.createTask ? [{ key: 'task', label: t('chat.messages.createTask'), icon: TaskSquare, run: () => host.createTask?.(message) }] : []),
      {
        key: 'pin',
        label: message.pinned ? t('chat.messages.unpin') : t('chat.messages.pin'),
        icon: message.pinned ? PinOff : Pin,
        run: () =>
          setPinned(
            { message, pinned: !message.pinned },
            { onError: () => toast.error(message.pinned ? t('chat.messages.unpinError') : t('chat.messages.pinError')) },
          ),
      },
      {
        key: 'unread',
        label: t('chat.messages.markAsUnread'),
        icon: Unread,
        run: () => {
          onMarkUnread?.(message)
          markUnread(message.id, { onError: () => toast.error(t('chat.messages.markUnreadError')) })
        },
      },
    )
    if (canEdit(message, currentUserId)) actions.push({ key: 'edit', label: t('chat.messages.edit'), icon: Edit, run: () => onEdit(message) })
    if (!own) {
      actions.push({ key: 'report', label: t('chat.messages.report'), icon: Flag, run: () => onReport(message) })
    }
    // An integration's message is not from the member who set it up: blocking them is not offered there.
    if (!own && !message.bot) {
      const name = people.byId.get(message.authorId)?.name ?? t('chat.messages.thisPerson')
      actions.push(
        blocking.isBlocked(message.authorId)
          ? { key: 'block', label: t('chat.messages.unblock'), icon: UserBlock, run: () => blocking.unblock(message.authorId, name) }
          : { key: 'block', label: t('chat.messages.blockConfirm'), icon: UserBlock, run: () => void blocking.block(message.authorId, name) },
      )
    }
    if (canDelete) {
      actions.push({ key: 'delete', label: t('chat.messages.delete'), icon: Trash, destructive: true, run: () => void remove(message) })
    }
    return actions
  }

  return { actionsFor, react, openThread, openQuoted, openOrigin }
}
