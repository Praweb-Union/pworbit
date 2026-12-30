import { useEffect, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SettingsCard } from '@/components/common/SettingsCard'
import type { BillingView, PlanInterval, PlanView, SubscriptionStatus, WorkspaceAccess } from '@orbit/api/generated/types.gen'
import { useBillingCheckout, useBillingEnabled, useBillingPortal, useWorkspaceBilling } from '@/features/workspaces/billing'
import { useAuthOptions } from '@/features/auth/api'
import { fullDate } from '@/lib/format'
import { loadFailed } from '@/lib/connection'
import { i18n, useTranslation } from '@/lib/i18n'

const STATUS_KEYS: Record<SubscriptionStatus, string> = {
  active: 'settings.webWorkspace.billing.status.active',
  trialing: 'settings.webWorkspace.billing.status.trialing',
  past_due: 'settings.webWorkspace.billing.status.pastDue',
  incomplete: 'settings.webWorkspace.billing.status.incomplete',
  incomplete_expired: 'settings.webWorkspace.billing.status.incompleteExpired',
  canceled: 'settings.webWorkspace.billing.status.canceled',
  unpaid: 'settings.webWorkspace.billing.status.unpaid',
  paused: 'settings.webWorkspace.billing.status.paused',
}

const ACCESS_KEYS: Record<WorkspaceAccess, string> = {
  full: 'settings.webWorkspace.billing.accessLabels.full',
  trial: 'settings.webWorkspace.billing.accessLabels.trial',
  read_only: 'settings.webWorkspace.billing.accessLabels.readOnly',
}

const INTERVAL_KEYS: Record<PlanInterval, string> = {
  month: 'settings.webWorkspace.billing.intervals.month',
  year: 'settings.webWorkspace.billing.intervals.year',
}

/** A price in minor units, with as many decimals as it needs (`$10`, `$8.33`). */
function money(minor: number, currency: string) {
  const format = new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 0 })
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
}

/** One entry per product, in config order: the same plan billed at different intervals. */
function groupByProduct(plans: PlanView[]) {
  const products = new Map<string, PlanView[]>()
  for (const plan of plans) {
    const id = plan.product_id ?? plan.key
    products.set(id, [...(products.get(id) ?? []), plan])
  }
  return [...products.values()]
}

function priced(plans: PlanView[], interval: PlanInterval) {
  return plans.find((plan) => plan.interval === interval && plan.amount != null && plan.currency)
}

/** The whole-percent saving of one product's annual plan over 12 monthly payments. */
function annualSaving(plans: PlanView[]) {
  const monthly = priced(plans, 'month')
  const annual = priced(plans, 'year')
  if (!monthly?.amount || !annual?.amount || monthly.currency !== annual.currency) return null
  const saving = Math.floor((1 - annual.amount / (12 * monthly.amount)) * 100)
  return saving > 0 ? saving : null
}

function planTitle(plan: PlanView) {
  return plan.interval
    ? i18n.t('settings.webWorkspace.billing.planTitle', { name: plan.name, interval: i18n.t(INTERVAL_KEYS[plan.interval]) })
    : plan.name
}

function subscribedPlan(billing: BillingView) {
  const plan = billing.plans.find((candidate) => candidate.key === billing.plan)
  return plan ? planTitle(plan) : billing.plan
}

function PlanCard({ plan, saving, onChoose, disabled }: { plan: PlanView; saving: number | null; onChoose?: () => void; disabled: boolean }) {
  const { t } = useTranslation()
  const price = plan.amount != null && plan.currency ? { amount: plan.amount, currency: plan.currency } : null
  return (
    <div data-slot="plan-card" className="flex flex-col gap-3 rounded-lg border p-4">
      <h4 className="flex items-center gap-2 text-sm font-medium">
        {planTitle(plan)}
        {saving ? <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">{t('settings.webWorkspace.billing.savePercent', { percent: saving })}</span> : null}
      </h4>
      {price ? (
        <div className="flex flex-col gap-1">
          <p className="flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold tracking-tight">{money(price.amount, price.currency)}</span>
            {plan.interval ? <span className="text-xs text-muted-foreground">{t('settings.webWorkspace.billing.perWorkspace', { interval: t(`settings.webWorkspace.billing.intervalUnits.${plan.interval}`) })}</span> : null}
          </p>
          {plan.interval === 'year' ? (
            <p className="text-xs text-muted-foreground">{t('settings.webWorkspace.billing.monthlyBilledYearly', { price: money(price.amount / 12, price.currency) })}</p>
          ) : null}
          <p className="text-xs text-muted-foreground">{t('settings.webWorkspace.billing.unlimited')}</p>
        </div>
      ) : null}
      {onChoose ? (
        <Button className="mt-auto w-full" disabled={disabled} onClick={onChoose}>
          {plan.interval ? t(`settings.webWorkspace.billing.choose.${plan.interval}`) : t('settings.webWorkspace.billing.choosePlanName', { name: plan.name })}
        </Button>
      ) : null}
    </div>
  )
}

/** Every plan side by side: each product's monthly and annual prices next to each other. */
function PlanChooser({ plans, onChoose, disabled }: { plans: PlanView[]; onChoose?: (key: string) => void; disabled: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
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
    </div>
  )
}

function renewal(billing: BillingView) {
  if (!billing.current_period_end || billing.access !== 'full') return null
  const date = fullDate(billing.current_period_end)
  return billing.cancel_at_period_end
    ? i18n.t('settings.webWorkspace.billing.endsOn', { date })
    : i18n.t('settings.webWorkspace.billing.renewsOn', { date })
}

/** Orbit Cloud: the workspace's plan. The owner subscribes through Stripe Checkout and manages it in the Billing Portal. */
export function BillingPage() {
  const { t } = useTranslation()
  const options = useAuthOptions()
  const enabled = useBillingEnabled()
  const query = useWorkspaceBilling()
  const checkout = useBillingCheckout()
  const portal = useBillingPortal()
  const [params, setParams] = useSearchParams()
  const returned = params.get('checkout')
  // Back from Stripe Checkout: keep watching for the subscription after the query parameter is gone.
  const [confirming] = useState(() => returned === 'success')

  useEffect(() => {
    if (!returned) return
    // The id keeps it to one toast when the effect runs again before the parameter is gone (StrictMode).
    if (returned === 'success') toast.success(t('settings.webWorkspace.billing.checkoutThanks'), { id: 'billing-checkout' })
    setParams({}, { replace: true })
  }, [returned, setParams])

  // Stripe confirms through the webhook a moment after the redirect: look again until access arrives.
  const waiting = confirming && query.data?.access !== 'full'
  const { refetch } = query
  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => void refetch(), 3000)
    const stop = window.setTimeout(() => window.clearInterval(timer), 60_000)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(stop)
    }
  }, [waiting, refetch])

  if (options.data && !enabled) return <Navigate to="/settings" replace />
  if (loadFailed(query)) return <SettingsCard title={t('settings.webWorkspace.billing.title')}>{t('settings.webWorkspace.billing.unavailable')}</SettingsCard>
  if (query.data === undefined) return <SettingsCard title={t('settings.webWorkspace.billing.title')}>{t('settings.webWorkspace.billing.loading')}</SettingsCard>
  const billing = query.data
  const trial = billing.trial
  const error = checkout.error ?? portal.error
  const busy = checkout.isPending || portal.isPending

  return (
    <>
      <SettingsCard
        title={t('settings.webWorkspace.billing.title')}
        description={
          billing.exempt
            ? t('settings.webWorkspace.billing.descExempt')
            : billing.trial_days > 0
              ? t('settings.webWorkspace.billing.descTrial', { days: billing.trial_days })
              : t('settings.webWorkspace.billing.descDefault')
        }
        actions={
          billing.can_manage && billing.has_customer ? (
            <Button variant="outline" disabled={busy} onClick={() => portal.mutate()}>
              {t('settings.webWorkspace.billing.manage')}
            </Button>
          ) : null
        }
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-[160px_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{t('settings.webWorkspace.billing.plan')}</dt>
          <dd>{billing.plan ? subscribedPlan(billing) : billing.status ? t('settings.webWorkspace.billing.otherPlan') : billing.exempt ? t('settings.webWorkspace.billing.included') : t('settings.webWorkspace.billing.noPlan')}</dd>
          <dt className="text-muted-foreground">{t('settings.webWorkspace.billing.statusLabel')}</dt>
          <dd>{billing.status ? t(STATUS_KEYS[billing.status]) : billing.exempt ? t('settings.webWorkspace.billing.noSubscriptionNeeded') : t('settings.webWorkspace.billing.notSubscribed')}</dd>
          <dt className="text-muted-foreground">{t('settings.webWorkspace.billing.access')}</dt>
          <dd data-access={billing.access}>{t(ACCESS_KEYS[billing.access])}</dd>
          {trial ? (
            <>
              <dt className="text-muted-foreground">{t('settings.webWorkspace.billing.trialEnds')}</dt>
              <dd>{fullDate(trial.ends_at)}</dd>
              <dt className="text-muted-foreground">{t('settings.webWorkspace.billing.trialUsage')}</dt>
              <dd>
                <ul>
                  {(['tasks', 'pages', 'members'] as const).map((noun) => (
                    <li key={noun}>
                      {t('settings.webWorkspace.billing.trialUsageItem', { used: trial[noun].used, limit: trial[noun].limit, noun: t(`settings.webWorkspace.billing.nouns.${noun}`) })}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
          {renewal(billing) ? (
            <>
              <dt className="text-muted-foreground">{billing.cancel_at_period_end ? t('settings.webWorkspace.billing.ends') : t('settings.webWorkspace.billing.renews')}</dt>
              <dd>{renewal(billing)}</dd>
            </>
          ) : null}
        </dl>
        {error ? (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {error.message}
          </p>
        ) : null}
      </SettingsCard>
      {billing.access !== 'full' ? (
        <SettingsCard title={t('settings.webWorkspace.billing.choosePlanTitle')} description={billing.can_manage ? t('settings.webWorkspace.billing.choosePlanDescription') : undefined}>
          <PlanChooser plans={billing.plans} disabled={busy || waiting} onChoose={billing.can_manage ? (plan) => checkout.mutate(plan) : undefined} />
          {billing.can_manage ? null : <p className="mt-3 text-sm text-muted-foreground">{t('settings.webWorkspace.billing.ownerOnly')}</p>}
          {waiting ? <p className="mt-3 text-xs text-muted-foreground">{t('settings.webWorkspace.billing.waitingStripe')}</p> : null}
        </SettingsCard>
      ) : null}
    </>
  )
}
