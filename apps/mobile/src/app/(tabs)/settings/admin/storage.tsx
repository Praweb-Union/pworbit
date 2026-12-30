import { useState } from 'react'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, FieldLabel, Note, OptionHint, OptionText, Segmented, Select, SetByEnvironment, SettingsCard, SettingsRow, Toggle } from '../../../../components/settings/Shell'
import {
  BACKUP_SCHEDULE_OPTIONS,
  type CompressionStatus,
  compressionText,
  type EnvironmentView,
  keepDeletedOptions,
  movedText,
  movingText,
  s3Body,
  s3Draft,
  type S3View,
  storageOptions,
  type StorageView,
} from '../../../../data/admin-api'
import { useInstanceSettings, useRemoveS3, useSaveS3, useSaveStorageOptions, useStartImageCompression } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { errorMessage } from '../../../../session-context'
import { Button, Input, LabelTip, Spinner, Text } from '../../../../ui'

const SCHEDULE_LABEL_KEYS: Record<string, string> = {
  off: 'admin.mobile.storage.scheduleOff',
  hourly: 'admin.mobile.storage.scheduleHourly',
  daily: 'admin.mobile.storage.scheduleDaily',
}

/** The web's Admin → Storage: an S3 bucket for attachments and backups, what goes there, and image compression. */
export default function AdminStorageScreen() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  const storage = settings.data?.storage
  const environment = settings.data?.environment
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('admin.mobile.storage.title')}><Note loading>{t('admin.mobile.storage.loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('admin.mobile.storage.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('admin.mobile.storage.loadFailed')}</Note>
            <Button label={t('admin.mobile.storage.retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {storage && environment ? (
        <>
          <BucketCard s3={storage.s3 ?? null} locked={environment.s3} />
          <UsageCard storage={storage} environment={environment} />
          {storage.image_compression ? <ImagesCard status={storage.image_compression} /> : null}
        </>
      ) : null}
    </AdminShell>
  )
}

function BucketCard({ s3, locked }: { s3: S3View | null; locked: boolean }) {
  const { t } = useTranslation()
  const save = useSaveS3()
  const remove = useRemoveS3()
  const [draft, setDraft] = useState(() => s3Draft(s3))
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // like the web form, Save is always on; a press with an empty required field says so instead of saving
  const [tried, setTried] = useState(false)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }
  const set = (field: 'endpoint' | 'region' | 'bucket' | 'prefix' | 'access_key_id' | 'secret_access_key') => (value: string) => edit({ [field]: value })
  // after a save or a removal the form shows what the server stored
  const stored = { onSuccess: (settings: { storage: StorageView }) => setDraft(s3Draft(settings.storage.s3 ?? null)) }
  const ready = draft.endpoint.trim() !== '' && draft.bucket.trim() !== '' && draft.access_key_id.trim() !== '' && (s3 !== null || draft.secret_access_key !== '')
  const plain = { autoCapitalize: 'none', autoCorrect: false } as const

  return (
    <SettingsCard
      title={t('admin.mobile.storage.s3Bucket')}
      description={t('admin.mobile.storage.s3BucketDesc')}
    >
      <View className="gap-4">
        <Input label={t('admin.mobile.storage.endpoint')} required placeholder={t('admin.mobile.storage.endpointPlaceholder')} keyboardType="url" {...plain} editable={!locked} value={draft.endpoint} onChangeText={set('endpoint')} />
        <Input label={t('admin.mobile.storage.region')} placeholder={t('admin.mobile.storage.regionPlaceholder')} {...plain} editable={!locked} value={draft.region} onChangeText={set('region')} />
        <Input label={t('admin.mobile.storage.bucket')} required placeholder={t('admin.mobile.storage.bucketPlaceholder')} {...plain} editable={!locked} value={draft.bucket} onChangeText={set('bucket')} />
        <Input label={t('admin.mobile.storage.prefix')} placeholder={t('admin.mobile.storage.prefixPlaceholder')} {...plain} editable={!locked} value={draft.prefix} onChangeText={set('prefix')} />
        <Input label={t('admin.mobile.storage.accessKeyId')} required autoComplete="off" {...plain} editable={!locked} value={draft.access_key_id} onChangeText={set('access_key_id')} />
        <Input
          label={t('admin.mobile.storage.secretAccessKey')}
          required={!s3}
          secureTextEntry
          autoComplete="new-password"
          {...plain}
          placeholder={s3 ? t('admin.mobile.storage.secretSavedPlaceholder') : undefined}
          editable={!locked}
          value={draft.secret_access_key}
          onChangeText={set('secret_access_key')}
        />
        {/* the web's switch with its label after it */}
        <View className="flex-row items-center gap-2">
          <Toggle label={t('admin.mobile.storage.pathStyle')} value={draft.path_style} disabled={locked} onChange={(path_style) => edit({ path_style })} />
          <View className="flex-1"><LabelTip label={t('admin.mobile.storage.pathStyle')} text={t('admin.mobile.storage.pathStyleTip')} className="text-[13px] leading-[18px] text-foreground" /></View>
        </View>
        {locked ? <SetByEnvironment variable="ORBIT_S3_*" /> : null}
        {save.isError ? <Note error>{errorMessage(save.error)}</Note> : null}
        {remove.isError ? <Note error>{errorMessage(remove.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('admin.mobile.storage.bucketSaved')}</Note> : null}
        {tried && !ready ? <Note error>{t('admin.mobile.storage.fillRequired')}</Note> : null}
        <View className="flex-row flex-wrap gap-2">
          {s3 ? (
            <Button
              label={t('admin.mobile.storage.remove')}
              variant="destructive"
              disabled={locked || remove.isPending}
              onPress={() =>
                setConfirm({
                  title: t('admin.mobile.storage.removeBucketTitle'),
                  description: t('admin.mobile.storage.removeBucketDesc'),
                  confirmLabel: t('admin.mobile.storage.remove'),
                  danger: true,
                  onConfirm: () => remove.mutate(undefined, stored),
                })
              }
            />
          ) : null}
          <Button label={save.isPending ? t('admin.mobile.storage.testingBucket') : t('admin.mobile.storage.saveBucket')} disabled={locked || save.isPending} onPress={() => (ready ? save.mutate(s3Body(draft), stored) : setTried(true))} />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

function UsageCard({ storage, environment }: { storage: StorageView; environment: EnvironmentView }) {
  const { t } = useTranslation()
  const save = useSaveStorageOptions()
  const ready = Boolean(storage.s3)
  const moving = movingText(storage)
  // Set when the admin flips "Files in S3" here, so the row says when the move is done, even if it was too quick
  // to show any progress.
  const [watchingMove, setWatchingMove] = useState(false)
  const moved = watchingMove ? movedText(storage) : null
  const change = (options: Parameters<typeof storageOptions>[1]) => save.mutate(storageOptions(storage, options), {
    onSuccess: () => {
      if (options.attachments_in_s3 !== undefined) setWatchingMove(true)
    },
  })
  const dayLabel = (days: number) => {
    if (days === 1) return t('admin.mobile.storage.dayOne', { days })
    const ten = days % 10
    const hundred = days % 100
    if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return t('admin.mobile.storage.dayFew', { days })
    return t('admin.mobile.storage.dayOther', { days })
  }
  const scheduleOptions = BACKUP_SCHEDULE_OPTIONS.map((option) => ({ value: option.value, label: t(SCHEDULE_LABEL_KEYS[option.value] ?? option.label) }))
  const keepOptions = keepDeletedOptions(storage.s3_keep_deleted_days).map((option) => ({ value: option.value, label: dayLabel(Number(option.value)) }))
  return (
    <SettingsCard title={t('admin.mobile.storage.usage')} description={t('admin.mobile.storage.usageDesc')} flush>
      <SettingsRow first>
        <OptionText title={t('admin.mobile.storage.filesInS3')} help={ready ? t('admin.mobile.storage.filesInS3Help') : undefined}>
          {ready ? null : <OptionHint>{t('admin.mobile.storage.saveBucketFirst')}</OptionHint>}
          {moving ? (
            <View accessibilityRole="text" className="flex-row items-center gap-1.5">
              {/* the spinner stops when moving failed; Orbit only tries again later */}
              {storage.move_error ? null : <Spinner />}
              <OptionHint>{moving}</OptionHint>
            </View>
          ) : null}
          {moved ? <OptionHint>{moved}</OptionHint> : null}
          {storage.move_error ? <OptionHint error>{t('admin.mobile.storage.moveStopped', { error: storage.move_error })}</OptionHint> : null}
          {environment.attachments_in_s3 ? <SetByEnvironment variable="ORBIT_S3_ATTACHMENTS" /> : null}
        </OptionText>
        <Toggle
          label={t('admin.mobile.storage.filesInS3')}
          value={storage.attachments_in_s3}
          disabled={environment.attachments_in_s3 || (!ready && !storage.attachments_in_s3) || save.isPending}
          onChange={(attachments_in_s3) => change({ attachments_in_s3 })}
        />
      </SettingsRow>
      <SettingsRow>
        <OptionText title={t('admin.mobile.storage.backupsInS3')} help={ready ? t('admin.mobile.storage.backupsInS3Help') : undefined}>
          {ready ? null : <OptionHint>{t('admin.mobile.storage.saveBucketFirst')}</OptionHint>}
          {environment.backups_in_s3 ? <SetByEnvironment variable="ORBIT_S3_BACKUPS" /> : null}
        </OptionText>
        <Toggle label={t('admin.mobile.storage.backupsInS3')} value={storage.backups_in_s3} disabled={environment.backups_in_s3 || (!ready && !storage.backups_in_s3) || save.isPending} onChange={(backups_in_s3) => change({ backups_in_s3 })} />
      </SettingsRow>
      <View className="gap-2 border-t border-border px-4 py-3">
        <OptionText title={t('admin.mobile.storage.automaticBackups')} help={t('admin.mobile.storage.automaticBackupsHelp')}>
          {environment.backup_schedule ? <SetByEnvironment variable="ORBIT_AUTOMATIC_BACKUPS" /> : null}
        </OptionText>
        <Segmented label={t('admin.mobile.storage.automaticBackups')} value={storage.backup_schedule} options={scheduleOptions} disabled={environment.backup_schedule} onChange={(backup_schedule) => (save.isPending ? undefined : change({ backup_schedule }))} />
      </View>
      {ready ? (
        <View className="gap-2 border-t border-border px-4 py-3">
          <OptionText title={t('admin.mobile.storage.keepDeleted')} help={t('admin.mobile.storage.keepDeletedHelp')}>
            {environment.s3_keep_deleted_days ? <SetByEnvironment variable="ORBIT_S3_KEEP_DELETED_DAYS" /> : null}
          </OptionText>
          <Select
            label={t('admin.mobile.storage.keepDeleted')}
            value={String(storage.s3_keep_deleted_days)}
            options={keepOptions}
            disabled={environment.s3_keep_deleted_days || save.isPending}
            onChange={(days) => change({ s3_keep_deleted_days: Number(days) })}
          />
        </View>
      ) : null}
      {save.isError ? <View className="border-t border-border px-4 py-3"><Note error>{errorMessage(save.error)}</Note></View> : null}
    </SettingsCard>
  )
}

/** Makes images that were uploaded before the client shrank them smaller, on this server and in S3. */
function ImagesCard({ status }: { status: CompressionStatus }) {
  const { t } = useTranslation()
  const start = useStartImageCompression()
  const progress = compressionText(status)
  return (
    <SettingsCard title={t('admin.mobile.storage.images')} description={t('admin.mobile.storage.imagesDesc')} flush>
      <View className="gap-3 px-4 py-3">
        <OptionText title={t('admin.mobile.storage.compressImages')} help={t('admin.mobile.storage.compressImagesHelp')}>
          {progress ? <OptionHint>{progress}</OptionHint> : null}
          {status.error ? <OptionHint error>{t('admin.mobile.storage.compressionStopped', { error: status.error })}</OptionHint> : null}
          {start.isError ? <OptionHint error>{errorMessage(start.error)}</OptionHint> : null}
        </OptionText>
        <View className="flex-row justify-end">
          <Button label={status.running ? t('admin.mobile.storage.compressing') : t('admin.mobile.storage.compressImages')} variant="outline" disabled={status.running || start.isPending} onPress={() => start.mutate()} />
        </View>
      </View>
    </SettingsCard>
  )
}
