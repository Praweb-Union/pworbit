import { cn } from 'cn'
import { useTranslation } from '@/lib/i18n'

/** "Add as sub-issue" over a row or card while a drop would nest into it: 150ms fade + scale(0.97 → 1), reduced motion fades. */
export function NestChip({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <span aria-hidden className={cn('pointer-events-none absolute z-[2] animate-filter-chip-enter rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] leading-4 font-medium whitespace-nowrap text-primary-foreground shadow-sm', className)}>
      {t('tasks.task.addAsSubIssue')}
    </span>
  )
}
