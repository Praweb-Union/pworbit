import { useState } from 'react'
import { Download } from 'reicon-react'
import { toast } from 'sonner'
import type { WorkspaceExport } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button, buttonVariants } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { isActiveExport, useStartWorkspaceExport, useWorkspaceExports } from '@/features/settings/api/exports'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { formatSize } from '@/lib/attachmentLib'
import { useTranslation } from '@/lib/i18n'


/** A ZIP of the whole workspace (tasks, pages, chat and files) to download and keep. */
export function ExportPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const full = useCan('workspace.export')
  const personal = useCan('workspace.export_personal')
  const canExport = full || personal
  const [privateOnly, setPrivateOnly] = useState(false)
  const mode = personal && (!full || privateOnly) ? 'personal' : 'full'
  const title = mode === 'personal' ? t('settings.webIntegrations.export.personalTitle') : t('settings.webIntegrations.export.title')
  const description = mode === 'personal'
    ? t('settings.webIntegrations.export.personalDescription')
    : t('settings.webIntegrations.export.description')
  const exports = useWorkspaceExports(workspace.id, canExport, mode)
  const start = useStartWorkspaceExport(workspace.id, mode)
  if (!canExport) return <SettingsCard title={title}><p className="m-0 text-muted-foreground">{t('settings.webIntegrations.export.noPermission')}</p></SettingsCard>
  const active = exports.data?.some(isActiveExport) ?? false
  return (
    <SettingsCard
      title={title}
      description={description}
      actions={
        <>
          {full && personal ? (
            <Button variant="outline" onClick={() => setPrivateOnly(!privateOnly)}>
              {privateOnly ? t('settings.webIntegrations.export.switchToWorkspace') : t('settings.webIntegrations.export.switchToPersonal')}
            </Button>
          ) : null}
          <Button
            disabled={active || start.isPending || !exports.isSuccess}
            onClick={() => start.mutate(undefined, {
              onSuccess: () => toast(t('settings.webIntegrations.export.startedToast')),
              onError: (error) => toast.error(error instanceof ApiProblem ? error.detail : t('settings.webIntegrations.export.startError')),
            })}
          >
            {active ? t('settings.webIntegrations.export.inProgress') : mode === 'personal' ? t('settings.webIntegrations.export.startPersonal') : t('settings.webIntegrations.export.start')}
          </Button>
        </>
      }
      flush
    >
      <div className="flex flex-col divide-y text-[0.8125rem]">
        {exports.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.export.loadError')} <Button variant="ghost" onClick={() => void exports.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
        {exports.data?.length === 0 ? <SettingsRow className="text-muted-foreground">{t('settings.webIntegrations.export.empty')}</SettingsRow> : null}
        {exports.data?.map((item) => <ExportRow key={item.id} workspaceId={workspace.id} item={item} />)}
      </div>
    </SettingsCard>
  )
}

function ExportRow({ workspaceId, item }: { workspaceId: string; item: WorkspaceExport }) {
  const { t } = useTranslation()
  const created = new Date(item.created_at).toLocaleString()
  const expires = new Date(item.expires_at).toLocaleString()
  return (
    <SettingsRow className="flex-nowrap">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium text-foreground">
          <time dateTime={item.created_at}>{created}</time>
        </span>
        {item.status === 'ready' ? (
          <span className="text-xs text-muted-foreground/70">{t('settings.webIntegrations.export.deletedOn', { size: formatSize(item.size_bytes ?? 0), date: expires })}</span>
        ) : item.status === 'failed' ? (
          <span className="text-xs text-destructive">{t('settings.webIntegrations.export.failed')}</span>
        ) : (
          <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Spinner role="presentation" aria-hidden aria-label={undefined} className="size-3.5" />
            {item.status === 'queued' ? t('settings.webIntegrations.export.queued') : t('settings.webIntegrations.export.preparing')}
          </span>
        )}
      </div>
      {item.status === 'ready' ? (
        <a
          href={`/api/v1/workspaces/${encodeURIComponent(workspaceId)}/exports/${encodeURIComponent(item.id)}/download${item.mode === 'personal' ? '?mode=personal' : ''}`}
          download
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          aria-label={t('settings.webIntegrations.export.downloadAria', { date: created })}
        >
          <Download className="size-4" />
          {t('settings.webIntegrations.export.download')}
        </a>
      ) : null}
    </SettingsRow>
  )
}
