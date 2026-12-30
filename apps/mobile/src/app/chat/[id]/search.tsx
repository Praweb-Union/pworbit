import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { FlatList, Pressable, View } from 'react-native'
import { TextInput } from '../../../ui/scaled'

import { useMessageText } from '../../../components/chat/MessageList'
import { ChatSidePane, MessageByline } from '../../../components/chat/Pane'
import { conversationTitle, decodeMentions, leadToFirstMatch, type Person, splitByRanges } from '../../../data/chat'
import type { MessageRecord } from '../../../data/orbit'
import { useChatSearch } from '../../../hooks/chat'
import { useOrbit } from '../../../orbit-context'
import { useConversations, usePeople } from '../../../queries'
import { useTheme } from '../../../theme'
import { Button, EmptyState, ErrorView, Icon, LoadingView, PickerSheet, Spinner, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** Search in a conversation (or all of them) with the web's filters. A result opens the message where it is. */
export default function SearchScreen() {
  const { t } = useTranslation()
  const { id, q } = useLocalSearchParams<{ id: string; q?: string }>()
  const { user } = useOrbit()
  const { colors, scheme } = useTheme()
  const people = usePeople()
  const conversations = useConversations().data ?? []
  const words = useMessageText()
  const [input, setInput] = useState(q ?? '')
  const [query, setQuery] = useState((q ?? '').trim())
  const [thisConversation, setThisConversation] = useState(true)
  const [authorId, setAuthorId] = useState<string | null>(null)
  const [hasFile, setHasFile] = useState(false)
  const [order, setOrder] = useState<'newest' | 'relevant'>('newest')
  const [pickAuthor, setPickAuthor] = useState(false)
  const conversation = conversations.find((item) => item.id === id)
  const title = conversation ? conversationTitle(conversation, people, user.id) : ''

  // search as the user types, a moment after the last key
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 300)
    return () => clearTimeout(timer)
  }, [input])

  const search = useChatSearch({ query, conversationId: thisConversation ? id : undefined, authorId: authorId ?? undefined, hasFile: hasFile || undefined, relevant: order === 'relevant' && query !== '' ? true : undefined })
  const searching = query !== '' || authorId !== null || hasFile
  const hits = search.data?.pages.flatMap((page) => page.items) ?? []
  const channels: Person[] = conversations.filter((item) => item.kind !== 'dm').map((item) => ({ id: item.id, name: item.name }))

  const open = (message: MessageRecord) => {
    if (message.thread_root_id && !message.also_in_channel) return router.push(`/chat/thread/${message.thread_root_id}?message=${encodeURIComponent(message.id)}`)
    if (message.conversation_id === id) return router.dismissTo(`/chat/${id}?message=${message.id}`)
    router.push(`/chat/${message.conversation_id}?message=${message.id}`)
  }

  // the web's outline `Toggle` at `sm`: muted when pressed
  const toggle = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      className={`h-7 shrink-0 flex-row items-center px-2.5 rounded-md border border-input ${on ? 'bg-muted' : 'active:bg-muted'}`}
    >
      <Text className="font-noto-medium text-[12.8px] leading-[18px]">{label}</Text>
    </Pressable>
  )

  // a segmented switch, as the web's outline `ToggleGroup` at `sm`: the chosen segment is muted
  const segments = <T extends string>(label: string, options: readonly (readonly [T, string])[], value: T, onChange: (next: T) => void, opts: { grow?: boolean; disabled?: boolean } = {}) => (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className={`h-7 flex-row rounded-md border border-input overflow-hidden ${opts.grow ? 'flex-1' : ''} ${opts.disabled ? 'opacity-50' : ''}`}>
      {options.map(([key, text], index) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === key, disabled: opts.disabled }}
          disabled={opts.disabled}
          onPress={() => onChange(key)}
          className={`${opts.grow ? 'flex-1' : ''} items-center justify-center px-2.5 ${index > 0 ? 'border-l border-input' : ''} ${value === key ? 'bg-muted' : 'active:bg-muted'}`}
        >
          <Text className={`text-[12px] leading-[16px] ${value === key ? 'text-foreground' : 'text-muted-foreground'}`}>{text}</Text>
        </Pressable>
      ))}
    </View>
  )

  return (
    <ChatSidePane title={t('chat.mobile.search')}>
      {/* the web's search field sits in the conversation header, behind its sheet; here it leads the filters */}
      <View className="p-2 gap-2 border-b border-border">
        <View className="h-9 flex-row items-center gap-2 px-2.5 rounded-lg bg-secondary/60">
          <Icon name="search" size={16} color={colors.mutedForeground} />
          <TextInput
            autoFocus
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => setQuery(input.trim())}
            returnKeyType="search"
            placeholder={t('chat.mobile.search')}
            accessibilityLabel={t('chat.mobile.searchInConversation', { title })}
            placeholderTextColor={colors.mutedForeground}
            selectionColor={colors.primary}
            keyboardAppearance={scheme}
            autoCapitalize="none"
            autoCorrect={false}
            className="font-noto text-[16px] leading-[1.45] flex-1 py-0 text-foreground"
          />
        </View>
        {segments(t('chat.mobile.searchIn'), [['here', t('chat.mobile.thisConversation')], ['all', t('chat.mobile.allConversations')]] as const, thisConversation ? 'here' : 'all', (next) => setThisConversation(next === 'here'), { grow: true })}
        <View accessibilityLabel={t('chat.mobile.filters')} className="flex-row items-center gap-1.5">
          {/* the web's `Select` trigger at `sm` */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.mobile.fromMember')}
            onPress={() => setPickAuthor(true)}
            className={`h-7 max-w-44 shrink min-w-0 flex-row items-center gap-1.5 pl-2.5 pr-2 rounded-md border border-input ${scheme === 'dark' ? 'bg-input/30 active:bg-input/50' : 'active:bg-muted'}`}
          >
            <Text numberOfLines={1} className="shrink text-[14px] leading-[20px]">
              {authorId ? t('chat.mobile.fromPerson', { name: words.nameOf(authorId) }) : t('chat.mobile.fromAnyone')}
            </Text>
            <Icon name="chevronDown" size={16} color={colors.mutedForeground} />
          </Pressable>
          {toggle(t('chat.mobile.hasFile'), hasFile, () => setHasFile(!hasFile))}
          <View className="ml-auto shrink-0">
            {/* relevance needs words to weigh: without them the results are newest first */}
            {segments(t('chat.mobile.order'), [['newest', t('chat.mobile.newest')], ['relevant', t('chat.mobile.relevant')]] as const, query === '' ? 'newest' : order, setOrder, { disabled: query === '' })}
          </View>
        </View>
      </View>
      {!searching ? (
        <EmptyState icon="search" title={t('chat.mobile.searchMessages')} description={t('chat.mobile.searchMessagesDescription')} />
      ) : search.isPending ? (
        <LoadingView />
      ) : search.isError ? (
        <ErrorView error={search.error} onRetry={() => void search.refetch()} />
      ) : hits.length === 0 ? (
        <EmptyState
          icon="search"
          title={query ? t('chat.mobile.noResultsFor', { query }) : t('chat.mobile.noResults')}
          description={thisConversation ? t('chat.mobile.nothingMatches') : t('chat.mobile.tryOtherWords')}
          action={thisConversation ? <Button label={t('chat.mobile.searchAllConversations')} variant="outline" size="sm" onPress={() => setThisConversation(false)} /> : undefined}
        />
      ) : (
        <FlatList
          data={hits}
          keyExtractor={(hit) => hit.message.id}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="p-2 gap-1"
          onEndReached={() => {
            if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage()
          }}
          ListFooterComponent={search.isFetchingNextPage ? <View className="p-4"><Spinner /></View> : undefined}
          renderItem={({ item: hit }) => {
            const where = conversations.find((item) => item.id === hit.conversation_id)
            const segments = leadToFirstMatch(splitByRanges(hit.message.body, hit.ranges)).map((segment) => ({ ...segment, text: decodeMentions(segment.text, people, channels) }))
            const files = hit.message.attachments.length
            return (
              // the web `SearchResult`: the whole row is the button
              <Pressable accessibilityRole="button" onPress={() => open(hit.message)} className="gap-1 p-2 rounded-lg active:bg-muted">
                <MessageByline message={hit.message} author={words.nameOf(hit.message.author_id)}>
                  {/* a result names its conversation only when the search covers all of them */}
                  {!thisConversation && where ? (
                    <Text numberOfLines={1} className="shrink text-[12px] leading-[16px] text-muted-foreground">
                      {t('chat.mobile.inConversation')} {where.kind === 'dm' ? '' : '#'}
                      {conversationTitle(where, people, user.id)}
                    </Text>
                  ) : null}
                </MessageByline>
                {hit.message.body ? (
                  <Text numberOfLines={4} className="text-[14px] leading-[20px]">
                    {segments.map((segment, index) =>
                      segment.match ? (
                        <Text key={index} className="text-[14px] leading-[20px] rounded-xs bg-primary/20">
                          {segment.text}
                        </Text>
                      ) : (
                        segment.text
                      ),
                    )}
                  </Text>
                ) : null}
                {files > 0 ? (
                  <View className="flex-row items-center gap-1">
                    <Icon name="attach" size={14} color={colors.mutedForeground} />
                    <Text numberOfLines={1} className="shrink text-[12px] leading-[16px] text-muted-foreground">
                      {files === 1 ? hit.message.attachments[0]!.file_name : t('chat.mobile.filesCount', { count: files })}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            )
          }}
        />
      )}
      <PickerSheet
        visible={pickAuthor}
        title={t('chat.mobile.from')}
        options={[{ key: '', label: t('chat.mobile.anyone'), selected: authorId === null }, ...[...people].sort((a, b) => a.name.localeCompare(b.name)).map((person) => ({ key: person.id, label: person.name, selected: person.id === authorId }))]}
        onSelect={(key) => {
          setAuthorId(key || null)
          setPickAuthor(false)
        }}
        onClose={() => setPickAuthor(false)}
      />
    </ChatSidePane>
  )
}
