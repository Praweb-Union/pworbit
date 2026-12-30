import { router } from 'expo-router'
import { useState } from 'react'

import { type ConversationAction, conversationActions, conversationPermissions } from '../../data/chat'
import * as chat from '../../data/chat-api'
import type { ConversationRecord } from '../../data/orbit'
import { confirmAction, useChatWrite, useIsChatAdmin } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useChatStates } from '../../queries'
import type { IconName } from '../../ui'
import { EditChannelSheet } from './ChannelSheets'
import { ActionSheet, type SheetItem } from './Sheet'
import { useTranslation } from '../../i18n'

const NOTIFY = [
  { value: 'all', labelKey: 'chat.mobile.notifyAll' },
  { value: 'mentions', labelKey: 'chat.mobile.notifyMentions' },
  { value: 'muted', labelKey: 'chat.mobile.notifyMuted' },
] as const

/**
 * A conversation's `…` sheet: the web's `ConversationMenuItems`, for the sidebar row or the conversation header. It
 * owns the sheets it opens (notifications, Edit channel).
 */
export function ConversationOptions({ conversation, title, placement, visible, onClose }: { conversation: ConversationRecord; title: string; placement: 'row' | 'header'; visible: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const { user } = useOrbit()
  const admin = useIsChatAdmin()
  const state = useChatStates().data?.find((item) => item.conversation_id === conversation.id)
  const run = useChatWrite()
  const [next, setNext] = useState<'notify' | 'edit' | null>(null)
  const id = conversation.id
  const permissions = conversationPermissions(conversation, user.id, admin)
  const notifyLabel = t((NOTIFY.find((option) => option.value === state?.notify) ?? NOTIFY[0]).labelKey)

  const leave = async () => {
    // leaving a private channel removes it for the user: they need an invitation to come back
    const confirmed = await confirmAction(
      t('chat.mobile.leaveChannelTitle', { name: conversation.name }),
      t('chat.mobile.leaveChannelMessage'),
      t('chat.mobile.leaveChannel'),
    )
    if (!confirmed) return
    if ((await run(t('chat.mobile.leaveChannelError'), (client, workspaceId) => chat.leaveChannel(client, workspaceId, id))) && placement === 'header') router.navigate('/chat')
  }
  const archive = async () => {
    const confirmed = await confirmAction(
      t('chat.mobile.archiveChannelTitle', { name: conversation.name }),
      t('chat.mobile.archiveChannelMessage'),
      t('chat.mobile.archiveChannel'),
    )
    if (!confirmed) return
    if ((await run(t('chat.mobile.archiveChannelError'), (client, workspaceId) => chat.archiveChannel(client, workspaceId, id))) && placement === 'header') router.navigate('/chat')
  }

  const item = (key: ConversationAction): SheetItem => {
    const entry = (label: string, icon: IconName, onPress: () => void, destructive = false): SheetItem => ({ key, label, icon, onPress, destructive })
    switch (key) {
      case 'mark-read':
        return entry(t('chat.mobile.markAsRead'), 'checkCircle', () => void run(t('chat.mobile.markAsReadError'), (client, workspaceId) => chat.markRead(client, workspaceId, id)))
      case 'favorite':
        return entry(state?.favorite ? t('chat.mobile.removeStar') : t('chat.mobile.star'), 'star', () =>
          void run(state?.favorite ? t('chat.mobile.removeStarError') : t('chat.mobile.addStarError'), (client, workspaceId) => chat.setConversationState(client, workspaceId, id, { favorite: !state?.favorite })),
        )
      case 'notify':
        return entry(state?.notify ? t('chat.mobile.notificationsWith', { value: notifyLabel }) : t('chat.mobile.notifications'), 'bell', () => setNext('notify'))
      case 'threads':
        return entry(t('chat.mobile.threads'), 'layer', () => router.push(`/chat/${id}/threads`))
      case 'pins':
        return entry(t('chat.mobile.pinnedMessages'), 'pinTack', () => router.push(`/chat/${id}/pins`))
      case 'files':
        return entry(t('chat.mobile.files'), 'attach', () => router.push(`/chat/${id}/files`))
      case 'members':
        return entry(t('chat.mobile.members'), 'people', () => router.push(`/chat/${id}/members`))
      case 'edit':
        return entry(t('chat.mobile.editChannel'), 'edit', () => setNext('edit'))
      case 'leave':
        return entry(t('chat.mobile.leaveChannel'), 'logout', () => void leave())
      case 'archive':
        return entry(t('chat.mobile.archiveChannel'), 'archive', () => void archive(), true)
    }
  }

  return (
    <>
      <ActionSheet visible={visible} title={title} items={conversationActions(placement, state, permissions).map(item)} onClose={onClose} />
      <ActionSheet
        visible={next === 'notify'}
        title={t('chat.mobile.notifications')}
        items={NOTIFY.map((option) => ({
          key: option.value,
          label: t(option.labelKey),
          selected: state?.notify === option.value,
          onPress: () => void run(t('chat.mobile.notifySettingError'), (client, workspaceId) => chat.setConversationState(client, workspaceId, id, { notify: option.value })),
        }))}
        onClose={() => setNext(null)}
      />
      {next === 'edit' ? <EditChannelSheet conversation={conversation} onClose={() => setNext(null)} /> : null}
    </>
  )
}
