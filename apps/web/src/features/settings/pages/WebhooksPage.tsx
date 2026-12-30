import { toast } from 'sonner'
import { useState, type FormEvent } from 'react'
import { Copy, Global } from 'reicon-react'
import { ApiProblem } from '@orbit/api/problem'
import type { WebhookDelivery, WebhookEventType, WebhookSubscription } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { ProjectPicker } from '@/components/common/ScopeAccess'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingText } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { relativeTime } from '@/lib/format'
import { useProjects } from '@/features/tasks/api/projects'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { RequiredMark, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCreateWebhook, useDeleteWebhook, useRetryWebhookDelivery, useRotateWebhookSecret, useUpdateWebhook, useWebhookDeliveries, useWebhooks } from '@/features/settings/api/webhooks'
import { writeClipboard } from '@/lib/clipboard'
import { i18n, useTranslation } from '@/lib/i18n'

const EVENT_TYPES: { value: WebhookEventType; label: string }[] = [
  { value: 'task.created', label: i18n.t('settings.webIntegrations.webhooks.events.created') },
  { value: 'task.updated', label: i18n.t('settings.webIntegrations.webhooks.events.updated') },
  { value: 'task.deleted', label: i18n.t('settings.webIntegrations.webhooks.events.deleted') },
]

const FIELD_MESSAGE_KEYS: Record<string, string> = {
  name: 'settings.webIntegrations.webhooks.validation.name',
  url: 'settings.webIntegrations.webhooks.validation.url',
  event_types: 'settings.webIntegrations.webhooks.validation.eventTypes',
  project_ids: 'settings.webIntegrations.webhooks.validation.projectIds',
}

function failure(error: unknown, fallback: string) {
  if (!(error instanceof ApiProblem)) return fallback
  if (error.code === 'validation_failed') {
    const key = FIELD_MESSAGE_KEYS[error.detail]
    return key ? i18n.t(key) : fallback
  }
  if (error.code === 'app_key_missing') return error.detail
  return fallback
}

const STATE_BADGES: Record<string, { label: string; variant: 'secondary' | 'outline' | 'destructive' | 'default' }> = {
  pending: { label: i18n.t('settings.webIntegrations.webhooks.state.pending'), variant: 'secondary' },
  succeeded: { label: i18n.t('settings.webIntegrations.webhooks.state.delivered'), variant: 'outline' },
  failed: { label: i18n.t('settings.webIntegrations.webhooks.state.failed'), variant: 'destructive' },
  cancelled: { label: i18n.t('settings.webIntegrations.webhooks.state.cancelled'), variant: 'secondary' },
}

export function WebhooksPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const canManage = useCan('integrations.manage')
  const webhooks = useWebhooks(workspace.id, canManage)
  const projectsQuery = useProjects(workspace.id, canManage)
  const projects = projectsQuery.data ?? []
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const updateWebhook = useUpdateWebhook(workspace.id)
  const deleteWebhook = useDeleteWebhook(workspace.id)
  const rotateSecret = useRotateWebhookSecret(workspace.id)
  const [editing, setEditing] = useState<WebhookSubscription | 'new'>()
  const [secret, setSecret] = useState<{ name: string; value: string }>()
  const [copied, setCopied] = useState(false)
  const [openDeliveries, setOpenDeliveries] = useState<string>()

  if (!canManage) return <SettingsCard title={t('settings.webIntegrations.webhooks.title')}><p className="m-0 text-muted-foreground">{t('settings.webIntegrations.webhooks.ownersOnly')}</p></SettingsCard>

  function showSecret(name: string, value: string) {
    setSecret({ name, value })
    setCopied(false)
  }

  async function rotate(webhook: WebhookSubscription) {
    if (!await confirmAction({ title: t('settings.webIntegrations.webhooks.rotateTitle', { name: webhook.name }), description: t('settings.webIntegrations.webhooks.rotateDescription'), confirmLabel: t('settings.webIntegrations.webhooks.rotate') })) return
    try {
      showSecret(webhook.name, await rotateSecret.mutateAsync(webhook.id))
    } catch (error) {
      toast.error(failure(error, t('settings.webIntegrations.webhooks.rotateError')))
    }
  }

  return <>
    <SettingsCard title={t('settings.webIntegrations.webhooks.title')} description={t('settings.webIntegrations.webhooks.description')} actions={<Button type="button" onClick={() => setEditing('new')}>{t('settings.webIntegrations.webhooks.add')}</Button>}>
      {secret ? <div className="grid gap-2.5 rounded-lg border border-primary bg-primary/10 p-3 text-xs" role="status">
        <strong>{t('settings.webIntegrations.webhooks.secretCopyNow', { name: secret.name })}</strong>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 [overflow-wrap:anywhere] select-all">{secret.value}</code>
          <Button variant="outline" type="button" onClick={() => { void writeClipboard(secret.value).then(() => { setCopied(true); toast(t('settings.webIntegrations.webhooks.secretCopiedToast')) }, () => toast.error(t('settings.webIntegrations.webhooks.copySecretError'))) }}><Copy className="size-4" /> {copied ? t('settings.webIntegrations.webhooks.copied') : t('settings.webIntegrations.webhooks.copy')}</Button>
        </div>
      </div> : <p className="m-0 text-muted-foreground">{t('settings.webIntegrations.webhooks.checkHeaderBefore')} <code>webhook-signature</code> {t('settings.webIntegrations.webhooks.checkHeaderAfter')}</p>}
    </SettingsCard>
    <SettingsCard title={t('settings.webIntegrations.webhooks.subscriptions')} flush>
      <div className="flex flex-col divide-y">
        {webhooks.isPending ? <SettingsRow><LoadingText>{t('settings.webIntegrations.webhooks.loading')}</LoadingText></SettingsRow> : null}
        {webhooks.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.webhooks.loadError')}</SettingsRow> : null}
        {webhooks.data?.length === 0 ? <SettingsRow>{t('settings.webIntegrations.webhooks.empty')}</SettingsRow> : null}
        {webhooks.data?.map((webhook) => <div key={webhook.id} className="flex flex-col">
          <SettingsRow className="flex-nowrap">
            <RowIcon><Global /></RowIcon>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">{webhook.name}{webhook.enabled ? null : <Badge variant="secondary">{t('settings.webIntegrations.webhooks.off')}</Badge>}</span>
              <span className="truncate text-xs text-muted-foreground/70">{webhook.url}</span>
              <span className="text-xs text-muted-foreground/70">{webhook.event_types.join(', ')} · {webhook.project_ids.map((id) => projectNames.get(id) ?? t('settings.webIntegrations.webhooks.unavailableProject')).join(', ') || t('settings.webIntegrations.webhooks.noProjects')}</span>
            </div>
            <Switch aria-label={t('settings.webIntegrations.webhooks.sendEventsAria', { name: webhook.name })} checked={webhook.enabled} disabled={updateWebhook.isPending} onCheckedChange={(enabled) => updateWebhook.mutate({ webhookId: webhook.id, body: { enabled } }, { onError: (error) => toast.error(failure(error, t('settings.webIntegrations.webhooks.updateError'))) })} />
            <span className="flex gap-1">
              <Button variant="ghost" type="button" aria-expanded={openDeliveries === webhook.id} onClick={() => setOpenDeliveries(openDeliveries === webhook.id ? undefined : webhook.id)}>{t('settings.webIntegrations.webhooks.deliveries')}</Button>
              <Button variant="ghost" type="button" onClick={() => setEditing(webhook)}>{t('settings.webIntegrations.webhooks.edit')}</Button>
              <Button variant="ghost" type="button" disabled={rotateSecret.isPending} onClick={() => void rotate(webhook)}>{t('settings.webIntegrations.webhooks.rotateSecret')}</Button>
              <Button variant="ghost" type="button" disabled={deleteWebhook.isPending} onClick={async () => { if (await confirmAction({ title: t('settings.webIntegrations.webhooks.deleteTitle', { name: webhook.name }), description: t('settings.webIntegrations.webhooks.deleteDescription'), confirmLabel: t('settings.webIntegrations.webhooks.delete'), danger: true })) deleteWebhook.mutate(webhook.id, { onError: () => toast.error(t('settings.webIntegrations.webhooks.deleteError')) }) }}>{t('settings.webIntegrations.webhooks.delete')}</Button>
            </span>
          </SettingsRow>
          {openDeliveries === webhook.id ? <Deliveries workspaceId={workspace.id} webhookId={webhook.id} /> : null}
        </div>)}
      </div>
    </SettingsCard>
    {editing ? <WebhookDialog
      workspaceId={workspace.id}
      webhook={editing === 'new' ? undefined : editing}
      projects={projects}
      projectsLoading={projectsQuery.isPending}
      onClose={() => setEditing(undefined)}
      onCreated={(name, value) => showSecret(name, value)}
    /> : null}
  </>
}

function Deliveries({ workspaceId, webhookId }: { workspaceId: string; webhookId: string }) {
  const { t } = useTranslation()
  const deliveries = useWebhookDeliveries(workspaceId, webhookId)
  const retry = useRetryWebhookDelivery(workspaceId, webhookId)
  return <div className="border-t bg-muted/30 px-4 py-3 text-xs">
    {deliveries.isPending ? <LoadingText>{t('settings.webIntegrations.webhooks.loadingDeliveries')}</LoadingText> : null}
    {deliveries.isError ? <p className="m-0" role="alert">{t('settings.webIntegrations.webhooks.deliveriesLoadError')}</p> : null}
    {deliveries.data?.length === 0 ? <p className="m-0 text-muted-foreground">{t('settings.webIntegrations.webhooks.noDeliveries')}</p> : null}
    {deliveries.data?.length ? <table className="w-full border-collapse">
      <thead className="text-left text-muted-foreground">
        <tr><th className="py-1 pr-3 font-medium">{t('settings.webIntegrations.webhooks.table.event')}</th><th className="py-1 pr-3 font-medium">{t('settings.webIntegrations.webhooks.table.state')}</th><th className="py-1 pr-3 font-medium">{t('settings.webIntegrations.webhooks.table.attempts')}</th><th className="py-1 pr-3 font-medium">{t('settings.webIntegrations.webhooks.table.lastAnswer')}</th><th className="py-1 pr-3 font-medium">{t('settings.webIntegrations.webhooks.table.created')}</th><th /></tr>
      </thead>
      <tbody>
        {deliveries.data.map((delivery) => <DeliveryRow key={delivery.id} delivery={delivery} retrying={retry.isPending} onRetry={() => retry.mutate(delivery.id, { onError: () => toast.error(t('settings.webIntegrations.webhooks.retryError')) })} />)}
      </tbody>
    </table> : null}
  </div>
}

function DeliveryRow({ delivery, retrying, onRetry }: { delivery: WebhookDelivery; retrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation()
  const badge = STATE_BADGES[delivery.state] ?? { label: delivery.state, variant: 'secondary' as const }
  const answer = delivery.last_status != null ? `HTTP ${delivery.last_status}` : delivery.last_error ?? '—'
  return <tr className="border-t border-border/60">
    <td className="py-1.5 pr-3"><code>{delivery.event_type}</code></td>
    <td className="py-1.5 pr-3"><Badge variant={badge.variant}>{badge.label}</Badge></td>
    <td className="py-1.5 pr-3 tabular-nums">{delivery.attempt_count}</td>
    <td className="py-1.5 pr-3">{answer}</td>
    <td className="py-1.5 pr-3 text-muted-foreground">{relativeTime(delivery.created_at)}</td>
    <td className="py-1.5 text-right">{delivery.state === 'failed' || delivery.state === 'cancelled' ? <Button size="sm" variant="outline" type="button" disabled={retrying} onClick={onRetry}>{t('common.retry')}</Button> : null}</td>
  </tr>
}

function WebhookDialog({ workspaceId, webhook, projects, projectsLoading, onClose, onCreated }: {
  workspaceId: string
  webhook?: WebhookSubscription
  projects: { id: string; name: string }[]
  projectsLoading: boolean
  onClose: () => void
  onCreated: (name: string, secret: string) => void
}) {
  const { t } = useTranslation()
  const createWebhook = useCreateWebhook(workspaceId)
  const updateWebhook = useUpdateWebhook(workspaceId)
  const [name, setName] = useState(webhook?.name ?? '')
  const [url, setUrl] = useState(webhook?.url ?? '')
  const [eventTypes, setEventTypes] = useState<WebhookEventType[]>(webhook?.event_types ?? EVENT_TYPES.map((event) => event.value))
  const [projectIds, setProjectIds] = useState<string[]>(webhook?.project_ids ?? [])
  const [enabled, setEnabled] = useState(webhook?.enabled ?? true)
  const [error, setError] = useState<string>()
  const pending = createWebhook.isPending || updateWebhook.isPending
  const ready = name.trim() !== '' && url.trim() !== '' && eventTypes.length > 0 && projectIds.length > 0

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) return
    const body = { name: name.trim(), url: url.trim(), event_types: eventTypes, project_ids: projectIds, enabled }
    setError(undefined)
    try {
      if (webhook) {
        await updateWebhook.mutateAsync({ webhookId: webhook.id, body })
      } else {
        const created = await createWebhook.mutateAsync(body)
        onCreated(created.name, created.signing_secret)
      }
      onClose()
    } catch (caught) {
      setError(failure(caught, webhook ? t('settings.webIntegrations.webhooks.saveError') : t('settings.webIntegrations.webhooks.createError')))
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{webhook ? t('settings.webIntegrations.webhooks.dialog.editTitle', { name: webhook.name }) : t('settings.webIntegrations.webhooks.add')}</DialogTitle>
        <DialogDescription>{webhook ? t('settings.webIntegrations.webhooks.dialog.editDescription') : t('settings.webIntegrations.webhooks.dialog.addDescription')}</DialogDescription>
      </DialogHeader>
      <form id="webhook-form" className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <Field><FieldLabel htmlFor="webhook-name">{t('settings.webIntegrations.webhooks.dialog.name')} <RequiredMark /></FieldLabel><Input id="webhook-name" value={name} maxLength={100} onChange={(event) => setName(event.target.value)} placeholder={t('settings.webIntegrations.webhooks.dialog.namePlaceholder')} /></Field>
        <Field><FieldLabel htmlFor="webhook-url">{t('settings.webIntegrations.webhooks.dialog.url')} <RequiredMark /></FieldLabel><Input id="webhook-url" type="url" value={url} maxLength={2048} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/orbit-webhook" /></Field>
        <div role="group" aria-labelledby="webhook-events" className="grid gap-3">
          <span id="webhook-events" className="text-sm font-medium">{t('settings.webIntegrations.webhooks.dialog.events')} <RequiredMark /></span>
          {EVENT_TYPES.map((option) => <Label key={option.value} className="flex items-center gap-2">
            <Checkbox checked={eventTypes.includes(option.value)} onCheckedChange={(checked) => setEventTypes(checked ? [...eventTypes, option.value] : eventTypes.filter((other) => other !== option.value))} />
            {option.label}
          </Label>)}
        </div>
        <div className="grid gap-3">
          <span className="text-sm font-medium">{t('settings.webIntegrations.webhooks.dialog.projects')} <RequiredMark /></span>
          <ProjectPicker id="webhook-projects" projects={projects} selected={projectIds} onChange={setProjectIds} empty={projectsLoading ? t('settings.webIntegrations.webhooks.dialog.loadingProjects') : projects.length ? undefined : t('settings.webIntegrations.webhooks.dialog.noProjects')} />
        </div>
        <Label className="flex items-center gap-2"><Switch checked={enabled} onCheckedChange={setEnabled} /> {t('settings.webIntegrations.webhooks.dialog.sendEvents')}</Label>
        {error ? <p className="m-0 text-destructive" role="alert">{error}</p> : null}
      </form>
      <DialogFooter>
        <Button variant="outline" type="button" onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" form="webhook-form" disabled={pending || !ready}>{webhook ? t('common.save') : t('settings.webIntegrations.webhooks.add')}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
