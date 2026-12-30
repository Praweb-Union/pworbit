import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { mcpClientCommands, mcpUrl } from '@orbit/api/mcp'
import { SettingsCard } from '@/components/common/SettingsCard'
import { CopyCodeButton } from '@/components/common/CopyCodeButton'
import { OAuthConnections } from '@/features/auth/components/OAuthConnections'
import { useTranslation } from '@/lib/i18n'

/** Account view: connect AI clients to Orbit's scoped MCP server, and see the connected ones. */
export function AgenticPage() {
  const { t } = useTranslation()
  return (
    <>
      <McpServerCards tokens={<>
        {t('settings.webCore.agentic.tokensPrefix')}{' '}
        <Link to="/settings/api" className="text-foreground underline underline-offset-2">{t('settings.webCore.agentic.apiLink')}</Link>{t('settings.webCore.agentic.period')}
      </>} />
      <OAuthConnections />
    </>
  )
}

/** The MCP address and the setup command of each client. `tokens` says where API tokens are made. */
export function McpServerCards({ tokens }: { tokens: ReactNode }) {
  const { t } = useTranslation()
  const url = mcpUrl(window.location.origin)
  return (
    <>
      <SettingsCard title={t('settings.webCore.agentic.serverTitle')} description={t('settings.webCore.agentic.serverDescription')}>
        <CodeBlock text={url} />
      </SettingsCard>
      <SettingsCard title={t('settings.webCore.agentic.connectTitle')} description={t('settings.webCore.agentic.connectDescription')}>
        <div className="flex flex-col gap-4">
          {mcpClientCommands(url).map((entry) => (
            <div key={entry.client} className="flex flex-col gap-1.5">
              <p className="text-[0.8125rem] font-medium text-foreground">{entry.client}</p>
              <CodeBlock text={entry.command} />
              <p className="text-xs text-muted-foreground">{entry.signIn}</p>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">{t('settings.webCore.agentic.remote')}</p>
          <p className="text-xs text-muted-foreground">{tokens}</p>
        </div>
      </SettingsCard>
    </>
  )
}

function CodeBlock({ text }: { text: string }) {
  return (
    <div className="group relative rounded-md bg-muted/50 py-2.5 pr-20 pl-3">
      <pre className="font-mono text-xs leading-5 break-all whitespace-pre-wrap text-foreground">{text}</pre>
      <CopyCodeButton getText={() => text} className="absolute top-1.5 right-1.5" />
    </div>
  )
}
