import { cn } from 'cn'
import { useTranslation } from '@/lib/i18n'

/** The note on a setting that an `ORBIT_*` environment variable sets: Admin cannot change it. */
export function SetByEnvironment({ variable, className }: { variable: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <p data-slot="set-by-environment" className={cn('text-xs text-muted-foreground', className)}>
      {t('admin.web.setByEnvironment.prefix')}<code className="font-mono">{variable}</code>{t('admin.web.setByEnvironment.suffix')}
    </p>
  )
}
