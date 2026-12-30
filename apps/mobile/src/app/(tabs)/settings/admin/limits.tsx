import { useState } from 'react'
import { View } from 'react-native'

import { MailSendLimits } from '../../../../components/settings/MailSendLimits'
import { AdminShell, Note, SetByEnvironment, SettingsCard } from '../../../../components/settings/Shell'
import { CHAT_CHARS_MAX, CHAT_CHARS_MIN, type EnvironmentView, imageFetchesBody, limitsBody, limitsDraft, type LimitsView } from '../../../../data/admin-api'
import { useInstanceSettings, useSaveLimits } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { useMailEnabled } from '../../../../hooks/mail'
import { errorMessage } from '../../../../session-context'
import { Button, Input } from '../../../../ui'

/** The web's Admin → Limits: Workspaces (what one account and one workspace may use), then Email while Mail is on. */
export default function AdminLimitsScreen() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  const mail = useMailEnabled()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('admin.mobile.limits.title')}><Note loading>{t('admin.mobile.limits.loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('admin.mobile.limits.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('admin.mobile.limits.loadFailed')}</Note>
            <Button label={t('admin.mobile.limits.retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? <LimitsCard limits={settings.data.limits} /> : null}
      {settings.data ? <ImageFetchesCard key={settings.data.limits.image_proxy_fetches} limits={settings.data.limits} environment={settings.data.environment} /> : null}
      {mail ? <MailSendLimits /> : null}
    </AdminShell>
  )
}

function LimitsCard({ limits }: { limits: LimitsView }) {
  const { t } = useTranslation()
  const save = useSaveLimits()
  const [draft, setDraft] = useState(() => limitsDraft(limits))
  const [invalid, setInvalid] = useState(false)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }

  const submit = () => {
    const body = limitsBody(draft)
    setInvalid(body === null)
    if (body) save.mutate(body, { onSuccess: (settings) => setDraft(limitsDraft(settings.limits)) })
  }

  return (
    <SettingsCard title={t('admin.mobile.limits.title')} description={t('admin.mobile.limits.description')}>
      <View className="gap-4">
        <Input
          label={t('admin.mobile.limits.workspacesPerAccount')}
          help={t('admin.mobile.limits.workspacesPerAccountHelp')}
          keyboardType="number-pad"
          placeholder={t('admin.mobile.limits.noLimit')}
          value={draft.workspaces}
          onChangeText={(workspaces) => edit({ workspaces })}
        />
        <Input
          label={t('admin.mobile.limits.storagePerWorkspace')}
          help={t('admin.mobile.limits.storagePerWorkspaceHelp')}
          keyboardType="decimal-pad"
          placeholder={t('admin.mobile.limits.noLimit')}
          value={draft.storageGb}
          onChangeText={(storageGb) => edit({ storageGb })}
        />
        <Input
          label={t('admin.mobile.limits.chatLength')}
          help={t('admin.mobile.limits.chatLengthHelp', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })}
          keyboardType="number-pad"
          value={draft.chatChars}
          onChangeText={(chatChars) => edit({ chatChars })}
        />
        {invalid ? <Note error>{t('admin.mobile.limits.invalid', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })}</Note> : null}
        {save.isError ? <Note error>{errorMessage(save.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('admin.mobile.limits.saved')}</Note> : null}
        <View className="flex-row justify-end">
          <Button label={save.isPending ? t('admin.mobile.limits.saving') : t('admin.mobile.limits.save')} disabled={save.isPending} onPress={submit} />
        </View>
      </View>
    </SettingsCard>
  )
}

/** The web's "Outside images" card: images that one server loads at once through Orbit. */
function ImageFetchesCard({ limits, environment }: { limits: LimitsView; environment: EnvironmentView }) {
  const { t } = useTranslation()
  const save = useSaveLimits()
  const [fetches, setFetches] = useState(String(limits.image_proxy_fetches))
  const [invalid, setInvalid] = useState(false)
  const locked = environment.image_proxy_fetches

  const submit = () => {
    const body = imageFetchesBody(limits, fetches)
    setInvalid(body === null)
    if (body) save.mutate(body)
  }

  return (
    <SettingsCard title={t('admin.mobile.limits.outsideImages')} description={t('admin.mobile.limits.outsideImagesDesc')}>
      <View className="gap-4">
        <Input
          label={t('admin.mobile.limits.imagesAtOnce')}
          help={t('admin.mobile.limits.imagesAtOnceHelp')}
          keyboardType="number-pad"
          value={fetches}
          editable={!locked && !save.isPending}
          onChangeText={(value) => {
            save.reset()
            setFetches(value)
          }}
        />
        {locked ? <SetByEnvironment variable="ORBIT_IMAGE_PROXY_FETCHES" /> : null}
        {invalid ? <Note error>{t('admin.mobile.limits.wholeNumber')}</Note> : null}
        {save.isError ? <Note error>{errorMessage(save.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('admin.mobile.limits.imageSaved')}</Note> : null}
        {locked ? null : (
          <View className="flex-row justify-end">
            <Button label={save.isPending ? t('admin.mobile.limits.saving') : t('admin.mobile.limits.saveImage')} disabled={save.isPending} onPress={submit} />
          </View>
        )}
      </View>
    </SettingsCard>
  )
}
