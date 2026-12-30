import { MailManagerGate, useMailManager } from '../../../../components/settings/mail/DomainGate'
import { ProviderConnections } from '../../../../components/settings/mail/ProviderConnections'
import { SettingsShell, WORKSPACE_NAV } from '../../../../components/settings/Shell'
import { useMailProviders, useMailSendRoutes } from '../../../../hooks/mail-domains'
import { useTranslation } from '../../../../i18n'

/** The web's Settings → Mail → Providers: the workspace's incoming providers and outgoing routes, and the server's ones it may use. */
export default function MailProvidersScreen() {
  const { t } = useTranslation()
  const manager = useMailManager()
  const providers = useMailProviders('workspace', manager)
  const routes = useMailSendRoutes('workspace', manager)
  return (
    <SettingsShell title={t('mail.mobileSettings.common.settings')} nav={WORKSPACE_NAV} onRefresh={manager ? () => Promise.all([providers.refetch(), routes.refetch()]) : undefined}>
      <MailManagerGate title={t('mail.mobileSettings.providers.title')}>
        <ProviderConnections scope="workspace" />
      </MailManagerGate>
    </SettingsShell>
  )
}
