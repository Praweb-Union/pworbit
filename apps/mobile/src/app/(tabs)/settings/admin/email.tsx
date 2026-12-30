import { useState } from 'react'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest } from '../../../../components/settings/Dialog'
import { AdminShell, FieldLabel, Note, Select, SetByEnvironment, SettingsCard } from '../../../../components/settings/Shell'
import { SMTP_DEFAULT_PORT, smtpBody, smtpDraft, type SmtpView } from '../../../../data/admin-api'
import { useAuthOptions } from '../../../../hooks/account'
import { useInstanceSettings, useRemoveSmtp, useSaveSmtp, useSendTestEmail } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { useOrbit } from '../../../../orbit-context'
import { errorMessage } from '../../../../session-context'
import { Button, Input, Text } from '../../../../ui'

/** The web's Encryption choices, with the port in the label. */
const SECURITY_OPTIONS = [
  { value: 'starttls', labelKey: 'admin.mobile.email.securityStarttls' },
  { value: 'tls', labelKey: 'admin.mobile.email.securityTls' },
  { value: 'none', labelKey: 'admin.mobile.email.securityNone' },
] as const

/** The web's Admin → System email: the mail server for invitations, sign-up and password reset. */
export default function AdminEmailScreen() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  return (
    <AdminShell onRefresh={() => settings.refetch()}>
      {settings.isPending ? <SettingsCard title={t('admin.mobile.email.title')}><Note loading>{t('admin.mobile.email.loadingSettings')}</Note></SettingsCard> : null}
      {settings.isError ? (
        <SettingsCard title={t('admin.mobile.email.title')}>
          <View className="flex-row items-center gap-2">
            <Note error>{t('admin.mobile.email.loadFailed')}</Note>
            <Button label={t('admin.mobile.email.retry')} variant="ghost" onPress={() => void settings.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {settings.data ? <EmailCard smtp={settings.data.smtp ?? null} locked={settings.data.environment.smtp} /> : null}
    </AdminShell>
  )
}

function EmailCard({ smtp, locked }: { smtp: SmtpView | null; locked: boolean }) {
  const { t } = useTranslation()
  const { user } = useOrbit()
  // Orbit Cloud always needs a mail server: it can be replaced, not removed.
  const cloud = useAuthOptions().data?.billing_enabled ?? false
  const save = useSaveSmtp()
  const remove = useRemoveSmtp()
  const test = useSendTestEmail()
  const [draft, setDraft] = useState(() => smtpDraft(smtp))
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const edit = (change: Partial<typeof draft>) => {
    save.reset()
    setDraft((current) => ({ ...current, ...change }))
  }
  const set = (field: keyof typeof draft) => (value: string) => edit({ [field]: value })
  // after a save or a removal the form shows what the server stored
  const stored = { onSuccess: (settings: { smtp?: SmtpView | null }) => setDraft(smtpDraft(settings.smtp ?? null)) }
  const ready = draft.host.trim() !== '' && draft.port.trim() !== '' && draft.from_address.trim() !== ''
  const securityOptions = SECURITY_OPTIONS.map(({ value, labelKey }) => ({ value, label: t(labelKey) }))

  return (
    <SettingsCard
      title={t('admin.mobile.email.title')}
      description={t('admin.mobile.email.description')}
      actions={
        smtp ? (
          <>
            <Button label={test.isPending ? t('admin.mobile.email.sending') : t('admin.mobile.email.sendTest')} variant="outline" disabled={test.isPending} onPress={() => test.mutate()} />
            {cloud ? null : (
              <Button
                label={t('admin.mobile.email.remove')}
                variant="destructive"
                disabled={locked || remove.isPending}
                onPress={() =>
                  setConfirm({
                    title: t('admin.mobile.email.removeTitle'),
                    description: t('admin.mobile.email.removeDesc'),
                    confirmLabel: t('admin.mobile.email.remove'),
                    danger: true,
                    onConfirm: () => remove.mutate(undefined, stored),
                  })
                }
              />
            )}
          </>
        ) : undefined
      }
    >
      <View className="gap-4">
        <Input label={t('admin.mobile.email.host')} required placeholder={t('admin.mobile.email.hostPlaceholder')} editable={!locked} value={draft.host} onChangeText={set('host')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <View className="gap-2">
          <FieldLabel>{t('admin.mobile.email.encryption')}</FieldLabel>
          <Select
            label={t('admin.mobile.email.encryption')}
            value={draft.security}
            disabled={locked}
            options={securityOptions}
            onChange={(security) => edit({ security, port: String(SMTP_DEFAULT_PORT[security]) })}
          />
        </View>
        <Input label={t('admin.mobile.email.port')} required keyboardType="number-pad" editable={!locked} value={draft.port} onChangeText={set('port')} />
        <Input label={t('admin.mobile.email.username')} editable={!locked} value={draft.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
        <Input
          label={t('admin.mobile.email.password')}
          secureTextEntry
          autoComplete="new-password"
          placeholder={smtp?.password_set ? t('admin.mobile.email.passwordSavedPlaceholder') : undefined}
          editable={!locked}
          value={draft.password}
          onChangeText={set('password')}
        />
        <Input label={t('admin.mobile.email.fromAddress')} required placeholder={t('admin.mobile.email.fromAddressPlaceholder')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} editable={!locked} value={draft.from_address} onChangeText={set('from_address')} />
        <Input label={t('admin.mobile.email.fromName')} placeholder={t('admin.mobile.email.fromNamePlaceholder')} editable={!locked} value={draft.from_name} onChangeText={set('from_name')} />
        {locked ? <SetByEnvironment variable="ORBIT_SMTP_*" /> : null}
        {save.isError ? <Note error>{errorMessage(save.error)}</Note> : null}
        {remove.isError ? <Note error>{errorMessage(remove.error)}</Note> : null}
        {test.isError ? <Note error>{errorMessage(test.error)}</Note> : null}
        {test.isSuccess ? <Note>{t('admin.mobile.email.testSent', { email: user.email })}</Note> : null}
        {save.isSuccess ? <Note>{t('admin.mobile.email.saved')}</Note> : null}
        <View className="flex-row items-center justify-end gap-3">
          {cloud && smtp && !locked ? <Text className="flex-1 text-[12px] leading-[16px] text-muted-foreground">{t('admin.mobile.email.cloudNote')}</Text> : null}
          <Button label={save.isPending ? t('admin.mobile.email.saving') : t('admin.mobile.email.save')} disabled={locked || save.isPending || !ready} onPress={() => save.mutate(smtpBody(draft), stored)} />
        </View>
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}
