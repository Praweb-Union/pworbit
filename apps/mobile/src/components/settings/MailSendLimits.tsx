/** The web's Admin → Limits → Email (`MailSendingAdmin.tsx`): the tier limits and the sending of each workspace. */
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { View } from 'react-native'

import type { SendTier } from '@orbit/api/generated/types.gen'
import { LIMIT_FIELDS, type LimitTexts, limitNumbers, limitsValid, limitTexts, type MailSendPolicy, STANDARD_LIMITS, type TierLimits } from '../../data/admin-mail-api'
import { mailProblem, percent, since } from '../../data/mail-settings'
import { useAuthOptions } from '../../hooks/account'
import { useTranslation } from '../../i18n'
import { useSendLimitWrites, useSendPolicies, useSendTiers } from '../../hooks/admin-mail'
import { Button, Input, LabelTip, Text } from '../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from './Dialog'
import { localizedLimitRows, tierLabel } from './mail/mailI18n'
import { Badge, Note, Select, SettingsCard, SettingsRow } from './Shell'

const INVALID_KEY = 'mail.mobileSettings.limits.invalid'

/** The five numbers of a tier or of a custom policy. */
function LimitInputs({ texts, onChange }: { texts: LimitTexts; onChange: (texts: LimitTexts) => void }) {
  return (
    <View className="gap-3">
      {LIMIT_FIELDS.map((field) => (
        <Input key={field.name} label={field.label} keyboardType="number-pad" autoComplete="off" value={texts[field.name]} onChangeText={(value) => onChange({ ...texts, [field.name]: value })} />
      ))}
    </View>
  )
}

/** Tier limits, then Sending by workspace. */
export function MailSendLimits() {
  return (
    <>
      <TierDefaultsCard />
      <SendPoliciesCard />
    </>
  )
}

/** The limits of the New and Standard tiers, which every workspace on those tiers uses. */
function TierDefaultsCard() {
  const { t } = useTranslation()
  const tiers = useSendTiers()
  // here, not in the form: a save remounts the form
  const save = useSendLimitWrites().tiers
  const cloud = useAuthOptions().data?.billing_enabled ?? false
  return (
    <SettingsCard
      title={t('mail.mobileSettings.limits.tierLimitsTitle')}
      description={t(cloud ? 'mail.mobileSettings.limits.tierDescCloud' : 'mail.mobileSettings.limits.tierDescSelfHosted')}
    >
      {tiers.isPending ? <Note loading>{t('mail.mobileSettings.limits.loadingTiers')}</Note> : null}
      {tiers.isError ? (
        <View className="flex-row flex-wrap items-center gap-2">
          <Note error>{mailProblem(tiers.error, t('mail.mobileSettings.limits.tiersLoadFailed'))}</Note>
          <Button label={t('mail.mobileSettings.common.retry')} variant="ghost" onPress={() => void tiers.refetch()} />
        </View>
      ) : null}
      {/* a fresh form for each saved version */}
      {tiers.data ? <TierForm key={JSON.stringify(tiers.data)} saved={tiers.data} save={save} /> : null}
    </SettingsCard>
  )
}

function TierForm({ saved, save }: { saved: TierLimits; save: ReturnType<typeof useSendLimitWrites>['tiers'] }) {
  const { t } = useTranslation()
  const [texts, setTexts] = useState({ new: limitTexts(saved.new), standard: limitTexts(saved.standard) })
  const next: TierLimits = { new: limitNumbers(texts.new), standard: limitNumbers(texts.standard) }
  const valid = limitsValid(next.new) && limitsValid(next.standard)
  const changed = JSON.stringify(next) !== JSON.stringify(saved)

  return (
    <View className="gap-4">
      {(['new', 'standard'] as const).map((tier, index) => (
        <View key={tier} className={`gap-2 ${index > 0 ? 'border-t border-border pt-4' : ''}`}>
          <Text accessibilityRole="header" className="font-noto-semibold text-[16px]">{tierLabel(t, tier)}</Text>
          <LimitInputs texts={texts[tier]} onChange={(changedTexts) => setTexts((current) => ({ ...current, [tier]: changedTexts }))} />
        </View>
      ))}
      {!valid ? <Note error>{t(INVALID_KEY)}</Note> : null}
      {save.isError ? <Note error>{mailProblem(save.error, t('mail.mobileSettings.limits.tiersSaveFailed'))}</Note> : null}
      {save.isSuccess && !changed ? <Note>{t('mail.mobileSettings.limits.tiersSaved')}</Note> : null}
      <View className="flex-row">
        <Button label={save.isPending ? t('mail.mobileSettings.common.saving') : t('mail.mobileSettings.common.save')} disabled={!valid || !changed || save.isPending} onPress={() => {
          save.reset()
          save.mutate(next)
        }} />
      </View>
    </View>
  )
}

/** Every workspace's tier, use, bounce and complaint rates and pause, with **Resume** and **Set limits**. */
function SendPoliciesCard() {
  const { t } = useTranslation()
  const policies = useSendPolicies()
  const [editing, setEditing] = useState<MailSendPolicy | null>(null)
  return (
    <SettingsCard title={t('mail.mobileSettings.limits.byWorkspaceTitle')} description={t('mail.mobileSettings.limits.byWorkspaceDescription')} flush>
      {policies.isPending ? <SettingsRow first><Note loading>{t('mail.mobileSettings.limits.loadingWorkspaces')}</Note></SettingsRow> : null}
      {policies.isError ? (
        <SettingsRow first>
          <View className="flex-1 flex-row flex-wrap items-center gap-2">
            <Note error>{mailProblem(policies.error, t('mail.mobileSettings.limits.workspacesLoadFailed'))}</Note>
            <Button label={t('mail.mobileSettings.common.retry')} variant="ghost" onPress={() => void policies.refetch()} />
          </View>
        </SettingsRow>
      ) : null}
      {policies.data?.length === 0 ? <SettingsRow first><Note>{t('mail.mobileSettings.limits.noWorkspaces')}</Note></SettingsRow> : null}
      {policies.data?.map((policy, index) => <PolicyRow key={policy.workspace_id} first={index === 0} policy={policy} onSetLimits={() => setEditing(policy)} />)}
      {editing ? <LimitsForm policy={editing} onClose={() => setEditing(null)} /> : null}
    </SettingsCard>
  )
}

function PolicyRow({ policy, first, onSetLimits }: { policy: MailSendPolicy; first: boolean; onSetLimits: () => void }) {
  const { t } = useTranslation()
  const resume = useSendLimitWrites().resume
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const number = (value: number) => value.toLocaleString('en-US')
  return (
    <View className={`gap-2 border-border px-4 py-3 ${first ? '' : 'border-t'}`}>
      <View className="gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px]">{policy.workspace_name}</Text>
          <Badge label={tierLabel(t, policy.tier)} tone="outline" />
          {policy.paused_at ? <Badge label={t('mail.mobileSettings.limits.paused')} tone="destructive" /> : null}
        </View>
        <Text className="text-[12px] leading-[17px] text-muted-foreground">
          {policy.limits
            ? t('mail.mobileSettings.limits.usageWithLimits', { hour: number(policy.use_hour), hourLimit: number(policy.limits.per_ws_hour), day: number(policy.use_day), dayLimit: number(policy.limits.per_ws_day) })
            : t('mail.mobileSettings.limits.usageNoLimits', { hour: number(policy.use_hour), day: number(policy.use_day) })}
        </Text>
        <Text className="text-[12px] leading-[17px] text-muted-foreground">
          {t('mail.mobileSettings.limits.rates7DaysWithPrefix', { count: policy.recipients_7d, bounce: percent(policy.hard_bounce_rate_7d), complaint: percent(policy.complaint_rate_7d) })}
        </Text>
        {policy.paused_at ? (
          <Text className="text-[12px] leading-[17px] text-destructive">
            {t('mail.mobileSettings.limits.pausedAt', { time: since(policy.paused_at), reason: policy.pause_reason ? `: ${policy.pause_reason}` : '.' })}
          </Text>
        ) : null}
        {resume.isError ? <Note error>{mailProblem(resume.error, t('mail.mobileSettings.limits.resumeFailed'))}</Note> : null}
        {resume.isSuccess && !policy.paused_at ? <Note>{t('mail.mobileSettings.limits.resumed', { name: policy.workspace_name })}</Note> : null}
      </View>
      <View className="flex-row flex-wrap gap-1">
        {policy.paused_at ? (
          <Button
            label={t('mail.mobileSettings.limits.resume')}
            variant="outline"
            size="sm"
            disabled={resume.isPending}
            onPress={() =>
              setConfirm({
                title: t('mail.mobileSettings.limits.resumeTitle', { name: policy.workspace_name }),
                description: t('mail.mobileSettings.limits.resumeDescription'),
                confirmLabel: t('mail.mobileSettings.limits.resume'),
                onConfirm: () => resume.mutate(policy.workspace_id),
              })
            }
          />
        ) : null}
        <Button label={t('mail.mobileSettings.limits.setLimits')} variant="ghost" size="sm" onPress={onSetLimits} />
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </View>
  )
}

const tierOptions = (t: TFunction): { value: SendTier; label: string }[] => (['new', 'standard', 'custom', 'unlimited'] as const).map((value) => ({ value, label: tierLabel(t, value) }))

/** **Set limits**: a tier, or custom numbers (1 to 10,000,000 each). */
function LimitsForm({ policy, onClose }: { policy: MailSendPolicy; onClose: () => void }) {
  const { t } = useTranslation()
  const save = useSendLimitWrites().policy
  const tiers = useSendTiers()
  const [tier, setTier] = useState<SendTier>(policy.tier)
  const [texts, setTexts] = useState(() => limitTexts(policy.limits ?? STANDARD_LIMITS))
  const numbers = limitNumbers(texts)
  const valid = tier !== 'custom' || limitsValid(numbers)
  const close = () => {
    if (!save.isPending) onClose()
  }
  const submit = () => {
    if (!valid || save.isPending) return
    save.mutate({ workspaceId: policy.workspace_id, body: { tier, custom_limits: tier === 'custom' ? numbers : null } }, { onSuccess: onClose })
  }
  const tierLimits = tier === 'new' || tier === 'standard' ? tiers.data?.[tier] : null

  return (
    <Dialog
      visible
      title={t('mail.mobileSettings.limits.limitsOf', { name: policy.workspace_name })}
      onClose={close}
      footer={
        <>
          <Button label={t('mail.mobileSettings.common.cancel')} variant="outline" disabled={save.isPending} onPress={close} />
          <Button label={save.isPending ? t('mail.mobileSettings.common.saving') : t('mail.mobileSettings.common.save')} disabled={!valid || save.isPending} onPress={submit} />
        </>
      }
    >
      <View className="gap-2">
        <LabelTip label={t('mail.mobileSettings.limits.tierLabel')} text={t('mail.mobileSettings.limits.tierHelp')} />
        <Select label={t('mail.mobileSettings.limits.tierLabel')} value={tier} options={tierOptions(t)} onChange={setTier} />
      </View>
      {tier === 'custom' ? <LimitInputs texts={texts} onChange={setTexts} /> : null}
      {tierLimits ? (
        <View className="gap-1">
          {localizedLimitRows(t, tierLimits).map((row) => (
            <View key={row.label} className="flex-row gap-3">
              <Text className="flex-1 text-[13px] text-muted-foreground">{row.label}</Text>
              <Text className="text-[13px]">{row.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {tier === 'custom' && !valid ? <Note error>{t(INVALID_KEY)}</Note> : null}
      {save.isError ? <Note error>{mailProblem(save.error, t('mail.mobileSettings.limits.saveFailed'))}</Note> : null}
    </Dialog>
  )
}
