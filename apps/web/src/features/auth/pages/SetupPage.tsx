import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useCompleteSetup } from '@/features/auth/api'
import { AuthForm, AuthInput } from '@/features/auth/components/AuthForm'
import { AuthMessage } from '@/features/auth/components/AuthMessage'
import { useConsumedToken } from '@/features/auth/useConsumedToken'
import { useTranslation } from '@/lib/i18n'

export function SetupPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setup = useCompleteSetup()
  const token = useConsumedToken()
  const [form, setForm] = useState({ display_name: '', email: '', password: '' })
  if (!token) return <AuthMessage title={t('auth.setup.title')} detail={t('auth.setup.missingTokenDetail')} />
  return (
    <AuthForm title={t('auth.setup.formTitle')} error={setup.error} pending={setup.isPending} submitLabel={t('auth.setup.submit')} onSubmit={async () => {
      await setup.mutateAsync({ token, ...form })
      navigate('/onboarding', { replace: true })
    }}>
      <div role="note" className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-[0.8125rem] text-muted-foreground">
        <p><strong className="font-semibold text-foreground">{t('auth.setup.noteTitle')}</strong> {t('auth.setup.noteBody')}</p>
        <p className="mt-1.5">{t('auth.setup.passwordAdvice')}</p>
      </div>
      <AuthInput label={t('auth.yourName')} value={form.display_name} onChange={(display_name) => setForm({ ...form, display_name })} />
      <AuthInput label={t('auth.email')} type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} />
      <AuthInput label={t('auth.password')} type="password" value={form.password} onChange={(password) => setForm({ ...form, password })} />
    </AuthForm>
  )
}
