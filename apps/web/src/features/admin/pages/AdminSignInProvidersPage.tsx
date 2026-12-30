import { type ReactNode, useId, useState } from 'react'
import { toast } from 'sonner'
import { Copy } from 'reicon-react'
import type { Provider, SignInProviderView } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/common/InfoTip'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Switch } from '@/components/ui/switch'
import { useInstanceSettings, useRemoveSignInProvider, useSaveSignInProvider, useSetOidcProvision } from '@/features/admin/api'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { PROVIDER_NAMES } from '@/features/auth/providerSignIn'
import { FieldGrid, RequiredMark } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { writeClipboard } from '@/lib/clipboard'
import { useTranslation } from '@/lib/i18n'

const PROVIDERS: { provider: Provider; title: string; variable: string; descriptionKey: string }[] = [
  { provider: 'google', title: 'Google', variable: 'ORBIT_GOOGLE_*', descriptionKey: 'admin.web.signIn.providers.google' },
  { provider: 'github', title: 'GitHub', variable: 'ORBIT_GITHUB_*', descriptionKey: 'admin.web.signIn.providers.github' },
  { provider: 'oidc', title: 'OpenID Connect', variable: 'ORBIT_OIDC_*', descriptionKey: 'admin.web.signIn.providers.oidc' },
]

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** The server reports the callback URL of saved providers only; before that it is this origin's. */
function callbackUrlOf(provider: Provider, saved: SignInProviderView | null) {
  return saved?.callback_url ?? `${window.location.origin}/api/v1/auth/providers/${provider}/callback`
}

/** "Continue with Google / GitHub / SSO" on the sign-in page: the client each provider issued to this Orbit. */
export function AdminSignInProvidersPage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.signIn.title')}><p><LoadingText>{t('admin.web.signIn.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.signIn.title')}><p role="alert">{t('admin.web.signIn.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.signIn.retry')}</Button></p></SettingsCard>
  return (
    <>
      {PROVIDERS.map(({ provider, title, variable, descriptionKey }) => {
        const saved = settings.data.sign_in_providers.find((item) => item.provider === provider) ?? null
        const lockedBy = settings.data.environment.sign_in_providers.includes(provider) ? variable : null
        // Remount on save so the form shows what the server stored.
        return (
          <ProviderCard key={`${provider}:${JSON.stringify(saved)}`} provider={provider} title={title} description={t(descriptionKey)} saved={saved} lockedBy={lockedBy}>
            {provider === 'oidc' && saved ? <ProvisionSwitch on={settings.data.oidc_provision} locked={settings.data.environment.oidc_provision} /> : null}
          </ProviderCard>
        )
      })}
    </>
  )
}

/** `lockedBy`: the environment variables that set this provider. OpenID Connect also has an issuer and a button name. */
function ProviderCard({ provider, title, description, saved, lockedBy, children }: { provider: Provider; title: string; description: string; saved: SignInProviderView | null; lockedBy: string | null; children?: ReactNode }) {
  const { t } = useTranslation()
  const locked = lockedBy != null
  const save = useSaveSignInProvider()
  const remove = useRemoveSignInProvider()
  const [clientId, setClientId] = useState(saved?.client_id ?? '')
  const [secret, setSecret] = useState('')
  const [issuer, setIssuer] = useState(saved?.issuer ?? '')
  const [displayName, setDisplayName] = useState(saved?.display_name ?? '')
  const id = useId()
  const oidc = provider === 'oidc'
  const name = oidc ? title : PROVIDER_NAMES[provider]

  async function removeProvider() {
    const confirmed = await confirmAction({
      title: t('admin.web.signIn.removeConfirmTitle', { name }),
      description: t('admin.web.signIn.removeConfirmDescription', { name }),
      confirmLabel: t('admin.web.signIn.removeConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(provider, {
      onSuccess: () => toast(t('admin.web.signIn.removed', { name })),
      onError: (error) => toast.error(problemText(error, t('admin.web.signIn.removeError', { name }))),
    })
  }

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const body = { client_id: clientId.trim(), client_secret: secret || null }
      save.mutate({ provider, body: oidc ? { ...body, issuer: issuer.trim(), display_name: displayName.trim() || null } : body }, {
        onSuccess: () => toast(t('admin.web.signIn.saved', { name })),
        onError: (error) => toast.error(problemText(error, t('admin.web.signIn.saveError', { name }))),
      })
    }}>
      <SettingsCard title={title} description={description}>
        <FieldGrid>
          <CallbackUrlField id={`${id}-callback`} url={callbackUrlOf(provider, saved)} />
          {oidc ? (
            <Field className="min-[900px]:col-span-2">
              <FieldLabel htmlFor={`${id}-issuer`}>{t('admin.web.signIn.issuerLabel')} <RequiredMark /> <InfoTip text={t('admin.web.signIn.issuerTip')} /></FieldLabel>
              <Input id={`${id}-issuer`} type="url" required autoComplete="off" spellCheck={false} className="font-mono" disabled={locked} value={issuer} onChange={(event) => setIssuer(event.target.value)} />
            </Field>
          ) : null}
          <Field>
            <FieldLabel htmlFor={`${id}-client-id`}>{t('admin.web.signIn.clientIdLabel')} <RequiredMark /></FieldLabel>
            <Input id={`${id}-client-id`} required autoComplete="off" spellCheck={false} disabled={locked} value={clientId} onChange={(event) => setClientId(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-secret`}>{t('admin.web.signIn.clientSecretLabel')} {saved?.secret_set ? null : <RequiredMark />} <InfoTip text={t('admin.web.signIn.clientSecretTip')} /></FieldLabel>
            <PasswordInput id={`${id}-secret`} autoComplete="new-password" required={!saved?.secret_set} placeholder={saved?.secret_set ? t('admin.web.signIn.secretPlaceholder') : ''} disabled={locked} value={secret} onChange={(event) => setSecret(event.target.value)} />
          </Field>
          {oidc ? (
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>{t('admin.web.signIn.displayNameLabel')} <InfoTip text={t('admin.web.signIn.displayNameTip')} /></FieldLabel>
              <Input id={`${id}-name`} maxLength={50} placeholder="SSO" disabled={locked} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </Field>
          ) : null}
          {children}
        </FieldGrid>
        <div className="mt-4 flex items-center justify-end gap-2">
          {lockedBy ? <SetByEnvironment variable={lockedBy} className="mr-auto" /> : null}
          {saved ? <Button type="button" variant="ghost" className="text-destructive" disabled={locked || remove.isPending} onClick={() => void removeProvider()}>{t('admin.web.signIn.remove')}</Button> : null}
          <Button type="submit" disabled={locked || save.isPending}>{save.isPending ? t('admin.web.signIn.saving') : t('admin.web.signIn.saveProvider', { name })}</Button>
        </div>
      </SettingsCard>
    </form>
  )
}

/** Whether a first OpenID Connect sign-in creates an account, also when open registration is off. */
function ProvisionSwitch({ on, locked }: { on: boolean; locked: boolean }) {
  const { t } = useTranslation()
  const setProvision = useSetOidcProvision()
  const id = useId()
  return (
    <Field className="min-[900px]:col-span-2">
      <div className="flex items-center justify-between gap-3">
        <FieldLabel htmlFor={id}>{t('admin.web.signIn.provisionLabel')} <InfoTip text={t('admin.web.signIn.provisionTip')} /></FieldLabel>
        <Switch
          id={id}
          checked={on}
          disabled={locked || setProvision.isPending}
          onCheckedChange={(checked: boolean) => setProvision.mutate(checked, {
            onSuccess: () => toast(checked ? t('admin.web.signIn.provisionOn') : t('admin.web.signIn.provisionOff')),
            onError: (error) => toast.error(problemText(error, t('admin.web.signIn.settingChangeError'))),
          })}
        />
      </div>
      {locked ? <SetByEnvironment variable="ORBIT_OIDC_PROVISION" /> : null}
    </Field>
  )
}

function CallbackUrlField({ id, url }: { id: string; url: string }) {
  const { t } = useTranslation()
  return (
    <Field className="min-[900px]:col-span-2">
      <FieldLabel htmlFor={id}>{t('admin.web.signIn.callbackUrlLabel')}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input id={id} readOnly value={url} className="font-mono" onFocus={(event) => event.target.select()} />
        <Button type="button" variant="outline" size="icon" aria-label={t('admin.web.signIn.copyCallbackAria')} onClick={() => {
          void writeClipboard(url).then(() => toast(t('admin.web.signIn.copied')), () => toast.error(t('admin.web.signIn.copyError')))
        }}>
          <Copy />
        </Button>
      </div>
    </Field>
  )
}
