import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { ApiProblem } from '@orbit/api/problem'
import { useConfirmEmailChange } from '@/features/auth/api'
import { AuthCard } from '@/features/auth/components/AuthForm'
import { AuthMessage } from '@/features/auth/components/AuthMessage'
import { useConsumedToken } from '@/features/auth/useConsumedToken'
import { useTranslation } from '@/lib/i18n'

const ERROR_TITLE_KEYS: Record<string, string> = {
  invalid_email_change_token: 'auth.confirmEmail.invalidTokenTitle',
  email_taken: 'auth.confirmEmail.emailTakenTitle',
}

/**
 * `/confirm-email?token=…`: the link that an email change sends to the new address. Opens with or without a session,
 * since the person may read the email on another device.
 */
export function ConfirmEmailPage() {
  const { t } = useTranslation()
  const token = useConsumedToken()
  const confirm = useConfirmEmailChange()
  const started = useRef(false)

  useEffect(() => {
    // The token works once.
    if (started.current || !token) return
    started.current = true
    confirm.mutate(token)
  }, [confirm, token])

  if (!token) return <AuthMessage title={t('auth.confirmEmail.invalidLinkTitle')} detail={t('auth.confirmEmail.missingToken')} />
  if (confirm.isSuccess) {
    return (
      <AuthCard>
        <h1 className="mb-1 text-xl font-semibold">{t('auth.confirmEmail.changedTitle')}</h1>
        <p className="text-[0.8125rem] leading-[1.6] text-muted-foreground">{t('auth.confirmEmail.changedDetail', { email: confirm.data })}</p>
        <p className="mt-4 text-[0.8125rem]"><Link to="/" className="font-medium text-foreground">{t('auth.confirmEmail.continue')}</Link></p>
      </AuthCard>
    )
  }
  if (confirm.isError) {
    const problem = confirm.error instanceof ApiProblem ? confirm.error : null
    return (
      <AuthCard>
        <h1 className="mb-1 text-xl font-semibold">{problem && ERROR_TITLE_KEYS[problem.code] ? t(ERROR_TITLE_KEYS[problem.code]) : t('auth.confirmEmail.notChangedTitle')}</h1>
        <p role="alert" className="text-[0.8125rem] leading-[1.6] text-muted-foreground">{problem ? problem.detail : t('auth.confirmEmail.changeError')}</p>
        <p className="mt-4 text-[0.8125rem]"><Link to="/profile" className="font-medium text-foreground">{t('auth.confirmEmail.accountSettings')}</Link></p>
      </AuthCard>
    )
  }
  return <AuthMessage title={t('auth.confirmEmail.changingTitle')} detail={t('auth.confirmEmail.oneMoment')} />
}
