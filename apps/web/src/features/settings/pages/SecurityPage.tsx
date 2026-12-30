import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { Copy, DocumentDownload, FingerScan, Mobile } from 'reicon-react'
import { ApiProblem } from '@orbit/api/problem'
import type { ConnectedAccount, PasskeyRecord, Provider, TotpSetup } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { ProviderMark } from '@/components/common/icons/ProviderMark'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useAuthOptions, useConnectedAccounts, useCurrentUser, useDisconnectAccount, useProviderName, useStartProviderSignIn } from '@/features/auth/api'
import { ConfirmWithProvider } from '@/features/auth/components/ConfirmWithProvider'
import { CurrentPassword } from '@/features/auth/components/CurrentPassword'
import { defaultPasskeyName, isPasskeyCancel, passkeysSupported } from '@/features/auth/passkey'
import {
  useAddPasskey,
  useDeletePasskey,
  useDisableTwoFactor,
  useEnableTotp,
  usePasskeys,
  useRegenerateRecoveryCodes,
  useSetupTotp,
  useTwoFactor,
} from '@/features/settings/api/security'
import { RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { relativeTime } from '@/lib/format'
import { LoadingText } from '@/components/ui/spinner'
import { writeClipboard } from '@/lib/clipboard'
import { i18n, useTranslation } from '@/lib/i18n'

function problemDetail(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** "5m ago", "3d ago", or "on Sep 4" for older dates. */
function ago(iso: string) {
  const relative = relativeTime(iso)
  if (relative === 'now') return i18n.t('settings.webIntegrations.security.ago.justNow')
  return /^\d+[mhd]$/.test(relative) ? i18n.t('settings.webIntegrations.security.ago.relative', { relative }) : i18n.t('settings.webIntegrations.security.ago.on', { relative })
}

/** Where `connect` and `confirm` flows come back to. */
const SECURITY_PATH = '/profile/security'

/** Accounts created with Google or GitHub have no password until they set one. */
function useHasPassword() {
  return useCurrentUser().data?.has_password !== false
}

/** Account view: the authenticator app, recovery codes, passkeys and connected Google / GitHub accounts. */
export function SecurityPage() {
  return (
    <>
      <AuthenticatorCard />
      <PasskeysCard />
      <ConnectedAccountsCard />
    </>
  )
}

type AuthenticatorDialog = 'setup' | 'regenerate' | 'disable' | null

function AuthenticatorCard() {
  const { t } = useTranslation()
  const status = useTwoFactor()
  const [dialog, setDialog] = useState<AuthenticatorDialog>(null)
  const enabled = status.data?.totp_enabled === true
  const close = () => setDialog(null)

  return (
    <SettingsCard
      title={t('settings.webIntegrations.security.authenticator.title')}
      description={t('settings.webIntegrations.security.authenticator.description')}
      actions={status.data ? (
        enabled ? (
          <>
            <Button type="button" variant="outline" onClick={() => setDialog('regenerate')}>{t('settings.webIntegrations.security.authenticator.newRecoveryCodes')}</Button>
            <Button type="button" variant="destructive" onClick={() => setDialog('disable')}>{t('settings.webIntegrations.security.turnOff')}</Button>
          </>
        ) : (
          <Button type="button" variant="outline" onClick={() => setDialog('setup')}>{t('settings.webIntegrations.security.authenticator.setUp')}</Button>
        )
      ) : undefined}
      flush
    >
      {status.isPending ? <SettingsRow><LoadingText>{t('settings.webIntegrations.security.loading')}</LoadingText></SettingsRow> : null}
      {status.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.security.authenticator.loadError')} <Button variant="ghost" onClick={() => void status.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
      {status.data ? (
        <SettingsRow className="flex-nowrap">
          <RowIcon><Mobile /></RowIcon>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground">
              {t('settings.webIntegrations.security.authenticator.twoFactor')}
              {enabled ? <Badge>{t('settings.webIntegrations.security.on')}</Badge> : <Badge variant="secondary">{t('settings.webIntegrations.security.off')}</Badge>}
            </span>
            <span className="text-xs text-muted-foreground/70">
              {enabled
                ? (status.data.recovery_codes_left === 1
                  ? t('settings.webIntegrations.security.authenticator.recoveryLeftOne', { count: status.data.recovery_codes_left })
                  : t('settings.webIntegrations.security.authenticator.recoveryLeftMany', { count: status.data.recovery_codes_left }))
                : t('settings.webIntegrations.security.authenticator.passwordOnly')}
            </span>
          </div>
        </SettingsRow>
      ) : null}
      {dialog === 'setup' ? <SetupTotpDialog onClose={close} /> : null}
      {dialog === 'regenerate' ? <RegenerateCodesDialog onClose={close} /> : null}
      {dialog === 'disable' ? <DisableTwoFactorDialog onClose={close} /> : null}
    </SettingsCard>
  )
}

function SetupTotpDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const setup = useSetupTotp()
  const enable = useEnableTotp()
  const hasPassword = useHasPassword()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [secret, setSecret] = useState<TotpSetup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const codeId = useId()

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        {codes ? (
          <RecoveryCodesStep codes={codes} title={t('settings.webIntegrations.security.setup.twoFactorOn')} onDone={onClose} />
        ) : secret ? (
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            enable.mutate(code.trim(), { onSuccess: setCodes })
          }}>
            <DialogHeader>
              <DialogTitle>{t('settings.webIntegrations.security.setup.scanTitle')}</DialogTitle>
              <DialogDescription>{t('settings.webIntegrations.security.setup.scanDescription')}</DialogDescription>
            </DialogHeader>
            <img src={secret.qr_code} alt={t('settings.webIntegrations.security.setup.qrAlt')} className="size-48 justify-self-center rounded-lg bg-white p-3" />
            <CopyField label={t('settings.webIntegrations.security.setup.setupKey')} value={secret.secret} />
            <Field data-invalid={enable.isError ? true : undefined}>
              <FieldLabel htmlFor={codeId}>{t('settings.webIntegrations.security.setup.codeLabel')}</FieldLabel>
              <Input id={codeId} required autoComplete="one-time-code" inputMode="numeric" spellCheck={false} aria-invalid={enable.isError ? true : undefined} value={code} onChange={(event) => setCode(event.target.value)} />
              {enable.isError ? <FieldError>{problemDetail(enable.error, t('settings.webIntegrations.security.setup.enableError'))}</FieldError> : null}
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={enable.isPending || !code.trim()}>{enable.isPending ? t('settings.webIntegrations.security.setup.turningOn') : t('settings.webIntegrations.security.turnOn')}</Button>
            </DialogFooter>
          </form>
        ) : (
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            setup.mutate(hasPassword ? password : null, { onSuccess: setSecret })
          }}>
            <DialogHeader>
              <DialogTitle>{t('settings.webIntegrations.security.setup.title')}</DialogTitle>
              <DialogDescription>{hasPassword ? t('settings.webIntegrations.security.setup.confirmPassword') : t('settings.webIntegrations.security.setup.makesKey')}</DialogDescription>
            </DialogHeader>
            <CurrentPassword returnTo={SECURITY_PATH} hasPassword={hasPassword} value={password} onChange={setPassword} error={setup.error} fallback={t('settings.webIntegrations.security.setup.startFallback')} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={setup.isPending || (hasPassword && !password)}>{setup.isPending ? t('settings.webIntegrations.security.pleaseWait') : t('settings.webIntegrations.security.continue')}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function RegenerateCodesDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const regenerate = useRegenerateRecoveryCodes()
  const hasPassword = useHasPassword()
  const [password, setPassword] = useState('')
  const [codes, setCodes] = useState<string[] | null>(null)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        {codes ? (
          <RecoveryCodesStep codes={codes} title={t('settings.webIntegrations.security.regenerate.title')} onDone={onClose} />
        ) : (
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault()
            regenerate.mutate(hasPassword ? password : null, { onSuccess: setCodes })
          }}>
            <DialogHeader>
              <DialogTitle>{t('settings.webIntegrations.security.regenerate.title')}</DialogTitle>
              <DialogDescription>{t('settings.webIntegrations.security.regenerate.description')}</DialogDescription>
            </DialogHeader>
            <CurrentPassword returnTo={SECURITY_PATH} hasPassword={hasPassword} value={password} onChange={setPassword} error={regenerate.error} fallback={t('settings.webIntegrations.security.regenerate.fallback')} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={regenerate.isPending || (hasPassword && !password)}>{regenerate.isPending ? t('settings.webIntegrations.security.pleaseWait') : t('settings.webIntegrations.security.regenerate.makeNewCodes')}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DisableTwoFactorDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const disable = useDisableTwoFactor()
  const hasPassword = useHasPassword()
  const [password, setPassword] = useState('')
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          disable.mutate(hasPassword ? password : null, {
            onSuccess: () => {
              toast(t('settings.webIntegrations.security.disable.disabledToast'))
              onClose()
            },
          })
        }}>
          <DialogHeader>
            <DialogTitle>{t('settings.webIntegrations.security.disable.title')}</DialogTitle>
            <DialogDescription>{t('settings.webIntegrations.security.disable.description')}</DialogDescription>
          </DialogHeader>
          <CurrentPassword returnTo={SECURITY_PATH} hasPassword={hasPassword} value={password} onChange={setPassword} error={disable.error} fallback={t('settings.webIntegrations.security.disable.fallback')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" variant="destructive" disabled={disable.isPending || (hasPassword && !password)}>{disable.isPending ? t('settings.webIntegrations.security.disable.turningOff') : t('settings.webIntegrations.security.turnOff')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A read-only value with a copy button. */
function CopyField({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input id={id} readOnly value={value} className="font-mono" onFocus={(event) => event.target.select()} />
        <Button type="button" variant="outline" size="icon" aria-label={t('settings.webIntegrations.security.copyField.copyAria', { label: label.toLowerCase() })} onClick={() => void copyText(value)}>
          <Copy />
        </Button>
      </div>
    </Field>
  )
}

async function copyText(text: string) {
  try {
    await writeClipboard(text)
    toast(i18n.t('settings.webIntegrations.security.copiedToast'))
  } catch {
    toast.error(i18n.t('settings.webIntegrations.security.copyError'))
  }
}

function downloadCodes(codes: string[]) {
  const text = `${i18n.t('settings.webIntegrations.security.recoveryCodesFileTitle')}\n${i18n.t('settings.webIntegrations.security.recoveryCodesFileNote')}\n\n${codes.join('\n')}\n`
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'orbit-recovery-codes.txt'
  link.click()
  URL.revokeObjectURL(url)
}

function RecoveryCodesStep({ codes, title, onDone }: { codes: string[]; title: string; onDone: () => void }) {
  const { t } = useTranslation()
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {t('settings.webIntegrations.security.recoveryCodes.description')}
        </DialogDescription>
      </DialogHeader>
      <ul aria-label={t('settings.webIntegrations.security.recoveryCodes.aria')} className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg bg-muted p-4 font-mono text-[0.8125rem] text-foreground">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => void copyText(codes.join('\n'))}><Copy />{t('settings.webIntegrations.security.recoveryCodes.copy')}</Button>
        <Button type="button" variant="outline" onClick={() => downloadCodes(codes)}><DocumentDownload />{t('settings.webIntegrations.security.recoveryCodes.download')}</Button>
        <Button type="button" onClick={onDone}>{t('settings.webIntegrations.security.recoveryCodes.done')}</Button>
      </DialogFooter>
    </>
  )
}

function PasskeysCard() {
  const { t } = useTranslation()
  const options = useAuthOptions()
  const passkeys = usePasskeys()
  const remove = useDeletePasskey()
  const add = useAddPasskey()
  const [adding, setAdding] = useState(false)
  // Closing the browser prompt is a choice, not a failure.
  const addError = !adding && add.isError && !isPasskeyCancel(add.error) ? problemDetail(add.error, add.error instanceof Error ? add.error.message : t('settings.webIntegrations.security.passkeys.addError')) : null

  function addPasskey(name: string, password: string | null) {
    add.mutate({
      name,
      password,
      beforePrompt: async () => {
        flushSync(() => setAdding(false))
        await new Promise((resolve) => requestAnimationFrame(resolve))
      },
    }, {
      onSuccess: (passkey) => toast(t('settings.webIntegrations.security.passkeys.addedToast', { name: passkey.name })),
    })
  }
  const available = options.data?.passkeys_enabled === true
  const supported = passkeysSupported()
  const list = passkeys.data ?? []

  async function confirmRemove(passkey: PasskeyRecord) {
    const confirmed = await confirmAction({
      title: t('settings.webIntegrations.security.passkeys.removeTitle', { name: passkey.name }),
      description: t('settings.webIntegrations.security.passkeys.removeDescription'),
      confirmLabel: t('settings.webIntegrations.security.passkeys.removeConfirm'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(passkey.id, {
      onError: (error) => toast.error(problemDetail(error, t('settings.webIntegrations.security.passkeys.removeError'))),
    })
  }

  return (
    <SettingsCard
      title={t('settings.webIntegrations.security.passkeys.title')}
      description={t('settings.webIntegrations.security.passkeys.description')}
      actions={available && supported ? <Button type="button" variant="outline" disabled={add.isPending} onClick={() => { add.reset(); setAdding(true) }}>{t('settings.webIntegrations.security.passkeys.add')}</Button> : undefined}
      flush
    >
      <div className="flex flex-col divide-y">
        {options.data && !available ? <SettingsRow className="text-[0.8125rem] text-muted-foreground">{t('settings.webIntegrations.security.passkeys.needDomain')}</SettingsRow> : null}
        {available && !supported ? <SettingsRow className="text-[0.8125rem] text-muted-foreground">{t('settings.webIntegrations.security.passkeys.unsupported')}</SettingsRow> : null}
        {!adding && add.isPending ? <SettingsRow role="status" className="text-[0.8125rem] text-muted-foreground">{t('settings.webIntegrations.security.passkeys.confirmInBrowser')}</SettingsRow> : null}
        {addError ? <SettingsRow role="alert" className="text-[0.8125rem] text-destructive">{addError}</SettingsRow> : null}
        {passkeys.isPending ? <SettingsRow><LoadingText>{t('settings.webIntegrations.security.passkeys.loading')}</LoadingText></SettingsRow> : null}
        {passkeys.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.security.passkeys.loadError')} <Button variant="ghost" onClick={() => void passkeys.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
        {passkeys.isSuccess && list.length === 0 && available ? <SettingsRow className="text-[0.8125rem] text-muted-foreground">{t('settings.webIntegrations.security.passkeys.empty')}</SettingsRow> : null}
        {list.map((passkey) => (
          <SettingsRow key={passkey.id} className="flex-nowrap" data-passkey={passkey.id}>
            <RowIcon><FingerScan /></RowIcon>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[0.8125rem] font-medium text-foreground">{passkey.name}</span>
              <span className="text-xs text-muted-foreground/70">
                {t('settings.webIntegrations.security.passkeys.added', { when: ago(passkey.created_at) })} · {passkey.last_used_at ? t('settings.webIntegrations.security.passkeys.lastUsed', { when: ago(passkey.last_used_at) }) : t('settings.webIntegrations.security.passkeys.neverUsed')}
              </span>
            </div>
            <Button type="button" variant="ghost" aria-label={t('settings.webIntegrations.security.passkeys.removeAria', { name: passkey.name })} disabled={remove.isPending} onClick={() => void confirmRemove(passkey)}>
              {t('settings.webIntegrations.security.remove')}
            </Button>
          </SettingsRow>
        ))}
      </div>
      {adding ? <AddPasskeyDialog add={add} onAdd={addPasskey} onClose={() => setAdding(false)} /> : null}
    </SettingsCard>
  )
}

/** Asks for the name and the password (if the account has one). It closes before the browser prompt opens (see `useAddPasskey`). */
function AddPasskeyDialog({ add, onAdd, onClose }: { add: ReturnType<typeof useAddPasskey>; onAdd: (name: string, password: string | null) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const hasPassword = useHasPassword()
  const [name, setName] = useState(() => defaultPasskeyName())
  const [password, setPassword] = useState('')
  const nameId = useId()
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          onAdd(name.trim(), hasPassword ? password : null)
        }}>
          <DialogHeader>
            <DialogTitle>{t('settings.webIntegrations.security.addPasskey.title')}</DialogTitle>
            <DialogDescription>{t('settings.webIntegrations.security.addPasskey.description')}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={nameId} className="items-center gap-1.5">{t('settings.webIntegrations.security.addPasskey.name')} <InfoTip text={t('settings.webIntegrations.security.addPasskey.nameTip')} /></FieldLabel>
              <Input id={nameId} required maxLength={64} value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            {/* Only the password check fails while the dialog is open. */}
            <CurrentPassword returnTo={SECURITY_PATH} hasPassword={hasPassword} value={password} onChange={setPassword} error={add.error} fallback={t('settings.webIntegrations.security.passkeys.addError')} />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={add.isPending || (hasPassword && !password) || !name.trim()}>{add.isPending ? t('settings.webIntegrations.security.addPasskey.checking') : t('settings.webIntegrations.security.passkeys.add')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A connected account is a new way into the account, so an account with a password confirms it first. */
function ConnectProviderDialog({ provider, onClose }: { provider: Provider; onClose: () => void }) {
  const { t } = useTranslation()
  const connect = useStartProviderSignIn()
  const [password, setPassword] = useState('')
  const name = useProviderName()(provider)
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          connect.mutate({ provider, intent: 'connect', returnTo: SECURITY_PATH, password })
        }}>
          <DialogHeader>
            <DialogTitle>{t('settings.webIntegrations.security.connectDialog.title', { name })}</DialogTitle>
            <DialogDescription>{t('settings.webIntegrations.security.connectDialog.description', { name })}</DialogDescription>
          </DialogHeader>
          <CurrentPassword returnTo={SECURITY_PATH} hasPassword value={password} onChange={setPassword} error={connect.error} fallback={t('settings.webIntegrations.security.connectError')} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" disabled={connect.isPending || connect.isSuccess || !password}>{connect.isPending ? t('settings.webIntegrations.security.pleaseWait') : t('settings.webIntegrations.security.continue')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ConnectedAccountsCard() {
  const { t } = useTranslation()
  const options = useAuthOptions()
  const accounts = useConnectedAccounts()
  const hasPassword = useHasPassword()
  const connect = useStartProviderSignIn()
  const disconnect = useDisconnectAccount()
  const providerName = useProviderName()
  const [confirming, setConfirming] = useState<Provider | null>(null)
  const configured = options.data?.providers ?? []
  const connected = accounts.data ?? []
  // An account stays listed after an admin removes its provider, so it can still be disconnected.
  const providers = [...configured, ...connected.map((account) => account.provider).filter((provider) => !configured.includes(provider))]
  if (providers.length === 0) return null

  async function confirmDisconnect(account: ConnectedAccount) {
    const name = providerName(account.provider)
    const confirmed = await confirmAction({
      title: t('settings.webIntegrations.security.connected.disconnectTitle', { name }),
      description: t('settings.webIntegrations.security.connected.disconnectDescription', { name }),
      confirmLabel: t('settings.webIntegrations.security.connected.disconnect'),
      danger: true,
    })
    if (!confirmed) return
    connect.reset()
    disconnect.mutate(account.provider, { onSuccess: () => toast(t('settings.webIntegrations.security.connected.disconnectedToast', { name })) })
  }

  function connectProvider(provider: Provider) {
    disconnect.reset()
    if (hasPassword) setConfirming(provider)
    else connect.mutate({ provider, intent: 'connect', returnTo: SECURITY_PATH })
  }

  return (
    <SettingsCard title={t('settings.webIntegrations.security.connected.title')} description={t('settings.webIntegrations.security.connected.description')} flush>
      <div className="flex flex-col divide-y">
        {disconnect.isError ? <SettingsRow role="alert" className="text-[0.8125rem] text-destructive">{problemDetail(disconnect.error, t('settings.webIntegrations.security.connected.disconnectError'))}</SettingsRow> : null}
        {connect.error instanceof ApiProblem && connect.error.code === 'reauthentication_required'
          ? <SettingsRow><ConfirmWithProvider returnTo={SECURITY_PATH} /></SettingsRow>
          : connect.isError ? <SettingsRow role="alert" className="text-[0.8125rem] text-destructive">{problemDetail(connect.error, t('settings.webIntegrations.security.connectError'))}</SettingsRow> : null}
        {accounts.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.security.connected.loadError')} <Button variant="ghost" onClick={() => void accounts.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
        {providers.map((provider) => {
          const account = connected.find((item) => item.provider === provider)
          const name = providerName(provider)
          return (
            <SettingsRow key={provider} className="flex-nowrap" data-provider={provider}>
              <RowIcon className="text-foreground"><ProviderMark provider={provider} /></RowIcon>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[0.8125rem] font-medium text-foreground">{name}</span>
                <span className="truncate text-xs text-muted-foreground/70">
                  {account ? `${account.email ? `${account.email} · ` : ''}${t('settings.webIntegrations.security.connected.connected', { when: ago(account.created_at) })}` : t('settings.webIntegrations.security.connected.notConnected')}
                </span>
              </div>
              {account ? (
                <Button type="button" variant="ghost" aria-label={t('settings.webIntegrations.security.connected.disconnectAria', { name })} disabled={disconnect.isPending} onClick={() => void confirmDisconnect(account)}>{t('settings.webIntegrations.security.connected.disconnect')}</Button>
              ) : accounts.isSuccess && configured.includes(provider) ? (
                <Button type="button" variant="outline" aria-label={t('settings.webIntegrations.security.connected.connectAria', { name })} disabled={connect.isPending || connect.isSuccess} onClick={() => connectProvider(provider)}>{t('settings.webIntegrations.security.connected.connect')}</Button>
              ) : null}
            </SettingsRow>
          )
        })}
      </div>
      {confirming ? <ConnectProviderDialog provider={confirming} onClose={() => setConfirming(null)} /> : null}
    </SettingsCard>
  )
}
