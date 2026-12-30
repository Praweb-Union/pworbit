import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuthOptions, useCompleteRecovery, useRequestRecovery } from '@/features/auth/api'
import { AuthForm, AuthInput } from '@/features/auth/components/AuthForm'
import { AuthMessage } from '@/features/auth/components/AuthMessage'
import { useConsumedToken } from '@/features/auth/useConsumedToken'
import { useTranslation } from '@/lib/i18n'

export function RecoveryPage() {
  const { t } = useTranslation()
  const token = useConsumedToken()
  const options = useAuthOptions()
  if (token) return <CompleteRecovery token={token} />
  // Without a mail server, only an administrator can create a recovery link.
  return options.data?.email_enabled ? <RequestRecovery /> : <AuthMessage title={t('auth.recovery.contactAdminTitle')} detail={t('auth.recovery.contactAdminDetail')} />
}

function RequestRecovery() {
  const { t } = useTranslation()
  const mutation = useRequestRecovery()
  const [email, setEmail] = useState('')
  if (mutation.isSuccess) return <AuthMessage title={t('auth.checkEmail')} detail={mutation.data.detail} />
  return (
    <AuthForm title={t('auth.recovery.title')} error={mutation.error} pending={mutation.isPending} submitLabel={t('auth.recovery.submit')} onSubmit={() => mutation.mutateAsync({ email: email.trim() })} footer={<Link to="/login">{t('auth.recovery.backToSignIn')}</Link>}>
      <AuthInput label={t('auth.email')} type="email" value={email} onChange={setEmail} />
    </AuthForm>
  )
}

function CompleteRecovery({ token }: { token: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const mutation = useCompleteRecovery()
  const [password, setPassword] = useState('')
  return (
    <AuthForm title={t('auth.recovery.choosePassword')} error={mutation.error} pending={mutation.isPending} submitLabel={t('auth.recovery.resetSubmit')} onSubmit={async () => {
      await mutation.mutateAsync({ token, password })
      navigate('/login', { replace: true })
    }}>
      <AuthInput label={t('auth.recovery.newPassword')} type="password" value={password} onChange={setPassword} />
    </AuthForm>
  )
}
