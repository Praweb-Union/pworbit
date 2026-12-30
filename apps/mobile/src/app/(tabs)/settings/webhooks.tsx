import * as Clipboard from 'expo-clipboard'
import { useState } from 'react'
import { View } from 'react-native'

import { ConfirmDialog, type ConfirmRequest, Dialog } from '../../../components/settings/Dialog'
import { CheckRow, ProjectPicker } from '../../../components/settings/ProjectPicker'
import { Badge, FieldLabel, Note, RowIcon, SettingsCard, SettingsRow, SettingsShell, Toggle, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { relativeTime } from '../../../data/format'
import { deliveryAnswer, deliveryState, EVENT_TYPES, mayRetry, webhookFailure, webhookSummary, type WebhookDelivery, type WebhookEventType, type WebhookSubscription } from '../../../data/webhooks-api'
import { useRetryDelivery, useWebhookDeliveries, useWebhooks, useWebhookWrites } from '../../../hooks/webhooks'
import { useTranslation } from '../../../i18n'
import { useOrbit } from '../../../orbit-context'
import { useProjects } from '../../../queries'
import { Button, Input, Text } from '../../../ui'

function pluralKey(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  return mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
}

/** The web's Settings → Webhooks: signed task events to a URL, with each webhook's delivery log. */
export default function WebhooksScreen() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const canManage = workspace.permissions.includes('integrations.manage')
  const webhooks = useWebhooks(canManage)
  return (
    <SettingsShell title={t('settings.mobileData.settingsTitle')} nav={WORKSPACE_NAV} onRefresh={canManage ? () => webhooks.refetch() : undefined}>
      {canManage ? (
        <Webhooks />
      ) : (
        <SettingsCard title={t('settings.mobileData.webhooks.title')}>
          <Text className="text-[14px] leading-[20px] text-muted-foreground">{t('settings.mobileData.webhooks.manageDenied')}</Text>
        </SettingsCard>
      )}
    </SettingsShell>
  )
}

function Webhooks() {
  const { t } = useTranslation()
  const webhooks = useWebhooks(true)
  const projectsQuery = useProjects()
  const projects = projectsQuery.data ?? []
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const { update, remove, rotate } = useWebhookWrites()
  const [editing, setEditing] = useState<WebhookSubscription | 'new'>()
  const [secret, setSecret] = useState<{ name: string; value: string }>()
  const [copied, setCopied] = useState<'copied' | 'failed'>()
  const [openDeliveries, setOpenDeliveries] = useState<string>()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // the web's toasts: the last write that failed
  const [problem, setProblem] = useState<string>()

  const showSecret = (name: string, value: string) => {
    setSecret({ name, value })
    setCopied(undefined)
  }
  const failed = (fallback: string) => (error: unknown) => setProblem(webhookFailure(error, fallback))
  const status = webhooks.isPending ? t('settings.mobileData.webhooks.loading') : webhooks.isError ? t('settings.mobileData.webhooks.loadError') : webhooks.data.length === 0 ? t('settings.mobileData.webhooks.empty') : null

  return (
    <>
      <SettingsCard
        title={t('settings.mobileData.webhooks.title')}
        description={t('settings.mobileData.webhooks.description')}
        actions={<Button label={t('settings.mobileData.webhooks.add')} onPress={() => setEditing('new')} />}
      >
        <View className="gap-3">
          {secret ? (
            <View accessibilityLiveRegion="polite" className="gap-2.5 rounded-lg border border-primary bg-primary/10 p-3">
              <Text className="font-noto-semibold text-[12px] leading-[16px]">{t('settings.mobileData.webhooks.copySecretNotice', { name: secret.name })}</Text>
              <View className="flex-row items-center gap-2">
                <Text selectable className="min-w-0 flex-1 font-mono text-[12px] leading-[16px]">
                  {secret.value}
                </Text>
                <Button
                  label={copied === 'copied' ? t('settings.mobileData.action.copied') : t('settings.mobileData.action.copy')}
                  icon="copy"
                  variant="outline"
                  onPress={() => void Clipboard.setStringAsync(secret.value).then((done) => setCopied(done ? 'copied' : 'failed'), () => setCopied('failed'))}
                />
              </View>
              {copied === 'failed' ? <Note error>{t('settings.mobileData.webhooks.copySecretError')}</Note> : null}
            </View>
          ) : (
            <Text className="text-[14px] leading-[20px] text-muted-foreground">
              {t('settings.mobileData.webhooks.signatureHintBefore')}<Text className="font-mono text-[13px] text-muted-foreground">webhook-signature</Text>{t('settings.mobileData.webhooks.signatureHintAfter')}
            </Text>
          )}
          {problem ? <Note error>{problem}</Note> : null}
        </View>
      </SettingsCard>
      <SettingsCard title={t('settings.mobileData.webhooks.subscriptions')} flush>
        {status ? (
          <SettingsRow first>
            {webhooks.isPending ? <Note loading>{status}</Note> : <Text className={`text-[14px] leading-[20px] ${webhooks.isError ? 'text-destructive' : 'text-foreground'}`}>{status}</Text>}
          </SettingsRow>
        ) : null}
        {webhooks.data?.map((webhook, index) => (
          <View key={webhook.id} className={index === 0 ? '' : 'border-t border-border'}>
            <SettingsRow first>
              <RowIcon icon="global" />
              <View className="min-w-0 flex-1 gap-0.5">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="font-noto-medium text-[13px] text-foreground">{webhook.name}</Text>
                  {webhook.enabled ? null : <Badge label={t('settings.mobileData.webhooks.off')} tone="secondary" />}
                </View>
                <Text numberOfLines={1} className="text-[12px] text-muted-foreground/70">
                  {webhook.url}
                </Text>
                <Text className="text-[12px] text-muted-foreground/70">{webhookSummary(webhook, projectNames)}</Text>
              </View>
              <Toggle
                label={t('settings.mobileData.webhooks.sendEventsTo', { name: webhook.name })}
                value={webhook.enabled}
                disabled={update.isPending}
                onChange={(enabled) => {
                  setProblem(undefined)
                  update.mutate({ webhookId: webhook.id, body: { enabled } }, { onError: failed(t('settings.mobileData.webhooks.changeError')) })
                }}
              />
            </SettingsRow>
            {/* the web's row buttons sit beside the text; a phone row has no room, so they wrap under it */}
            <View className="flex-row flex-wrap gap-1 px-3 pb-2">
              <Button label={openDeliveries === webhook.id ? t('settings.mobileData.webhooks.hideDeliveries') : t('settings.mobileData.webhooks.deliveries')} variant="ghost" onPress={() => setOpenDeliveries(openDeliveries === webhook.id ? undefined : webhook.id)} />
              <Button label={t('settings.mobileData.action.edit')} variant="ghost" onPress={() => setEditing(webhook)} />
              <Button
                label={t('settings.mobileData.webhooks.rotateSecret')}
                variant="ghost"
                disabled={rotate.isPending}
                onPress={() =>
                  setConfirm({
                    title: t('settings.mobileData.webhooks.rotateTitle', { name: webhook.name }),
                    description: t('settings.mobileData.webhooks.rotateDescription'),
                    confirmLabel: t('settings.mobileData.webhooks.rotate'),
                    onConfirm: () => {
                      setProblem(undefined)
                      rotate.mutate(webhook.id, { onSuccess: (value) => showSecret(webhook.name, value), onError: failed(t('settings.mobileData.webhooks.rotateError')) })
                    },
                  })
                }
              />
              <Button
                label={t('settings.mobileData.action.delete')}
                variant="ghost"
                disabled={remove.isPending}
                onPress={() =>
                  setConfirm({
                    title: t('settings.mobileData.webhooks.deleteTitle', { name: webhook.name }),
                    description: t('settings.mobileData.webhooks.deleteDescription'),
                    confirmLabel: t('settings.mobileData.action.delete'),
                    danger: true,
                    onConfirm: () => {
                      setProblem(undefined)
                      remove.mutate(webhook.id, { onError: () => setProblem(t('settings.mobileData.webhooks.deleteError')) })
                    },
                  })
                }
              />
            </View>
            {openDeliveries === webhook.id ? <Deliveries webhookId={webhook.id} /> : null}
          </View>
        ))}
      </SettingsCard>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      {editing ? (
        <WebhookDialog
          webhook={editing === 'new' ? undefined : editing}
          projects={projects}
          projectsLoading={projectsQuery.isPending}
          onClose={() => setEditing(undefined)}
          onCreated={showSecret}
        />
      ) : null}
    </>
  )
}

/** The web's delivery table as a list: a phone has no room for its six columns. */
function Deliveries({ webhookId }: { webhookId: string }) {
  const { t } = useTranslation()
  const deliveries = useWebhookDeliveries(webhookId)
  const retry = useRetryDelivery(webhookId)
  return (
    <View className="gap-2 border-t border-border bg-muted/30 px-4 py-3">
      {deliveries.isPending ? <Note loading>{t('settings.mobileData.webhooks.deliveriesLoading')}</Note> : null}
      {deliveries.isError ? <Note error>{t('settings.mobileData.webhooks.deliveriesLoadError')}</Note> : null}
      {deliveries.data?.length === 0 ? <Note>{t('settings.mobileData.webhooks.deliveriesEmpty')}</Note> : null}
      {deliveries.data?.map((delivery, index) => <DeliveryRow key={delivery.id} delivery={delivery} first={index === 0} retrying={retry.isPending} onRetry={() => retry.mutate(delivery.id)} />)}
      {retry.isError ? <Note error>{t('settings.mobileData.webhooks.retryError')}</Note> : null}
    </View>
  )
}

function DeliveryRow({ delivery, first, retrying, onRetry }: { delivery: WebhookDelivery; first: boolean; retrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation()
  const state = deliveryState(delivery)
  const attempts = t(pluralKey(delivery.attempt_count, 'settings.mobileData.webhooks.attemptOne', 'settings.mobileData.webhooks.attemptFew', 'settings.mobileData.webhooks.attemptMany'), { count: delivery.attempt_count })
  return (
    <View className={`flex-row items-center gap-3 border-border/60 ${first ? '' : 'border-t pt-2'}`}>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-mono text-[12px] leading-[16px] text-foreground">{delivery.event_type}</Text>
          <Badge label={state.label} tone={state.tone} />
        </View>
        <Text className="text-[12px] leading-[16px] text-muted-foreground">{`${attempts} · ${deliveryAnswer(delivery)} · ${relativeTime(delivery.created_at)}`}</Text>
      </View>
      {mayRetry(delivery) ? <Button label={t('common.retry')} size="sm" variant="outline" disabled={retrying} onPress={onRetry} /> : null}
    </View>
  )
}

function WebhookDialog({ webhook, projects, projectsLoading, onClose, onCreated }: { webhook?: WebhookSubscription; projects: { id: string; name: string }[]; projectsLoading: boolean; onClose: () => void; onCreated: (name: string, secret: string) => void }) {
  const { t } = useTranslation()
  const { create, update } = useWebhookWrites()
  const [name, setName] = useState(webhook?.name ?? '')
  const [url, setUrl] = useState(webhook?.url ?? '')
  const [eventTypes, setEventTypes] = useState<WebhookEventType[]>(webhook?.event_types ?? EVENT_TYPES.map((event) => event.value))
  const [projectIds, setProjectIds] = useState<string[]>(webhook?.project_ids ?? [])
  const [enabled, setEnabled] = useState(webhook?.enabled ?? true)
  const [error, setError] = useState<string>()
  const pending = create.isPending || update.isPending
  const ready = name.trim() !== '' && url.trim() !== '' && eventTypes.length > 0 && projectIds.length > 0

  const submit = () => {
    if (!ready || pending) return
    const body = { name: name.trim(), url: url.trim(), event_types: eventTypes, project_ids: projectIds, enabled }
    setError(undefined)
    const onError = (caught: unknown) => setError(webhookFailure(caught, webhook ? t('settings.mobileData.webhooks.saveError') : t('settings.mobileData.webhooks.createError')))
    if (webhook) {
      update.mutate({ webhookId: webhook.id, body }, { onSuccess: onClose, onError })
    } else {
      create.mutate(body, {
        onSuccess: (created) => {
          onCreated(created.name, created.signing_secret)
          onClose()
        },
        onError,
      })
    }
  }

  return (
    <Dialog
      visible
      title={webhook ? t('settings.mobileData.webhooks.editTitle', { name: webhook.name }) : t('settings.mobileData.webhooks.add')}
      description={webhook ? t('settings.mobileData.webhooks.editDescription') : t('settings.mobileData.webhooks.addDescription')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('common.cancel')} variant="outline" onPress={onClose} />
          <Button label={webhook ? t('common.save') : t('settings.mobileData.webhooks.add')} disabled={pending || !ready} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <Input label={t('settings.mobileData.webhooks.name')} required value={name} maxLength={100} onChangeText={setName} placeholder={t('settings.mobileData.webhooks.namePlaceholder')} autoCorrect={false} />
        <Input label={t('settings.mobileData.webhooks.url')} required value={url} maxLength={2048} onChangeText={setUrl} placeholder="https://example.com/orbit-webhook" keyboardType="url" autoCapitalize="none" autoCorrect={false} />
        <View accessibilityLabel={t('settings.mobileData.webhooks.events')} className="gap-3">
          <FieldLabel>
            {t('settings.mobileData.webhooks.events')}
            <Text className="font-noto-semibold text-primary">{'  *'}</Text>
          </FieldLabel>
          {EVENT_TYPES.map((option) => {
            const checked = eventTypes.includes(option.value)
            return <CheckRow key={option.value} label={option.label} checked={checked} onPress={() => setEventTypes(checked ? eventTypes.filter((other) => other !== option.value) : [...eventTypes, option.value])} />
          })}
        </View>
        <View className="gap-3">
          <FieldLabel>
            {t('settings.mobileData.webhooks.projects')}
            <Text className="font-noto-semibold text-primary">{'  *'}</Text>
          </FieldLabel>
          <ProjectPicker projects={projects} selected={projectIds} onChange={setProjectIds} empty={projectsLoading ? t('settings.mobileData.webhooks.projectsLoading') : projects.length ? undefined : t('settings.mobileData.webhooks.noProjects')} />
        </View>
        <View className="flex-row items-center justify-between gap-3">
          <FieldLabel>{t('settings.mobileData.webhooks.sendEvents')}</FieldLabel>
          <Toggle label={t('settings.mobileData.webhooks.sendEvents')} value={enabled} onChange={setEnabled} />
        </View>
        {error ? <Note error>{error}</Note> : null}
      </View>
    </Dialog>
  )
}
