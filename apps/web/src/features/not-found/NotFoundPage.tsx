import { Link, useLocation } from 'react-router'
import { LinkBroken } from 'reicon-react'
import { EmptyState } from '@/components/common/EmptyState'
import { buttonVariants } from '@/components/ui/button'
import { useTranslation } from '@/lib/i18n'

/** Any address the app has no page for. */
export function NotFoundPage() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <EmptyState
        icon={LinkBroken}
        title={t('notFound.title')}
        description={t('notFound.description', { pathname })}
        action={<Link to="/" className={buttonVariants({ variant: 'outline' })}>{t('notFound.goHome')}</Link>}
      />
    </div>
  )
}
