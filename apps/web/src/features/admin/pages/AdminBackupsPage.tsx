import { useState } from 'react'
import { Download, FolderOpen, Trash } from 'reicon-react'
import { ApiProblem } from '@orbit/api/problem'
import type { BackupSummary } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useBackups, useCreateBackup, useDeleteBackup } from '@/features/admin/api'
import { BackupBrowseDialog } from '@/features/admin/components/BackupBrowseDialog'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { formatSize } from '@/lib/attachmentLib'
import { useTranslation } from '@/lib/i18n'

/** Snapshots of the whole instance: every workspace, account and attachment. */
export function AdminBackupsPage() {
  const { t } = useTranslation()
  const backups = useBackups()
  const backup = useCreateBackup()
  const remove = useDeleteBackup()
  const [browsing, setBrowsing] = useState<BackupSummary | null>(null)
  return (
    <SettingsCard
      title={t('admin.web.backups.title')}
      description={t('admin.web.backups.description')}
      actions={
        <Button disabled={backup.isPending} onClick={() => backup.mutate()}>
          {backup.isPending ? t('admin.web.backups.creating') : t('admin.web.backups.createNow')}
        </Button>
      }
      flush
    >
      <div className="flex flex-col divide-y text-[0.8125rem]">
        {backup.isError ? <SettingsRow role="alert"><span className="text-destructive">{backup.error instanceof ApiProblem ? backup.error.detail : t('admin.web.backups.failed')}</span></SettingsRow> : null}
        {remove.isError ? <SettingsRow role="alert"><span className="text-destructive">{t('admin.web.backups.deleteError')}</span></SettingsRow> : null}
        {backups.isError ? <SettingsRow role="alert">{t('admin.web.backups.loadError')} <Button variant="ghost" onClick={() => void backups.refetch()}>{t('admin.web.backups.retry')}</Button></SettingsRow> : null}
        {backups.data?.length === 0 ? <SettingsRow className="text-muted-foreground">{t('admin.web.backups.empty')}</SettingsRow> : null}
        {backups.data?.map((item) => <BackupRow key={item.id} backup={item} deleting={remove.isPending && remove.variables === item.id} onBrowse={() => setBrowsing(item)} onDelete={() => remove.mutate(item.id)} />)}
      </div>
      {browsing ? <BackupBrowseDialog backup={browsing} onClose={() => setBrowsing(null)} /> : null}
    </SettingsCard>
  )
}

function BackupRow({ backup, deleting, onBrowse, onDelete }: { backup: BackupSummary; deleting: boolean; onBrowse: () => void; onDelete: () => void }) {
  const { t } = useTranslation()
  const created = new Date(backup.created_at)
  const createdText = created.toLocaleString()
  async function confirmDelete() {
    if (!await confirmAction({ title: t('admin.web.backups.deleteConfirmTitle'), description: t('admin.web.backups.deleteConfirmDescription', { date: createdText }), confirmLabel: t('admin.web.backups.deleteConfirmLabel'), danger: true })) return
    onDelete()
  }
  return (
    <SettingsRow className="flex-nowrap">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 font-medium text-foreground">
          <time dateTime={created.toISOString()}>{createdText}</time>
          {backup.kind === 'pre_migration' ? <Badge variant="secondary">{t('admin.web.backups.beforeUpgrade')}</Badge> : null}
          {backup.location === 's3' ? <Badge variant="secondary">S3</Badge> : null}
        </span>
        <span className="text-xs text-muted-foreground/70">
          {formatSize(backup.byte_size)} · {backup.file_count} {backup.file_count === 1 ? t('admin.web.backups.fileOne') : t('admin.web.backups.fileMany')} · Orbit {backup.application_version}
        </span>
      </div>
      <Button variant="outline" size="sm" onClick={onBrowse} aria-label={t('admin.web.backups.browseAria', { date: createdText })}>
        <FolderOpen className="size-4" />
        {t('admin.web.backups.browse')}
      </Button>
      <a
        href={`/api/v1/admin/backups/${encodeURIComponent(backup.id)}/download`}
        download
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
        aria-label={t('admin.web.backups.downloadAria', { date: createdText })}
      >
        <Download className="size-4" />
        {t('admin.web.backups.download')}
      </a>
      <Button variant="outline" size="sm" disabled={deleting} onClick={() => void confirmDelete()} aria-label={t('admin.web.backups.deleteAria', { date: createdText })}>
        <Trash className="size-4" />
        {deleting ? t('admin.web.backups.deleting') : t('admin.web.backups.delete')}
      </Button>
    </SettingsRow>
  )
}
