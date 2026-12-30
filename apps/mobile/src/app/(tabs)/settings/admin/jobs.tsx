import { useState } from 'react'
import { View } from 'react-native'

import { AdminShell, Note, RowText, SettingsCard } from '../../../../components/settings/Shell'
import { jobDraft, jobLabel, type JobLimitView, jobLimitsBody, limitText } from '../../../../data/admin-api'
import { useJobLimits, useSaveJobLimits } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { errorMessage } from '../../../../session-context'
import { Button, Input } from '../../../../ui'

const DESCRIPTION_KEY = 'admin.mobile.jobs.description'

/** The web's Admin → Background jobs: how many jobs of each kind may run at once, on all servers and per workspace. */
export default function AdminJobsScreen() {
  const { t } = useTranslation()
  const limits = useJobLimits()
  return (
    <AdminShell onRefresh={() => limits.refetch()}>
      {limits.isPending ? <SettingsCard title={t('admin.mobile.jobs.title')}><Note loading>{t('admin.mobile.jobs.loading')}</Note></SettingsCard> : null}
      {limits.isError ? (
        <SettingsCard title={t('admin.mobile.jobs.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('admin.mobile.jobs.loadFailed')}</Note>
            <Button label={t('admin.mobile.jobs.retry')} variant="ghost" onPress={() => void limits.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {limits.data ? <JobLimitsForm kinds={limits.data} /> : null}
    </AdminShell>
  )
}

function JobLimitsForm({ kinds }: { kinds: JobLimitView[] }) {
  const { t } = useTranslation()
  const save = useSaveJobLimits()
  const [draft, setDraft] = useState(() => jobDraft(kinds))
  const edit = (next: typeof draft) => {
    save.reset()
    setDraft(next)
  }
  const set = (kind: string, field: 'concurrency' | 'workspace_concurrency') => (value: string) => edit({ ...draft, [kind]: { ...draft[kind], [field]: value } })

  return (
    <SettingsCard
      title={t('admin.mobile.jobs.title')}
      description={t(DESCRIPTION_KEY)}
      actions={
        <>
          <Button label={t('admin.mobile.jobs.resetDefaults')} variant="ghost" onPress={() => edit(jobDraft(kinds, true))} />
          <Button
            label={save.isPending ? t('admin.mobile.jobs.saving') : t('admin.mobile.jobs.save')}
            disabled={save.isPending}
            // the form then shows what the server stored
            onPress={() => save.mutate(jobLimitsBody(kinds, draft), { onSuccess: (stored) => setDraft(jobDraft(stored)) })}
          />
        </>
      }
      flush
    >
      {kinds.map((kind, index) => {
        const label = jobLabel(kind.kind)
        return (
          <View key={kind.kind} className={`gap-3 border-border px-4 py-3 ${index === 0 ? '' : 'border-t'}`}>
            <RowText title={label} subtitle={t('admin.mobile.jobs.defaults', { all: limitText(kind.default_concurrency), workspace: limitText(kind.default_workspace_concurrency) })} />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Input
                  label={t('admin.mobile.jobs.allServers')}
                  accessibilityLabel={t('admin.mobile.jobs.allServersA11y', { label })}
                  keyboardType="number-pad"
                  placeholder={t('admin.mobile.jobs.noLimit')}
                  value={draft[kind.kind]?.concurrency ?? ''}
                  onChangeText={set(kind.kind, 'concurrency')}
                />
              </View>
              <View className="flex-1">
                <Input
                  label={t('admin.mobile.jobs.perWorkspace')}
                  accessibilityLabel={t('admin.mobile.jobs.perWorkspaceA11y', { label })}
                  keyboardType="number-pad"
                  placeholder={t('admin.mobile.jobs.noLimit')}
                  value={draft[kind.kind]?.workspace_concurrency ?? ''}
                  onChangeText={set(kind.kind, 'workspace_concurrency')}
                />
              </View>
            </View>
          </View>
        )
      })}
      {save.isError || save.isSuccess ? (
        <View className="border-t border-border px-4 py-3">
          {save.isError ? <Note error>{errorMessage(save.error)}</Note> : <Note>{t('admin.mobile.jobs.saved')}</Note>}
        </View>
      ) : null}
    </SettingsCard>
  )
}
