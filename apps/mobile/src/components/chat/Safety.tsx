import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import * as chat from '../../data/chat-api'
import type { MessageRecord } from '../../data/orbit'
import { showError, useChatWrite, useIsBlocked, useSetBlocked } from '../../hooks/chat'
import { useOrbit } from '../../orbit-context'
import { useTheme } from '../../theme'
import { Icon, Input, Text } from '../../ui'
import { ActionSheet, FormSheet, type SheetItem } from './Sheet'
import { useTranslation, i18n } from '../../i18n'

export const REPORT_REASONS: readonly { value: chat.ChatReportReason; label: string; labelKey: string }[] = [
  {
    value: 'spam',
    get label() {
      return i18n.t('chat.mobile.reportSpam')
    },
    labelKey: 'chat.mobile.reportSpam',
  },
  {
    value: 'harassment',
    get label() {
      return i18n.t('chat.mobile.reportHarassment')
    },
    labelKey: 'chat.mobile.reportHarassment',
  },
  {
    value: 'inappropriate',
    get label() {
      return i18n.t('chat.mobile.reportInappropriate')
    },
    labelKey: 'chat.mobile.reportInappropriate',
  },
  {
    value: 'other',
    get label() {
      return i18n.t('chat.mobile.reportOther')
    },
    labelKey: 'chat.mobile.reportOther',
  },
]

export const REPORT_NOTE_MAX = 500

/** Report a message: a reason, an optional note, then the thank-you. Shows while `message` is set; each opening starts empty. */
export function ReportSheet({ message, onClose }: { message: MessageRecord | null; onClose: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { client, workspaceId } = useOrbit()
  const [openFor, setOpenFor] = useState<string | null>(null)
  const [reason, setReason] = useState<chat.ChatReportReason | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  // reset when it opens, not when it closes, so the sheet keeps its content while it slides away
  if (message && message.id !== openFor) {
    setOpenFor(message.id)
    setReason(null)
    setNote('')
    setSent(false)
  }
  if (!message && openFor !== null) setOpenFor(null)

  const submit = async () => {
    if (!message || !reason) return
    setBusy(true)
    try {
      await chat.reportMessage(client, workspaceId, message.id, reason, note.trim())
      setSent(true)
    } catch (error) {
      showError(t('chat.mobile.reportError'), error)
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <FormSheet visible={message !== null} title={t('chat.mobile.reportSent')} onClose={onClose}>
        <View className="items-center gap-3 pt-6">
          <Icon name="checkCircle" size={32} color={colors.primary} />
          <Text className="text-center text-[14px] leading-[21px]">{t('chat.mobile.reportThankYou')}</Text>
        </View>
      </FormSheet>
    )
  }
  return (
    <FormSheet visible={message !== null} title={t('chat.mobile.reportMessage')} submitLabel={t('chat.mobile.report')} canSubmit={reason !== null} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <View className="gap-2">
        <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('chat.mobile.reason')}</Text>
        <View accessibilityRole="radiogroup" className="rounded-lg border border-input overflow-hidden">
          {REPORT_REASONS.map((option, index) => {
            const selected = option.value === reason
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(option.labelKey)}
                onPress={() => setReason(option.value)}
                className={`h-11 flex-row items-center gap-2 px-3 border-input ${index === 0 ? 'border-t-0' : 'border-t'} ${selected ? 'bg-muted' : ''} active:bg-muted`}
              >
                <Text className="font-noto-medium text-[14px] flex-1">{t(option.labelKey)}</Text>
                {selected ? <Icon name="check" size={16} color={colors.primary} /> : null}
              </Pressable>
            )
          })}
        </View>
      </View>
      <Input
        label={t('chat.mobile.note')}
        help={t('chat.mobile.reportNoteHelp', { max: REPORT_NOTE_MAX })}
        value={note}
        onChangeText={setNote}
        maxLength={REPORT_NOTE_MAX}
        multiline
      />
    </FormSheet>
  )
}

/** What a tap on an author shows: send them a message, and block or unblock them. Shows while `person` is set. */
export function PersonSheet({ person, onClose }: { person: { id: string; name: string } | null; onClose: () => void }) {
  const { t } = useTranslation()
  const isBlocked = useIsBlocked()
  const setBlocked = useSetBlocked()
  const run = useChatWrite()
  const items: SheetItem[] = person
    ? [
        {
          key: 'message',
          label: t('chat.mobile.sendMessage'),
          icon: 'messages2',
          onPress: async () => {
            const dm = await run(t('chat.mobile.openConversationError'), (client, workspaceId) => chat.openDm(client, workspaceId, [person.id]))
            if (dm) router.push(`/chat/${dm.id}`)
          },
        },
        isBlocked(person.id)
          ? { key: 'unblock', label: t('chat.mobile.unblock'), icon: 'unlock', onPress: () => void setBlocked(person, false) }
          : { key: 'block', label: t('chat.mobile.block'), icon: 'shieldCross', destructive: true, onPress: () => void setBlocked(person, true) },
      ]
    : []
  return <ActionSheet visible={person !== null} title={person?.name} items={items} onClose={onClose} />
}
