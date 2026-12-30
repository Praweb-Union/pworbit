import { useState } from 'react'
import { View } from 'react-native'

import { ConnectGithubPrompt } from '../../../components/github/ConnectGithubPrompt'
import { ConfirmDialog, type ConfirmRequest } from '../../../components/settings/Dialog'
import { ACCOUNT_NAV, Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell } from '../../../components/settings/Shell'
import { CONNECT_MESSAGES } from '../../../data/github-api'
import { useConnectGithub, useDisconnectGithub, useGithubConnection } from '../../../hooks/github'
import { useOrbit } from '../../../orbit-context'
import { Button } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** The web's Account settings → GitHub: the member's own GitHub account, to review pull requests as themselves. */
export default function GithubAccountScreen() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const query = useGithubConnection()
  const connect = useConnectGithub()
  const disconnect = useDisconnectGithub()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const description = t('profile.mobile.githubAccount.description', { workspace: workspace.name })
  const data = query.data
  const outcome = connect.data

  return (
    <SettingsShell title={t('profile.mobile.common.accountSettings')} nav={ACCOUNT_NAV} onRefresh={() => query.refetch()}>
      <SettingsCard title={t('profile.mobile.githubAccount.title')} description={description} flush={data !== undefined && data.status !== 'unavailable' && data.status !== 'needs_recreate'}>
        {query.isError ? <View className="p-4"><Note error>{t('profile.mobile.githubAccount.loadError')}</Note></View> : null}
        {query.isPending ? <View className="p-4"><Note loading>{t('profile.mobile.githubAccount.loading')}</Note></View> : null}
        {data && (data.status === 'unavailable' || data.status === 'needs_recreate') ? <ConnectGithubPrompt status={data.status} /> : null}
        {data && data.status !== 'unavailable' && data.status !== 'needs_recreate' ? (
          <SettingsRow first>
            <RowIcon icon="link2" />
            <RowText
              title={data.login ?? t('profile.mobile.githubAccount.title')}
              subtitle={data.status === 'connected' ? t('profile.mobile.common.connected') : data.status === 'broken' ? t('profile.mobile.githubAccount.broken') : t('profile.mobile.common.notConnected')}
            />
            {data.status === 'connected' ? (
              <Button
                label={t('profile.mobile.common.disconnect')}
                variant="ghost"
                disabled={disconnect.isPending}
                onPress={() =>
                  setConfirm({
                    title: t('profile.mobile.githubAccount.disconnectTitle'),
                    description: t('profile.mobile.githubAccount.disconnectDesc'),
                    confirmLabel: t('profile.mobile.common.disconnect'),
                    danger: true,
                    onConfirm: () => disconnect.mutate(),
                  })
                }
              />
            ) : (
              <Button label={data.status === 'broken' ? t('profile.mobile.githubAccount.reconnect') : t('profile.mobile.githubAccount.connect')} variant="outline" loading={connect.isPending} onPress={() => connect.mutate()} />
            )}
          </SettingsRow>
        ) : null}
        {outcome ? <View className="px-4 pb-3"><Note error={outcome !== 'connected'}>{CONNECT_MESSAGES[outcome]}</Note></View> : null}
        {connect.isError ? <View className="px-4 pb-3"><Note error>{t('profile.mobile.githubAccount.startError')}</Note></View> : null}
      </SettingsCard>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsShell>
  )
}
