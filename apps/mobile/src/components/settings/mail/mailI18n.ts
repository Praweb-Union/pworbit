/** Shared, in-scope translations of labels that come from the mobile data layer (`data/mail-settings.ts` and friends). */
import type { Limits } from '@orbit/api/generated/types.gen'

import type { SendRouteKind } from '../../../data/mail-settings'
import type { SwipeAction } from '../../../data/mail-swipe'
import type { useTranslation } from '../../../i18n'

type Translate = ReturnType<typeof useTranslation>['t']

const TIER_KEYS: Record<string, string> = {
  new: 'mail.mobileSettings.tiers.new',
  standard: 'mail.mobileSettings.tiers.standard',
  custom: 'mail.mobileSettings.tiers.custom',
  unlimited: 'mail.mobileSettings.tiers.unlimited',
}

export function tierLabel(t: Translate, tier: string): string {
  return t(TIER_KEYS[tier] ?? tier)
}

const ROUTE_KEYS: Record<string, string> = {
  direct: 'mail.mobileSettings.routeKinds.direct',
  smtp: 'mail.mobileSettings.routeKinds.smtp',
  postshiba: 'mail.mobileSettings.routeKinds.postshiba',
  postmark: 'mail.mobileSettings.routeKinds.postmark',
  resend: 'mail.mobileSettings.routeKinds.resend',
  mailgun: 'mail.mobileSettings.routeKinds.mailgun',
  ses: 'mail.mobileSettings.routeKinds.ses',
  cloudflare: 'mail.mobileSettings.routeKinds.cloudflare',
}

export function routeLabelText(t: Translate, kind: string): string {
  return ROUTE_KEYS[kind] ? t(ROUTE_KEYS[kind]) : kind
}

const SECRET_KEYS: Record<string, string> = {
  webhook_user: 'mail.mobileSettings.secrets.webhookUser',
  webhook_password: 'mail.mobileSettings.secrets.webhookPassword',
  event_secret: 'mail.mobileSettings.secrets.eventSecret',
  signing_secret: 'mail.mobileSettings.secrets.signingSecret',
  basic_user: 'mail.mobileSettings.secrets.basicUser',
  basic_password: 'mail.mobileSettings.secrets.basicPassword',
}

export function secretLabel(t: Translate, name: string, lower = false): string {
  const text = SECRET_KEYS[name] ? t(SECRET_KEYS[name]) : name
  return lower ? text.toLowerCase() : text
}

/** The tier or policy limits as rows, translated. */
export function localizedLimitRows(t: Translate, limits: Limits | null): { label: string; value: string }[] {
  if (!limits) return [{ label: t('mail.mobileSettings.limits.noneLabel'), value: t('mail.mobileSettings.limits.noneValue') }]
  const number = (value: number) => value.toLocaleString('en-US')
  return [
    {
      label: t('mail.mobileSettings.limits.eachMember'),
      value: t('mail.mobileSettings.limits.memberValue', { hour: number(limits.per_user_hour), day: number(limits.per_user_day) }),
    },
    {
      label: t('mail.mobileSettings.limits.workspace'),
      value: t('mail.mobileSettings.limits.workspaceValue', { hour: number(limits.per_ws_hour), day: number(limits.per_ws_day) }),
    },
    { label: t('mail.mobileSettings.limits.recipientsOfOne'), value: number(limits.max_recipients) },
  ]
}

const STATUS_KEYS: Record<string, string> = {
  pending: 'mail.mobileSettings.domainStatus.pending',
  verified: 'mail.mobileSettings.domainStatus.verified',
  suspended: 'mail.mobileSettings.domainStatus.suspended',
  disabled: 'mail.mobileSettings.domainStatus.disabled',
}

export function domainStatusLabel(t: Translate, status: string): string {
  return STATUS_KEYS[status] ? t(STATUS_KEYS[status]) : status
}

const SWIPE_KEYS: Record<SwipeAction, string> = {
  none: 'mail.mobileSettings.swipe.none',
  archive: 'mail.mobileSettings.swipe.archive',
  trash: 'mail.mobileSettings.swipe.trash',
  read: 'mail.mobileSettings.swipe.read',
  star: 'mail.mobileSettings.swipe.star',
  spam: 'mail.mobileSettings.swipe.spam',
  reply: 'mail.mobileSettings.swipe.reply',
  reply_all: 'mail.mobileSettings.swipe.replyAll',
}

export function swipeLabel(t: Translate, action: SwipeAction): string {
  return t(SWIPE_KEYS[action])
}

/** What to set up at the provider for a route, translated (`routeSetupSteps` in `data/mail-settings.ts`). */
export function localizedRouteSetupSteps(t: Translate, kind: SendRouteKind, fromProvider = false): string[] {
  const step = (name: string) => t(`mail.mobileSettings.routeSteps.${kind}.${name}`)
  switch (kind) {
    case 'direct':
      return [step('one'), step('two'), step('three')]
    case 'smtp':
      return [step('one'), step('two')]
    case 'postshiba':
      return [step('one'), step('two'), step('three')]
    case 'postmark':
      return [step('one'), step('two'), step('three')]
    case 'resend':
      return [step('one'), step('two'), step('three')]
    case 'mailgun':
      return [step('one'), step('two')]
    case 'ses':
      return [step('one'), step('two'), step('three'), step('four')]
    case 'cloudflare':
      return fromProvider
        ? [step('providerOne'), step('providerTwo'), step('providerThree'), step('providerFour')]
        : [step('one'), step('two'), step('three')]
  }
}

/** The provider records a route adds for a domain, next to Orbit's own (`routeRecordsNote`). */
export function localizedRouteRecordsNote(t: Translate, kind: SendRouteKind, domain: string): string | null {
  if (kind === 'direct') return null
  return t(`mail.mobileSettings.recordsNote.${kind}`, { domain })
}
