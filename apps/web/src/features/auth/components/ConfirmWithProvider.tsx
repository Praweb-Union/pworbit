import { ApiProblem } from '@orbit/api/problem'
import { ProviderMark } from '@/components/common/icons/ProviderMark'
import { Button } from '@/components/ui/button'
import { useConnectedAccounts, useProviderName, useStartProviderSignIn } from '@/features/auth/api'
import { useTranslation } from '@/lib/i18n'

/**
 * Answers 401 `reauthentication_required` for an account without a password: a fresh sign-in with its connected
 * provider, which comes back to `returnTo`. The person then tries the change again.
 */
export function ConfirmWithProvider({ returnTo }: { returnTo: string }) {
  const { t } = useTranslation()
  const accounts = useConnectedAccounts()
  const start = useStartProviderSignIn()
  const providerName = useProviderName()
  const provider = accounts.data?.[0]?.provider
  if (!provider) return <p role="alert" className="text-[0.8125rem] text-destructive">{t('auth.confirmProvider.signOutAndSignIn')}</p>
  const name = providerName(provider)
  return (
    <div role="alert" className="grid gap-3 text-[0.8125rem]">
      <p>{t('auth.confirmProvider.prompt', { name })}</p>
      {start.isError ? <p className="text-destructive">{start.error instanceof ApiProblem ? start.error.detail : t('auth.confirmProvider.startError')}</p> : null}
      <Button type="button" variant="outline" className="justify-self-start" disabled={start.isPending || start.isSuccess} onClick={() => start.mutate({ provider, intent: 'confirm', returnTo })}>
        <ProviderMark provider={provider} />
        {t('auth.confirmProvider.confirm', { name })}
      </Button>
    </div>
  )
}
