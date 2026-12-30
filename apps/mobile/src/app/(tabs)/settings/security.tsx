import { useQueryClient } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { type ReactNode, useState } from 'react'
import { Image, Linking, Platform, Share, View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest, Dialog, PromptDialog, type PromptRequest } from '../../../components/settings/Dialog'
import { ACCOUNT_NAV, Badge, Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell } from '../../../components/settings/Shell'
import { accountKeys, type PasskeyRecord, passkeyAgo, type TotpSetup, twoFactorSummary } from '../../../data/account-api'
import { type Provider, type ProviderOutcome, offeredProviders, providerErrorMessage, providerLabel, providerRows, startProviderSignIn, withReauthentication } from '../../../data/sign-in-provider'
import { useAuthOptions, useConfirmIdentity, useConnectedAccounts, useDeletePasskey, useDisconnectAccount, usePasskeys, useTwoFactor, useTwoFactorWrites } from '../../../hooks/account'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { providerDevice } from '../../../sign-in-provider'
import { Button, Input, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/**
 * The web's Security page: the authenticator app (set up, new recovery codes, turn off) and the connected Google and
 * GitHub accounts. An account with a password confirms each authenticator step with it; one without confirms with a
 * fresh provider sign-in when the server asks. Passkeys are listed and removed here; adding one needs the browser's
 * WebAuthn prompt, which Expo Go does not offer, so Add passkey stays on the web.
 */
export default function SecurityScreen() {
  const { t } = useTranslation()
  const { client, user } = useOrbit()
  const queryClient = useQueryClient()
  const status = useTwoFactor()
  const writes = useTwoFactorWrites()
  const accounts = useConnectedAccounts()
  const options = useAuthOptions()
  const disconnect = useDisconnectAccount()
  const [prompt, setPrompt] = useState<PromptRequest | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [setup, setSetup] = useState<TotpSetup | null>(null)
  const [codes, setCodes] = useState<{ title: string; codes: string[] } | null>(null)
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null)
  const [accountsError, setAccountsError] = useState<string | null>(null)
  const [pending, setPending] = useState<Provider | 'two_factor' | null>(null)
  const passkeys = usePasskeys()
  const removePasskey = useDeletePasskey()
  const enabled = status.data?.totp_enabled === true
  const rows = providerRows(offeredProviders(options.data?.providers ?? [], Platform.OS), accounts.data ?? [])

  const confirmIdentity = useConfirmIdentity()

  const confirmed = (title: string, description: string, confirmLabel: string, then: (password?: string) => Promise<unknown>) => {
    if (user.has_password) return setPrompt({ title, description, label: t('profile.mobile.common.currentPassword'), confirmLabel, secure: true, onSubmit: then })
    setConfirm({
      title,
      description,
      confirmLabel,
      onConfirm: () => {
        setTwoFactorError(null)
        setPending('two_factor')
        withReauthentication(() => then(), confirmIdentity)
          .catch((error: unknown) => setTwoFactorError(providerErrorMessage(error)))
          .finally(() => setPending(null))
      },
    })
  }

  const connected = (outcome: ProviderOutcome | null) => {
    if (outcome?.kind === 'connected') void queryClient.invalidateQueries({ queryKey: accountKeys.connectedAccounts })
  }

  /** A connected account is a new way into the account: one with a password confirms it first. */
  const connect = (provider: Provider) => {
    setAccountsError(null)
    const label = providerLabel(provider, options.data?.oidc_name)
    if (user.has_password) {
      return setPrompt({
        title: t('profile.mobile.security.connectProvider', { provider: label }),
        description: t('profile.mobile.security.connectProviderDesc', { provider: label }),
        label: t('profile.mobile.common.currentPassword'),
        confirmLabel: t('profile.mobile.common.continue'),
        secure: true,
        onSubmit: (password) =>
          startProviderSignIn(client, provider, 'connect', providerDevice, password).then(connected, (error: unknown) => {
            throw new Error(providerErrorMessage(error))
          }),
      })
    }
    setPending(provider)
    withReauthentication(() => startProviderSignIn(client, provider, 'connect', providerDevice), confirmIdentity)
      .then(connected)
      .catch((error: unknown) => setAccountsError(providerErrorMessage(error)))
      .finally(() => setPending(null))
  }

  const askDisconnect = (provider: Provider) =>
    setConfirm({
      title: t('profile.mobile.security.disconnectProviderTitle', { provider: providerLabel(provider, options.data?.oidc_name) }),
      description: t('profile.mobile.security.disconnectProviderDesc', { provider: providerLabel(provider, options.data?.oidc_name) }),
      confirmLabel: t('profile.mobile.common.disconnect'),
      danger: true,
      onConfirm: () => {
        setAccountsError(null)
        disconnect.mutate(provider, { onError: (error) => setAccountsError(providerErrorMessage(error)) })
      },
    })

  const passkeysOn = options.data?.passkeys_enabled === true
  const askRemovePasskey = (passkey: PasskeyRecord) =>
    setConfirm({
      title: t('profile.mobile.security.removePasskeyTitle', { name: passkey.name }),
      description: t('profile.mobile.security.removePasskeyDesc'),
      confirmLabel: t('profile.mobile.security.removePasskeyConfirm'),
      danger: true,
      onConfirm: () => removePasskey.mutate(passkey.id),
    })

  const passkeyRows: { key: string; content: ReactNode }[] = [
    ...(options.data && !passkeysOn ? [{ key: 'domain', content: <View className="flex-1"><Note>{t('profile.mobile.security.passkeysNeedDomain')}</Note></View> }] : []),
    ...(passkeys.isPending ? [{ key: 'loading', content: <View className="flex-1"><Note loading>{t('profile.mobile.security.loadingPasskeys')}</Note></View> }] : []),
    ...(passkeys.isError ? [{ key: 'error', content: <><Note error>{t('profile.mobile.security.passkeysLoadError')}</Note><Button label={t('profile.mobile.common.retry')} variant="ghost" onPress={() => void passkeys.refetch()} /></> }] : []),
    ...(passkeys.isSuccess && passkeys.data.length === 0 && passkeysOn ? [{ key: 'empty', content: <View className="flex-1"><Note>{t('profile.mobile.security.noPasskeys')}</Note></View> }] : []),
    ...(passkeys.data ?? []).map((passkey) => ({
      key: passkey.id,
      content: (
        <>
          <RowIcon icon="fingerScan" />
          <RowText
            title={passkey.name}
            subtitle={t('profile.mobile.security.passkeySubtitle', {
              added: t('profile.mobile.security.passkeyAdded', { time: passkeyAgo(passkey.created_at) }),
              used: passkey.last_used_at
                ? t('profile.mobile.security.passkeyLastUsed', { time: passkeyAgo(passkey.last_used_at) })
                : t('profile.mobile.security.neverUsed'),
            })}
          />
          <Button label={t('profile.mobile.common.remove')} variant="ghost" disabled={removePasskey.isPending} onPress={() => askRemovePasskey(passkey)} />
        </>
      ),
    })),
    ...(removePasskey.isError ? [{ key: 'remove-error', content: <View className="flex-1"><Note error>{t('profile.mobile.security.removePasskeyError', { error: errorMessage(removePasskey.error) })}</Note></View> }] : []),
    ...(passkeysOn ? [{ key: 'hint', content: <View className="flex-1"><Note>{t('profile.mobile.security.addPasskeyHint')}</Note></View> }] : []),
  ]

  return (
    <SettingsShell
      title={t('profile.mobile.common.accountSettings')}
      nav={ACCOUNT_NAV}
      onRefresh={() => Promise.all([status.refetch(), accounts.refetch(), passkeys.refetch()])}
    >
      <SettingsCard
        title={t('profile.mobile.security.authenticatorApp')}
        description={t('profile.mobile.security.authenticatorAppDesc')}
        actions={
          status.data ? (
            enabled ? (
              <>
                <Button
                  label={t('profile.mobile.security.newRecoveryCodes')}
                  variant="outline"
                  disabled={pending === 'two_factor'}
                  onPress={() =>
                    confirmed(
                      t('profile.mobile.security.newRecoveryCodes'),
                      t('profile.mobile.security.currentCodesStop'),
                      t('profile.mobile.security.makeNewCodes'),
                      async (password) => setCodes({ title: t('profile.mobile.security.newRecoveryCodes'), codes: await writes.regenerate.mutateAsync(password) }),
                    )
                  }
                />
                <Button
                  label={t('profile.mobile.security.turnOff')}
                  variant="destructive"
                  disabled={pending === 'two_factor'}
                  onPress={() =>
                    confirmed(
                      t('profile.mobile.security.turnOffTwoFactorTitle'),
                      t('profile.mobile.security.turnOffTwoFactorDesc'),
                      t('profile.mobile.security.turnOff'),
                      (password) => writes.disable.mutateAsync(password),
                    )
                  }
                />
              </>
            ) : (
              <Button
                label={t('profile.mobile.security.setUp')}
                variant="outline"
                loading={pending === 'two_factor'}
                onPress={() =>
                  confirmed(
                    t('profile.mobile.security.setUpAuthenticatorTitle'),
                    user.has_password ? t('profile.mobile.security.setUpPasswordDesc') : t('profile.mobile.security.setUpReauthDesc'),
                    t('profile.mobile.common.continue'),
                    async (password) => setSetup(await writes.setup.mutateAsync(password)),
                  )
                }
              />
            )
          ) : undefined
        }
        flush
      >
        {status.isPending ? <View className="p-4"><Note loading>{t('profile.mobile.common.loading')}</Note></View> : null}
        {status.isError ? <View className="p-4"><Note error>{t('profile.mobile.security.twoFactorLoadError')}</Note></View> : null}
        {status.data ? (
          <SettingsRow first>
            <RowIcon icon="mobile" />
            <RowText title={t('profile.mobile.security.twoFactorSignIn')} subtitle={twoFactorSummary(status.data)} badges={<Badge label={enabled ? t('profile.mobile.common.on') : t('profile.mobile.common.off')} tone={enabled ? 'primary' : 'secondary'} />} />
          </SettingsRow>
        ) : null}
        {twoFactorError ? <View className="px-4 pb-4"><Note error>{twoFactorError}</Note></View> : null}
      </SettingsCard>

      {rows.length > 0 ? (
        <SettingsCard title={t('profile.mobile.security.connectedAccounts')} description={t('profile.mobile.security.connectedAccountsDesc')} flush>
          {rows.map(({ provider, account }, index) => (
            <SettingsRow key={provider} first={index === 0}>
              <RowIcon icon={provider} />
              <RowText title={providerLabel(provider, options.data?.oidc_name)} subtitle={account ? (account.email ?? t('profile.mobile.common.connected')) : t('profile.mobile.common.notConnected')} />
              {account ? (
                <Button label={t('profile.mobile.common.disconnect')} variant="outline" size="sm" disabled={disconnect.isPending} onPress={() => askDisconnect(provider)} />
              ) : (
                <Button label={t('profile.mobile.common.connect')} variant="outline" size="sm" loading={pending === provider} disabled={pending !== null} onPress={() => connect(provider)} />
              )}
            </SettingsRow>
          ))}
          {accounts.isError ? <View className="px-4 pb-4"><Note error>{t('profile.mobile.security.connectedAccountsLoadError')}</Note></View> : null}
          {accountsError ? <View className="px-4 pb-4"><Note error>{accountsError}</Note></View> : null}
        </SettingsCard>
      ) : null}

      <SettingsCard
        title={t('profile.mobile.security.passkeys')}
        description={t('profile.mobile.security.passkeysDesc')}
        // the web's Add passkey needs the browser's passkey prompt, which the app does not have: off here, the last row says why
        actions={passkeysOn ? <Button label={t('profile.mobile.security.addPasskey')} variant="outline" disabled /> : undefined}
        flush
      >
        {passkeyRows.map((row, index) => <SettingsRow key={row.key} first={index === 0}>{row.content}</SettingsRow>)}
      </SettingsCard>

      <PromptDialog request={prompt} onClose={() => setPrompt(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <SetupDialog
        setup={setup}
        onEnabled={(list) => {
          setSetup(null)
          setCodes({ title: t('profile.mobile.security.twoFactorOn'), codes: list })
        }}
        onClose={() => setSetup(null)}
      />
      <RecoveryCodesDialog codes={codes} onClose={() => setCodes(null)} />
    </SettingsShell>
  )
}

/** Step two of the setup: the QR code (for another device), the key, the authenticator app link, then the code. */
function SetupDialog({ setup, onEnabled, onClose }: { setup: TotpSetup | null; onEnabled: (codes: string[]) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { enable } = useTwoFactorWrites()
  const [code, setCode] = useState('')
  const submit = () => {
    if (!code.trim()) return
    enable.mutate(code.trim(), {
      onSuccess: (codes) => {
        setCode('')
        onEnabled(codes)
      },
    })
  }
  return (
    <Dialog
      visible={setup !== null}
      title={t('profile.mobile.security.setupDialogTitle')}
      description={t('profile.mobile.security.setupDialogDesc')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('profile.mobile.common.cancel')} variant="outline" onPress={onClose} />
          <Button label={enable.isPending ? t('profile.mobile.security.turningOn') : t('profile.mobile.security.turnOn')} disabled={enable.isPending || !code.trim()} onPress={submit} />
        </>
      }
    >
      {setup ? (
        <>
          <Image accessibilityLabel={t('profile.mobile.security.qrCodeLabel')} source={{ uri: setup.qr_code }} className="size-42 self-center rounded-md bg-white" />
          <Button label={t('profile.mobile.security.openInAuthenticator')} icon="key" variant="outline" onPress={() => void Linking.openURL(setup.otpauth_url).catch(() => undefined)} />
          <CopyValue label={t('profile.mobile.security.setupKey')} value={setup.secret} />
          <Input label={t('profile.mobile.security.codeFromApp')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" returnKeyType="done" onSubmitEditing={submit} error={enable.isError ? errorMessage(enable.error) : undefined} />
        </>
      ) : null}
    </Dialog>
  )
}

function RecoveryCodesDialog({ codes, onClose }: { codes: { title: string; codes: string[] } | null; onClose: () => void }) {
  const { t } = useTranslation()
  const text = codes ? t('profile.mobile.security.recoveryCodesText', { codes: codes.codes.join('\n') }) : ''
  return (
    <Dialog
      visible={codes !== null}
      title={codes?.title ?? ''}
      description={t('profile.mobile.security.recoveryCodesDesc')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('profile.mobile.common.copy')} icon="copy" variant="outline" onPress={() => void Clipboard.setStringAsync(codes?.codes.join('\n') ?? '')} />
          <Button label={t('profile.mobile.common.share')} icon="send" variant="outline" onPress={() => void Share.share({ message: text })} />
          <Button label={t('profile.mobile.common.done')} onPress={onClose} />
        </>
      }
    >
      <View accessibilityLabel={t('profile.mobile.security.recoveryCodesLabel')} className="flex-row flex-wrap gap-y-1.5 p-4 rounded-md bg-muted">
        {codes?.codes.map((code) => (
          <Text key={code} selectable className="w-[50%] font-mono text-[13px] text-foreground leading-[21px]">
            {code}
          </Text>
        ))}
      </View>
    </Dialog>
  )
}

/** A read-only value with the web's copy button. */
function CopyValue({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation()
  return (
    <View className="gap-2">
      <Text className="font-noto-medium text-[14px]">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Text selectable className="flex-1 font-mono text-[13px] text-foreground p-2 rounded-md border border-input leading-[21px]">
          {value}
        </Text>
        <Button label={t('profile.mobile.common.copy')} icon="copy" variant="outline" size="sm" onPress={() => void Clipboard.setStringAsync(value)} />
      </View>
    </View>
  )
}
