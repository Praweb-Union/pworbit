import { toast } from 'sonner'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Copy, Key } from 'reicon-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { McpServerCards } from '@/features/settings/pages/AgenticPage'
import { OAuthConnections } from '@/features/auth/components/OAuthConnections'
import { confirmAction } from '@/components/common/confirmAction'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldContent, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { relativeTime, shortDate } from '@/lib/format'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { useProjects } from '@/features/tasks/api/projects'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { AccessPicker, ProjectPicker, type ScopeResource } from '@/components/common/ScopeAccess'
import { FieldGrid, RequiredMark, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useApiTokens, useCreateApiToken, useRevokeApiToken } from '@/features/settings/api/apiTokens'
import type { ApiTokenScope } from '@orbit/api/generated/types.gen'
import { LoadingText } from '@/components/ui/spinner'
import { writeClipboard } from '@/lib/clipboard'
import { i18n, useTranslation } from '@/lib/i18n'

const EXPIRATION_OPTIONS = [
  { value: 'never', label: i18n.t('settings.webIntegrations.api.expiration.never') },
  { value: '7', label: i18n.t('settings.webIntegrations.api.expiration.days7') },
  { value: '30', label: i18n.t('settings.webIntegrations.api.expiration.days30') },
  { value: '90', label: i18n.t('settings.webIntegrations.api.expiration.days90') },
  { value: '365', label: i18n.t('settings.webIntegrations.api.expiration.year') },
] as const

type ExpirationValue = typeof EXPIRATION_OPTIONS[number]['value']

/** An export scope stands alone on a personal token, so it is a kind of token, not an access level. */
const TOKEN_KINDS = [
  { value: 'access', label: i18n.t('settings.webIntegrations.api.kind.access'), description: i18n.t('settings.webIntegrations.api.kind.accessDesc') },
  { value: 'workspace:export', label: i18n.t('settings.webIntegrations.api.kind.workspaceExport'), description: i18n.t('settings.webIntegrations.api.kind.workspaceExportDesc') },
  { value: 'workspace:export:personal', label: i18n.t('settings.webIntegrations.api.kind.personalExport'), description: i18n.t('settings.webIntegrations.api.kind.personalExportDesc') },
] as const

type TokenKind = typeof TOKEN_KINDS[number]['value']

function tokenResources(serviceAccount: boolean, projects: ReactNode): ScopeResource<ApiTokenScope>[] {
  return [
    { name: i18n.t('settings.webIntegrations.api.resources.tasks'), hint: i18n.t('settings.webIntegrations.api.resources.tasksHint'), read: 'tasks:read', write: 'tasks:write', details: projects },
    { name: i18n.t('settings.webIntegrations.api.resources.docs'), hint: i18n.t('settings.webIntegrations.api.resources.docsHint'), read: 'docs:read', write: 'docs:write', disabled: serviceAccount },
    { name: i18n.t('settings.webIntegrations.api.resources.chat'), hint: i18n.t('settings.webIntegrations.api.resources.chatHint'), read: 'chat:read', disabled: serviceAccount },
    { name: i18n.t('settings.webIntegrations.api.resources.mail'), hint: i18n.t('settings.webIntegrations.api.resources.mailHint'), read: 'mail:read', write: 'mail:write', disabled: serviceAccount },
  ]
}


function isExpired(expiresAt?: string | null) {
  return expiresAt != null && new Date(expiresAt).getTime() <= Date.now()
}

/** Workspace settings → API & MCP: the MCP address, client setup, this workspace's API tokens and the connected apps. */
export function ApiMcpPage() {
  const { t } = useTranslation()
  return <>
    <McpServerCards tokens={<>{t('settings.webIntegrations.api.mcpNote')}</>} />
    <ApiTokens />
    <OAuthConnections />
  </>
}

function ApiTokens() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const canManage = useCan('api_tokens.manage')
  const canExportPersonal = useCan('workspace.export_personal')
  const tokens = useApiTokens(workspace.id, canManage || canExportPersonal)
  const projectsQuery = useProjects(workspace.id, canManage)
  const projects = projectsQuery.data ?? []
  const revokeToken = useRevokeApiToken(workspace.id)
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const [creating, setCreating] = useState(false)
  const [issuedToken, setIssuedToken] = useState<string>()
  const [copied, setCopied] = useState(false)

  if (!canManage && !canExportPersonal) return <SettingsCard title={t('settings.webIntegrations.api.tokens.title')}><p className="m-0 text-muted-foreground">{t('settings.webIntegrations.api.tokens.ownersOnly')}</p></SettingsCard>

  return <SettingsCard title={t('settings.webIntegrations.api.tokens.title')} description={canManage ? t('settings.webIntegrations.api.tokens.description') : t('settings.webIntegrations.api.tokens.descriptionPersonal')} actions={<Button type="button" onClick={() => setCreating(true)}>{t('settings.webIntegrations.api.tokens.create')}</Button>} flush>
    {issuedToken ? <div className="m-4 grid gap-2.5 rounded-lg border border-primary bg-primary/10 p-3 text-xs" role="status"><strong>{t('settings.webIntegrations.api.tokens.copyNow')}</strong><div className="flex items-center gap-2"><code className="min-w-0 flex-1 [overflow-wrap:anywhere] select-all">{issuedToken}</code><Button variant="outline" type="button" onClick={() => { void writeClipboard(issuedToken).then(() => { setCopied(true); toast(t('settings.webIntegrations.api.tokens.copiedToast')) }, () => toast.error(t('settings.webIntegrations.api.tokens.copyError'))) }}><Copy className="size-4" /> {copied ? t('settings.webIntegrations.api.tokens.copied') : t('settings.webIntegrations.api.tokens.copy')}</Button></div></div> : null}
    <div className={issuedToken ? 'flex flex-col divide-y border-t' : 'flex flex-col divide-y'}>
      {tokens.isPending ? <SettingsRow><LoadingText>{t('settings.webIntegrations.api.tokens.loading')}</LoadingText></SettingsRow> : null}
      {tokens.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.api.tokens.loadError')}</SettingsRow> : null}
      {tokens.data?.length === 0 ? <SettingsRow>{t('settings.webIntegrations.api.tokens.empty')}</SettingsRow> : null}
      {tokens.data?.map((token) => <SettingsRow className="flex-nowrap" key={token.id}>
        <RowIcon><Key /></RowIcon>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground">{token.name}{isExpired(token.expires_at) ? <Badge variant="destructive">{t('settings.webIntegrations.api.tokens.expired')}</Badge> : null}</span><span className="text-xs text-muted-foreground/70">{token.service_account_name ? t('settings.webIntegrations.api.tokens.serviceAccount', { name: token.service_account_name }) : t('settings.webIntegrations.api.tokens.personal')} · <code>{token.token_prefix}…</code> · {token.all_projects ? `${t('settings.webIntegrations.api.tokens.allProjects')} · ` : token.project_ids.length ? `${token.project_ids.map((id) => projectNames.get(id) ?? t('settings.webIntegrations.api.tokens.unavailableProject')).join(', ')} · ` : null}{token.expires_at ? `${isExpired(token.expires_at) ? t('settings.webIntegrations.api.tokens.expiredLower') : t('settings.webIntegrations.api.tokens.expires')} ${shortDate(token.expires_at)}` : t('settings.webIntegrations.api.tokens.neverExpires')} · {t('settings.webIntegrations.api.tokens.created', { time: relativeTime(token.created_at) })}</span></div>
          {/* Phones have no room beside the text, so the badges go under it, as in the mobile app. */}
          <span className="flex flex-wrap gap-1">{token.scopes.map((scope) => <Badge variant="secondary" key={scope}>{scope}</Badge>)}</span>
        </div>
        <Button variant="ghost" type="button" disabled={revokeToken.isPending} onClick={async () => { if (await confirmAction({ title: t('settings.webIntegrations.api.tokens.revokeTitle', { name: token.name }), description: t('settings.webIntegrations.api.tokens.revokeDescription'), confirmLabel: t('settings.webIntegrations.api.tokens.revoke'), danger: true })) revokeToken.mutate(token.id) }}>{t('settings.webIntegrations.api.tokens.revoke')}</Button>
      </SettingsRow>)}
    </div>
    {creating ? <CreateTokenDialog canManage={canManage} projects={projects} projectsLoading={projectsQuery.isPending} onClose={() => setCreating(false)} onCreated={(token) => { setIssuedToken(token); setCopied(false) }} /> : null}
  </SettingsCard>
}

function CreateTokenDialog({ canManage, projects, projectsLoading, onClose, onCreated }: {
  canManage: boolean
  projects: { id: string; name: string }[]
  projectsLoading: boolean
  onClose: () => void
  onCreated: (token: string) => void
}) {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const createToken = useCreateApiToken(workspace.id)
  const [name, setName] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [allProjects, setAllProjects] = useState(false)
  const [scopes, setScopes] = useState<ApiTokenScope[]>(['tasks:read'])
  const [chosenKind, setKind] = useState<TokenKind>('access')
  const kind: TokenKind = canManage ? chosenKind : 'workspace:export:personal'
  const [serviceAccount, setServiceAccount] = useState(false)
  const [expiration, setExpiration] = useState<ExpirationValue>('never')

  const access = kind === 'access'
  const kindDescription = TOKEN_KINDS.find((option) => option.value === kind)?.description
  // Projects only limit task access, so a token without a task scope needs none.
  const taskScope = access && scopes.some((scope) => scope.startsWith('tasks:'))
  const ready = name.trim() !== '' && (!access || (scopes.length > 0 && (!taskScope || allProjects || projectIds.length > 0)))

  // A service account has task access only, so selecting it drops the docs, chat, mail and webhook scopes.
  function selectServiceAccount(checked: boolean) {
    setServiceAccount(checked)
    if (!checked) return
    const taskScopes = scopes.filter((scope) => scope.startsWith('tasks:'))
    setScopes(taskScopes.length ? taskScopes : ['tasks:read'])
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    const issued = await createToken.mutateAsync({ name: name.trim(), projectIds: taskScope && !allProjects ? projectIds : [], allProjects: taskScope && allProjects, scopes: access ? scopes : [kind], serviceAccount: access && serviceAccount, expiresInDays: expiration === 'never' ? null : Number(expiration) })
    onCreated(issued.token)
    onClose()
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t('settings.webIntegrations.api.dialog.title')}</DialogTitle>
        <DialogDescription>{canManage ? t('settings.webIntegrations.api.dialog.description') : t('settings.webIntegrations.api.dialog.descriptionPersonal', { description: kindDescription ?? '' })}</DialogDescription>
      </DialogHeader>
      <form id="api-token-form" onSubmit={(event) => void submit(event).catch(() => undefined)}>
        <FieldGrid>
        <Field><FieldLabel htmlFor="api-token-name">{t('settings.webIntegrations.api.dialog.name')} <RequiredMark /></FieldLabel><Input id="api-token-name" autoFocus value={name} maxLength={100} onChange={(event) => setName(event.target.value)} placeholder={access ? t('settings.webIntegrations.api.dialog.namePlaceholder') : t('settings.webIntegrations.api.dialog.namePlaceholderImport')} /></Field>
        <Field>
          <FieldLabel htmlFor="api-token-expiration">{t('settings.webIntegrations.api.dialog.expiration')}</FieldLabel>
          {/* `items` lets Select.Value render the option label instead of the raw value. */}
          <Select items={EXPIRATION_OPTIONS} value={expiration} onValueChange={(value) => setExpiration(value as ExpirationValue)}>
            <SelectTrigger id="api-token-expiration" aria-label={t('settings.webIntegrations.api.dialog.expiration')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXPIRATION_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {canManage ? <Field className="min-[900px]:col-span-2">
          <FieldLabel htmlFor="api-token-kind" className="items-center gap-1.5">{t('settings.webIntegrations.api.dialog.tokenType')} {kindDescription ? <InfoTip text={kindDescription} /> : null}</FieldLabel>
          <Select items={TOKEN_KINDS} value={kind} onValueChange={(value) => setKind(value as TokenKind)}>
            <SelectTrigger id="api-token-kind" aria-label={t('settings.webIntegrations.api.dialog.tokenType')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TOKEN_KINDS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field> : null}
        {access ? <>
        {/* a choice card: the whole card toggles the checkbox and tints while checked */}
        <FieldLabel className="min-[900px]:col-span-2">
          <Field orientation="horizontal">
            <Checkbox checked={serviceAccount} onCheckedChange={selectServiceAccount} />
            <FieldContent>
              <FieldTitle className="gap-1.5">{t('settings.webIntegrations.api.dialog.serviceAccount')} <InfoTip text={t('settings.webIntegrations.api.dialog.serviceAccountTip')} /></FieldTitle>
            </FieldContent>
          </Field>
        </FieldLabel>
        <div className="min-[900px]:col-span-2">
          <AccessPicker id="api-token-access" resources={tokenResources(serviceAccount, taskScope ? <>
            <ProjectPicker id="api-token-projects" projects={projects} selected={projectIds} onChange={setProjectIds} all={allProjects} onAllChange={setAllProjects} empty={projectsLoading ? t('settings.webIntegrations.api.dialog.loadingProjects') : projects.length ? undefined : t('settings.webIntegrations.api.dialog.noProjects')} />
            {scopes.includes('tasks:write') ? <Label className="mt-3 flex items-start gap-2">
              <Checkbox className="mt-0.5" checked={scopes.includes('tasks:import')} onCheckedChange={(checked) => setScopes(checked ? [...scopes, 'tasks:import'] : scopes.filter((scope) => scope !== 'tasks:import'))} />
              <span className="grid gap-0.5">{t('settings.webIntegrations.api.dialog.importMode')}<span className="text-xs font-normal text-muted-foreground">{t('settings.webIntegrations.api.dialog.importModeDesc')}</span></span>
            </Label> : null}
          </> : null)} scopes={scopes} onChange={(next) => setScopes(next.includes('tasks:write') ? next : next.filter((scope) => scope !== 'tasks:import'))} />
          {serviceAccount ? null : <Label className="mt-3 flex items-center gap-2">
            <Checkbox checked={scopes.includes('webhooks:manage')} onCheckedChange={(checked) => setScopes(checked ? [...scopes, 'webhooks:manage'] : scopes.filter((scope) => scope !== 'webhooks:manage'))} />
            {t('settings.webIntegrations.api.dialog.manageWebhooks')} <InfoTip text={t('settings.webIntegrations.api.dialog.manageWebhooksTip')} />
          </Label>}
        </div>
        </> : null}
        {createToken.isError ? <p className="m-0 text-destructive min-[900px]:col-span-2" role="alert">{t('settings.webIntegrations.api.dialog.createError')}</p> : null}
        </FieldGrid>
      </form>
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" form="api-token-form" disabled={createToken.isPending || !ready}>{t('settings.webIntegrations.api.tokens.create')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
