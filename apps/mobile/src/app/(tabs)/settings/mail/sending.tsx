import { Callout } from '../../../../components/settings/mail/SendRouteForm'
import { PolicyRows } from '../../../../components/settings/mail/SendRouteList'
import { Note, SettingsCard, SettingsRow, SettingsShell, WORKSPACE_NAV } from '../../../../components/settings/Shell'
import { mailProblem, since } from '../../../../data/mail-settings'
import { useMailEnabled, useSendPolicy } from '../../../../hooks/mail'
import { useBillingEnabled } from '../../../../hooks/workspace-settings'
import { useTranslation } from '../../../../i18n'
import { useOrbit } from '../../../../orbit-context'

/** The web's Settings → Mail → Sending: the workspace's tier and limits, and a paused banner. Its routes are in Providers. */
export default function MailSendingScreen() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const mailEnabled = useMailEnabled()
  const canManage = workspace.permissions.includes('mail.manage')
  const policy = useSendPolicy(mailEnabled && canManage)
  return (
    <SettingsShell title={t('mail.mobileSettings.common.settings')} nav={WORKSPACE_NAV} onRefresh={mailEnabled && canManage ? () => policy.refetch() : undefined}>
      {!mailEnabled ? (
        <SettingsCard title={t('mail.mobileSettings.sending.title')}>
          <Note>{t('mail.mobileSettings.common.mailOff')}</Note>
        </SettingsCard>
      ) : !canManage ? (
        <SettingsCard title={t('mail.mobileSettings.sending.title')}>
          <Note>{t('mail.mobileSettings.common.managersOnly')}</Note>
        </SettingsCard>
      ) : (
        <>
          <PausedAlert />
          <SendLimitsCard />
        </>
      )}
    </SettingsShell>
  )
}

function PausedAlert() {
  const { t } = useTranslation()
  const policy = useSendPolicy(true)
  if (!policy.data?.paused_at) return null
  return (
    <Callout
      destructive
      title={t('mail.mobileSettings.sending.pausedTitle')}
      description={t('mail.mobileSettings.sending.pausedDescription', {
        reason: policy.data.pause_reason ? `${policy.data.pause_reason} ` : '',
        time: since(policy.data.paused_at),
      })}
    />
  )
}

function SendLimitsCard() {
  const { t } = useTranslation()
  const policy = useSendPolicy(true)
  const cloud = useBillingEnabled()
  return (
    <SettingsCard
      title={t('mail.mobileSettings.sending.limitsTitle')}
      description={t(cloud ? 'mail.mobileSettings.sending.limitsDescCloud' : 'mail.mobileSettings.sending.limitsDescSelfHosted')}
      flush
    >
      {policy.isPending ? (
        <SettingsRow first>
          <Note loading>{t('mail.mobileSettings.sending.loadingLimits')}</Note>
        </SettingsRow>
      ) : null}
      {policy.isError ? (
        <SettingsRow first>
          <Note error>{mailProblem(policy.error, t('mail.mobileSettings.sending.limitsLoadFailed'))}</Note>
        </SettingsRow>
      ) : null}
      {policy.data && policy.data.shared_domains === 0 ? (
        <SettingsRow first>
          <Note>{t('mail.mobileSettings.sending.noLimits')}</Note>
        </SettingsRow>
      ) : null}
      {policy.data && policy.data.shared_domains > 0 ? <PolicyRows policy={policy.data} /> : null}
    </SettingsCard>
  )
}
