/** The web's `DomainRoute.tsx`: where a domain's mail arrives, and how it is sent. */
import type { ReactNode } from 'react'
import { View } from 'react-native'

import type { MailDomain, MailProviderView, MailSendRouteList } from '../../../data/mail-domains-api'
import { DIRECT, mailProblem, routeOptions } from '../../../data/mail-settings'
import { useDomainWrites } from '../../../hooks/mail-domains'
import { useTranslation } from '../../../i18n'
import { LabelTip } from '../../../ui'
import { routeLabelText } from './mailI18n'
import { Select } from '../Shell'

/** A message for the card (the web's toasts). */
export type Notify = (text: string, error?: boolean) => void

/** The select of where mail arrives: this server, or a provider. */
export function RouteSelect({ label, value, providers, disabled, onChange }: { label: string; value: string; providers: MailProviderView[]; disabled?: boolean; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const options = routeOptions(providers).map((option) => (option.value === DIRECT ? { ...option, label: t('mail.mobileSettings.route.directOption') } : option))
  return <Select label={label} value={value} options={options} disabled={disabled} onChange={onChange} />
}

/** A label with its help above a select (a phone row has no room for both side by side). */
function RouteRow({ label, help, children }: { label: string; help: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <LabelTip label={label} text={help} className="text-[12px] text-muted-foreground" />
      {children}
    </View>
  )
}

/** A domain's row: where its mail arrives. A change makes the MX record below expect the provider's hosts. */
export function DomainRouteRow({ domain, providers, notify }: { domain: MailDomain; providers: MailProviderView[]; notify: Notify }) {
  const { t } = useTranslation()
  const { setRoute } = useDomainWrites()
  return (
    <RouteRow label={t('mail.mobileSettings.route.receiveThrough')} help={t('mail.mobileSettings.route.receiveThroughHelp', { domain: domain.name })}>
      <RouteSelect
        label={t('mail.mobileSettings.route.arrivesFor', { domain: domain.name })}
        value={domain.provider?.id ?? DIRECT}
        providers={providers}
        disabled={setRoute.isPending}
        onChange={(value) =>
          setRoute.mutate(
            { domainId: domain.id, providerId: value === DIRECT ? null : value },
            {
              onSuccess: () => notify(t('mail.mobileSettings.route.saved')),
              onError: (error) => notify(mailProblem(error, t('mail.mobileSettings.route.saveFailed')), true),
            },
          )
        }
      />
    </RouteRow>
  )
}

/** The select value of the server's default route. */
const DEFAULT_ROUTE = 'default'

/** A domain's row, next to the catch-all: how its mail is sent. A change makes the SPF record expect the route's servers. */
export function DomainSendRouteRow({ domain, routes, notify }: { domain: MailDomain; routes: MailSendRouteList; notify: Notify }) {
  const { t } = useTranslation()
  const { setSendRoute } = useDomainWrites()
  const fallback = routes.routes.find((route) => route.id === routes.default_route_id)
  // the server's default is a choice only when the server has one
  const options = [
    ...(fallback ? [{ value: DEFAULT_ROUTE, label: t('mail.mobileSettings.route.serverDefault', { name: fallback.name }) }] : []),
    ...routes.routes.map((route) => ({ value: route.id, label: `${route.name} (${routeLabelText(t, route.kind)})` })),
  ]
  return (
    <View className="gap-1.5 border-t border-border px-4 py-3">
      <LabelTip label={t('mail.mobileSettings.route.sendThrough')} className="font-noto-medium text-[13px] text-foreground" text={t('mail.mobileSettings.route.sendThroughHelp', { domain: domain.name })} />
      <Select
        label={t('mail.mobileSettings.route.sentFrom', { domain: domain.name })}
        // the domain's own route; without one it follows the server's default, whatever that becomes
        value={domain.own_send_route_id ?? (fallback ? DEFAULT_ROUTE : '')}
        placeholder={t('mail.mobileSettings.common.pickSendRoute')}
        options={options}
        disabled={setSendRoute.isPending}
        onChange={(next) =>
          setSendRoute.mutate(
            { domainId: domain.id, routeId: next === DEFAULT_ROUTE ? null : next },
            {
              onSuccess: () => notify(t('mail.mobileSettings.route.sendSaved')),
              onError: (error) => notify(mailProblem(error, t('mail.mobileSettings.route.sendSaveFailed')), true),
            },
          )
        }
      />
    </View>
  )
}
