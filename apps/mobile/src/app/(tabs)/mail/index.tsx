import type { MailLabel } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { type ReactElement, useMemo, useState } from 'react'
import { Alert, FlatList, Pressable, ScrollView, View } from 'react-native'

import { ActionSheet, type SheetAction } from '../../../components/settings/Dialog'
import { ThreadRow } from '../../../components/mail/ThreadRow'
import { UndoSendBar } from '../../../components/mail/UndoSendBar'
import { fullDate, relativeTime, timeOfDay } from '../../../data/format'
import { mailKeys } from '../../../data/keys'
import { groupThreads, listFilter, type ListEntry, parseTab, SEARCH_OPERATORS, searchTerms, shownTabs, TAB_INFO, threadActions, type MailTab, type ThreadChange } from '../../../data/mail'
import * as mail from '../../../data/mail-api'
import type { MailDraft, MailOutboundItem, MailThreadSummary } from '../../../data/mail-api'
import { htmlToText, recipientSummary } from '../../../data/mail-compose'
import { outboxStatus } from '../../../data/mail-status'
import type { SwipeStep } from '../../../data/mail-swipe'
import { confirmAction } from '../../../hooks/chat'
import { refreshSendViews, useDrafts, useMailCounts, useMailMe, useMailSearch, useOutbound, useSendPolicy, useStartDraft, useThreads, useUpdateThread } from '../../../hooks/mail'
import { useMailSwipes } from '../../../hooks/mail-swipe'
import { useTranslation } from '../../../i18n'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { alpha, useTheme } from '../../../theme'
import { Button, EmptyState, ErrorView, HeaderTitle, Icon, IconButton, LoadingView, PaneHeader, PullRefresh, SafeAreaView, Spinner, Text } from '../../../ui'
import { DropdownMenu } from '../../../ui/DropdownMenu'
import { TextInput } from '../../../ui/scaled'

const SEARCH_OPERATOR_KEYS: Record<string, string> = {
  'from:': 'from',
  'to:': 'to',
  'subject:': 'subject',
  'has:attachment': 'hasAttachment',
  'is:unread': 'isUnread',
  'is:starred': 'isStarred',
  'label:': 'label',
  'in:': 'in',
  'after:': 'after',
  'before:': 'before',
}

/**
 * The web's mail page at phone size: the search box, the folder tabs, and the list of the open tab. The drawer's mail
 * folders (the web's sidebar) also open one mailbox (`mailbox`) or one label (`label`).
 */
export default function MailScreen() {
  const { t } = useTranslation()
  const params = useLocalSearchParams<{ tab?: string; mailbox?: string; label?: string }>()
  const tab = parseTab(params.tab)
  const { colors, scheme } = useTheme()
  const tabLabel = (entry: MailTab) => t(`mail.mobile.tabs.${entry}`)
  const tabEmpty = (entry: MailTab) => ({
    title: t(`mail.mobile.empty.tabs.${entry}.title`),
    description: t(`mail.mobile.empty.tabs.${entry}.description`),
  })
  const groupLabel = (value: string) =>
    value === 'Today'
      ? t('mail.mobile.groups.today')
      : value === 'Yesterday'
        ? t('mail.mobile.groups.yesterday')
        : value === 'This week'
          ? t('mail.mobile.groups.thisWeek')
          : value
  const me = useMailMe()
  const counts = useMailCounts()
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  // the search box has the focus: empty, it lists the operators
  const [searchFocused, setSearchFocused] = useState(false)
  const [menu, setMenu] = useState<{ title: string; actions: SheetAction[] } | null>(null)
  const update = useUpdateThread()
  const start = useStartDraft()
  const swipes = useMailSwipes()
  const source = TAB_INFO[tab].source
  const searching = query.trim() !== ''
  const listed = listFilter(tab, { mailboxId: params.mailbox, labelId: params.label })
  const threadFilter = listed ? (unreadOnly ? { ...listed, unread: true } : listed) : {}
  const list = useThreads(threadFilter, !searching && listed !== null)
  // a search lists the newest first, or the most relevant
  const [relevant, setRelevant] = useState(false)
  const search = useMailSearch(query, relevant)
  // the words the results hold, marked in each row
  const terms = useMemo(() => (searching ? searchTerms(query) : undefined), [query, searching])
  const drafts = useDrafts()
  const outbox = useOutbound('outbox')
  const scheduled = useOutbound('scheduled', tab === 'scheduled')

  const mailboxes = me.data?.mailboxes ?? []
  const labels = useMemo(() => new Map((me.data?.labels ?? []).map((label): [string, MailLabel] => [label.id, label])), [me.data?.labels])
  const draftThreads = useMemo(() => new Set((drafts.data ?? []).flatMap((draft) => (draft.thread_id ? [draft.thread_id] : []))), [drafts.data])
  const showOutbox = (outbox.data?.length ?? 0) > 0 || tab === 'outbox'
  const mixed = mailboxes.length > 1
  const mailboxName = (id: string) => (mixed ? mailboxes.find((mailbox) => mailbox.id === id)?.name : undefined)

  const selectTab = (next: MailTab) => {
    setQuery('')
    setTyped('')
    setUnreadOnly(false)
    // a tab keeps the open mailbox and leaves the label, like the web's folders
    router.setParams({ tab: next === 'inbox' ? undefined : next, label: undefined })
  }
  const change = (thread: MailThreadSummary, next: ThreadChange) =>
    update.mutate({ threadId: thread.id, change: next }, { onError: (error) => Alert.alert(t('mail.mobile.actions.changeFailed'), errorMessage(error)) })
  const swiped = (thread: MailThreadSummary, step: SwipeStep) => {
    if ('change' in step.outcome) change(thread, step.outcome.change)
    else if (!start.isPending) start.mutate({ mode: step.outcome.reply, threadId: thread.id })
  }
  const rowMenu = (thread: MailThreadSummary) => {
    const actions = threadActions(thread.folder)
    setMenu({
      title: thread.subject || t('mail.mobile.noSubject'),
      actions: [
        ...(actions.archive ? [{ label: actions.archive === 'archive' ? t('mail.mobile.actions.archive') : t('mail.mobile.actions.moveToInbox'), icon: actions.archive === 'archive' ? ('archive' as const) : ('directInbox' as const), onPress: () => change(thread, { folder: actions.archive === 'archive' ? 'archive' : 'inbox' }) }] : []),
        { label: thread.unread ? t('mail.mobile.actions.markRead') : t('mail.mobile.actions.markUnread'), icon: thread.unread ? 'mail' : 'smsTracking', onPress: () => change(thread, { read: thread.unread }) },
        { label: thread.starred ? t('mail.mobile.actions.unstar') : t('mail.mobile.actions.star'), icon: 'star', onPress: () => change(thread, { starred: !thread.starred }) },
        ...(actions.spam ? [{ label: actions.spam === 'spam' ? t('mail.mobile.actions.reportSpam') : t('mail.mobile.actions.notSpam'), icon: 'shieldCross' as const, onPress: () => change(thread, { folder: actions.spam === 'spam' ? 'spam' : 'inbox' }) }] : []),
        actions.trash === 'trash'
          ? { label: t('mail.mobile.actions.moveToTrash'), icon: 'trash', destructive: true, onPress: () => change(thread, { folder: 'trash' }) }
          : { label: t('mail.mobile.actions.restore'), icon: 'undo', onPress: () => change(thread, { restore: true }) },
      ],
    })
  }

  // no mailbox to read: an admin sets mail up, a member asks for a mailbox
  if (me.data && mailboxes.length === 0) {
    return (
      <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
        <PaneHeader className="px-3">
          <HeaderTitle>{t('mail.mobile.title')}</HeaderTitle>
        </PaneHeader>
        {me.data.can_manage ? (
          <EmptyState
            icon="mail"
            title={t('mail.mobile.setup.title')}
            description={t('mail.mobile.setup.description')}
            action={<Button label={t('mail.mobile.setup.action')} onPress={() => router.push('/settings/mail/domains')} />}
          />
        ) : (
          <EmptyState icon="mail" title={t('mail.mobile.noMailbox.title')} description={t('mail.mobile.noMailbox.description')} />
        )}
      </SafeAreaView>
    )
  }

  const label = params.label ? labels.get(params.label) : undefined
  const mailbox = params.mailbox ? mailboxes.find((entry) => entry.id === params.mailbox) : undefined
  const unreadCount =
    !searching && !params.label && (tab === 'inbox' || tab === 'spam')
      ? (counts.data?.mailboxes ?? []).filter((entry) => !params.mailbox || entry.mailbox_id === params.mailbox).reduce((sum, entry) => sum + entry[tab], 0)
      : 0
  const threadsShown = searching ? search : list
  const rows: MailThreadSummary[] = threadsShown.data ?? []
  const entries: ListEntry[] = groupThreads(rows, { sentView: tab === 'sent', grouped: !searching })
  const empty = searching
    ? { title: t('mail.mobile.empty.noResults.title'), description: t('mail.mobile.empty.noResults.description') }
    : unreadOnly
      ? { title: t('mail.mobile.empty.unread.title'), description: t('mail.mobile.empty.unread.description') }
      : params.label
        ? { title: t('mail.mobile.empty.label.title'), description: t('mail.mobile.empty.label.description') }
        : tabEmpty(tab)
  const showsThreads = searching || source.kind === 'threads'
  const sendQuery = source.kind === 'drafts' ? drafts : source.kind === 'outbound' ? (source.view === 'outbox' ? outbox : scheduled) : null

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="px-3">
        <HeaderTitle>{label?.name ?? mailbox?.name ?? t('mail.mobile.title')}</HeaderTitle>
        {unreadCount > 0 ? <Text className="text-[12px] text-muted-foreground">{t('mail.mobile.unreadCount', { count: unreadCount > 999 ? '999+' : unreadCount })}</Text> : null}
        <View className="flex-1" />
        {source.kind === 'threads' && !searching ? (
          <View accessibilityRole="radiogroup" accessibilityLabel={t('mail.mobile.filter.show')} className="flex-row gap-2">
            {(['all', 'unread'] as const).map((value) => {
              const selected = (value === 'unread') === unreadOnly
              return (
                <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setUnreadOnly(value === 'unread')} className={`h-7 justify-center rounded-lg border border-input px-2 ${selected ? 'bg-muted' : 'active:bg-muted'}`}>
                  <Text className={`text-[12px] ${selected ? 'text-foreground' : 'text-muted-foreground'}`}>{value === 'all' ? t('mail.mobile.filter.all') : t('mail.mobile.filter.unread')}</Text>
                </Pressable>
              )
            })}
          </View>
        ) : null}
        {/* the web's list menu; Compose sits in the drawer, as in the web's sidebar */}
        {source.kind === 'threads' ? (
          <DropdownMenu
            icon="more"
            label={t('mail.mobile.listActions')}
            color={alpha(colors.mutedForeground, 0.7)}
            actions={[{ label: t('mail.mobile.markAllRead'), icon: 'checkCircle', disabled: !rows.some((thread) => thread.unread), onPress: () => rows.filter((thread) => thread.unread).forEach((thread) => change(thread, { read: true })) }]}
          />
        ) : null}
      </PaneHeader>
      <View className="border-b border-border px-3 py-2">
      <View className="h-8 flex-row items-center gap-2 rounded-lg border border-input pl-2.5 pr-1 dark:bg-input/30">
        <Icon name="search" size={14} color={colors.mutedForeground} />
        <TextInput
          value={typed}
          onChangeText={setTyped}
          onSubmitEditing={() => setQuery(typed)}
          placeholder={t('mail.mobile.search')}
          placeholderTextColor={colors.mutedForeground}
          selectionColor={colors.primary}
          keyboardAppearance={scheme}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t('mail.mobile.search')}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          className="flex-1 h-8 py-0 font-noto text-[16px] text-foreground"
        />
        {typed || query ? (
          <IconButton
            icon="close"
            label={t('mail.mobile.clearSearch')}
            onPress={() => {
              setTyped('')
              setQuery('')
            }}
          />
        ) : null}
      </View>
      {searchFocused && typed === '' ? (
        // the web's list of an empty box: a tap starts the query with the operator
        <View accessibilityLabel={t('mail.mobile.searchOperatorsTitle')} className="mt-1.5">
          {SEARCH_OPERATORS.map(([operator]) => {
            const hint = t(`mail.mobile.searchOperators.hints.${SEARCH_OPERATOR_KEYS[operator] ?? 'from'}`)
            return (
              <Pressable key={operator} accessibilityRole="button" accessibilityHint={hint} onPress={() => setTyped(operator.endsWith(':') ? operator : `${operator} `)} className="flex-row items-center gap-3 rounded-md px-1 py-1.5 active:bg-muted">
                <Text className="w-32 font-mono text-[12px] text-foreground">{operator}</Text>
                <Text numberOfLines={1} className="flex-1 text-[12px] text-muted-foreground">{hint}</Text>
              </Pressable>
            )
          })}
        </View>
      ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0 border-b border-border" contentContainerClassName="min-h-10 items-center gap-1.5 px-3 py-1">
        {searching
          ? [false, true].map((option) => (
              <Pressable key={String(option)} accessibilityRole="tab" accessibilityState={{ selected: relevant === option }} onPress={() => setRelevant(option)} className={`h-7 justify-center rounded-md px-2.5 ${relevant === option ? 'bg-primary/10' : 'active:bg-muted'}`}>
                <Text className={`text-[13px] ${relevant === option ? 'text-primary' : 'text-muted-foreground'}`}>{option ? t('mail.mobile.sort.relevant') : t('mail.mobile.sort.newest')}</Text>
              </Pressable>
            ))
          : null}
        {shownTabs(showOutbox).map((entry) => {
          const active = !searching && !params.label && entry === tab
          return (
            <Pressable key={entry} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => selectTab(entry)} className={`h-7 justify-center rounded-md px-2.5 ${active ? 'bg-primary/10' : 'active:bg-muted'}`}>
              <Text className={`text-[13px] ${active ? 'text-primary' : 'text-muted-foreground'}`}>{tabLabel(entry)}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
      <Notices mailboxes={mailboxes} canManage={me.data?.can_manage ?? false} />
      {showsThreads ? (
        !threadsShown.data ? (
          threadsShown.isError ? (
            <ErrorView error={threadsShown.error} onRetry={() => void threadsShown.refetch()} />
          ) : (
            <LoadingView />
          )
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(entry) => entry.key}
            contentContainerClassName={entries.length === 0 ? 'grow' : undefined}
            refreshControl={<PullRefresh onRefresh={() => Promise.all([threadsShown.refetch(), counts.refetch(), drafts.refetch()])} />}
            onEndReachedThreshold={0.5}
            onEndReached={() => {
              if (threadsShown.hasNextPage && !threadsShown.isFetchingNextPage) void threadsShown.fetchNextPage()
            }}
            ListFooterComponent={threadsShown.isFetchingNextPage ? <View className="py-3"><Spinner /></View> : undefined}
            ListEmptyComponent={<EmptyState icon={searching ? 'search' : params.label ? 'tag' : TAB_INFO[tab].icon} {...empty} />}
            renderItem={({ item }) =>
              item.kind === 'group' ? (
                <Text className="h-[30px] px-4 pb-1 pt-3 font-noto-medium text-[11px] uppercase tracking-wide text-muted-foreground">{groupLabel(item.label)}</Text>
              ) : (
                <ThreadRow
                  thread={item.thread}
                  labels={labels}
                  sentView={tab === 'sent' && !searching}
                  draft={draftThreads.has(item.thread.id)}
                  mailboxName={mailboxName(item.thread.mailbox_id)}
                  terms={terms}
                  onOpen={(thread) => router.push(`/mail/${thread.id}`)}
                  onStar={(thread) => change(thread, { starred: !thread.starred })}
                  onLongPress={rowMenu}
                  swipes={swipes}
                  onSwipe={swiped}
                />
              )
            }
          />
        )
      ) : sendQuery && !sendQuery.data ? (
        sendQuery.isError ? <ErrorView error={sendQuery.error} onRetry={() => void sendQuery.refetch()} /> : <LoadingView />
      ) : source.kind === 'drafts' ? (
        <SendList items={[...(drafts.data ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at))} empty={tabEmpty('drafts')} icon="edit" onRefresh={() => drafts.refetch()} render={(draft: MailDraft) => <DraftRow draft={draft} />} />
      ) : source.kind === 'outbound' ? (
        <SendList
          items={(source.view === 'outbox' ? outbox.data : scheduled.data) ?? []}
          empty={tabEmpty(tab)}
          icon={TAB_INFO[tab].icon}
          onRefresh={() => (source.view === 'outbox' ? outbox.refetch() : scheduled.refetch())}
          render={(item: MailOutboundItem) => <OutboundRow item={item} scheduled={source.view === 'scheduled'} />}
        />
      ) : null}
      <UndoSendBar />
      <ActionSheet visible={menu !== null} title={menu?.title} actions={menu?.actions ?? []} onClose={() => setMenu(null)} />
    </SafeAreaView>
  )
}

/** Over the list: sending is paused (owners and admins), or a mailbox is suspended. */
function Notices({ mailboxes, canManage }: { mailboxes: { status: string; name: string; primary_address?: string | null }[]; canManage: boolean }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const policy = useSendPolicy()
  const suspended = mailboxes.filter((mailbox) => mailbox.status === 'suspended')
  const notices: { key: string; title: string; text: string; resume?: boolean }[] = []
  if (policy.data?.paused_at) {
    notices.push({
      key: 'paused',
      title: t('mail.mobile.notices.paused.title'),
      text: policy.data.pause_reason ? t('mail.mobile.notices.paused.textWithReason', { reason: policy.data.pause_reason }) : t('mail.mobile.notices.paused.text'),
    })
  }
  if (suspended.length > 0) {
    const [first] = suspended
    const one = suspended.length === 1
    const refused = one && first!.primary_address ? t('mail.mobile.notices.suspended.withAddress', { address: first!.primary_address }) : t('mail.mobile.notices.suspended.withoutAddress')
    notices.push({
      key: 'suspended',
      title: one ? t('mail.mobile.notices.suspended.oneTitle', { name: first!.name }) : t('mail.mobile.notices.suspended.manyTitle', { count: suspended.length }),
      text: `${refused}${canManage ? '' : ` ${t('mail.mobile.notices.suspended.askAdmin')}`}`,
      resume: canManage,
    })
  }
  if (notices.length === 0) return null
  return (
    <View className="gap-2 p-3">
      {notices.map((notice) => (
        <View key={notice.key} accessibilityRole="alert" className="flex-row gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5">
          <Icon name="pauseCircle" size={16} color={colors.foreground} />
          <View className="flex-1 gap-0.5">
            <Text className="font-noto-medium text-[13px] leading-[18px]">{notice.title}</Text>
            <Text className="text-[13px] leading-[18px] text-muted-foreground">{notice.text}</Text>
          </View>
          {notice.resume ? <Button label={t('mail.mobile.notices.resume')} variant="outline" size="sm" onPress={() => router.push('/settings/mail/mailboxes')} /> : null}
        </View>
      ))}
    </View>
  )
}

function SendList<T extends { id: string }>({ items, empty, icon, onRefresh, render }: { items: T[]; empty: { title: string; description: string }; icon: (typeof TAB_INFO)[MailTab]['icon']; onRefresh: () => Promise<unknown>; render: (item: T) => ReactElement }) {
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerClassName={items.length === 0 ? 'grow' : undefined}
      refreshControl={<PullRefresh onRefresh={onRefresh} />}
      ListEmptyComponent={<EmptyState icon={icon} {...empty} />}
      renderItem={({ item }) => render(item)}
    />
  )
}

/** A draft: a tap continues it, the bin deletes it. */
function DraftRow({ draft }: { draft: MailDraft }) {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const { colors } = useTheme()
  const queryClient = useQueryClient()
  const remove = useMutation({ mutationFn: () => mail.removeDraft(client, workspaceId, draft.id), onSettled: () => refreshSendViews(queryClient, workspaceId) })
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('mail.mobile.draft.a11y', { subject: draft.subject || t('mail.mobile.noSubject') })}
      onPress={() => {
        // the list follows the live topic: its copy is the newest one
        queryClient.setQueryData(mailKeys.draft(workspaceId, draft.id), draft)
        router.push({ pathname: '/mail/compose', params: { draft: draft.id } })
      }}
      className="flex-row items-start gap-2 border-b border-border px-3 py-2.5 active:bg-muted"
    >
      <View className="flex-1 min-w-0 gap-0.5">
        <View className="flex-row items-baseline gap-2">
          <Text className="font-noto-semibold text-[13px] text-destructive">{t('mail.mobile.draft.label')}</Text>
          <Text numberOfLines={1} className="shrink text-[13px]">
            {recipientSummary(draft.to, draft.cc, draft.bcc)}
          </Text>
          <View className="flex-1" />
          <Text className="text-[12px] text-muted-foreground/70">{relativeTime(draft.updated_at)}</Text>
        </View>
        <Text numberOfLines={1} className="text-[13px]">
          {draft.subject || t('mail.mobile.noSubject')}
        </Text>
        <Text numberOfLines={1} className="text-[12px] text-muted-foreground/70">
          {htmlToText(draft.body_html).replace(/\s+/g, ' ') || ' '}
        </Text>
      </View>
      <IconButton
        icon="trash"
        label={t('mail.mobile.draft.delete')}
        color={alpha(colors.mutedForeground, 0.7)}
        disabled={remove.isPending}
        onPress={async () => {
          if (!(await confirmAction(t('mail.mobile.draft.deleteConfirmTitle'), t('mail.mobile.draft.deleteConfirmMessage'), t('mail.mobile.draft.deleteConfirmAction')))) return
          remove.mutate(undefined, { onError: (error) => Alert.alert(t('mail.mobile.draft.deleteFailed'), errorMessage(error)) })
        }}
      />
    </Pressable>
  )
}

/** A message that waits to go: when it goes or why it waits; Cancel send brings it back as a draft. */
function OutboundRow({ item, scheduled }: { item: MailOutboundItem; scheduled: boolean }) {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const status = outboxStatus(item, new Date())
  const text = scheduled && !item.hold_reason && new Date(item.release_at) > new Date() ? t('mail.mobile.outbound.sendsAt', { date: fullDate(item.release_at), time: timeOfDay(item.release_at) }) : status.text
  const cancel = useMutation({
    mutationFn: () => mail.cancelOutbound(client, workspaceId, item.id),
    onSuccess: (draft) => {
      queryClient.setQueryData(mailKeys.draft(workspaceId, draft.id), draft)
      router.push({ pathname: '/mail/compose', params: { draft: draft.id } })
    },
    onError: (error) => Alert.alert(error instanceof ApiProblem && error.code === 'already_sent' ? t('mail.mobile.outbound.alreadySent') : t('mail.mobile.outbound.cancelFailed'), error instanceof ApiProblem && error.code === 'already_sent' ? undefined : errorMessage(error)),
    onSettled: () => refreshSendViews(queryClient, workspaceId),
  })
  return (
    <View className="flex-row items-start gap-2 border-b border-border px-3 py-2.5">
      <View className="flex-1 min-w-0 gap-0.5">
        <Text numberOfLines={1} className="text-[13px]">
          {recipientSummary(item.to, [], [])}
        </Text>
        <Text numberOfLines={1} className="text-[13px]">
          {item.subject || t('mail.mobile.noSubject')}
        </Text>
        <Text className={`text-[12px] ${status.problem ? 'text-destructive' : 'text-muted-foreground/70'}`}>{text}</Text>
      </View>
      {status.canCancel ? <Button label={t('mail.mobile.outbound.cancelSend')} variant="outline" size="xs" loading={cancel.isPending} onPress={() => cancel.mutate()} /> : null}
    </View>
  )
}
