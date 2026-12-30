/**
 * The web's `MailSendingPage.tsx` parts that other pages share: a workspace's tier and limits (`PolicyRows`), and the
 * outgoing routes of a scope (`OutgoingRoutes`, a section of Settings → Mail → Providers and of Admin → Mail → Providers).
 */
import type { MailSendPolicy } from '@orbit/api/generated/types.gen'
import { useState } from 'react'
import { View } from 'react-native'

import type { MailSendRouteTest, MailSendRouteView, ProviderScope } from '../../../data/mail-sending-api'
import { dateTime, defaultMaxBytes, isSendRouteKind, mailProblem, megabytes, percent, since, spfHint } from '../../../data/mail-settings'
import { useSendRoutes, useSendRouteWrites, useSetSendDefault } from '../../../hooks/mail-sending'
import { useTranslation } from '../../../i18n'
import { presenceColors, useTheme } from '../../../theme'
import { Button, Icon, type IconName, Input, LabelTip, Text } from '../../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from '../Dialog'
import { Badge, Note, SettingsRow } from '../Shell'
import { localizedLimitRows, routeLabelText, tierLabel } from './mailI18n'
import { RouteSetup, SendRouteForm } from './SendRouteForm'

/** A workspace's tier, limits, use and rates (read only), as the rows of a flush card. */
export function PolicyRows({ policy }: { policy: MailSendPolicy }) {
  const { t } = useTranslation()
  return (
    <View>
      <SettingsRow first>
        <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.mobileSettings.limits.tierLabel')}</Text>
        <Badge label={tierLabel(t, policy.tier)} tone="outline" />
      </SettingsRow>
      {localizedLimitRows(t, policy.limits).map((row) => (
        <SettingsRow key={row.label}>
          <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{row.label}</Text>
          <Text className="shrink text-right text-[13px] text-muted-foreground">{row.value}</Text>
        </SettingsRow>
      ))}
      <SettingsRow>
        <Text className="min-w-0 flex-1 font-noto-medium text-[13px] text-foreground">{t('mail.mobileSettings.sendRouteList.sent')}</Text>
        <Text className="shrink text-right text-[13px] text-muted-foreground">
          {t('mail.mobileSettings.limits.usageNoLimits', { hour: policy.use_hour.toLocaleString('en-US'), day: policy.use_day.toLocaleString('en-US') })}
        </Text>
      </SettingsRow>
      <SettingsRow>
        <View className="min-w-0 flex-1">
          <LabelTip label={t('mail.mobileSettings.sendRouteList.last7Days')} text={t('mail.mobileSettings.sendRouteList.last7DaysHelp')} className="font-noto-medium text-[13px] text-foreground" />
        </View>
        <Text className="shrink text-right text-[13px] text-muted-foreground">
          {t('mail.mobileSettings.sendRouteList.rates7Days', { count: policy.recipients_7d, bounce: percent(policy.hard_bounce_rate_7d), complaint: percent(policy.complaint_rate_7d) })}
        </Text>
      </SettingsRow>
    </View>
  )
}

/**
 * The outgoing routes of `scope`, a section of the Providers card. A workspace lists the server's routes too, read
 * only. Each own route has its setup, **Send test**, **Change** and **Remove**. `hostname` (the root user knows it)
 * fills the SPF of a direct route. `adding` opens the form of a new route (the card's **Add** button).
 */
export function OutgoingRoutes({ scope, hostname, adding, onAddClose }: { scope: ProviderScope; hostname?: string | null; adding: boolean; onAddClose: () => void }) {
  const { t } = useTranslation()
  const routes = useSendRoutes(scope)
  const [editing, setEditing] = useState<MailSendRouteView | null>(null)
  const [created, setCreated] = useState<MailSendRouteView | null>(null)
  const directAvailable = routes.data?.direct_available ?? false

  return (
    <>
      {routes.isPending ? (
        <SettingsRow first>
          <Note loading>{t('mail.mobileSettings.sendRouteList.loadingRoutes')}</Note>
        </SettingsRow>
      ) : null}
      {routes.isError ? (
        <SettingsRow first>
          <View className="min-w-0 flex-1">
            <Note error>{mailProblem(routes.error, t('mail.mobileSettings.sendRouteList.loadFailed'))}</Note>
          </View>
          <Button label={t('mail.mobileSettings.common.retry')} size="sm" variant="ghost" onPress={() => void routes.refetch()} />
        </SettingsRow>
      ) : null}
      {routes.data?.routes.length === 0 ? (
        <SettingsRow first>
          <View className="min-w-0 flex-1">
            <Note>{t(scope === 'instance' ? 'mail.mobileSettings.sendRouteList.emptyInstance' : 'mail.mobileSettings.sendRouteList.emptyWorkspace')}</Note>
          </View>
        </SettingsRow>
      ) : null}
      {routes.data?.routes.map((route, index) => (
        <SendRouteRow key={route.id} first={index === 0} scope={scope} route={route} hostname={hostname} onEdit={() => setEditing(route)} />
      ))}
      {adding ? <SendRouteForm scope={scope} directAvailable={directAvailable} eventsBaseUrl={routes.data?.events_base_url} onClose={onAddClose} onCreated={setCreated} /> : null}
      {editing ? <SendRouteForm scope={scope} route={editing} directAvailable={directAvailable} onClose={() => setEditing(null)} /> : null}
      {created ? <RouteCreatedDialog created={created} onClose={() => setCreated(null)} /> : null}
    </>
  )
}

/** After a route is added: what to set up at the provider, with the secrets the server made (shown once). */
export function RouteCreatedDialog({ created, onClose }: { created: MailSendRouteView; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog visible title={t('mail.mobileSettings.providers.setUp', { name: created.name })} description={t('mail.mobileSettings.sendRouteList.createdDescription', { route: routeLabelText(t, created.kind) })} onClose={onClose} footer={<Button label={t('mail.mobileSettings.common.done')} onPress={onClose} />}>
      <RouteSetup route={created} />
    </Dialog>
  )
}

function SendRouteRow({ first, scope, route, hostname, onEdit }: { first: boolean; scope: ProviderScope; route: MailSendRouteView; hostname?: string | null; onEdit: () => void }) {
  const { t } = useTranslation()
  const { remove } = useSendRouteWrites(scope)
  const setDefault = useSetSendDefault()
  const [setupOpen, setSetupOpen] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  // the web's toasts: the last write that failed
  const [problem, setProblem] = useState<string | null>(null)
  // a server route listed to a workspace: its name and kind only
  const own = route.settings !== null && route.settings !== undefined
  const kind = isSendRouteKind(route.kind) ? route.kind : null
  const spf = kind ? spfHint(kind, route.settings, hostname) : null
  const maxBytes = route.settings?.max_message_bytes || (kind ? defaultMaxBytes(kind) : 0)
  // only the server's own routes can be the default, and only Admin → Mail → Providers sets it
  const canSetDefault = own && scope === 'instance' && route.scope === 'instance'

  const removeRoute = () =>
    setConfirm({
      title: t('mail.mobileSettings.sendRoute.removeTitle', { name: route.name }),
      description: t('mail.mobileSettings.sendRoute.removeDescription'),
      confirmLabel: t('mail.mobileSettings.common.remove'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        remove.mutate(route.id, { onError: (error) => setProblem(mailProblem(error, t('mail.mobileSettings.sendRoute.removeFailed'))) })
      },
    })

  function saveDefault(routeId: string | null) {
    setProblem(null)
    setDefault.mutate(routeId, { onError: (error) => setProblem(mailProblem(error, t('mail.mobileSettings.sendRoute.defaultFailed'))) })
  }

  return (
    <View className={`gap-3 border-border px-4 py-3 ${first ? '' : 'border-t'}`}>
      <View className="gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px] text-foreground">{route.name}</Text>
          <Badge label={routeLabelText(t, route.kind)} tone="outline" />
          {scope === 'workspace' && route.scope === 'instance' ? <Badge label={t('mail.mobileSettings.providers.sharedByServer')} tone="secondary" /> : null}
          {route.is_default ? <Badge label={t('mail.mobileSettings.sendRouteList.defaultBadge')} tone="secondary" /> : null}
        </View>
        {own ? (
          <Text className="text-[12px] leading-[17px] text-muted-foreground">
            {t('mail.mobileSettings.providers.domainsCount', { count: route.domain_count })}
            {maxBytes > 0 ? ` · ${t('mail.mobileSettings.sendRouteList.upTo', { size: megabytes(maxBytes) })}` : null}
            {route.last_sent_at ? ` · ${t('mail.mobileSettings.sendRouteList.lastSent', { time: since(route.last_sent_at) })}` : ` · ${t('mail.mobileSettings.sendRouteList.nothingSent')}`}
          </Text>
        ) : null}
        {own && spf ? (
          <Text className="text-[12px] leading-[17px] text-muted-foreground">
            {t('mail.mobileSettings.sendRouteList.spf')} <Text selectable className="font-mono text-[12px] text-muted-foreground">{spf}</Text>
          </Text>
        ) : null}
        {own && kind === 'smtp' && !spf ? <Text className="text-[12px] leading-[17px] text-muted-foreground">{t('mail.mobileSettings.sendRouteList.spfMissing')}</Text> : null}
        {route.last_error ? <Text className="text-[12px] leading-[17px] text-destructive">{t('mail.mobileSettings.providers.lastError', { error: route.last_error })}</Text> : null}
      </View>
      {own ? (
        // the web's row buttons sit beside the text; a phone row has no room, so they wrap under it
        <View className="flex-row flex-wrap items-center gap-1">
          <Button label={t('mail.mobileSettings.sendRouteList.sendTest')} size="sm" variant="outline" onPress={() => setTestOpen(true)} />
          <Button label={setupOpen ? t('mail.mobileSettings.common.hideSetup') : t('mail.mobileSettings.providers.setup')} size="sm" variant="ghost" onPress={() => setSetupOpen((value) => !value)} />
          {canSetDefault ? (
            <Button label={route.is_default ? t('mail.mobileSettings.sendRouteList.unsetDefault') : t('mail.mobileSettings.sendRouteList.setDefault')} size="sm" variant="ghost" disabled={setDefault.isPending} onPress={() => saveDefault(route.is_default ? null : route.id)} />
          ) : null}
          <Button label={t('mail.mobileSettings.common.change')} size="sm" variant="ghost" onPress={onEdit} />
          <Button label={t('mail.mobileSettings.common.remove')} size="sm" variant="destructive" disabled={remove.isPending} onPress={removeRoute} />
        </View>
      ) : null}
      {problem ? <Note error>{problem}</Note> : null}
      {setupOpen ? <RouteSetup route={route} /> : null}
      {testOpen ? <SendTestDialog scope={scope} route={route} onClose={() => setTestOpen(false)} /> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

const STEP_ICONS: Record<'ok' | 'failed' | 'skipped', IconName> = { ok: 'checkCircle', failed: 'closeCircle', skipped: 'minusCircle' }
const STEP_WORDS = { ok: 'mail.mobileSettings.sendRouteList.stepOk', failed: 'mail.mobileSettings.sendRouteList.stepFailed', skipped: 'mail.mobileSettings.sendRouteList.stepSkipped' } as const

/** **Send test**: a message to an address the admin types, and the result of each step. */
function SendTestDialog({ scope, route, onClose }: { scope: ProviderScope; route: MailSendRouteView; onClose: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const { test } = useSendRouteWrites(scope)
  const [to, setTo] = useState('')
  const [result, setResult] = useState<MailSendRouteTest | null>(null)

  function submit() {
    const address = to.trim()
    if (!address || test.isPending) return
    setResult(null)
    test.mutate({ routeId: route.id, to: address }, { onSuccess: setResult })
  }

  const stepColor = { ok: presenceColors.online, failed: colors.destructive, skipped: colors.mutedForeground }
  return (
    <Dialog visible title={t('mail.mobileSettings.sendRouteList.testTitle', { name: route.name })} description={t('mail.mobileSettings.sendRouteList.testDescription')} onClose={onClose} footer={<Button label={t('mail.mobileSettings.common.close')} variant="outline" onPress={onClose} />}>
      <View className="gap-3">
        <Input
          accessibilityLabel={t('mail.mobileSettings.sendRouteList.testToLabel')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={to}
          onChangeText={setTo}
          onSubmitEditing={submit}
          returnKeyType="send"
          accessory={<Button label={test.isPending ? t('mail.mobileSettings.common.sending') : t('mail.mobileSettings.sendRouteList.sendTest')} variant="outline" disabled={!to.trim() || test.isPending} onPress={submit} />}
        />
        {test.isError ? <Note error>{mailProblem(test.error, t('mail.mobileSettings.sendRouteList.testFailed'))}</Note> : null}
        {result ? (
          <View accessibilityLabel={t('mail.mobileSettings.sendRouteList.testOf', { name: route.name })} className="gap-1.5">
            {result.steps.map((step) => (
              <View key={step.name} className="flex-row items-start gap-2">
                <View className="mt-0.5">
                  <Icon name={STEP_ICONS[step.status]} size={16} color={stepColor[step.status]} />
                </View>
                <View accessibilityLabel={`${step.name}: ${t(STEP_WORDS[step.status])}`} className="min-w-0 flex-1">
                  <Text className="font-noto-medium text-[13px] text-foreground">{step.name}</Text>
                  {step.detail ? <Text className="text-[12px] leading-[17px] text-muted-foreground">{step.detail}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {route.last_sent_at ? <Text className="text-[12px] text-muted-foreground">{t('mail.mobileSettings.sendRouteList.lastMessageSent', { time: dateTime(route.last_sent_at) })}</Text> : null}
      </View>
    </Dialog>
  )
}
