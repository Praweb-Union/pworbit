import { Link } from 'react-router'
import { toast } from 'sonner'
import type { AdminAlert, AlertKind } from '@orbit/api/generated/types.gen'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button, buttonVariants } from '@/components/ui/button'
import { useAdminAlerts, useDismissAdminAlert } from '@/features/admin/api'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { useTranslation } from '@/lib/i18n'
import { fullDate, timeOfDay } from '@/lib/format'

const TITLE_KEYS: Record<AlertKind, string> = {
  certificate_renewal_failed: 'admin.web.alerts.kind.certificate_renewal_failed',
  certificate_expiring: 'admin.web.alerts.kind.certificate_expiring',
  dns_record_left: 'admin.web.alerts.kind.dns_record_left',
  backup_failed: 'admin.web.alerts.kind.backup_failed',
}

/** Instance problems that need an installation admin. */
export function AdminAlertsPage() {
  const { t } = useTranslation()
  const alerts = useAdminAlerts(true)
  const dismiss = useDismissAdminAlert()
  return (
    <SettingsCard
      title={t('admin.web.alerts.title')}
      description={t('admin.web.alerts.description')}
      flush
    >
      <div className="flex flex-col divide-y text-[0.8125rem]">
        {alerts.isError ? <SettingsRow role="alert">{t('admin.web.alerts.loadError')} <Button variant="ghost" onClick={() => void alerts.refetch()}>{t('admin.web.alerts.retry')}</Button></SettingsRow> : null}
        {alerts.data?.length === 0 ? <SettingsRow className="text-muted-foreground">{t('admin.web.alerts.empty')}</SettingsRow> : null}
        {alerts.data?.map((alert) => (
          <AlertRow
            key={alert.kind}
            alert={alert}
            dismissing={dismiss.isPending && dismiss.variables === alert.kind}
            onDismiss={() => dismiss.mutate(alert.kind, {
              onSuccess: () => toast(t('admin.web.alerts.dismissed')),
              onError: (error) => toast.error(mailProblem(error, t('admin.web.alerts.dismissError'))),
            })}
          />
        ))}
      </div>
    </SettingsCard>
  )
}

/** "Mon, Dec 1, 2026 14:05" */
const when = (ms: number) => {
  const iso = new Date(ms).toISOString()
  return `${fullDate(iso)} ${timeOfDay(iso)}`
}

function AlertRow({ alert, dismissing, onDismiss }: { alert: AdminAlert; dismissing: boolean; onDismiss: () => void }) {
  const { t } = useTranslation()
  const title = t(TITLE_KEYS[alert.kind])
  return (
    <SettingsRow className="flex-nowrap">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium text-foreground">{title}</span>
        <span className="text-muted-foreground">{alert.message}</span>
        <span className="text-xs text-muted-foreground/70">
          {t('admin.web.alerts.sincePrefix')}<time dateTime={new Date(alert.created_at).toISOString()}>{when(alert.created_at)}</time>
          {' · '}{t('admin.web.alerts.lastSeenPrefix')}<time dateTime={new Date(alert.updated_at).toISOString()}>{when(alert.updated_at)}</time>
        </span>
      </div>
      <Link to={alert.link} className={buttonVariants({ variant: 'outline', size: 'sm' })} aria-label={t('admin.web.alerts.openAria', { title })}>
        {t('admin.web.alerts.open')}
      </Link>
      <Button variant="outline" size="sm" disabled={dismissing} onClick={onDismiss} aria-label={t('admin.web.alerts.dismissAria', { title })}>
        {dismissing ? t('admin.web.alerts.dismissing') : t('admin.web.alerts.dismiss')}
      </Button>
    </SettingsRow>
  )
}
