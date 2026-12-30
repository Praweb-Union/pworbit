import type { ObsidianImport, ObsidianImportNode, ObsidianImportTree } from '@orbit/api/generated/types.gen'
import * as DocumentPicker from 'expo-document-picker'
import { router, useLocalSearchParams } from 'expo-router'
import type { TFunction } from 'i18next'
import { useMemo, useRef, useState } from 'react'
import { View } from 'react-native'

import { type FlowSource, ImportFlow, NoteLine, ResultStep } from '../../../../../components/import/Flow'
import { ChooserFooter, ConnectError, ConnectSection, DestinationFields, ImportBody, ImportedPages, ImportScreen, ImportTreePicker, NodeIcon, Paragraph, RecentImports, Strong } from '../../../../../components/import/Parts'
import { buildSelectionTree, destinationLabel, importErrorMessage, importNotes, importSelection, isImportInProgress, selectAll, selectedCount, skippedSummary, uploadObsidian } from '../../../../../data/import-api'
import { useImportDestination, useImports, useReconcileImport, useStartImport } from '../../../../../hooks/imports'
import { useTranslation } from '../../../../../i18n'
import { useOrbit } from '../../../../../orbit-context'
import { usePages, useTeamspaces } from '../../../../../queries'
import { useTheme } from '../../../../../theme'
import { Button, Icon, Spinner, Text } from '../../../../../ui'
import { uploadPart } from '../../../../../upload-part'

const HOME = '/settings/import/obsidian'

function pluralKey(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

function countLabel(t: TFunction, count: number, one: string, few: string, many: string) {
  return t(pluralKey(count, one, few, many), { count })
}

function makeSource(t: TFunction): FlowSource<'obsidian'> {
  return {
    kind: 'obsidian',
    title: t('settings.mobileData.import.obsidian.title'),
    chooseTitle: t('settings.mobileData.import.obsidian.chooseTitle'),
    home: HOME,
    detail: (item) => item.file_name,
    scanning: (item) => ({ headline: t('settings.mobileData.import.obsidian.scanningHeadline', { file: item.file_name }), text: t('settings.mobileData.import.obsidian.scanningText') }),
    cancel: {
      before: t('settings.mobileData.import.obsidian.cancelBefore'),
      started: t('settings.mobileData.import.obsidian.cancelStarted'),
    },
    importing: {
      headline: (item) => (item.status === 'queued' ? t('settings.mobileData.import.waitingToStart') : t('settings.mobileData.import.obsidian.importingNotes')),
      unit: t('settings.mobileData.import.unitPages'),
      note: t('settings.mobileData.import.leavePageNote'),
    },
    treeMissing: t('settings.mobileData.import.obsidian.treeMissing'),
  }
}

/** The web's Obsidian import (`/docs/import/obsidian/:importId?`): upload the vault .zip, choose notes, follow it. */
export default function ObsidianImportScreen() {
  const { t } = useTranslation()
  const { importId } = useLocalSearchParams<{ importId?: string }>()
  return <ImportFlow source={makeSource(t)} importId={importId} connect={<UploadStep />} chooser={(item, tree) => <Chooser item={item} tree={tree} />} result={(item) => <Result item={item} />} />
}

function UploadStep() {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { client, workspaceId } = useOrbit()
  const imports = useImports('obsidian')
  const reconcile = useReconcileImport('obsidian')
  const [upload, setUpload] = useState<{ name: string; controller: AbortController } | null>(null)
  const [error, setError] = useState<{ message: string; inProgress: boolean } | null>(null)
  const busy = useRef(false)
  const running = imports.data?.find((item) => item.status === 'scanning' || item.status === 'queued' || item.status === 'importing')

  const choose = async () => {
    if (busy.current) return
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/zip', 'application/x-zip-compressed'], copyToCacheDirectory: true })
    const asset = picked.canceled ? undefined : picked.assets[0]
    if (!asset) return
    if (!asset.name.toLowerCase().endsWith('.zip')) {
      setError({ message: t('settings.mobileData.import.obsidian.zipError'), inProgress: false })
      return
    }
    busy.current = true
    const controller = new AbortController()
    setError(null)
    setUpload({ name: asset.name, controller })
    try {
      const file = await uploadPart(asset.uri, asset.name)
      const created = await uploadObsidian(client, workspaceId, file, asset.name, controller.signal)
      reconcile(created)
      router.replace(`${HOME}/${created.id}`)
    } catch (caught) {
      if (controller.signal.aborted) return
      setError({ message: importErrorMessage('obsidian', caught), inProgress: isImportInProgress(caught) })
      if (isImportInProgress(caught)) void imports.refetch()
    } finally {
      busy.current = false
      setUpload(null)
    }
  }

  return (
    <ImportScreen title={t('settings.mobileData.import.obsidian.title')}>
      <ImportBody>
        <ConnectSection
          title={t('settings.mobileData.import.obsidian.uploadTitle')}
          gap="gap-2"
          help={t('settings.mobileData.import.obsidian.uploadHelp')}
          intro={
            <Paragraph>
              {t('settings.mobileData.import.obsidian.introBeforeReveal')}<Strong>{t('settings.mobileData.import.obsidian.revealVault')}</Strong>{t('settings.mobileData.import.obsidian.introBeforeCompress')}<Strong>{t('settings.mobileData.import.obsidian.compress')}</Strong>{t('settings.mobileData.import.obsidian.introOr')}<Strong>{t('settings.mobileData.import.obsidian.compressToZip')}</Strong>{t('settings.mobileData.import.obsidian.introAfter')}
            </Paragraph>
          }
        >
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
            <View className="items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8">
              <Icon name="documentUpload" size={24} color={colors.mutedForeground} />
              <Text className="text-center text-[14px] leading-[20px] text-muted-foreground">{t('settings.mobileData.import.obsidian.chooseZip')}</Text>
              <Button label={t('settings.mobileData.import.chooseFile')} variant="outline" onPress={() => void choose()} />
            </View>
          )}
          {error ? <ConnectError message={error.message} running={error.inProgress && running ? `${HOME}/${running.id}` : null} /> : null}
        </ConnectSection>
        <RecentImports imports={imports.data} name={(item) => item.file_name} unit={t('settings.mobileData.import.unitPages')} href={(item) => `${HOME}/${item.id}`} />
      </ImportBody>
    </ImportScreen>
  )
}

function Chooser({ item, tree }: { item: ObsidianImport; tree: ObsidianImportTree }) {
  const { t } = useTranslation()
  const pages = usePages()
  const teamspaces = useTeamspaces()
  const index = useMemo(() => buildSelectionTree(tree.nodes, (node) => [node.path, node.parent_path]), [tree.nodes])
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => selectAll(index))
  const destination = useImportDestination(teamspaces.data, pages.data)
  const start = useStartImport('obsidian')
  const count = selectedCount(index, selected)
  const skipped = skippedSummary(tree.skipped)
  const submit = () => {
    const selection = importSelection(index, selected)
    if (!selection) return
    start.mutate({ importId: item.id, body: { selection: 'all' in selection ? selection : { paths: selection.roots }, destination: destination.body } })
  }
  return (
    <View className="flex-1">
      <View accessibilityLabel={t('settings.mobileData.import.obsidian.contentsLabel')} className="gap-1 border-b border-border px-4 py-2">
        <Text className="text-[12px] leading-[16px] text-muted-foreground">
          {countLabel(t, tree.attachments, 'settings.mobileData.import.obsidian.attachmentOne', 'settings.mobileData.import.obsidian.attachmentFew', 'settings.mobileData.import.obsidian.attachmentMany')} · {countLabel(t, tree.unresolved_links, 'settings.mobileData.import.obsidian.linkOne', 'settings.mobileData.import.obsidian.linkFew', 'settings.mobileData.import.obsidian.linkMany')} · {countLabel(t, skipped.total, 'settings.mobileData.import.obsidian.fileOne', 'settings.mobileData.import.obsidian.fileFew', 'settings.mobileData.import.obsidian.fileMany')}
        </Text>
        {skipped.parts.length > 0 ? <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('settings.mobileData.import.obsidian.skippedPrefix', { parts: skipped.parts.join(', ') })}</Text> : null}
      </View>
      <ImportTreePicker
        tree={index}
        selected={selected}
        onSelectedChange={setSelected}
        label={t('settings.mobileData.import.obsidian.notesLabel')}
        empty={t('settings.mobileData.import.obsidian.empty')}
        icon={(node: ObsidianImportNode) => <NodeIcon name={node.kind === 'folder' ? 'folder' : 'docs'} />}
      />
      <ChooserFooter error={start.isError ? importErrorMessage('obsidian', start.error) : null} label={t(pluralKey(count, 'settings.mobileData.import.importPagesOne', 'settings.mobileData.import.importPagesFew', 'settings.mobileData.import.importPagesMany'), { count })} disabled={count === 0 || start.isPending} onImport={submit}>
        <DestinationFields destination={destination} />
      </ChooserFooter>
    </View>
  )
}

function Result({ item }: { item: ObsidianImport }) {
  const { t } = useTranslation()
  const pages = usePages()
  const teamspaces = useTeamspaces()
  const report = item.report
  const failed = item.status === 'failed'
  const destination = destinationLabel(item.destination, teamspaces.data, pages.data)
  const skipped = report ? skippedSummary(report.skipped_files) : null
  const notes = [
    ...importNotes('obsidian', item).map((note) => <NoteLine key={note}>{note}</NoteLine>),
    ...(skipped && skipped.total > 0
      ? [
          <NoteLine key="skipped">
            {t('settings.mobileData.import.obsidian.skippedFiles')} <Text className="text-[14px] leading-[20px] text-muted-foreground">{skipped.parts.join(', ')}</Text>
          </NoteLine>,
        ]
      : []),
  ]
  return (
    <ResultStep
      source={makeSource(t)}
      item={item}
      summary={
        <>
          {item.error ? (
            failed ? (
              // a refused archive ends here with its reason
              <Text accessibilityRole="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[14px] leading-[20px]">
                {item.error}
              </Text>
            ) : (
              <Text className="text-[14px] leading-[20px] text-muted-foreground">{item.error}</Text>
            )
          ) : null}
          {destination && item.progress.total > 0 ? <Text className="text-[14px] leading-[20px] text-muted-foreground">{t('settings.mobileData.import.destination', { destination })}</Text> : null}
        </>
      }
      stats={item.progress.total > 0 ? [[t('settings.mobileData.import.stats.pagesImported'), item.progress.done], [t('settings.mobileData.import.stats.filesImported'), report?.files_imported ?? 0], [t('settings.mobileData.import.stats.pagesFailed'), item.progress.failed]] : null}
      columns={1}
      notes={notes}
      notesTitle={t('settings.mobileData.import.conversionNotes')}
      failures={(report?.failures ?? []).map((failure) => ({ key: failure.path, title: failure.title.trim() ? failure.title : failure.path, error: failure.error }))}
      failuresTitle={t('settings.mobileData.import.failedPages')}
      again={failed ? { label: t('settings.mobileData.import.obsidian.uploadAnother'), primary: true } : undefined}
    >
      <ImportedPages rootIds={item.root_page_ids} pages={pages.data} />
    </ResultStep>
  )
}
