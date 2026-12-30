import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { InfoTip } from '@/components/common/InfoTip'
import { LoadingScreen } from '@/components/common/LoadingScreen'
import { AccessPicker, ProjectPicker, type ScopeResource } from '@/components/common/ScopeAccess'
import { AuthBrand, AuthCard } from '@/features/auth/components/AuthForm'
import { currentUserQueryOptions } from '@/features/auth/api'
import { createApiClient } from '@/api/client'
import { oauthRequest, type OAuthConsent } from '@/features/auth/oauth'
import { loginPath } from '@/features/auth/returnTo'
import { LoadingText } from '@/components/ui/spinner'
import { writeClipboard } from '@/lib/clipboard'
import { useTranslation } from '@/lib/i18n'

// Anonymous consent sessions must not trigger the app-wide /login redirect.
const consentClient = createApiClient()

// What the connection may use in one workspace: all projects, or the selected ones.
type Pick = { selected: string[]; all: boolean }
const NO_PICK: Pick = { selected: [], all: false }

type Scope = 'tasks:write' | 'docs:read' | 'docs:write' | 'chat:read' | 'mail:read' | 'mail:write'

export function OAuthConsentPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  // Task read access comes with every grant, and chat has no write scope.
  const resources: ScopeResource<Scope>[] = [
    { name: t('auth.oauthConsent.tasksName'), hint: t('auth.oauthConsent.tasksHint'), write: 'tasks:write' },
    { name: t('auth.oauthConsent.docsName'), hint: t('auth.oauthConsent.docsHint'), read: 'docs:read', write: 'docs:write' },
    { name: t('auth.oauthConsent.chatName'), hint: t('auth.oauthConsent.chatHint'), read: 'chat:read' },
    { name: t('auth.oauthConsent.mailName'), hint: t('auth.oauthConsent.mailHint'), read: 'mail:read', write: 'mail:write' },
  ]
  const tasksName = t('auth.oauthConsent.tasksName')
  const request = params.get('request') ?? ''
  const user = useQuery(currentUserQueryOptions(consentClient))
  const [remote, setRemote] = useState(false)
  const [callback, setCallback] = useState<{ url: string; approved: boolean } | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  // A workspace is in the connection when it has an entry here.
  const [picks, setPicks] = useState<Record<string, Pick>>({})
  const [scopes, setScopes] = useState<Scope[]>([])
  const consent = useQuery({
    queryKey: ['oauth-consent', request, user.data?.id],
    queryFn: () => oauthRequest<OAuthConsent>(`/api/v1/oauth/consent/${encodeURIComponent(request)}`),
    enabled: Boolean(user.data) && /^[A-Za-z0-9_-]{43}$/.test(request),
    retry: false,
    refetchOnWindowFocus: false,
  })
  const workspaces = consent.data?.workspaces ?? []
  // A single workspace needs no picker.
  const chosen = workspaces.length === 1 ? workspaces : workspaces.filter(({ id }) => id in picks)
  const pickOf = (id: string) => picks[id] ?? NO_PICK
  const setPick = (id: string, change: Partial<Pick>) => setPicks((current) => ({ ...current, [id]: { ...(current[id] ?? NO_PICK), ...change } }))
  const toggleWorkspace = (id: string, on: boolean) => setPicks((current) => {
    const { [id]: _removed, ...rest } = current
    return on ? { ...rest, [id]: NO_PICK } : rest
  })
  const approve = useMutation({
    mutationFn: async (approved: boolean) => {
      const result = await oauthRequest<{ redirect_uri: string }>(`/api/v1/oauth/consent/${encodeURIComponent(request)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrf_token: consent.data?.csrf_token, approved, workspaces: approved ? chosen.map(({ id }) => ({ workspace_id: id, project_ids: pickOf(id).all ? [] : pickOf(id).selected, all_projects: pickOf(id).all })) : [], scopes }),
      })
      if (remote) setCallback({ url: result.redirect_uri, approved })
      else window.location.assign(result.redirect_uri)
    },
  })
  async function copyCallback() {
    if (!callback) return
    try {
      await writeClipboard(callback.url)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }
  if (callback) return <AuthCard><div className="grid gap-5">
    <AuthBrand />
    <h1 className="text-xl font-semibold">{callback.approved ? t('auth.oauthConsent.completeTitle') : t('auth.oauthConsent.deniedTitle')}</h1>
    <p className="text-sm text-muted-foreground">{t('auth.oauthConsent.callbackHelp')}</p>
    {callback.approved ? <p className="text-sm text-muted-foreground">{t('auth.oauthConsent.codeExpiry')}</p> : null}
    <Label htmlFor="callback-url">{t('auth.oauthConsent.callbackUrlLabel')}</Label>
    <textarea id="callback-url" readOnly value={callback.url} rows={4} className="w-full rounded-md border border-input bg-background p-3 font-mono text-xs break-all" onFocus={(event) => event.currentTarget.select()} />
    <Button onClick={() => void copyCallback()}>{t('auth.oauthConsent.copyCallback')}</Button>
    <p role="status" className="text-sm text-muted-foreground">{copyState === 'copied' ? t('auth.oauthConsent.copied') : copyState === 'failed' ? t('auth.oauthConsent.copyFailed') : t('auth.oauthConsent.keepPageOpen')}</p>
  </div></AuthCard>
  if (user.isPending) return <LoadingScreen />
  if (user.data === null) return <Navigate to={loginPath(`/oauth/consent?request=${request}`)} replace />
  const complete = chosen.length > 0 && chosen.every(({ id }) => pickOf(id).all || (pickOf(id).selected.length > 0 && pickOf(id).selected.length <= 100))
  return <AuthCard><div className="grid gap-5">
    <AuthBrand />
    <h1 className="text-xl font-semibold">{t('auth.oauthConsent.title')}</h1>
    {user.isError || consent.isError || !/^[A-Za-z0-9_-]{43}$/.test(request) ? <p role="alert">{t('auth.oauthConsent.requestUnavailable')}</p> : consent.data ? <>
      <p><strong>{consent.data.client_name}</strong> {t('auth.oauthConsent.wantsAccess')}</p>
      <p className="text-sm text-muted-foreground">{t('auth.oauthConsent.signedInAs', { name: user.data?.display_name })}</p>
      {workspaces.length > 1 ? <div role="group" aria-labelledby="consent-workspaces" className="grid gap-3">
        <span id="consent-workspaces" className="text-sm font-medium">{t('auth.oauthConsent.workspaces')}</span>
        {workspaces.map(({ id, name }) => <Label key={id} className="flex items-center gap-2">
          <Checkbox checked={id in picks} onCheckedChange={(checked) => toggleWorkspace(id, Boolean(checked))} />
          {name}
        </Label>)}
      </div> : workspaces.length ? <p className="text-sm">{t('auth.oauthConsent.workspaceLabel')} <strong>{workspaces[0].name}</strong></p> : <p className="text-sm text-muted-foreground">{t('auth.oauthConsent.noWorkspaces')}</p>}
      {workspaces.length ? <AccessPicker id="consent-access" resources={resources.map((resource) => resource.name === tasksName ? { ...resource, details: <div className="grid gap-4">
        {chosen.length ? chosen.map(({ id, name }) => {
          const projects = consent.data?.projects.filter((project) => project.workspace_id === id) ?? []
          return <div key={id} className="grid gap-2">
            {workspaces.length > 1 ? <p className="text-sm font-medium">{name}</p> : null}
            <ProjectPicker id={`consent-projects-${id}`} projects={projects} selected={pickOf(id).selected} onChange={(selected) => setPick(id, { selected })} all={pickOf(id).all} onAllChange={(all) => setPick(id, { all })} empty={!projects.length ? t('auth.oauthConsent.noProjects') : undefined} />
          </div>
        }) : <p className="text-sm text-muted-foreground">{t('auth.oauthConsent.selectWorkspace')}</p>}
      </div> } : resource)} scopes={scopes} onChange={setScopes} /> : null}
      {workspaces.length ? <div className="flex items-center gap-1.5">
        <Label className="flex items-center gap-2">
          <Checkbox checked={remote} disabled={approve.isPending} onCheckedChange={(checked) => setRemote(Boolean(checked))} />
          {t('auth.oauthConsent.remote')}
        </Label>
        <InfoTip text={t('auth.oauthConsent.remoteTip')} />
      </div> : null}
      {approve.isError ? <p role="alert" className="text-sm text-destructive">{approve.error.message}</p> : null}
      <div className="flex gap-3">
        <Button variant="outline" disabled={approve.isPending} onClick={() => approve.mutate(false)}>{t('auth.oauthConsent.deny')}</Button>
        {workspaces.length ? <Button disabled={!complete || approve.isPending} onClick={() => approve.mutate(true)}>{scopes.length ? t('auth.oauthConsent.allowSelected') : t('auth.oauthConsent.allowRead')}</Button> : null}
      </div>
      {workspaces.length ? <p className="text-xs text-muted-foreground">{t('auth.oauthConsent.redirectPrefix')} <strong className="break-words font-medium text-foreground">{consent.data.redirect_to}</strong>.</p> : null}
    </> : <p><LoadingText>{t('auth.oauthConsent.loading')}</LoadingText></p>}
  </div></AuthCard>
}
