import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { confirmAction } from '@/components/common/confirmAction'
import { ProviderMark } from '@/components/common/icons/ProviderMark'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { type FinishResult, useConnectGithub, useDisconnectGithub, useFinishGithub, useGithubConnection } from '@/features/github/api'
import { ConnectGithubPrompt } from '@/features/github/components/ConnectGithubPrompt'
import { RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { loadFailed } from '@/lib/connection'
import { i18n, useTranslation } from '@/lib/i18n'

const RESULTS: Record<FinishResult, { ok: boolean; key: string }> = {
  connected: { ok: true, key: 'settings.webCore.githubAccount.resultConnected' },
  failed: { ok: false, key: 'settings.webCore.githubAccount.resultFailed' },
  taken: { ok: false, key: 'settings.webCore.githubAccount.resultTaken' },
  mismatch: { ok: false, key: 'settings.webCore.githubAccount.resultMismatch' },
}

function showResult(result: FinishResult) {
  const shown = RESULTS[result]
  // The id keeps it to one toast when an effect runs again (StrictMode).
  ;(shown.ok ? toast.success : toast.error)(i18n.t(shown.key), { id: 'github-connect' })
}

/** Account settings → GitHub: the member's own GitHub account, used to review pull requests as themselves. */
export function GithubAccountPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const query = useGithubConnection(workspace.id)
  const connect = useConnectGithub(workspace.id)
  const disconnect = useDisconnectGithub(workspace.id)
  const [params, setParams] = useSearchParams()
  // the flow finishes in the workspace it started in (the member may have switched workspace on the way)
  const [finishIn] = useState(() => params.get('workspace') ?? workspace.id)
  const finish = useFinishGithub(finishIn)
  const finishOnce = finish.mutate
  const result = params.get('github')
  const token = params.get('token')
  const finished = useRef<string | null>(null)

  useEffect(() => {
    if (!result) return
    // GitHub sent the browser back: connect as the signed-in member, once for each token.
    if (result === 'finish' && token && finished.current !== token) {
      finished.current = token
      finishOnce(token, { onSuccess: showResult })
    } else if (result === 'failed') showResult('failed')
    setParams({}, { replace: true })
  }, [result, token, setParams, finishOnce])

  const description = t('settings.webCore.githubAccount.description', { workspace: workspace.name })
  if (loadFailed(query)) return <SettingsCard title={t('settings.webCore.githubAccount.title')} description={description}>{t('settings.webCore.githubAccount.loadFailed')}</SettingsCard>
  if (query.data === undefined) return <SettingsCard title={t('settings.webCore.githubAccount.title')} description={description}>{t('settings.webCore.githubAccount.loading')}</SettingsCard>
  const { status, login } = query.data
  if (status === 'unavailable' || status === 'needs_recreate') {
    return <SettingsCard title={t('settings.webCore.githubAccount.title')} description={description}><ConnectGithubPrompt workspaceId={workspace.id} /></SettingsCard>
  }

  async function confirmDisconnect() {
    const confirmed = await confirmAction({
      title: t('settings.webCore.githubAccount.disconnectTitle'),
      description: t('settings.webCore.githubAccount.disconnectDescription'),
      confirmLabel: t('settings.webCore.githubAccount.disconnect'),
      danger: true,
    })
    if (confirmed) disconnect.mutate(undefined, { onSuccess: () => toast(t('settings.webCore.githubAccount.disconnected')) })
  }

  return <SettingsCard title={t('settings.webCore.githubAccount.title')} description={description} flush>
    <SettingsRow className="flex-nowrap">
      <RowIcon className="text-foreground"><ProviderMark provider="github" /></RowIcon>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[13px] font-medium text-foreground">{login ?? t('settings.webCore.githubAccount.title')}</span>
        <span className="text-xs text-muted-foreground/70">{status === 'connected' ? t('settings.webCore.githubAccount.connected') : status === 'broken' ? t('settings.webCore.githubAccount.broken') : t('settings.webCore.githubAccount.notConnected')}</span>
      </div>
      {status === 'connected'
        ? <Button variant="ghost" aria-label={t('settings.webCore.githubAccount.disconnectAria')} disabled={disconnect.isPending} onClick={() => void confirmDisconnect()}>{t('settings.webCore.githubAccount.disconnect')}</Button>
        : <Button variant="outline" disabled={connect.isPending} onClick={() => connect.mutate()}>{status === 'broken' ? t('settings.webCore.githubAccount.reconnect') : t('settings.webCore.githubAccount.connect')}</Button>}
    </SettingsRow>
    {connect.isError || disconnect.isError ? <SettingsRow role="alert" className="text-[13px] text-destructive">{connect.isError ? t('settings.webCore.githubAccount.connectFailed') : t('settings.webCore.githubAccount.disconnectFailed')}</SettingsRow> : null}
  </SettingsCard>
}
