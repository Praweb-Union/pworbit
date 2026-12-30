import type { TrelloImport, TrelloImportTree } from '@orbit/api/generated/types.gen'
import { router, useLocalSearchParams } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import type { TFunction } from 'i18next'
import { type ReactNode, useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { ChoiceRow, ChooserFooter, ChooserToolbar, ConnectError, ConnectSection, ExternalLink, ImportBody, ImportedProjects, ImportScreen, Paragraph, RecentImports, Strong, WarningLine, WarningStrip } from '../../../../../components/import/Parts'
import { Badge } from '../../../../../components/settings/Shell'
import { createTrello, importErrorMessage, importNotes, isImportInProgress, trelloCredentialField, trelloTokenUrl } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useTranslation } from '../../../../../i18n'
import { useOrbit } from '../../../../../orbit-context'
import { useProjects } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const POWER_UP_ADMIN_URL = 'https://trello.com/apps/admin'
const HOME = '/settings/import/trello'

function pluralKey(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function countLabel(t: TFunction, count: number, one: string, few: string, many: string) {
  return t(pluralKey(count, one, few, many), { count })
}

function makeSource(t: TFunction): FlowSource<'trello'> {
  return {
    kind: 'trello',
    title: t('settings.mobileData.import.trello.title'),
    chooseTitle: t('settings.mobileData.import.trello.chooseTitle'),
    home: HOME,
    detail: (item) => item.trello_user_name,
    scanning: () => ({ headline: t('settings.mobileData.import.trello.scanningHeadline'), text: t('settings.mobileData.import.trello.scanningText') }),
    cancel: {
      before: t('settings.mobileData.import.trello.cancelBefore'),
      started: t('settings.mobileData.import.trello.cancelStarted'),
    },
    importing: {
      headline: (item) => (item.status === 'queued' ? t('settings.mobileData.import.waitingToStart') : item.progress.total === 0 ? t('settings.mobileData.import.trello.readingBoards') : t('settings.mobileData.import.trello.importingCards')),
      unit: t('settings.mobileData.import.unitCards'),
      note: t('settings.mobileData.import.trello.note'),
    },
    treeMissing: t('settings.mobileData.import.trello.treeMissing'),
  }
}

/** The web's Trello import (`/tasks-import/trello/:importId?`): paste a Power-Up key and a token, choose boards. */
export default function TrelloImportScreen() {
  const { t } = useTranslation()
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={makeSource(t)} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

/** One numbered step of the web's ordered list. */
function Step({ number, children }: { number: number; children: ReactNode }) {
  return (
    <View className="flex-row">
      <Text className="w-5 text-[14px] leading-[20px] text-muted-foreground">{number}.</Text>
      <Text className="flex-1 text-[14px] leading-[20px] text-muted-foreground">{children}</Text>
    </View>
  )
}

function ConnectStep() {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('trello', (created) => router.replace(`${HOME}/${created.id}`))
  const [key, setKey] = useState('')
  const [token, setToken] = useState('')
  const field = trelloCredentialField(connect.error)
  const trimmedKey = key.trim()
  const ready = trimmedKey !== '' && token.trim() !== ''
  const submit = () => {
    if (!ready) return
    const credentials = { key: trimmedKey, token: token.trim() }
    void connect.submit(async () => {
      const created = await createTrello(client, workspaceId, credentials)
      setKey('')
      setToken('')
      return created
    })
  }
  const fieldError = (name: 'key' | 'token') => (field === name ? importErrorMessage('trello', connect.error) : undefined)
  const plain = { secureTextEntry: true, autoComplete: 'off', autoCapitalize: 'none', autoCorrect: false } as const
  return (
    <ImportScreen title={t('settings.mobileData.import.trello.title')}>
      <ImportBody>
        <ConnectSection title={t('settings.mobileData.import.trello.connectTitle')} help={t('settings.mobileData.import.trello.connectHelp')}>
          <View className="gap-4">
            <View className="gap-1.5">
              <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('settings.mobileData.import.trello.apiKey')}</Text>
              <View className="gap-0.5">
                <Step number={1}>
                  {t('settings.mobileData.import.trello.step1BeforeLink')}<ExternalLink url={POWER_UP_ADMIN_URL}>{t('settings.mobileData.import.trello.powerUpAdminPage')}</ExternalLink>{t('settings.mobileData.import.trello.step1BeforeNew')}<Strong>{t('settings.mobileData.import.trello.new')}</Strong>{t('settings.mobileData.import.trello.step1After')}
                </Step>
                <Step number={2}>
                  {t('settings.mobileData.import.trello.step2BeforeCapabilities')}<Strong>{t('settings.mobileData.import.trello.noPowerUpCapabilities')}</Strong>{t('settings.mobileData.import.trello.step2BeforeCreate')}<Strong>{t('settings.mobileData.import.trello.create')}</Strong>{t('settings.mobileData.import.trello.step2After')}
                </Step>
                <Step number={3}>
                  {t('settings.mobileData.import.trello.step3BeforeAuthorization')}<Strong>{t('settings.mobileData.import.trello.authorization')}</Strong>{t('settings.mobileData.import.trello.step3BeforeTrelloAuth')}<Strong>{t('settings.mobileData.import.trello.trelloAuth')}</Strong>{t('settings.mobileData.import.trello.step3After')}
                </Step>
              </View>
              <Input
                accessibilityLabel={t('settings.mobileData.import.trello.apiKey')}
                {...plain}
                value={key}
                error={fieldError('key')}
                onChangeText={(value) => {
                  setKey(value)
                  if (field === 'key') connect.setError(null)
                }}
              />
            </View>
            <View className="gap-1.5">
              <Text className="font-noto-medium text-[14px] leading-[19.25px]">{t('settings.mobileData.import.trello.token')}</Text>
              <Paragraph>
                {trimmedKey ? (
                  <Text accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(trelloTokenUrl(trimmedKey)).catch(() => undefined)} className="text-[14px] leading-[20px] text-primary underline">
                    {t('settings.mobileData.import.trello.generateToken')}
                  </Text>
                ) : (
                  t('settings.mobileData.import.trello.generateTokenNoKey')
                )}{' '}
                {t('settings.mobileData.import.trello.generateTokenAfter')}
              </Paragraph>
              <Input
                accessibilityLabel={t('settings.mobileData.import.trello.token')}
                {...plain}
                value={token}
                error={fieldError('token')}
                onSubmitEditing={submit}
                onChangeText={(value) => {
                  setToken(value)
                  if (field === 'token') connect.setError(null)
                }}
              />
            </View>
            {connect.error && !field ? <ConnectError message={importErrorMessage('trello', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} /> : null}
            <View className="flex-row">
              <Button label={t('settings.mobileData.import.trello.findBoards')} loading={connect.pending} disabled={!ready} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.trello_user_name || 'Trello'} unit={t('settings.mobileData.import.unitCards')} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

/** Pick boards, grouped by Trello Workspace. Open boards start selected, archived ones do not. */
function Chooser({ item, tree }: { item: TrelloImport; tree: TrelloImportTree }) {
  const { t } = useTranslation()
  const boards = useMemo(() => tree.workspaces.flatMap((group) => group.boards), [tree.workspaces])
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(boards.filter((board) => !board.archived).map((board) => board.id)))
  const [query, setQuery] = useState('')
  const start = useStartImport('trello')
  const needle = query.trim().toLowerCase()
  const groups = useMemo(
    () => tree.workspaces.map((group) => ({ ...group, boards: needle ? group.boards.filter((board) => board.name.toLowerCase().includes(needle)) : group.boards })).filter((group) => group.boards.length > 0),
    [tree.workspaces, needle],
  )
  const visible = groups.flatMap((group) => group.boards.map((board) => board.id))
  const count = selected.size
  const toggle = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  const chosen = visible.filter((id) => selected.has(id)).length
  const checked = chosen > 0 && chosen === visible.length
  return (
    <View className="flex-1">
      {tree.truncated ? (
        <WarningStrip>
          <WarningLine>{t('settings.mobileData.import.trello.truncated')}</WarningLine>
        </WarningStrip>
      ) : null}
      <ChooserToolbar query={query} onQuery={setQuery} placeholder={t('settings.mobileData.import.trello.filterBoards')} allLabel={t('settings.mobileData.import.trello.selectAll')} checked={checked} indeterminate={chosen > 0 && !checked} disabled={visible.length === 0} onToggleAll={() => toggle(visible, !checked)} />
      <ScrollView className="flex-1" contentContainerClassName="p-2" keyboardShouldPersistTaps="handled">
        {groups.length === 0 ? (
          <Text className="p-4 text-[14px] leading-[20px] text-muted-foreground">{needle ? t('settings.mobileData.import.trello.noMatch') : t('settings.mobileData.import.trello.noBoards')}</Text>
        ) : (
          groups.map((group) => {
            const heading = group.id === null ? t('settings.mobileData.import.trello.otherBoards') : group.name
            return (
              <View key={group.id ?? 'other'} accessibilityLabel={heading} className="gap-1">
                <Text accessibilityRole="header" className="px-2 pt-2 pb-1 font-noto-semibold text-[12px] leading-[16px]">
                  {heading}
                </Text>
                {group.boards.map((board) => (
                  <ChoiceRow key={board.id} label={board.name} checked={selected.has(board.id)} onToggle={() => toggle([board.id], !selected.has(board.id))}>
                    <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                      {board.name}
                    </Text>
                    {board.archived ? <Badge label={t('settings.mobileData.import.archived')} tone="outline" /> : null}
                    {board.card_count === null ? null : <Text className="text-[12px] text-muted-foreground tabular-nums">{countLabel(t, board.card_count, 'settings.mobileData.import.cardOne', 'settings.mobileData.import.cardFew', 'settings.mobileData.import.cardMany')}</Text>}
                  </ChoiceRow>
                ))}
              </View>
            )
          })
        )}
      </ScrollView>
      <ChooserFooter
        error={start.isError ? importErrorMessage('trello', start.error) : null}
        label={t(pluralKey(count, 'settings.mobileData.import.trello.importOne', 'settings.mobileData.import.trello.importFew', 'settings.mobileData.import.trello.importMany'), { count })}
        disabled={count === 0 || start.isPending}
        onImport={() => start.mutate({ importId: item.id, body: { board_ids: [...selected] } })}
      >
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {t('settings.mobileData.import.trello.footerNote')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: TrelloImport }) {
  const { t } = useTranslation()
  const projects = useProjects()
  const report = item.report
  return (
    <ResultStep
      source={makeSource(t)}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={report ? [[t('settings.mobileData.import.stats.cardsImported'), item.progress.done], [t('settings.mobileData.import.stats.comments'), report.comments_imported], [t('settings.mobileData.import.stats.files'), report.files_imported], [t('settings.mobileData.import.stats.failed'), item.progress.failed]] : null}
      columns={2}
      notes={importNotes('trello', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('settings.mobileData.import.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: `${failure.kind}-${failure.trello_id}`, title: `${failure.title.trim() ? failure.title : t('settings.mobileData.import.untitled')}${failure.kind === 'card' ? '' : ` (${failure.kind})`}`, error: failure.error }))}
      failuresTitle={t('settings.mobileData.import.notImported')}
    >
      <ImportedProjects ids={item.project_ids} projects={projects.data} />
    </ResultStep>
  )
}
