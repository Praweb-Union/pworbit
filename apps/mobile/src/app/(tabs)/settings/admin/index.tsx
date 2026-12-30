import { useState } from 'react'
import { View } from 'react-native'

import type { CustomPageMode, CustomPagePolicy } from '@orbit/api/generated/types.gen'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, Note, OptionHint, OptionText, Segmented, SetByEnvironment, SettingsCard, SettingsRow, Toggle } from '../../../../components/settings/Shell'
import { useInstanceSettings, useRemoveKlipy, useSaveKlipy, useSetCustomPagePolicy, useSetRegistration } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { errorMessage } from '../../../../session-context'
import { Button, Input } from '../../../../ui'

/** The web's Admin → General: who can create an account, which sites custom pages may show, and the KLIPY key for GIFs and stickers in chat. */
export default function AdminGeneralScreen() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('admin.mobile.index.general')}><Note loading>{t('admin.mobile.index.loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('admin.mobile.index.general')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('admin.mobile.index.loadFailed')}</Note>
            <Button label={t('admin.mobile.index.retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? (
        <>
          <RegistrationCard open={settings.data.registration_open} ready={settings.data.registration_ready} locked={settings.data.environment.registration_open} />
          <CustomPagesCard policy={settings.data.custom_pages} locked={settings.data.environment.frame_origins} />
          <KlipyCard keySet={settings.data.klipy.key_set} locked={settings.data.environment.klipy} />
        </>
      ) : null}
    </AdminShell>
  )
}

function RegistrationCard({ open, ready, locked }: { open: boolean; ready: boolean; locked: boolean }) {
  const { t } = useTranslation()
  const setRegistration = useSetRegistration()
  return (
    <SettingsCard title={t('admin.mobile.index.registration')} description={t('admin.mobile.index.registrationDesc')} flush>
      <SettingsRow first>
        <OptionText title={t('admin.mobile.index.openRegistration')} help={ready ? t('admin.mobile.index.openRegistrationHelp') : undefined}>
          {ready ? null : <OptionHint>{t('admin.mobile.index.openRegistrationSetupHint')}</OptionHint>}
          {locked ? <SetByEnvironment variable="ORBIT_OPEN_REGISTRATION" /> : null}
          {setRegistration.isError ? <OptionHint error>{errorMessage(setRegistration.error)}</OptionHint> : null}
        </OptionText>
        <Toggle label={t('admin.mobile.index.openRegistration')} value={open} disabled={locked || (!ready && !open) || setRegistration.isPending} onChange={(checked) => setRegistration.mutate(checked)} />
      </SettingsRow>
    </SettingsCard>
  )
}

const MODES: readonly { value: CustomPageMode; labelKey: string }[] = [
  { value: 'any', labelKey: 'admin.mobile.index.modeAny' },
  { value: 'listed', labelKey: 'admin.mobile.index.modeListed' },
  { value: 'off', labelKey: 'admin.mobile.index.modeOff' },
]

const MODE_HELP: Record<CustomPageMode, string> = {
  any: 'admin.mobile.index.modeAnyHelp',
  listed: 'admin.mobile.index.modeListedHelp',
  off: 'admin.mobile.index.modeOffHelp',
}

function CustomPagesCard({ policy, locked }: { policy: CustomPagePolicy; locked: boolean }) {
  const { t } = useTranslation()
  const setPolicy = useSetCustomPagePolicy()
  const saved = policy.origins.join('\n')
  const [mode, setMode] = useState(policy.mode)
  const [text, setText] = useState(saved)
  const entries = text.split(/[\s,]+/).filter(Boolean)
  const changed = mode !== policy.mode || entries.join('\n') !== saved
  const busy = locked || setPolicy.isPending
  const modes = MODES.map(({ value, labelKey }) => ({ value, label: t(labelKey) }))
  return (
    <SettingsCard
      title={t('admin.mobile.index.customPages')}
      description={t('admin.mobile.index.customPagesDesc')}
    >
      <Segmented label={t('admin.mobile.index.whichSites')} value={mode} options={modes} disabled={busy} onChange={setMode} />
      <Note>{t(MODE_HELP[mode])}</Note>
      {mode === 'listed' ? (
        <Input
          label={t('admin.mobile.index.allowedOrigins')}
          help={t('admin.mobile.index.allowedOriginsHelp')}
          value={text}
          onChangeText={setText}
          editable={!busy}
          placeholder={t('admin.mobile.index.allowedOriginsPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          multiline
        />
      ) : null}
      {locked ? <SetByEnvironment variable="ORBIT_FRAME_ORIGINS" /> : null}
      {setPolicy.isError ? <Note error>{errorMessage(setPolicy.error)}</Note> : null}
      {locked ? null : (
        <View className="flex-row justify-end">
          <Button
            label={t('admin.mobile.index.save')}
            disabled={!changed || setPolicy.isPending}
            onPress={() =>
              setPolicy.mutate(
                { mode, origins: entries },
                {
                  onSuccess: (settings) => {
                    setMode(settings.custom_pages.mode)
                    setText(settings.custom_pages.origins.join('\n'))
                  },
                },
              )
            }
          />
        </View>
      )}
    </SettingsCard>
  )
}

function KlipyCard({ keySet, locked }: { keySet: boolean; locked: boolean }) {
  const { t } = useTranslation()
  const save = useSaveKlipy()
  const remove = useRemoveKlipy()
  const [apiKey, setApiKey] = useState('')
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // one write at a time: a late answer would put stale settings in the cache
  const busy = save.isPending || remove.isPending
  const edit = (value: string) => {
    // reset only a settled save: a reset during a save drops its result and its callbacks
    if (!save.isPending) save.reset()
    setApiKey(value)
  }

  return (
    <SettingsCard
      title={t('admin.mobile.index.gifsAndStickers')}
      description={t('admin.mobile.index.gifsAndStickersDesc')}
      actions={
        keySet && !locked ? (
          <Button
            label={t('admin.mobile.index.remove')}
            variant="destructive"
            disabled={busy}
            onPress={() =>
              setConfirm({
                title: t('admin.mobile.index.removeKlipyTitle'),
                description: t('admin.mobile.index.removeKlipyDesc'),
                confirmLabel: t('admin.mobile.index.remove'),
                danger: true,
                onConfirm: () => remove.mutate(undefined, { onSuccess: () => setApiKey('') }),
              })
            }
          />
        ) : undefined
      }
    >
      <View className="gap-4">
        <Input
          label={t('admin.mobile.index.klipyApiKey')}
          help={t('admin.mobile.index.klipyApiKeyHelp')}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          placeholder={keySet ? t('admin.mobile.index.klipyKeySavedPlaceholder') : undefined}
          editable={!locked && !save.isPending}
          value={apiKey}
          onChangeText={edit}
        />
        {locked ? <SetByEnvironment variable="ORBIT_KLIPY_API_KEY" /> : null}
        {save.isError ? <Note error>{errorMessage(save.error)}</Note> : null}
        {remove.isError ? <Note error>{errorMessage(remove.error)}</Note> : null}
        {save.isSuccess ? <Note>{t('admin.mobile.index.klipyKeySaved')}</Note> : null}
        <View className="flex-row justify-end">
          <Button
            label={save.isPending ? t('admin.mobile.index.saving') : t('admin.mobile.index.saveKey')}
            disabled={locked || busy || apiKey.trim() === ''}
            onPress={() => save.mutate(apiKey, { onSuccess: () => setApiKey('') })}
          />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}
