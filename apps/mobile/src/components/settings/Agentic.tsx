import { mcpClientCommands, mcpUrl } from '@orbit/api/mcp'
import * as Clipboard from 'expo-clipboard'
import { Link } from 'expo-router'
import { type ReactNode, useEffect, useState } from 'react'
import { View } from 'react-native'

import { Note, RowIcon, RowText, SettingsCard, SettingsRow, SettingsShell, type SettingsNavItem, SmallOutlineButton } from './Shell'
import { useDisconnectOAuth, useOAuthConnections } from '../../hooks/account'
import { useOrbit } from '../../orbit-context'
import { errorMessage } from '../../session-context'
import { Button, Text } from '../../ui'
import { useTranslation } from '../../i18n'

/**
 * The account's Agentic page: the MCP server address, the command that adds it to each client, and the connected
 * clients. The workspace shows the same cards on its API & MCP page (`settings/api.tsx`).
 */
export function AgenticScreen({ title, nav }: { title: string; nav: readonly SettingsNavItem[] }) {
  const { t } = useTranslation()
  const connections = useOAuthConnections()
  return (
    <SettingsShell title={title} nav={nav} onRefresh={() => connections.refetch()}>
      <McpCards
        tokens={
          <>
            {t('settings.mobileCore.agentic.tokensPrefix')}{' '}
            <Link href="/settings/api" className="text-foreground underline">
              {t('settings.mobileCore.agentic.apiMcpLink')}
            </Link>
            .
          </>
        }
      />
      <ConnectedApps />
    </SettingsShell>
  )
}

/** The MCP server address and the command that adds it to each client, each with the web's Copy button; `tokens` is the last note. */
export function McpCards({ tokens }: { tokens: ReactNode }) {
  const { t } = useTranslation()
  const { session } = useOrbit()
  const url = mcpUrl(session.server)
  return (
    <>
      <SettingsCard title={t('settings.mobileCore.agentic.mcpServerTitle')} description={t('settings.mobileCore.agentic.mcpServerDescription')}>
        <Code text={url} />
      </SettingsCard>

      <SettingsCard title={t('settings.mobileCore.agentic.connectTitle')} description={t('settings.mobileCore.agentic.connectDescription')}>
        <View className="gap-4">
          {mcpClientCommands(url).map((entry) => (
            <View key={entry.client} className="gap-1.5">
              <Text className="text-[13px] font-medium">{entry.client}</Text>
              <Code text={entry.command} />
              <Text className="text-xs text-muted-foreground">{entry.signIn}</Text>
            </View>
          ))}
          <Text className="text-xs text-muted-foreground">{t('settings.mobileCore.agentic.remoteNote')}</Text>
          <Text className="text-xs text-muted-foreground">{tokens}</Text>
        </View>
      </SettingsCard>
    </>
  )
}

/** The MCP clients with approved access, each with Disconnect. */
export function ConnectedApps() {
  const { t } = useTranslation()
  const connections = useOAuthConnections()
  const disconnect = useDisconnectOAuth()
  const list = connections.data ?? []
  return (
    <SettingsCard title={t('settings.mobileCore.agentic.connectedTitle')} description={t('settings.mobileCore.agentic.connectedDescription')} flush>
      {connections.isPending ? <View className="p-4"><Note loading>{t('settings.mobileCore.agentic.loadingConnections')}</Note></View> : null}
      {connections.isError ? <View className="p-4"><Note error>{t('settings.mobileCore.agentic.connectionsLoadFailed')}</Note></View> : null}
      {connections.data && list.length === 0 ? <View className="p-4"><Note>{t('settings.mobileCore.agentic.noConnectedApps')}</Note></View> : null}
      {list.map((connection, index) => (
        <SettingsRow key={connection.id} first={index === 0}>
          <RowIcon icon="robot" />
          <RowText title={connection.client_name} subtitle={t('settings.mobileCore.agentic.connectionSubtitle', { workspace: connection.workspace_name, scope: connection.scope, projects: connection.project_names.join(', '), time: connectedAt(connection.created_at) })} />
          <Button label={t('settings.mobileCore.agentic.disconnect')} variant="ghost" size="sm" disabled={disconnect.isPending} onPress={() => disconnect.mutate(connection.id)} />
        </SettingsRow>
      ))}
      {disconnect.isError ? <View className="p-4"><Note error>{t('settings.mobileCore.agentic.disconnectFailed', { error: errorMessage(disconnect.error) })}</Note></View> : null}
    </SettingsCard>
  )
}

const connectedAt = (millis: number) => new Date(millis).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/** The web's `CodeBlock`: the text on the faint muted fill, room on the right for the Copy button in the corner. */
function Code({ text }: { text: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 1600)
    return () => clearTimeout(timer)
  }, [state])
  const copy = () => Clipboard.setStringAsync(text).then((done) => setState(done ? 'copied' : 'failed'), () => setState('failed'))
  return (
    <View className="rounded-md bg-muted/50 py-2.5 pr-20 pl-3">
      <Text selectable className="font-mono text-xs leading-5 text-foreground">{text}</Text>
      <View className="absolute top-1.5 right-1.5">
        <SmallOutlineButton label={state === 'copied' ? t('settings.mobileCore.agentic.copied') : state === 'failed' ? t('settings.mobileCore.agentic.copyFailed') : t('settings.mobileCore.agentic.copy')} accessibilityLabel={t('settings.mobileCore.agentic.copyCode')} icon="copy" muted state={state} onPress={() => void copy()} />
      </View>
    </View>
  )
}
