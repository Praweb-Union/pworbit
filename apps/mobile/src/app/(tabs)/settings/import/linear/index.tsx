import type { LinearImport, LinearImportTree } from '@orbit/api/generated/types.gen'
import { router, useLocalSearchParams } from 'expo-router'
import type { TFunction } from 'i18next'
import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { ChoiceRow, ChooserFooter, ChooserToolbar, ConnectError, ConnectSection, ExternalLink, ImportBody, ImportedProjects, ImportScreen, Paragraph, RecentImports, WarningLine, WarningStrip } from '../../../../../components/import/Parts'
import { Badge } from '../../../../../components/settings/Shell'
import { createLinear, importErrorMessage, importNotes, isImportInProgress, linearImportProgress, linearRateLimitNotice } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useTranslation } from '../../../../../i18n'
import { useOrbit } from '../../../../../orbit-context'
import { useProjects } from '../../../../../queries'
import { Button, Input, Text } from '../../../../../ui'

const KEY_URL = 'https://linear.app/settings/account/security'
const HOME = '/settings/import/linear'

function pluralKey(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function countLabel(t: TFunction, count: number, one: string, few: string, many: string) {
  return t(pluralKey(count, one, few, many), { count })
}

function makeSource(t: TFunction): FlowSource<'linear'> {
  return {
    kind: 'linear',
    title: t('settings.mobileData.import.linear.title'),
    chooseTitle: t('settings.mobileData.import.linear.chooseTitle'),
    home: HOME,
    detail: (item) => item.linear_user_name,
    scanning: () => ({ headline: t('settings.mobileData.import.linear.scanningHeadline'), text: t('settings.mobileData.import.linear.scanningText') }),
    cancel: {
      before: t('settings.mobileData.import.linear.cancelBefore'),
      started: t('settings.mobileData.import.linear.cancelStarted'),
    },
    importing: {
      headline: (item) => linearImportProgress(item).label,
      unit: t('settings.mobileData.import.unitIssues'),
      progress: linearImportProgress,
      notice: { until: (item) => item.waiting_until, text: linearRateLimitNotice },
      note: t('settings.mobileData.import.linear.note'),
    },
    treeMissing: t('settings.mobileData.import.linear.treeMissing'),
  }
}

/** The web's Linear import (`/tasks-import/linear/:importId?`): paste an API key, choose teams, follow the import. */
export default function LinearImportScreen() {
  const { t } = useTranslation()
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={makeSource(t)} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function ConnectStep() {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('linear', (created) => router.replace(`${HOME}/${created.id}`))
  const [key, setKey] = useState('')
  const value = key.trim()
  const submit = () => {
    if (!value) return
    void connect.submit(async () => {
      const created = await createLinear(client, workspaceId, value)
      setKey('')
      return created
    })
  }
  return (
    <ImportScreen title={t('settings.mobileData.import.linear.title')}>
      <ImportBody>
        <ConnectSection title={t('settings.mobileData.import.linear.connectTitle')}
          intro={
            <Paragraph>
              {t('settings.mobileData.import.linear.introBefore')}<ExternalLink url={KEY_URL} />{t('settings.mobileData.import.linear.introAfter')}
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('settings.mobileData.import.linear.keyLabel')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="lin_api_…" value={key} onChangeText={setKey} onSubmitEditing={submit} />
            {connect.error ? <ConnectError message={importErrorMessage('linear', connect.error)} running={isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null} /> : null}
            <View className="flex-row">
              <Button label={t('settings.mobileData.import.linear.findTeams')} loading={connect.pending} disabled={!value} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <RecentImports imports={connect.imports} name={(item) => item.linear_user_name || 'Linear'} unit={t('settings.mobileData.import.unitIssues')} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

/** Pick teams. Active teams start selected, archived ones do not. */
function Chooser({ item, tree }: { item: LinearImport; tree: LinearImportTree }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(tree.teams.filter((team) => !team.archived).map((team) => team.id)))
  const [query, setQuery] = useState('')
  const start = useStartImport('linear')
  const needle = query.trim().toLowerCase()
  const teams = useMemo(() => (needle ? tree.teams.filter((team) => `${team.name} ${team.key}`.toLowerCase().includes(needle)) : tree.teams), [tree.teams, needle])
  const visible = teams.map((team) => team.id)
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
          <WarningLine>{t('settings.mobileData.import.linear.truncated')}</WarningLine>
        </WarningStrip>
      ) : null}
      <ChooserToolbar query={query} onQuery={setQuery} placeholder={t('settings.mobileData.import.linear.filterTeams')} allLabel={t('settings.mobileData.import.linear.selectAll')} checked={checked} indeterminate={chosen > 0 && !checked} disabled={visible.length === 0} onToggleAll={() => toggle(visible, !checked)} />
      <ScrollView className="flex-1" contentContainerClassName="p-2" keyboardShouldPersistTaps="handled">
        {teams.length === 0 ? (
          <Text className="p-4 text-[14px] leading-[20px] text-muted-foreground">{needle ? t('settings.mobileData.import.linear.noMatch') : t('settings.mobileData.import.linear.noTeams')}</Text>
        ) : (
          <View accessibilityLabel={tree.organization} className="gap-1">
            <Text accessibilityRole="header" className="px-2 pt-2 pb-1 font-noto-semibold text-[12px] leading-[16px]">
              {tree.organization}
            </Text>
            {teams.map((team) => (
              <ChoiceRow key={team.id} label={team.name} checked={selected.has(team.id)} onToggle={() => toggle([team.id], !selected.has(team.id))}>
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                  {team.name}
                  {team.key ? <Text className="text-[13px] text-muted-foreground"> · {team.key}</Text> : null}
                </Text>
                {team.archived ? <Badge label={t('settings.mobileData.import.archived')} tone="outline" /> : null}
                <Text className="text-[12px] text-muted-foreground tabular-nums">{countLabel(t, team.issue_count, 'settings.mobileData.import.issueOne', 'settings.mobileData.import.issueFew', 'settings.mobileData.import.issueMany')}</Text>
              </ChoiceRow>
            ))}
          </View>
        )}
      </ScrollView>
      <ChooserFooter
        error={start.isError ? importErrorMessage('linear', start.error) : null}
        label={t(pluralKey(count, 'settings.mobileData.import.linear.importOne', 'settings.mobileData.import.linear.importFew', 'settings.mobileData.import.linear.importMany'), { count })}
        disabled={count === 0 || start.isPending}
        onImport={() => start.mutate({ importId: item.id, body: { team_ids: [...selected] } })}
      >
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {t('settings.mobileData.import.linear.footerNote')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: LinearImport }) {
  const { t } = useTranslation()
  const projects = useProjects()
  const report = item.report
  return (
    <ResultStep
      source={makeSource(t)}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={report ? [[t('settings.mobileData.import.stats.issuesImported'), item.progress.done], [t('settings.mobileData.import.stats.comments'), report.comments_imported], [t('settings.mobileData.import.stats.files'), report.files_imported], [t('settings.mobileData.import.stats.failed'), item.progress.failed]] : null}
      columns={2}
      notes={importNotes('linear', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('settings.mobileData.import.notes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: `${failure.kind}-${failure.linear_id}`, title: `${failure.title.trim() ? failure.title : t('settings.mobileData.import.untitled')}${failure.kind === 'issue' ? '' : ` (${failure.kind})`}`, error: failure.error }))}
      failuresTitle={t('settings.mobileData.import.notImported')}
    >
      <ImportedProjects ids={item.project_ids} projects={projects.data} />
    </ResultStep>
  )
}
