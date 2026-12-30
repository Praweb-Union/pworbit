import type { OrbitImport, OrbitImportTree } from '@orbit/api/generated/types.gen'
import { CHANNEL_GROUPS, fullSelection, migrationWarnings, orbitImportName, orbitImportPhaseText } from '@orbit/api/orbitImports'
import * as Clipboard from 'expo-clipboard'
import * as DocumentPicker from 'expo-document-picker'
import { router, useLocalSearchParams } from 'expo-router'
import type { TFunction } from 'i18next'
import { useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { Checkbox, ChoiceRow, ChooserFooter, ConnectError, ConnectSection, ImportBody, ImportScreen, Paragraph, RecentImports, Strong } from '../../../../../components/import/Parts'
import { createOrbit, importErrorMessage, importNotes, isImportInProgress, uploadOrbit } from '../../../../../data/import-api'
import { useConnectImport, useStartImport } from '../../../../../hooks/imports'
import { useTranslation } from '../../../../../i18n'
import { useOrbit } from '../../../../../orbit-context'
import { useTheme } from '../../../../../theme'
import { Button, Icon, Input, Spinner, Text, LabelTip } from '../../../../../ui'
import { uploadPart } from '../../../../../upload-part'

const HOME = '/settings/import/orbit'

function pluralKey(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function countLabel(t: TFunction, count: number, one: string, few: string, many: string) {
  return t(pluralKey(count, one, few, many), { count })
}

function makeSource(t: TFunction): FlowSource<'orbit'> {
  return {
    kind: 'orbit',
    title: t('settings.mobileData.import.orbit.title'),
    chooseTitle: t('settings.mobileData.import.orbit.chooseTitle'),
    home: HOME,
    detail: orbitImportName,
    scanning: orbitImportPhaseText,
    cancel: {
      before: t('settings.mobileData.import.orbit.cancelBefore'),
      started: t('settings.mobileData.import.orbit.cancelStarted'),
    },
    importing: {
      headline: (item) => (item.status === 'queued' ? t('settings.mobileData.import.waitingToStart') : t('settings.mobileData.import.orbit.importing')),
      unit: t('settings.mobileData.import.unitItems'),
      note: t('settings.mobileData.import.orbit.note'),
    },
    treeMissing: t('settings.mobileData.import.orbit.treeMissing'),
  }
}

/** The web's Orbit import (`/settings/import/orbit/:importId?`): connect or upload, choose, follow the import. */
export default function OrbitImportScreen() {
  const { t } = useTranslation()
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={makeSource(t)} importId={importId} connect={<ConnectStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function ConnectStep() {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const connect = useConnectImport('orbit', (created) => router.replace(`${HOME}/${created.id}`))
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [upload, setUpload] = useState<{ name: string; controller: AbortController } | null>(null)
  const busy = useRef(false)
  const [origin, setOrigin] = useState<'url' | 'upload'>('url')
  const ready = Boolean(url.trim() && token.trim())
  const running = isImportInProgress(connect.error) && connect.running ? `${HOME}/${connect.running.id}` : null

  const submit = () => {
    if (!ready) return
    setOrigin('url')
    void connect.submit(async () => {
      const created = await createOrbit(client, workspaceId, url.trim(), token.trim())
      setToken('')
      return created
    })
  }

  const choose = async () => {
    if (busy.current) return
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed'], copyToCacheDirectory: true })
    const asset = picked.canceled ? undefined : picked.assets[0]
    if (!asset) return
    busy.current = true
    setOrigin('upload')
    const controller = new AbortController()
    setUpload({ name: asset.name, controller })
    try {
      await connect.submit(async () => uploadOrbit(client, workspaceId, await uploadPart(asset.uri, asset.name), asset.name, controller.signal))
    } finally {
      if (controller.signal.aborted) connect.setError(null)
      busy.current = false
      setUpload(null)
    }
  }

  return (
    <ImportScreen title={t('settings.mobileData.import.orbit.title')}>
      <ImportBody>
        <ConnectSection
          title={t('settings.mobileData.import.orbit.connectTitle')}
          help={t('settings.mobileData.import.orbit.connectHelp')}
          intro={
            <Paragraph>
              {t('settings.mobileData.import.orbit.introBeforeSettings')}<Strong>{t('settings.mobileData.import.orbit.settingsApiTokens')}</Strong>{t('settings.mobileData.import.orbit.introBetweenSettingsExport')}<Strong>{t('settings.mobileData.import.orbit.workspaceExport')}</Strong>{t('settings.mobileData.import.orbit.introBetweenExports')}<Strong>{t('settings.mobileData.import.orbit.personalExport')}</Strong>{t('settings.mobileData.import.orbit.introAfterExports')}
            </Paragraph>
          }
        >
          <View className="gap-3">
            <Input label={t('settings.mobileData.import.orbit.instanceAddress')} keyboardType="url" autoComplete="off" autoCapitalize="none" autoCorrect={false} placeholder="https://orbit.example.com" value={url} onChangeText={setUrl} />
            <Input label={t('settings.mobileData.import.orbit.apiToken')} secureTextEntry autoComplete="off" autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken} onSubmitEditing={submit} />
            {connect.error && origin === 'url' ? <ConnectError message={importErrorMessage('orbit', connect.error)} running={running} /> : null}
            <View className="flex-row">
              <Button label={t('settings.mobileData.import.orbit.connect')} loading={connect.pending && origin === 'url'} disabled={!ready || connect.pending} onPress={submit} />
            </View>
          </View>
        </ConnectSection>
        <ConnectSection title={t('settings.mobileData.import.orbit.uploadTitle')} help={t('settings.mobileData.import.orbit.uploadHelp')}>
          {upload ? (
            <View accessibilityLiveRegion="polite" className="gap-2">
              <View className="flex-row items-center gap-2">
                <Spinner />
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] leading-[20px]">
                  {t('settings.mobileData.import.uploading', { name: upload.name })}
                </Text>
              </View>
              <View className="flex-row">
                <Button label={t('settings.mobileData.import.cancelUpload')} variant="outline" size="sm" onPress={() => upload.controller.abort()} />
              </View>
            </View>
          ) : (
            <View className="flex-row">
              <Button label={t('settings.mobileData.import.chooseFile')} icon="documentUpload" variant="outline" disabled={connect.pending} onPress={() => void choose()} />
            </View>
          )}
          {connect.error && origin === 'upload' ? <ConnectError message={importErrorMessage('orbit', connect.error)} running={running} /> : null}
        </ConnectSection>
        <RecentImports imports={connect.imports} name={orbitImportName} unit={t('settings.mobileData.import.unitItems')} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

type Choice = { id: string; name: string; detail?: string; count: string }

/** One group of rows with a "select all" box in its header. */
function ChoiceGroup({ title, choices, selected, onChange }: { title: string; choices: Choice[]; selected: ReadonlySet<string>; onChange: (next: ReadonlySet<string>) => void }) {
  const { t } = useTranslation()
  if (choices.length === 0) return null
  const chosen = choices.filter((choice) => selected.has(choice.id)).length
  const all = chosen === choices.length
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    onChange(next)
  }
  const toggleAll = () => toggle(choices.map((choice) => choice.id), !all)
  return (
    <View accessibilityLabel={title} className="gap-1">
      <Pressable onPress={toggleAll} className="h-8 flex-row items-center gap-2 px-2">
        <Checkbox label={t('settings.mobileData.import.orbit.selectAll', { title: title.toLowerCase() })} checked={all} indeterminate={chosen > 0 && !all} onPress={toggleAll} />
        <Text accessibilityRole="header" className="font-noto-semibold text-[12px] leading-[16px]">
          {title}
        </Text>
      </Pressable>
      {choices.map((choice) => (
        <ChoiceRow key={choice.id} indent label={choice.name} checked={selected.has(choice.id)} onToggle={() => toggle([choice.id], !selected.has(choice.id))}>
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
            {choice.name}
            {choice.detail ? <Text className="text-[13px] text-muted-foreground"> · {choice.detail}</Text> : null}
          </Text>
          <Text className="text-[12px] text-muted-foreground tabular-nums">{choice.count}</Text>
        </ChoiceRow>
      ))}
    </View>
  )
}

/** Everything starts selected. A personal import has only private pages and channels. */
function Chooser({ item, tree }: { item: OrbitImport; tree: OrbitImportTree }) {
  const { t } = useTranslation()
  const full = item.mode === 'full'
  const [initial] = useState(() => fullSelection(item.mode, tree))
  const [projects, setProjects] = useState<ReadonlySet<string>>(() => new Set(initial.project_ids))
  const [teamspaces, setTeamspaces] = useState<ReadonlySet<string>>(() => new Set(initial.teamspace_ids))
  const [privatePages, setPrivatePages] = useState(initial.include_private_pages)
  const [customPages, setCustomPages] = useState(initial.include_custom_pages)
  const [channels, setChannels] = useState<ReadonlySet<string>>(() => new Set(initial.channel_ids))
  const start = useStartImport('orbit')
  const selection = {
    project_ids: full ? [...projects] : [],
    teamspace_ids: full ? [...teamspaces] : [],
    include_private_pages: privatePages,
    include_custom_pages: full && customPages,
    channel_ids: [...channels],
  }
  const empty = !selection.project_ids.length && !selection.teamspace_ids.length && !privatePages && !selection.include_custom_pages && !selection.channel_ids.length
  const nothing = (full ? tree.projects.length + tree.teamspaces.length + tree.custom_page_count : 0) + tree.private_page_count + tree.channels.length === 0
  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerClassName="gap-3 p-2">
        <View className="gap-2 rounded-lg border border-border p-3">
          <Strong>{t('settings.mobileData.import.orbit.beforeImport')}</Strong>
          {migrationWarnings(tree, full).map(note => <NoteLine key={note}>{note}</NoteLine>)}
          {full && tree.missing_members?.length ? <Button label={t('settings.mobileData.import.orbit.openMembers')} variant="outline" onPress={() => router.push('/settings/members')} /> : null}
        </View>
        {nothing ? <Text className="p-2 text-[14px] leading-[20px] text-muted-foreground">{t('settings.mobileData.import.orbit.nothing')}</Text> : null}
        {full ? (
          <>
            <ChoiceGroup title={t('settings.mobileData.import.orbit.projects')} selected={projects} onChange={setProjects} choices={tree.projects.map((project) => ({ id: project.id, name: project.name, detail: project.key, count: countLabel(t, project.task_count, 'settings.mobileData.import.taskOne', 'settings.mobileData.import.taskFew', 'settings.mobileData.import.taskMany') }))} />
            <ChoiceGroup title={t('settings.mobileData.import.orbit.teamspaces')} selected={teamspaces} onChange={setTeamspaces} choices={tree.teamspaces.map((teamspace) => ({ id: teamspace.id, name: teamspace.name, count: countLabel(t, teamspace.page_count, 'settings.mobileData.import.pageOne', 'settings.mobileData.import.pageFew', 'settings.mobileData.import.pageMany') }))} />
          </>
        ) : null}
        {tree.private_page_count > 0 ? (
          <ChoiceRow label={t('settings.mobileData.import.orbit.myPrivatePagesLabel')} checked={privatePages} onToggle={() => setPrivatePages(!privatePages)}>
            <Text className="min-w-0 flex-1 font-noto-semibold text-[12px] leading-[16px]">{t('settings.mobileData.import.orbit.myPrivatePages')}</Text>
            <Text className="text-[12px] text-muted-foreground tabular-nums">{countLabel(t, tree.private_page_count, 'settings.mobileData.import.pageOne', 'settings.mobileData.import.pageFew', 'settings.mobileData.import.pageMany')}</Text>
          </ChoiceRow>
        ) : null}
        {full && tree.custom_page_count > 0 ? (
          <ChoiceRow label={t('settings.mobileData.import.orbit.customPagesLabel')} checked={customPages} onToggle={() => setCustomPages(!customPages)}>
            <Text className="min-w-0 flex-1 font-noto-semibold text-[12px] leading-[16px]">{t('settings.mobileData.import.orbit.customPages')}</Text>
            <Text className="text-[12px] text-muted-foreground tabular-nums">{countLabel(t, tree.custom_page_count, 'settings.mobileData.import.pageOne', 'settings.mobileData.import.pageFew', 'settings.mobileData.import.pageMany')}</Text>
          </ChoiceRow>
        ) : null}
        {CHANNEL_GROUPS.map((group) => (
          <ChoiceGroup
            key={group.kind}
            title={group.label}
            selected={channels}
            onChange={setChannels}
            choices={tree.channels
              .filter((channel) => channel.kind === group.kind)
              .map((channel) => ({ id: channel.id, name: group.kind === 'dm' ? channel.name : `#${channel.name}`, count: countLabel(t, channel.message_count, 'settings.mobileData.import.messageOne', 'settings.mobileData.import.messageFew', 'settings.mobileData.import.messageMany') }))}
          />
        ))}
      </ScrollView>
      <ChooserFooter error={start.isError ? importErrorMessage('orbit', start.error) : null} label={t('settings.mobileData.import.orbit.importButton')} disabled={empty || start.isPending} onImport={() => start.mutate({ importId: item.id, body: { selection } })}>
        <Text className="min-w-0 flex-1 text-[12px] leading-[16px] text-muted-foreground">
          {full
            ? t('settings.mobileData.import.orbit.footerFull')
            : t('settings.mobileData.import.orbit.footerPersonal')}
        </Text>
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: OrbitImport }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { session } = useOrbit()
  const [copied, setCopied] = useState(false)
  const report = item.report
  const created = report?.created
  return (
    <ResultStep
      source={makeSource(t)}
      item={item}
      summary={item.error ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text> : null}
      stats={created ? [[t('settings.mobileData.import.stats.projects'), created.projects ?? 0], [t('settings.mobileData.import.stats.tasks'), created.tasks ?? 0], [t('settings.mobileData.import.stats.pages'), created.pages ?? 0], [t('settings.mobileData.import.stats.channels'), created.channels ?? 0], [t('settings.mobileData.import.stats.messages'), created.messages ?? 0], [t('settings.mobileData.import.stats.files'), created.files ?? 0], ...(created.custom_pages ? [[t('settings.mobileData.import.stats.customPages'), created.custom_pages] as const] : [])] : null}
      columns={2}
      notes={importNotes('orbit', item).map((note) => <NoteLine key={note}>{note}</NoteLine>)}
      notesTitle={t('settings.mobileData.import.notes')}
      failures={(report?.failures ?? []).map((failure, index) => ({ key: `${failure.kind}-${index}`, title: `${failure.title.trim() ? failure.title : t('settings.mobileData.import.untitled')} (${failure.kind})`, error: failure.error }))}
      failuresTitle={t('settings.mobileData.import.notImported')}
    >
      {report && report.unmatched_users.length > 0 ? (
        <View accessibilityLabel={t('settings.mobileData.import.orbit.unmatchedUsers')} className="gap-2">
          <LabelTip label={t('settings.mobileData.import.orbit.unmatchedUsers')} text={t('settings.mobileData.import.orbit.unmatchedUsersTip')} className="font-noto-medium text-[12px] leading-[16px] text-muted-foreground" />
          <View className="border-t border-border">
            {report.unmatched_users.map((user) => (
              <View key={user.email ?? user.name} className="flex-row items-center gap-3 border-b border-border px-1 py-2">
                <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px]">
                  {user.name}
                </Text>
                <Text numberOfLines={1} className="min-w-0 shrink text-[13px] text-muted-foreground">
                  {user.email}
                </Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {report?.members_must_import_private && item.status === 'completed' ? (
        <View accessibilityLabel={t('settings.mobileData.import.orbit.privateData')} className="gap-2 rounded-lg border border-border p-3">
          <Text className="text-[14px] leading-[20px]">{t('settings.mobileData.import.orbit.privateDataNote')}</Text>
          <View className="flex-row items-center gap-2">
            <Button label={copied ? t('settings.mobileData.action.copied') : t('settings.mobileData.import.orbit.copyLinkForMembers')} icon="copy" variant="outline" size="sm" onPress={() => void Clipboard.setStringAsync(`${session.server}${HOME}`).then(setCopied, () => setCopied(false))} />
            {copied ? <Icon name="check" size={16} color={colors.primary} /> : null}
          </View>
        </View>
      ) : null}
    </ResultStep>
  )
}
