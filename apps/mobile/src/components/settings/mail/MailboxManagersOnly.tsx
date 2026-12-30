import type { ReactNode } from 'react'

import { useMailEnabled } from '../../../hooks/mail'
import { useTranslation } from '../../../i18n'
import { useOrbit } from '../../../orbit-context'
import { Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../Shell'

/**
 * A Settings → Mail manager page (Mailboxes, Mail labels, Suppressions, Failed messages): the web's `MailGate` and
 * `MailManagersOnly`. `children` render only while Mail is on and the user holds `mail.manage`.
 */
export function MailManagerPage({ title, onRefresh, children }: { title: string; onRefresh?: () => Promise<unknown>; children: ReactNode }) {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const mailOn = useMailEnabled()
  const canManage = workspace.permissions.includes('mail.manage')
  return (
    <SettingsShell title={t('mail.mobileSettings.common.settings')} nav={WORKSPACE_NAV} onRefresh={mailOn && canManage ? onRefresh : undefined}>
      {!mailOn ? (
        <SettingsCard title={title}>
          <Note>{t('mail.mobileSettings.common.mailOffBoth')}</Note>
        </SettingsCard>
      ) : !canManage ? (
        <SettingsCard title={title}>
          <Note>{t('mail.mobileSettings.common.managersOnly')}</Note>
        </SettingsCard>
      ) : (
        children
      )}
    </SettingsShell>
  )
}
