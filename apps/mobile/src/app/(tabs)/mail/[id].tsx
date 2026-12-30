import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, View } from 'react-native'

import { MessageItem } from '../../../components/mail/MessageItem'
import { UndoSendBar } from '../../../components/mail/UndoSendBar'
import { ActionSheet, type SheetAction } from '../../../components/settings/Dialog'
import { foldedRange, threadActions, type ThreadChange } from '../../../data/mail'
import { useMailMe, useStartDraft, useThread, useUpdateThread } from '../../../hooks/mail'
import { useItemVisit } from '../../../hooks/search'
import { useTranslation } from '../../../i18n'
import { errorMessage } from '../../../session-context'
import { alpha, useTheme } from '../../../theme'
import { Button, EmptyState, IconButton, LoadingView, PaneHeader, SafeAreaView, Text } from '../../../ui'

/** One conversation (the web's reading pane at phone size): its actions, its messages oldest first, and Reply. */
export default function MailThreadScreen() {
  const { t } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { colors } = useTheme()
  const detail = useThread(id)
  useItemVisit('mail', detail.data ? id : null)
  const me = useMailMe()
  const update = useUpdateThread()
  const start = useStartDraft()
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [showAll, setShowAll] = useState(false)
  // one sheet: the "…" actions, or the labels it opens (a second Modal would not open while the first closes)
  const [sheet, setSheet] = useState<'actions' | 'labels' | null>(null)
  const muted = alpha(colors.mutedForeground, 0.7)
  const back = () => (router.canGoBack() ? router.back() : router.replace('/mail'))

  // Opening a thread reads it, and a newer message is read again; "Mark as unread" leaves for the list.
  const readKey = useRef<string | null>(null)
  const shown = detail.data?.thread
  useEffect(() => {
    if (!shown) return
    const key = `${shown.id}:${shown.last_message_at}`
    if (readKey.current === key) return
    readKey.current = key
    if (shown.unread) update.mutate({ threadId: shown.id, change: { read: true } })
  }, [shown, update])

  if (!detail.data) {
    return (
      <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
        <PaneHeader className="px-2">
          <IconButton icon="back" label={t('mail.mobile.back')} onPress={back} />
        </PaneHeader>
        {detail.isError ? (
          <EmptyState icon="mail" title={t('mail.mobile.thread.loadError.title')} description={t('mail.mobile.thread.loadError.description')} action={<Button label={t('mail.mobile.tryAgain')} variant="outline" size="sm" onPress={() => void detail.refetch()} />} />
        ) : (
          <LoadingView />
        )}
      </SafeAreaView>
    )
  }

  const { thread, messages } = detail.data
  const subject = thread.subject || t('mail.mobile.noSubject')
  const actions = threadActions(thread.folder)
  const labels = me.data?.labels ?? []
  const chips = labels.filter((label) => thread.labels.includes(label.id))
  const change = (next: ThreadChange, leaves: boolean) => {
    update.mutate({ threadId: thread.id, change: next }, { onError: (error) => Alert.alert(t('mail.mobile.actions.changeFailed'), errorMessage(error)) })
    if (leaves) back()
  }
  const lastIndex = messages.length - 1
  const range = showAll ? null : foldedRange(messages.length)
  const fold = range && !messages.slice(range[0], range[1]).some((message) => expanded[message.id]) ? range : null
  const replyAll = (messages.at(-1)?.to.length ?? 0) + (messages.at(-1)?.cc.length ?? 0) > 1
  const labelActions: SheetAction[] = labels.length
    ? labels.map((label) => {
        const on = thread.labels.includes(label.id)
        return { label: label.name, icon: on ? 'checkSquare' : 'square', onPress: () => change(on ? { remove_labels: [label.id] } : { add_labels: [label.id] }, false) }
      })
    : [me.data?.can_manage
        ? { label: t('mail.mobile.thread.createLabels'), icon: 'tag', onPress: () => router.push('/settings/mail/labels') }
        : { label: t('mail.mobile.thread.noLabels'), disabled: true, onPress: () => {} }]

  const menuActions: SheetAction[] = [
    { label: thread.starred ? t('mail.mobile.actions.unstar') : t('mail.mobile.actions.star'), icon: thread.starred ? 'starFilled' : 'star', onPress: () => change({ starred: !thread.starred }, false) },
    { label: t('mail.mobile.actions.markUnread'), icon: 'mail', onPress: () => change({ read: false }, true) },
    { label: t('mail.mobile.thread.labels'), icon: 'tag', onPress: () => setSheet('labels') },
  ]
  if (actions.archive) {
    const archive = actions.archive === 'archive'
    menuActions.push({ label: archive ? t('mail.mobile.actions.archive') : t('mail.mobile.actions.moveToInbox'), icon: archive ? 'archive' : 'directInbox', onPress: () => change({ folder: archive ? 'archive' : 'inbox' }, true) })
  }
  if (actions.spam) {
    const spam = actions.spam === 'spam'
    menuActions.push({ label: spam ? t('mail.mobile.actions.reportSpam') : t('mail.mobile.actions.notSpam'), icon: spam ? 'shieldCross' : 'directInbox', onPress: () => change({ folder: spam ? 'spam' : 'inbox' }, true) })
  }
  menuActions.push(
    actions.trash === 'trash'
      ? { label: t('mail.mobile.actions.moveToTrash'), icon: 'trash', destructive: true, onPress: () => change({ folder: 'trash' }, true) }
      : { label: t('mail.mobile.actions.restore'), icon: 'undo', onPress: () => change({ restore: true }, true) },
  )

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="px-2 gap-0.5">
        <IconButton icon="back" label={t('mail.mobile.back')} onPress={back} />
        {/* the subject and folder sit in the header row, so the messages start one row higher */}
        <View className="min-w-0 flex-1 flex-row items-center gap-2">
          <Text accessibilityRole="header" numberOfLines={1} className="shrink font-noto-semibold text-[15px]">
            {subject}
          </Text>
          <View className="shrink-0 rounded-md bg-secondary px-2 py-0.5">
            <Text className="font-noto-medium text-[12px] text-secondary-foreground">{t(`mail.mobile.tabs.${thread.folder}`)}</Text>
          </View>
        </View>
        <IconButton icon="more" label={t('mail.mobile.thread.actions')} color={muted} onPress={() => setSheet('actions')} />
      </PaneHeader>
      <ScrollView contentContainerClassName="px-4 pt-3 pb-8">
        {chips.length ? (
        <View className="flex-row flex-wrap items-center gap-2.5 pb-2">
          {chips.map((label) => (
            <View key={label.id} className="flex-row items-center gap-1 rounded-md border border-border px-2 py-0.5">
              <View className="size-1.5 rounded-full" style={{ backgroundColor: label.color }} />
              <Text className="text-[12px]">{label.name}</Text>
            </View>
          ))}
        </View>
        ) : null}
        {thread.folder === 'spam' ? (
          <FolderNotice title={t('mail.mobile.thread.folderNotice.spamTitle')} text={t('mail.mobile.thread.folderNotice.spamText')} action={t('mail.mobile.actions.notSpam')} onPress={() => change({ folder: 'inbox' }, true)} />
        ) : null}
        {thread.folder === 'trash' ? <FolderNotice title={t('mail.mobile.thread.folderNotice.trashTitle')} text={t('mail.mobile.thread.folderNotice.trashText')} action={t('mail.mobile.actions.restore')} onPress={() => change({ restore: true }, true)} /> : null}
        {messages.map((message, index) => {
          if (fold && index >= fold[0] && index < fold[1]) {
            return index === fold[0] ? (
              <Pressable key="fold" accessibilityRole="button" onPress={() => setShowAll(true)} className="my-1 h-8 items-center justify-center">
                <View className="absolute inset-x-0 top-[50%] border-t border-dashed border-border" />
                <View className="rounded-full border border-border bg-background px-3 py-1">
                  <Text className="text-[12px] text-muted-foreground">{t('mail.mobile.thread.moreMessages', { count: fold[1] - fold[0] })}</Text>
                </View>
              </Pressable>
            ) : null
          }
          const open = expanded[message.id] ?? index === lastIndex
          return <MessageItem key={message.id} message={message} expanded={open} onToggle={() => setExpanded((previous) => ({ ...previous, [message.id]: !open }))} />
        })}
        <View className="mt-4 flex-row flex-wrap gap-2">
          <Button label={t('mail.mobile.thread.reply')} icon="reply" variant="outline" disabled={start.isPending} onPress={() => start.mutate({ mode: 'reply', threadId: thread.id })} />
          {replyAll ? <Button label={t('mail.mobile.thread.replyAll')} icon="reply" variant="outline" disabled={start.isPending} onPress={() => start.mutate({ mode: 'reply_all', threadId: thread.id })} /> : null}
          <Button label={t('mail.mobile.thread.forward')} icon="forward" variant="outline" disabled={start.isPending} onPress={() => start.mutate({ mode: 'forward', threadId: thread.id })} />
        </View>
      </ScrollView>
      <UndoSendBar />
      <ActionSheet
        visible={sheet !== null}
        title={sheet === 'labels' ? t('mail.mobile.thread.labels') : undefined}
        actions={sheet === 'labels' ? labelActions : menuActions}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  )
}

function FolderNotice({ title, text, action, onPress }: { title: string; text: string; action: string; onPress: () => void }) {
  return (
    <View accessibilityRole="alert" className="mt-2 mb-2 gap-2 rounded-lg border border-border bg-card px-3 py-2.5">
      <Text className="font-noto-medium text-[13px]">{title}</Text>
      <Text className="text-[13px] leading-[18px] text-muted-foreground">{text}</Text>
      <View className="flex-row">
        <Button label={action} variant="outline" size="sm" onPress={onPress} />
      </View>
    </View>
  )
}
