import { Download } from 'reicon-react'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { useGlobalAudit } from '@/features/admin/api'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

/** Security events of every workspace and of the instance, newest first. */
export function AdminAuditPage() {
  const { t } = useTranslation()
  const audit = useGlobalAudit()
  return (
    <SettingsCard
      title={t('admin.web.audit.title')}
      description={t('admin.web.audit.description')}
      actions={
        <a href="/api/v1/admin/audit/export" download="orbit-audit.csv" className={buttonVariants({ variant: 'outline' })}>
          <Download className="size-4" />
          {t('admin.web.audit.exportCsv')}
        </a>
      }
      flush
    >
      <div className="flex flex-col divide-y text-[0.8125rem]">
        {audit.isPending ? <SettingsRow><LoadingText>{t('admin.web.audit.loading')}</LoadingText></SettingsRow> : null}
        {audit.isError ? <SettingsRow role="alert">{t('admin.web.audit.loadError')} <Button variant="ghost" onClick={() => void audit.refetch()}>{t('admin.web.audit.retry')}</Button></SettingsRow> : null}
        {audit.data?.length === 0 ? <SettingsRow className="text-muted-foreground">{t('admin.web.audit.empty')}</SettingsRow> : null}
        {audit.data?.map((event) => {
          const occurred = new Date(event.occurred_at)
          return (
            <SettingsRow key={event.id} className="flex-nowrap">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <span className="truncate font-mono text-xs">{event.action}</span>
                  {event.outcome === 'failure' ? <Badge variant="destructive">{t('admin.web.audit.failed')}</Badge> : null}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {event.actor_id ? (event.actor_name ?? t('admin.web.audit.unknownAccount')) : t('admin.web.audit.system')}
                </span>
              </div>
              <time dateTime={event.occurred_at} className="shrink-0 text-xs text-muted-foreground/70">{occurred.toLocaleString()}</time>
            </SettingsRow>
          )
        })}
        {audit.hasNextPage ? (
          <SettingsRow className="justify-center">
            <Button variant="ghost" disabled={audit.isFetchingNextPage} onClick={() => void audit.fetchNextPage()}>
              {audit.isFetchingNextPage ? t('admin.web.audit.loadingMore') : t('admin.web.audit.loadOlder')}
            </Button>
          </SettingsRow>
        ) : null}
      </div>
    </SettingsCard>
  )
}
