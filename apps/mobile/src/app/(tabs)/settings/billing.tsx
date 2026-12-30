import type { BillingView, PlanView } from '@orbit/api/generated/types.gen'
import { Redirect } from 'expo-router'
import * as WebBrowser from 'expo-web-browser'
import { type ReactNode, useEffect, useState } from 'react'
import { Platform, View } from 'react-native'

import { Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { ACCESS_LABELS, annualSaving, billingDescription, chooseLabel, groupByProduct, money, planLabel, planTitle, renewal, STATUS_LABELS } from '../../../data/billing'
import { fullDate } from '../../../data/format'
import { useAuthOptions } from '../../../hooks/account'
import { useBillingLinks, useWorkspaceBilling } from '../../../hooks/workspace-settings'
import { errorMessage } from '../../../session-context'
import { Button, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** Stripe confirms through its webhook a moment after checkout: look again every few seconds, for a minute. */
const CONFIRM_POLL_MS = 3000
const CONFIRM_POLL_FOR_MS = 60_000

/**
 * Orbit Cloud: the workspace's plan. The owner subscribes through Stripe Checkout and manages it in the Billing Portal, both in the browser.
 * Not on iOS: App Store guideline 3.1.1 refuses purchases outside the app.
 */
export default function BillingScreen() {
  const { t } = useTranslation()
  const options = useAuthOptions()
  const enabled = options.data?.billing_enabled ?? false
  const query = useWorkspaceBilling()
  return (
    <SettingsShell title={t('settings.mobileWorkspace.settingsTitle')} nav={WORKSPACE_NAV} onRefresh={() => query.refetch()}>
      {Platform.OS === 'ios' || (options.data && !enabled) ? (
        <Redirect href="/settings" />
      ) : query.isError ? (
        <SettingsCard title={t('settings.mobileWorkspace.billing.title')}>
          <BodyText>{t('settings.mobileWorkspace.billing.unavailable')}</BodyText>
        </SettingsCard>
      ) : query.data === undefined ? (
        <SettingsCard title={t('settings.mobileWorkspace.billing.title')}>
          <BodyText>{t('settings.mobileWorkspace.billing.loading')}</BodyText>
        </SettingsCard>
      ) : (
        <Billing billing={query.data} refetch={query.refetch} />
      )}
    </SettingsShell>
  )
}

function Billing({ billing, refetch }: { billing: BillingView; refetch: () => Promise<unknown> }) {
  const { t } = useTranslation()
  const { checkout, portal } = useBillingLinks()
  // back from Stripe Checkout: keep looking for the subscription until access arrives
  const [confirming, setConfirming] = useState(false)
  const waiting = confirming && billing.access !== 'full'
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void refetch(), CONFIRM_POLL_MS)
    const stop = setTimeout(() => clearInterval(timer), CONFIRM_POLL_FOR_MS)
    return () => {
      clearInterval(timer)
      clearTimeout(stop)
    }
  }, [waiting, refetch])

  const open = async (url: string) => {
    await WebBrowser.openBrowserAsync(url)
    await refetch()
  }
  const choose = (plan: string) =>
    checkout.mutate(plan, {
      onSuccess: (url) => {
        setConfirming(true)
        void open(url)
      },
    })
  const error = checkout.error ?? portal.error
  const busy = checkout.isPending || portal.isPending
  const trial = billing.trial
  const renews = renewal(billing)

  return (
    <>
      <SettingsCard
        title={t('settings.mobileWorkspace.billing.title')}
        description={billingDescription(billing)}
        actions={billing.can_manage && billing.has_customer ? <Button label={t('settings.mobileWorkspace.billing.manageBilling')} variant="outline" disabled={busy} onPress={() => portal.mutate(undefined, { onSuccess: (url) => void open(url) })} /> : null}
      >
        {/* the web's `dl` at phone size: each term above its value */}
        <View className="gap-3">
          <Term label={t('settings.mobileWorkspace.billing.plan')}>{planLabel(billing)}</Term>
          <Term label={t('settings.mobileWorkspace.billing.status')}>{billing.status ? STATUS_LABELS[billing.status] : billing.exempt ? t('settings.mobileWorkspace.billing.noSubscriptionNeeded') : t('settings.mobileWorkspace.billing.notSubscribed')}</Term>
          <Term label={t('settings.mobileWorkspace.billing.access')}>{ACCESS_LABELS[billing.access]}</Term>
          {trial ? (
            <>
              <Term label={t('settings.mobileWorkspace.billing.trialEnds')}>{fullDate(trial.ends_at)}</Term>
              <Term label={t('settings.mobileWorkspace.billing.trialUsage')}>
                {(['tasks', 'pages', 'members'] as const)
                  .map((noun) =>
                    t('settings.mobileWorkspace.billing.trialUsageLine', {
                      used: trial[noun].used,
                      limit: trial[noun].limit,
                      noun: t(`settings.mobileWorkspace.billing.trialNoun.${noun}`),
                    }),
                  )
                  .join('\n')}
              </Term>
            </>
          ) : null}
          {renews ? <Term label={billing.cancel_at_period_end ? t('settings.mobileWorkspace.billing.ends') : t('settings.mobileWorkspace.billing.renews')}>{renews}</Term> : null}
        </View>
        {error ? (
          <View className="mt-3">
            <Note error>{errorMessage(error)}</Note>
          </View>
        ) : null}
      </SettingsCard>
      {billing.access !== 'full' ? (
        <SettingsCard title={t('settings.mobileWorkspace.billing.choosePlan')} description={billing.can_manage ? t('settings.mobileWorkspace.billing.choosePlanDescription') : undefined}>
          <PlanChooser plans={billing.plans} disabled={busy || waiting} onChoose={billing.can_manage ? choose : undefined} />
          {billing.can_manage ? null : <BodyText className="mt-3 text-muted-foreground">{t('settings.mobileWorkspace.billing.onlyOwnerCanChoose')}</BodyText>}
          {waiting ? <Text className="mt-3 text-[12px] leading-[16px] text-muted-foreground">{t('settings.mobileWorkspace.billing.waitingForStripe')}</Text> : null}
        </SettingsCard>
      ) : null}
    </>
  )
}

/** The web card body's `text-sm`. */
function BodyText({ children, className = 'text-foreground' }: { children: ReactNode; className?: string }) {
  return <Text className={`text-[14px] leading-[20px] ${className}`}>{children}</Text>
}

function Term({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <BodyText className="text-muted-foreground">{label}</BodyText>
      <BodyText>{children}</BodyText>
    </View>
  )
}

/** Every plan in a list: each product's monthly and annual prices one after the other, with no switch between them. */
function PlanChooser({ plans, onChoose, disabled }: { plans: PlanView[]; onChoose?: (key: string) => void; disabled: boolean }) {
  return (
    <View className="gap-3">
      {groupByProduct(plans).flatMap((group) =>
        group.map((plan) => (
          <PlanCard
            key={plan.key}
            plan={plan}
            saving={plan.interval === 'year' ? annualSaving(group) : null}
            disabled={disabled}
            onChoose={onChoose ? () => onChoose(plan.key) : undefined}
          />
        )),
      )}
    </View>
  )
}

function PlanCard({ plan, saving, onChoose, disabled }: { plan: PlanView; saving: number | null; onChoose?: () => void; disabled: boolean }) {
  const { t } = useTranslation()
  const price = plan.amount != null && plan.currency ? { amount: plan.amount, currency: plan.currency } : null
  return (
    <View className="gap-3 rounded-lg border border-border p-4">
      <View className="flex-row items-center gap-2">
        <Text className="font-noto-medium text-[14px] leading-[20px]">{planTitle(plan)}</Text>
        {saving ? (
          <View className="rounded-full bg-primary/15 px-2 py-0.5">
            <Text className="font-noto-medium text-[12px] leading-[16px] text-primary">{t('settings.mobileWorkspace.billing.savePercent', { percent: saving })}</Text>
          </View>
        ) : null}
      </View>
      {price ? (
        <View className="gap-1">
          <View className="flex-row items-baseline gap-1.5">
            <Text className="font-noto-semibold text-[24px] leading-[32px] tracking-tight">{money(price.amount, price.currency)}</Text>
            {plan.interval ? (
              <Text className="text-[12px] leading-[16px] text-muted-foreground">
                {t('settings.mobileWorkspace.billing.perWorkspaceInterval', { interval: t(`settings.mobileWorkspace.billing.interval.${plan.interval}`) })}
              </Text>
            ) : null}
          </View>
          {plan.interval === 'year' ? <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('settings.mobileWorkspace.billing.perMonthBilledYearly', { price: money(price.amount / 12, price.currency) })}</Text> : null}
          <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('settings.mobileWorkspace.billing.unlimited')}</Text>
        </View>
      ) : null}
      {onChoose ? <Button label={chooseLabel(plan)} block disabled={disabled} onPress={onChoose} /> : null}
    </View>
  )
}
