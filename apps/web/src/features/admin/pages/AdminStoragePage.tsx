import { useState } from 'react'
import { toast } from 'sonner'
import type { BackupSchedule, CompressionStatus, EnvironmentView, S3View, StorageView } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LoadingText, Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { useInstanceSettings, useRemoveS3, useSaveS3, useSaveStorageOptions, useStartImageCompression } from '@/features/admin/api'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { S3BucketForm } from '@/features/settings/components/S3BucketForm'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { formatSize } from '@/lib/attachmentLib'
import { useTranslation } from '@/lib/i18n'

const SCHEDULE_OPTION_KEYS: { value: BackupSchedule; key: string }[] = [
  { value: 'off', key: 'admin.web.storage.schedule.off' },
  { value: 'hourly', key: 'admin.web.storage.schedule.hourly' },
  { value: 'daily', key: 'admin.web.storage.schedule.daily' },
]

const KEEP_DELETED_DAYS = [1, 7, 14, 30, 40, 90, 180, 365]

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** Where attachments and backups are stored: this server's disk or an S3 bucket, and automatic backups. */
export function AdminStoragePage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.storage.title')}><p><LoadingText>{t('admin.web.storage.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.storage.title')}><p role="alert">{t('admin.web.storage.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.storage.retry')}</Button></p></SettingsCard>
  const { storage, environment } = settings.data
  return (
    <>
      {/* Remount on save so the form shows what the server stored. */}
      <BucketCard key={JSON.stringify(storage.s3)} s3={storage.s3 ?? null} locked={environment.s3} />
      <UsageCard storage={storage} environment={environment} />
      {storage.image_compression ? <ImagesCard status={storage.image_compression} /> : null}
    </>
  )
}

function BucketCard({ s3, locked }: { s3: S3View | null; locked: boolean }) {
  const { t } = useTranslation()
  const save = useSaveS3()
  const remove = useRemoveS3()

  async function removeBucket() {
    const confirmed = await confirmAction({
      title: t('admin.web.storage.removeBucketTitle'),
      description: t('admin.web.storage.removeBucketDescription'),
      confirmLabel: t('admin.web.storage.removeConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(undefined, {
      onSuccess: () => toast(t('admin.web.storage.bucketRemoved')),
      onError: (error) => toast.error(problemText(error, t('admin.web.storage.bucketRemoveError'))),
    })
  }

  return (
    <S3BucketForm
      s3={s3}
      title={t('admin.web.storage.bucket.title')}
      description={t('admin.web.storage.bucket.description')}
      endpointPlaceholder="https://s3.eu-central-1.amazonaws.com"
      saving={save.isPending}
      removing={remove.isPending}
      disabled={locked}
      onSave={(body) => save.mutate(body, {
        onSuccess: () => toast(t('admin.web.storage.bucketSaved')),
        onError: (error) => toast.error(problemText(error, t('admin.web.storage.bucketSaveError'))),
      })}
      onRemove={s3 ? () => void removeBucket() : undefined}
    >
      {locked ? <SetByEnvironment variable="ORBIT_S3_*" className="mt-4" /> : null}
    </S3BucketForm>
  )
}

function UsageCard({ storage, environment }: { storage: StorageView; environment: EnvironmentView }) {
  const { t } = useTranslation()
  const save = useSaveStorageOptions()
  const ready = Boolean(storage.s3)
  // Set when the admin flips "Files in S3" here, so the row says when the move is done, even if it was too quick
  // to show any progress.
  const [watchingMove, setWatchingMove] = useState(false)
  function change(options: Partial<Pick<StorageView, 'attachments_in_s3' | 'backups_in_s3' | 'backup_schedule' | 's3_keep_deleted_days'>>, message: string) {
    save.mutate({
      attachments_in_s3: storage.attachments_in_s3,
      backups_in_s3: storage.backups_in_s3,
      backup_schedule: storage.backup_schedule,
      s3_keep_deleted_days: storage.s3_keep_deleted_days,
      ...options,
    }, {
      onSuccess: () => {
        toast(message)
        if (options.attachments_in_s3 !== undefined) setWatchingMove(true)
      },
      onError: (error) => toast.error(problemText(error, t('admin.web.storage.saveError'))),
    })
  }
  const keepOptions = [...new Set([...KEEP_DELETED_DAYS, storage.s3_keep_deleted_days])]
    .sort((left, right) => left - right)
    .map((days) => ({
      value: String(days),
      label: days === 1 ? t('admin.web.storage.dayOne') : t('admin.web.storage.dayMany', { days }),
    }))
  const scheduleOptions = SCHEDULE_OPTION_KEYS.map((option) => ({ value: option.value, label: t(option.key) }))
  const moving = storage.checking
    ? t('admin.web.storage.checkingMove')
    : storage.files_to_move > 0
      ? t('admin.web.storage.filesLeftToMove', {
          count: storage.files_to_move,
          files: storage.files_to_move === 1 ? t('admin.web.storage.fileOne') : t('admin.web.storage.fileMany'),
          target: storage.attachments_in_s3 ? t('admin.web.storage.targetBucket') : t('admin.web.storage.targetServer'),
        })
      : null
  const moved = watchingMove && !moving && !storage.move_error
    ? (storage.attachments_in_s3 ? t('admin.web.storage.movedToBucket') : t('admin.web.storage.movedToServer'))
    : null
  return (
    <SettingsCard title={t('admin.web.storage.usageTitle')} description={t('admin.web.storage.usageDescription')} flush>
      <div className="flex flex-col divide-y">
        <SettingsRow className="flex-nowrap">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
            {ready ? <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.storage.filesInS3')} <InfoTip text={t('admin.web.storage.filesInS3Tip')} /></span> : <span className="font-medium text-foreground">{t('admin.web.storage.filesInS3')}</span>}
            {ready ? null : <span className="text-xs text-muted-foreground">{t('admin.web.storage.saveBucketFirst')}</span>}
            {moving ? (
              <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                {/* The spinner stops when moving failed; Orbit only tries again later. */}
                {storage.move_error ? null : <Spinner role="presentation" aria-hidden aria-label={undefined} className="size-3.5" />}
                {moving}
              </span>
            ) : null}
            {moved ? <span role="status" className="text-xs text-muted-foreground">{moved}</span> : null}
            {storage.move_error ? <span role="alert" className="text-xs text-destructive">{t('admin.web.storage.moveStopped', { error: storage.move_error })}</span> : null}
            {environment.attachments_in_s3 ? <SetByEnvironment variable="ORBIT_S3_ATTACHMENTS" /> : null}
          </div>
          <Switch
            aria-label={t('admin.web.storage.filesInS3')}
            checked={storage.attachments_in_s3}
            disabled={environment.attachments_in_s3 || (!ready && !storage.attachments_in_s3) || save.isPending}
            onCheckedChange={(checked: boolean) => change({ attachments_in_s3: checked }, checked ? t('admin.web.storage.filesGoToS3') : t('admin.web.storage.filesMoveBack'))}
          />
        </SettingsRow>
        <SettingsRow className="flex-nowrap">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
            {ready ? <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.storage.backupsInS3')} <InfoTip text={t('admin.web.storage.backupsInS3Tip')} /></span> : <span className="font-medium text-foreground">{t('admin.web.storage.backupsInS3')}</span>}
            {ready ? null : <span className="text-xs text-muted-foreground">{t('admin.web.storage.saveBucketFirst')}</span>}
            {environment.backups_in_s3 ? <SetByEnvironment variable="ORBIT_S3_BACKUPS" /> : null}
          </div>
          <Switch
            aria-label={t('admin.web.storage.backupsInS3')}
            checked={storage.backups_in_s3}
            disabled={environment.backups_in_s3 || (!ready && !storage.backups_in_s3) || save.isPending}
            onCheckedChange={(checked: boolean) => change({ backups_in_s3: checked }, checked ? t('admin.web.storage.backupsGoToS3') : t('admin.web.storage.backupsStay'))}
          />
        </SettingsRow>
        <SettingsRow className="flex-nowrap">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.storage.automaticBackups')} <InfoTip text={t('admin.web.storage.automaticBackupsTip')} /></span>
            {environment.backup_schedule ? <SetByEnvironment variable="ORBIT_AUTOMATIC_BACKUPS" /> : null}
          </div>
          <Select
            items={scheduleOptions}
            value={storage.backup_schedule}
            disabled={environment.backup_schedule || save.isPending}
            onValueChange={(value) => change({ backup_schedule: value as BackupSchedule }, t('admin.web.storage.backupScheduleSaved'))}
          >
            <SelectTrigger aria-label={t('admin.web.storage.automaticBackups')} className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              {scheduleOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </SettingsRow>
        {ready ? (
          <SettingsRow className="flex-nowrap">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.storage.keepDeleted')} <InfoTip text={t('admin.web.storage.keepDeletedTip')} /></span>
              {environment.s3_keep_deleted_days ? <SetByEnvironment variable="ORBIT_S3_KEEP_DELETED_DAYS" /> : null}
            </div>
            <Select
              items={keepOptions}
              value={String(storage.s3_keep_deleted_days)}
              disabled={environment.s3_keep_deleted_days || save.isPending}
              onValueChange={(value) => change({ s3_keep_deleted_days: Number(value) }, t('admin.web.storage.keepDeletedSaved'))}
            >
              <SelectTrigger aria-label={t('admin.web.storage.keepDeleted')} className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {keepOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </SettingsRow>
        ) : null}
      </div>
    </SettingsCard>
  )
}

/** Makes images that were uploaded before the client shrank them smaller, on this server and in S3. */
function ImagesCard({ status }: { status: CompressionStatus }) {
  const { t } = useTranslation()
  const start = useStartImageCompression()
  const done = status.compressed + status.skipped
  const summary = status.compressed > 0
    ? t('admin.web.storage.imagesSummary', {
        count: status.compressed,
        images: status.compressed === 1 ? t('admin.web.storage.imageOne') : t('admin.web.storage.imageMany'),
        before: formatSize(status.bytes_before),
        after: formatSize(status.bytes_after),
      })
    : t('admin.web.storage.noImagesCompressed')
  return (
    <SettingsCard title={t('admin.web.storage.imagesTitle')} description={t('admin.web.storage.imagesDescription')} flush>
      <SettingsRow className="flex-nowrap">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.storage.compressImages')} <InfoTip text={t('admin.web.storage.compressImagesTip')} /></span>
          {status.running ? <LoadingText className="text-xs">{t('admin.web.storage.compressingProgress', { done, files: done === 1 ? t('admin.web.storage.fileOne') : t('admin.web.storage.fileMany'), summary })}</LoadingText> : null}
          {!status.running && done > 0 ? <span role="status" className="text-xs text-muted-foreground">{t('admin.web.storage.compressionDone', { summary })}</span> : null}
          {status.error ? <span role="alert" className="text-xs text-destructive">{t('admin.web.storage.compressionStopped', { error: status.error })}</span> : null}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={status.running || start.isPending}
          onClick={() => start.mutate(undefined, { onError: (error) => toast.error(problemText(error, t('admin.web.storage.compressionStartError'))) })}
        >
          {status.running ? t('admin.web.storage.compressing') : t('admin.web.storage.compressImagesButton')}
        </Button>
      </SettingsRow>
    </SettingsCard>
  )
}
