import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SettingsCard } from '@/components/common/SettingsCard'
import { useSaveGithubAppClient, useStartGithubManifest, useGithubWorkspaceSettings } from '@/features/tasks/api/github'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { loadFailed } from '@/lib/connection'
import { useTranslation } from '@/lib/i18n'

export function GithubPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const query = useGithubWorkspaceSettings(workspace.id)
  const register = useStartGithubManifest(workspace.id)
  const resetRegistration = register.reset
  const [organization, setOrganization] = useState('')

  useEffect(() => {
    const clearOldError = () => resetRegistration()
    window.addEventListener('pageshow', clearOldError)
    return () => window.removeEventListener('pageshow', clearOldError)
  }, [resetRegistration])

  const beginRegistration = async () => {
    let data
    try { data = await register.mutateAsync(organization.trim()) } catch { return }
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = data.action
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = 'manifest'
    input.value = JSON.stringify(data.manifest)
    form.append(input)
    document.body.append(form)
    form.submit()
  }

  if (loadFailed(query)) return <SettingsCard title={t('settings.webCore.github.title')}>{t('settings.webCore.github.unavailable')}</SettingsCard>
  if (query.data === undefined) return <SettingsCard title={t('settings.webCore.github.title')}>{t('settings.webCore.github.loading')}</SettingsCard>
  const settings = query.data

  return <SettingsCard title={t('settings.webCore.github.title')} description={settings.app_slug ? t('settings.webCore.github.descriptionWithApp') : t('settings.webCore.github.descriptionNoApp')}>
    {!settings.app_slug ? (
      <div className="flex flex-col items-start gap-2">
        {settings.can_manage ? <>
          <div className="grid w-full gap-1.5">
            <Label htmlFor="github-organization">{t('settings.webCore.github.organization')}</Label>
            <Input id="github-organization" value={organization} onChange={(event) => setOrganization(event.target.value)} placeholder={t('settings.webCore.github.organizationPlaceholder')} />
          </div>
          {!settings.key_configured ? <p role="alert" className="text-xs text-destructive">{t('settings.webCore.github.notReady')}</p> : null}
          <Button disabled={!settings.key_configured || register.isPending} onClick={() => void beginRegistration()}>{t('settings.webCore.github.register')}</Button>
          {register.isError ? <p role="alert" className="text-xs text-destructive">{register.error instanceof Error ? register.error.message : t('settings.webCore.github.registrationFailed')}</p> : null}
        </> : <p className="text-sm text-muted-foreground">{t('settings.webCore.github.askRegister')}</p>}
      </div>
    ) : <div className="flex flex-col items-start gap-3">
      {settings.needs_recreate ? <div role="alert" className="flex w-full flex-col items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5">
        <p className="text-sm text-foreground">{t('settings.webCore.github.oldApp')}</p>
        {settings.can_manage ? <>
          <UpgradeGithubApp workspaceId={workspace.id} keyConfigured={settings.key_configured} />
          <p className="text-xs text-muted-foreground">{t('settings.webCore.github.recreateNote')}</p>
          <Button variant="outline" disabled={!settings.key_configured || register.isPending} onClick={() => void beginRegistration()}>{t('settings.webCore.github.recreate')}</Button>
          {register.isError ? <p className="text-xs text-destructive">{register.error instanceof Error ? register.error.message : t('settings.webCore.github.registrationFailed')}</p> : null}
        </> : <p className="text-xs text-muted-foreground">{t('settings.webCore.github.askUpgrade')}</p>}
      </div> : null}
      <p className="text-sm text-foreground">{t('settings.webCore.github.app', { slug: settings.app_slug })}</p>
      {settings.can_manage && settings.install_url ? <Button variant="outline" onClick={() => window.location.assign(settings.install_url!)}>{t('settings.webCore.github.install')}</Button> : null}
      <div className="w-full">
        <p className="mb-2 text-sm font-medium">{t('settings.webCore.github.installedRepositories')}</p>
        {settings.repositories.length > 0 ? (
          <ul aria-label={t('settings.webCore.github.installedRepositories')} className="grid gap-2">
            {settings.repositories.map((item) => <li key={`${item.installation_id}:${item.repository}`} className="rounded-md border px-3 py-2 text-sm">{item.repository}</li>)}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{t('settings.webCore.github.noRepositories')}</p>}
      </div>
    </div>}
  </SettingsCard>
}


/** Adds the OAuth client to an app from before PR review, so its installations and project connections stay. */
function UpgradeGithubApp({ workspaceId, keyConfigured }: { workspaceId: string; keyConfigured: boolean }) {
  const { t } = useTranslation()
  const save = useSaveGithubAppClient(workspaceId)
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const callbackUrl = `${window.location.origin}/api/v1/integrations/github/user/callback`
  return <form className="grid w-full gap-2" onSubmit={(event) => { event.preventDefault(); save.mutate({ client_id: clientId.trim(), client_secret: clientSecret.trim() }) }}>
    <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
      <li>{t('settings.webCore.github.upgrade.stepOpen')}</li>
      <li>{t('settings.webCore.github.upgrade.stepCallback')} <code className="break-all rounded bg-muted px-1 text-xs">{callbackUrl}</code></li>
      <li>{t('settings.webCore.github.upgrade.stepPermissions')}</li>
      <li>{t('settings.webCore.github.upgrade.stepEvents')}</li>
      <li>{t('settings.webCore.github.upgrade.stepSecret')}</li>
      <li>{t('settings.webCore.github.upgrade.stepAccept')}</li>
    </ol>
    <div className="grid gap-1.5">
      <Label htmlFor="github-client-id">{t('settings.webCore.github.clientId')}</Label>
      <Input id="github-client-id" value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />
    </div>
    <div className="grid gap-1.5">
      <Label htmlFor="github-client-secret">{t('settings.webCore.github.clientSecret')}</Label>
      <Input id="github-client-secret" type="password" value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} autoComplete="off" />
    </div>
    <div><Button type="submit" disabled={!keyConfigured || save.isPending || !clientId.trim() || !clientSecret.trim()}>{t('settings.webCore.github.upgrade.button')}</Button></div>
    {save.isError ? <p className="text-xs text-destructive">{save.error instanceof Error ? save.error.message : t('settings.webCore.github.upgrade.failed')}</p> : null}
  </form>
}
