import type { SearchItem, SearchResults, Suggestion } from '@orbit/api/generated/types.gen'
import { SCOPES, type ScopeTarget, scopeHint, searchText, takeScope, targetHint, targetQuery, type SearchScope } from '@orbit/api/searchScopes'
import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, SectionList, View } from 'react-native'

import { PersonSheet } from '../components/chat/Safety'
import { Highlighted } from '../components/search/Highlighted'
import { decodeMentions } from '../data/chat'
import { itemHref, itemKey, itemScope, rowOf } from '../data/search'
import { useMailEnabled } from '../hooks/mail'
import { useRecentItems, useSearchEverything } from '../hooks/search'
import { useIsGuest } from '../orbit-context'
import { useConversations, usePeople, useProjects } from '../queries'
import { alpha, useTheme } from '../theme'
import { Button, EmptyState, ErrorView, Icon, IconButton, LoadingView, PaneHeader, SafeAreaView, Text } from '../ui'
import { TextInput } from '../ui/scaled'
import { useTranslation } from '../i18n'

/**
 * The web's ⌘K at phone size: one search over tasks, docs, chat, mail and people, with the same tabs. A tab word with
 * a colon (`mail:`) or a tap on the offered tab searches that tab only; `#general` or a project's name offers that
 * channel or project. Filters the words may mean ("from sam", "last week") are offered as chips, applied when tapped.
 * A result opens where it lives.
 */
export default function SearchScreen() {
  const { t } = useTranslation()
  const scopeLabel = (scope: SearchScope) => t(`mobile.search.scope.${scope}`)
  const { colors, scheme } = useTheme()
  const guest = useIsGuest()
  const mailEnabled = useMailEnabled()
  const people = usePeople()
  const conversations = useConversations().data ?? []
  const available = useMemo(() => SCOPES.filter((scope) => (guest ? scope === 'chat' : scope !== 'mail' || mailEnabled)), [guest, mailEnabled])
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState<SearchScope | null>(null)
  // a tab narrowed to one channel or project: its filter goes with the query
  const [target, setTarget] = useState<ScopeTarget | null>(null)
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null)
  const projects = useProjects(!guest).data
  const { search, sent, searchable } = useSearchEverything(targetQuery(target, query), scope, target?.token ?? null)
  const recentItems = useRecentItems()
  const searching = query.trim() !== '' || target !== null
  // before typing: what was opened last (in a tab, of that kind)
  const recent = searching ? [] : (recentItems.data ?? []).filter((item) => !scope || itemScope(item) === scope)
  const results: SearchResults | undefined = searching ? search.data : undefined
  const hint = scope ? null : scopeHint(query, available)
  const targetHinted = scope || hint ? null : targetHint(query, available, conversations.filter((conversation) => conversation.kind !== 'dm'), projects ?? [])
  // only while the results answer what is typed: their ranges point into it
  const suggestions = results && !search.isPlaceholderData && sent === searchText(targetQuery(target, query)) ? results.suggestions : []
  const chooseScope = (next: SearchScope | null) => {
    setScope(next)
    setTarget(null)
  }
  const narrow = (next: ScopeTarget) => {
    setScope(next.scope)
    setTarget(next)
    setQuery('')
  }
  /** Puts the filter word in place of the phrase it was offered for; the search then applies it. */
  const takeSuggestion = (suggestion: Suggestion) => {
    const offset = query.length - query.trimStart().length - (target ? target.token.length + 1 : 0)
    const start = suggestion.replace.start + offset
    const end = suggestion.replace.end + offset
    if (start < 0 || end > query.length) return
    const after = query.slice(end)
    setQuery(`${query.slice(0, start)}${suggestion.token}${after.startsWith(' ') ? '' : ' '}${after}`)
  }
  const muted = alpha(colors.mutedForeground, 0.7)

  const change = (value: string) => {
    const taken = scope ? null : takeScope(value, available)
    if (taken) {
      setScope(taken.scope)
      setQuery(taken.rest)
    } else setQuery(value)
  }

  const names = {
    person: (id: string | null | undefined) => people.find((candidate) => candidate.id === id)?.name ?? t('docs.common.someone'),
    channel: (id: string) => {
      const conversation = conversations.find((candidate) => candidate.id === id)
      return conversation ? (conversation.kind === 'dm' ? t('docs.search.directMessage') : `#${conversation.name}`) : ''
    },
    decode: (body: string) => decodeMentions(body, people, conversations.map((conversation) => ({ id: conversation.id, name: conversation.name }))),
  }

  const sections = [
    ...(recent.length ? [{ key: 'recent', title: t('mobile.search.recent'), more: null as SearchScope | null, data: recent }] : []),
    ...(results?.top.length ? [{ key: 'top', title: t('mobile.search.top'), more: null as SearchScope | null, data: results.top }] : []),
    ...(results?.sections ?? []).map((section) => {
      // a count only says something when the section holds more than it shows (its Top results count as shown)
      const shown = section.items.length + (results?.top.filter((item) => itemScope(item) === section.kind).length ?? 0)
      const more = !scope && (section.total > shown || section.more)
      return {
        key: section.kind,
        title: `${scopeLabel(section.kind)}${more ? ` · ${section.more ? `${section.total}+` : section.total}` : ''}`,
        more: more ? section.kind : null,
        data: section.items,
      }
    }),
  ]

  const open = (item: SearchItem) => {
    if (item.kind === 'person') {
      setPerson({ id: item.id, name: item.display_name })
      return
    }
    const href = itemHref(item)
    if (href) router.push(href)
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="min-h-12 px-3">
        <IconButton icon="back" label={t('docs.common.back')} color={muted} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} />
        <View className="flex-1 h-9 flex-row items-center gap-2 px-2.5 rounded-lg bg-secondary/60">
          <Icon name="search" size={16} color={colors.mutedForeground} />
          {/* a tab alone needs no chip (the selected tab says it); a channel or project the search is narrowed to does */}
          {scope && target ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.search.searchingOnly', { label: target.label })} onPress={() => setTarget(null)} className="h-6 max-w-[40%] flex-row items-center gap-1 rounded-md bg-primary/14 px-2 active:opacity-80">
              <Text numberOfLines={1} className="shrink font-noto-medium text-[12px]">{target.label}</Text>
              <Icon name="close" size={12} color={colors.mutedForeground} />
            </Pressable>
          ) : null}
          <TextInput
            autoFocus
            value={query}
            onChangeText={change}
            returnKeyType="search"
            placeholder={target ? t('mobile.search.searchIn', { label: target.label }) : scope ? t('mobile.search.searchIn', { label: scopeLabel(scope).toLowerCase() }) : t('mobile.search.everything')}
            accessibilityLabel={t('mobile.search.search')}
            placeholderTextColor={colors.mutedForeground}
            selectionColor={colors.primary}
            keyboardAppearance={scheme}
            autoCapitalize="none"
            autoCorrect={false}
            onKeyPress={(event) => {
              // Backspace on an empty field removes the tab
              if (event.nativeEvent.key === 'Backspace' && query === '' && scope) chooseScope(null)
            }}
            className="font-noto text-[16px] leading-[1.45] flex-1 py-0 text-foreground"
          />
          {hint ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.search.searchOnly', { label: scopeLabel(hint) })} onPress={() => { setScope(hint); setQuery('') }} className="h-6 justify-center rounded-md border border-border px-2 active:bg-muted">
              <Text className="text-[12px] text-muted-foreground">{t('mobile.search.searchIn', { label: scopeLabel(hint) })}</Text>
            </Pressable>
          ) : targetHinted ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.search.searchOnly', { label: targetHinted.label })} onPress={() => narrow(targetHinted)} className="h-6 max-w-[45%] justify-center rounded-md border border-border px-2 active:bg-muted">
              <Text numberOfLines={1} className="text-[12px] text-muted-foreground">{t('mobile.search.searchIn', { label: targetHinted.label })}</Text>
            </Pressable>
          ) : null}
        </View>
      </PaneHeader>
      {available.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-1 px-3 py-1.5" className="grow-0">
          {[null, ...available].map((tab) => (
            <Pressable
              key={tab ?? 'all'}
              accessibilityRole="tab"
              accessibilityState={{ selected: scope === tab }}
              onPress={() => chooseScope(tab)}
              className={`h-7 justify-center rounded-md px-2.5 ${scope === tab ? 'bg-muted' : 'active:bg-muted'}`}
            >
              <Text className={`text-[13px] ${scope === tab ? 'font-noto-medium text-foreground' : 'text-muted-foreground'}`}>{tab ? scopeLabel(tab) : t('mobile.search.all')}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {suggestions.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-1.5 px-3 pb-1.5" className="grow-0">
          {suggestions.map((suggestion) => (
            <Pressable
              key={`${suggestion.token}:${suggestion.replace.start}`}
              accessibilityRole="button"
              accessibilityLabel={t('mobile.search.filter', { label: suggestion.label })}
              accessibilityHint={t('mobile.search.suggestionHint', { token: suggestion.token })}
              onPress={() => takeSuggestion(suggestion)}
              className="h-7 flex-row items-center gap-1.5 rounded-full border border-border px-2.5 active:bg-muted"
            >
              <Icon name="filter" size={12} color={muted} />
              <Text className="text-[12px] text-foreground">{suggestion.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {searching && searchable && search.isPending ? (
        <LoadingView />
      ) : searching && search.isError && !results ? (
        <ErrorView error={search.error} onRetry={() => void search.refetch()} />
      ) : !searching && recent.length === 0 ? (
        <EmptyState icon="search" title={scope ? t('mobile.search.searchIn', { label: scopeLabel(scope).toLowerCase() }) : t('mobile.search.everything')} description={t('mobile.search.emptyDesc')} />
      ) : sections.length === 0 && results?.partial ? (
        // a source timed out: nothing found is not the same as no matches
        <EmptyState icon="search" title={t('mobile.search.tooLong')} description={t('mobile.search.tooLongDesc')} action={<Button label={t('mobile.search.tryAgain')} variant="outline" size="sm" loading={search.isFetching} onPress={() => void search.refetch()} />} />
      ) : sections.length === 0 ? (
        <EmptyState icon="search" title={query.trim() ? t('mobile.search.noResultsFor', { query: query.trim() }) : t('mobile.search.nothingIn', { target: target?.label ?? t('mobile.search.thisTab') })} description={t('mobile.search.tryOther')} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => itemKey(item)}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled={false}
          contentContainerClassName="p-2 pb-8"
          ListHeaderComponent={
            results?.corrected ? (
              <Text className="px-2 pb-1 text-[12px] text-muted-foreground">
                {t('mobile.search.showingForPrefix')} <Text className="font-noto-semibold text-[12px] text-foreground">{results.corrected}</Text>
              </Text>
            ) : undefined
          }
          ListFooterComponent={
            results?.partial ? (
              <Pressable accessibilityRole="button" accessibilityHint={t('mobile.search.searchesAgain')} disabled={search.isFetching} onPress={() => void search.refetch()} className="px-2.5 py-2 rounded-md active:bg-muted">
                <Text className="text-[12px] text-muted-foreground">{t('mobile.search.partial')} <Text className="font-noto-medium text-[12px] text-foreground">{t('mobile.search.tryAgain')}</Text></Text>
              </Pressable>
            ) : undefined
          }
          // in a tab, its one section's heading would only repeat the tab
          renderSectionHeader={({ section }) => (scope && section.key !== 'recent' ? null : <Text className="px-2 pt-3 pb-1 font-noto-medium text-[12px] text-muted-foreground">{section.title}</Text>)}
          renderSectionFooter={({ section }) =>
            section.more ? (
              <Pressable accessibilityRole="button" onPress={() => chooseScope(section.more)} className="px-2.5 py-2 rounded-md active:bg-muted">
                <Text className="text-[12px] text-muted-foreground">{t('mobile.search.showAll', { scope: scopeLabel(section.more).toLowerCase() })}</Text>
              </Pressable>
            ) : null
          }
          renderItem={({ item }) => {
            const row = rowOf(item, names)
            return (
              <Pressable accessibilityRole="link" accessibilityLabel={row.title} onPress={() => open(item)} className="flex-row items-center gap-2.5 px-2.5 py-2 rounded-md active:bg-muted">
                <Icon name={row.icon} size={16} color={muted} />
                <View className="flex-1 min-w-0">
                  <Highlighted text={row.title} marks={row.titleRanges} className="font-noto-medium text-[14px] leading-[19px]" matchClassName="font-noto-semibold text-[14px] leading-[19px]" />
                  {row.detail ? <Highlighted text={row.detail} marks={row.detailRanges} className="text-[12px] leading-[16px] text-muted-foreground" matchClassName="font-noto-semibold text-[12px] leading-[16px] text-foreground" /> : null}
                </View>
                {row.meta ? <Text numberOfLines={1} className="max-w-[35%] text-[11px] text-muted-foreground/70">{row.meta}</Text> : null}
              </Pressable>
            )
          }}
        />
      )}
      <PersonSheet person={person} onClose={() => setPerson(null)} />
    </SafeAreaView>
  )
}
