import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, Badge, Note, SettingsCard, SettingsRow } from '../../../../components/settings/Shell'
import { backupSize } from '../../../../data/admin-api'
import { useBackupWrites, useBackups } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { errorMessage } from '../../../../session-context'
import { Button, Text } from '../../../../ui'

/**
 * The web's Admin → Backups: snapshots of the whole instance, created, browsed (to restore one page or task as a copy)
 * and deleted here. Downloading one stays on the web: a snapshot of every workspace and attachment is no file for a phone.
 */
export default function AdminBackupsScreen() {
  const { t } = useTranslation()
  const backups = useBackups()
  const writes = useBackupWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const list = [...(backups.data ?? [])].sort((a, b) => b.created_at - a.created_at)
  const files = (count: number) => (count === 1 ? t('admin.mobile.backups.fileOne', { count }) : t('admin.mobile.backups.fileOther', { count }))
  return (
    <AdminShell onRefresh={() => backups.refetch()}>
      <SettingsCard
        title={t('admin.mobile.backups.title')}
        description={t('admin.mobile.backups.description')}
        actions={<Button label={writes.create.isPending ? t('admin.mobile.backups.creating') : t('admin.mobile.backups.createNow')} disabled={writes.create.isPending} onPress={() => writes.create.mutate()} />}
        flush
      >
        {writes.create.isError ? <View className="p-4 border-b border-border"><Note error>{errorMessage(writes.create.error)}</Note></View> : null}
        {writes.remove.isError ? <View className="p-4 border-b border-border"><Note error>{t('admin.mobile.backups.deleteFailed', { error: errorMessage(writes.remove.error) })}</Note></View> : null}
        {backups.isPending ? <View className="p-4"><Note loading>{t('admin.mobile.backups.loading')}</Note></View> : null}
        {backups.isError ? (
          <View className="p-4 flex-row items-center gap-2">
            <Note error>{t('admin.mobile.backups.loadFailed')}</Note>
            <Button label={t('admin.mobile.backups.retry')} variant="ghost" onPress={() => void backups.refetch()} />
          </View>
        ) : null}
        {backups.data && list.length === 0 ? <View className="p-4"><Note>{t('admin.mobile.backups.noBackups')}</Note></View> : null}
        {list.map((backup, index) => {
          const created = new Date(backup.created_at).toLocaleString()
          const deleting = writes.remove.isPending && writes.remove.variables === backup.id
          return (
            // the web's row: the date, badges and size beside the buttons, however narrow the text gets
            <SettingsRow key={backup.id} first={index === 0}>
              <View className="flex-1 min-w-0 gap-0.5">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="shrink font-noto-medium text-[13px] leading-[19.5px] text-foreground">{created}</Text>
                  {backup.kind === 'pre_migration' ? <Badge label={t('admin.mobile.backups.beforeUpgrade')} tone="secondary" /> : null}
                  {backup.location === 's3' ? <Badge label={t('admin.mobile.backups.s3')} tone="secondary" /> : null}
                </View>
                <Text className="text-[12px] leading-[16px] text-muted-foreground/70">
                  {t('admin.mobile.backups.meta', { size: backupSize(backup.byte_size), files: files(backup.file_count), version: backup.application_version })}
                </Text>
              </View>
              <Button label={t('admin.mobile.backups.browse')} icon="folderOpen" size="sm" variant="outline" onPress={() => router.push(`/settings/admin/backup/${backup.id}`)} />
              <Button
                label={deleting ? t('admin.mobile.backups.deleting') : t('admin.mobile.backups.delete')}
                icon="trash"
                size="sm"
                variant="outline"
                disabled={deleting}
                onPress={() =>
                  setConfirm({
                    title: t('admin.mobile.backups.deleteConfirmTitle'),
                    description: t('admin.mobile.backups.deleteConfirmDesc', { created }),
                    confirmLabel: t('admin.mobile.backups.delete'),
                    danger: true,
                    onConfirm: () => writes.remove.mutate(backup.id),
                  })
                }
              />
            </SettingsRow>
          )
        })}
      </SettingsCard>
      <Text className="text-[12px] text-muted-foreground">{t('admin.mobile.backups.downloadNote')}</Text>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </AdminShell>
  )
}
