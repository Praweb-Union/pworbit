import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import type { Limits, MailSendPolicy, SendTier, TierLimits } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useResumeSending, useSetSendPolicy, useSetSendTiers } from '@/features/mail/api/mutations'
import { useSendPolicies, useSendTiers } from '@/features/mail/api/queries'
import { useBillingEnabled } from '@/features/workspaces/billing'
import { count, limitRows, mailProblem, percent, since, TIER_LABELS } from '@/features/settings/pages/mail/mailSettingsLib'
import { useTranslation } from '@/lib/i18n'

const LIMIT_FIELDS: { name: keyof Limits; key: string }[] = [
  { name: 'per_user_hour', key: 'admin.web.mailSending.fields.perUserHour' },
  { name: 'per_user_day', key: 'admin.web.mailSending.fields.perUserDay' },
  { name: 'per_ws_hour', key: 'admin.web.mailSending.fields.perWsHour' },
  { name: 'per_ws_day', key: 'admin.web.mailSending.fields.perWsDay' },
  { name: 'max_recipients', key: 'admin.web.mailSending.fields.maxRecipients' },
]

const MAX_LIMIT = 10_000_000

type LimitTexts = Record<keyof Limits, string>

const limitTexts = (limits: Limits): LimitTexts => ({
  per_user_hour: String(limits.per_user_hour),
  per_user_day: String(limits.per_user_day),
  per_ws_hour: String(limits.per_ws_hour),
  per_ws_day: String(limits.per_ws_day),
  max_recipients: String(limits.max_recipients),
})

const limitNumbers = (texts: LimitTexts) => Object.fromEntries(LIMIT_FIELDS.map((field) => [field.name, Number(texts[field.name])])) as unknown as Limits

/** Each number a whole number from 1 to 10,000,000, as the server asks. */
/** The numbers a custom policy starts from when the workspace has no limits (the Standard defaults). */
const STANDARD_LIMITS: Limits = { per_user_hour: 500, per_user_day: 2_000, per_ws_hour: 2_000, per_ws_day: 10_000, max_recipients: 100 }

const limitsValid = (limits: Limits) => LIMIT_FIELDS.every((field) => Number.isInteger(limits[field.name]) && limits[field.name] >= 1 && limits[field.name] <= MAX_LIMIT)

/** The five numbers of a tier or of a custom policy. */
function LimitInputs({ id, texts, onChange }: { id: string; texts: LimitTexts; onChange: (texts: LimitTexts) => void }) {
  const { t } = useTranslation()
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {LIMIT_FIELDS.map((field) => (
        <Field key={field.name}>
          <FieldLabel htmlFor={`${id}-${field.name}`}>{t(field.key)}</FieldLabel>
          <Input
            id={`${id}-${field.name}`}
            inputMode="numeric"
            autoComplete="off"
            value={texts[field.name]}
            onChange={(event) => onChange({ ...texts, [field.name]: event.target.value })}
          />
        </Field>
      ))}
    </div>
  )
}

/** The limits of the New and Standard tiers, which every workspace on those tiers uses. */
export function TierDefaultsCard() {
  const { t } = useTranslation()
  const tiers = useSendTiers()
  const cloud = useBillingEnabled()
  return (
    <SettingsCard
      title={t('admin.web.mailSending.tierLimitsTitle')}
      description={cloud ? t('admin.web.mailSending.tierLimitsDescriptionCloud') : t('admin.web.mailSending.tierLimitsDescription')}
    >
      {tiers.isPending ? <p role="status" className="m-0 text-sm text-muted-foreground">{t('admin.web.mailSending.loadingTiers')}</p> : null}
      {tiers.isError ? (
        <p role="alert" className="m-0 text-sm text-destructive">
          {mailProblem(tiers.error, t('admin.web.mailSending.loadTiersError'))}{' '}
          <Button variant="ghost" onClick={() => void tiers.refetch()}>{t('admin.web.mailSending.retry')}</Button>
        </p>
      ) : null}
      {/* a fresh form for each saved version */}
      {tiers.data ? <TierForm key={JSON.stringify(tiers.data)} saved={tiers.data} /> : null}
    </SettingsCard>
  )
}

function TierForm({ saved }: { saved: TierLimits }) {
  const { t } = useTranslation()
  const ids = useId()
  const save = useSetSendTiers()
  const [texts, setTexts] = useState({ new: limitTexts(saved.new), standard: limitTexts(saved.standard) })
  const next: TierLimits = { new: limitNumbers(texts.new), standard: limitNumbers(texts.standard) }
  const valid = limitsValid(next.new) && limitsValid(next.standard)
  const changed = JSON.stringify(next) !== JSON.stringify(saved)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || !changed || save.isPending) return
    save.mutate(next, {
      onSuccess: () => toast(t('admin.web.mailSending.tierLimitsSaved')),
      onError: (error) => toast.error(mailProblem(error, t('admin.web.mailSending.tierLimitsSaveError'))),
    })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {(['new', 'standard'] as const).map((tier) => (
        <fieldset key={tier} className="m-0 flex flex-col gap-2 border-0 p-0 not-first:border-t not-first:pt-4">
          <legend className="float-left mb-1 w-full p-0 text-base font-semibold text-foreground">{TIER_LABELS[tier]}</legend>
          <LimitInputs id={`${ids}-${tier}`} texts={texts[tier]} onChange={(changedTexts) => setTexts((current) => ({ ...current, [tier]: changedTexts }))} />
        </fieldset>
      ))}
      {!valid ? <p className="m-0 text-xs text-destructive">{t('admin.web.mailSending.invalidNumber')}</p> : null}
      <div>
        <Button type="submit" disabled={!valid || !changed || save.isPending}>{save.isPending ? t('admin.web.mailSending.saving') : t('admin.web.mailSending.save')}</Button>
      </div>
    </form>
  )
}

/** Every workspace's tier, use, bounce and complaint rates and pause, with **Resume** and **Set limits**. */
export function SendPoliciesCard() {
  const { t } = useTranslation()
  const policies = useSendPolicies()
  const [editing, setEditing] = useState<MailSendPolicy | null>(null)
  return (
    <>
      <SettingsCard title={t('admin.web.mailSending.sendingByWorkspaceTitle')} description={t('admin.web.mailSending.sendingByWorkspaceDescription')} flush>
        {policies.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('admin.web.mailSending.loadingWorkspaces')}</p> : null}
        {policies.isError ? (
          <p role="alert" className="m-0 p-4 text-sm text-destructive">
            {mailProblem(policies.error, t('admin.web.mailSending.loadWorkspacesError'))}{' '}
            <Button variant="ghost" onClick={() => void policies.refetch()}>{t('admin.web.mailSending.retry')}</Button>
          </p>
        ) : null}
        {policies.data?.items.length === 0 ? <p className="m-0 p-4 text-sm text-muted-foreground">{t('admin.web.mailSending.noWorkspaceSent')}</p> : null}
        <ul className="m-0 flex list-none flex-col divide-y p-0">
          {policies.data?.items.map((policy) => <PolicyRow key={policy.workspace_id} policy={policy} onSetLimits={() => setEditing(policy)} />)}
        </ul>
      </SettingsCard>
      {editing ? <LimitsForm policy={editing} onClose={() => setEditing(null)} /> : null}
    </>
  )
}

function PolicyRow({ policy, onSetLimits }: { policy: MailSendPolicy; onSetLimits: () => void }) {
  const { t } = useTranslation()
  const resume = useResumeSending()

  async function resumeSending() {
    const confirmed = await confirmAction({
      title: t('admin.web.mailSending.resumeConfirmTitle', { name: policy.workspace_name }),
      description: t('admin.web.mailSending.resumeConfirmDescription'),
      confirmLabel: t('admin.web.mailSending.resumeConfirmLabel'),
    })
    if (!confirmed) return
    resume.mutate(policy.workspace_id, {
      onSuccess: () => toast(t('admin.web.mailSending.resumed', { name: policy.workspace_name })),
      onError: (error) => toast.error(mailProblem(error, t('admin.web.mailSending.resumeError'))),
    })
  }

  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[0.8125rem] font-medium text-foreground">{policy.workspace_name}</span>
          <Badge variant="outline">{TIER_LABELS[policy.tier]}</Badge>
          {policy.paused_at ? <Badge variant="destructive">{t('admin.web.mailSending.paused')}</Badge> : null}
        </div>
        <span className="text-xs text-muted-foreground">
          {policy.limits
            ? t('admin.web.mailSending.usageWithLimits', {
                hour: policy.use_hour.toLocaleString('en-US'),
                hourLimit: policy.limits.per_ws_hour.toLocaleString('en-US'),
                day: policy.use_day.toLocaleString('en-US'),
                dayLimit: policy.limits.per_ws_day.toLocaleString('en-US'),
              })
            : t('admin.web.mailSending.usage', {
                hour: policy.use_hour.toLocaleString('en-US'),
                day: policy.use_day.toLocaleString('en-US'),
              })}
        </span>
        <span className="text-xs text-muted-foreground">
          {t('admin.web.mailSending.stats7Days', {
            recipients: count(policy.recipients_7d, 'recipient', 'recipients'),
            bounced: percent(policy.hard_bounce_rate_7d),
            complained: percent(policy.complaint_rate_7d),
          })}
        </span>
        {policy.paused_at ? (
          <span role="status" className="text-xs text-destructive">
            {t('admin.web.mailSending.pausedSince', { when: since(policy.paused_at), suffix: policy.pause_reason ? `: ${policy.pause_reason}` : '.' })}
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        {policy.paused_at ? <Button type="button" variant="outline" size="sm" disabled={resume.isPending} onClick={() => void resumeSending()}>{t('admin.web.mailSending.resume')}</Button> : null}
        <Button type="button" variant="ghost" size="sm" onClick={onSetLimits}>{t('admin.web.mailSending.setLimits')}</Button>
      </div>
    </li>
  )
}

const TIER_OPTION_KEYS: { value: SendTier; key: string }[] = [
  { value: 'new', key: 'admin.web.mailSending.tiers.new' },
  { value: 'standard', key: 'admin.web.mailSending.tiers.standard' },
  { value: 'custom', key: 'admin.web.mailSending.tiers.custom' },
  { value: 'unlimited', key: 'admin.web.mailSending.tiers.unlimited' },
]

/** **Set limits**: a tier, or custom numbers (1 to 10,000,000 each). */
function LimitsForm({ policy, onClose }: { policy: MailSendPolicy; onClose: () => void }) {
  const { t } = useTranslation()
  const ids = useId()
  const save = useSetSendPolicy()
  const tiers = useSendTiers()
  const [tier, setTier] = useState<SendTier>(policy.tier)
  const [texts, setTexts] = useState(() => limitTexts(policy.limits ?? STANDARD_LIMITS))
  const numbers = limitNumbers(texts)
  const valid = tier !== 'custom' || limitsValid(numbers)
  const tierOptions = TIER_OPTION_KEYS.map((option) => ({ value: option.value, label: t(option.key) }))

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!valid || save.isPending) return
    save.mutate(
      { workspaceId: policy.workspace_id, body: { tier, custom_limits: tier === 'custom' ? numbers : null } },
      { onSuccess: () => { toast(t('admin.web.mailSending.limitsSaved', { name: policy.workspace_name })); onClose() } },
    )
  }

  const tierLimits = tier === 'new' || tier === 'standard' ? tiers.data?.[tier] : null
  return (
    <Modal title={t('admin.web.mailSending.limitsTitle', { name: policy.workspace_name })} onClose={onClose} dismissible={!save.isPending}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${ids}-tier`}>
            {t('admin.web.mailSending.tierLabel')}
            <InfoTip text={t('admin.web.mailSending.tierTip')} />
          </FieldLabel>
          <Select items={tierOptions} value={tier} onValueChange={(value) => setTier(value as SendTier)}>
            <SelectTrigger id={`${ids}-tier`} className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {tierOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {tier === 'custom' ? <LimitInputs id={`${ids}-custom`} texts={texts} onChange={setTexts} /> : null}
        {tierLimits ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[0.8125rem]">
            {limitRows(tierLimits).map((row) => (
              <li key={row.label} className="flex gap-3">
                <span className="min-w-0 flex-1 text-muted-foreground">{row.label}</span>
                <span>{row.value}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {tier === 'custom' && !valid ? <p className="m-0 text-xs text-destructive">{t('admin.web.mailSending.invalidNumber')}</p> : null}
        {save.error ? <p role="alert" className="text-sm text-destructive">{mailProblem(save.error, t('admin.web.mailSending.saveLimitsError'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('admin.web.mailSending.cancel')}</DialogClose>
          <Button type="submit" disabled={!valid || save.isPending}>{save.isPending ? t('admin.web.mailSending.saving') : t('admin.web.mailSending.save')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}
