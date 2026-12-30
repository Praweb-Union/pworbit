import { useState } from 'react'
import { toast } from 'sonner'
import type { SmtpSecurity, SmtpView } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuthOptions, useCurrentUser } from '@/features/auth/api'
import { useInstanceSettings, useRemoveSmtp, useSaveSmtp, useSendTestEmail } from '@/features/admin/api'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { FieldGrid, RequiredMark } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

const DEFAULT_PORT: Record<SmtpSecurity, number> = { starttls: 587, tls: 465, none: 25 }

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** The mail server for invitations, sign-up and password reset. */
export function AdminEmailPage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.email.title')}><p><LoadingText>{t('admin.web.email.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.email.title')}><p role="alert">{t('admin.web.email.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.email.retry')}</Button></p></SettingsCard>
  const smtp = settings.data.smtp ?? null
  // Remount on save so the form shows what the server stored.
  return <EmailCard key={JSON.stringify(smtp)} smtp={smtp} locked={settings.data.environment.smtp} />
}

function EmailCard({ smtp, locked }: { smtp: SmtpView | null; locked: boolean }) {
  const { t } = useTranslation()
  const currentUser = useCurrentUser()
  // Orbit Cloud always needs a mail server: it can be replaced, not removed.
  const cloud = useAuthOptions().data?.billing_enabled ?? false
  const save = useSaveSmtp()
  const remove = useRemoveSmtp()
  const test = useSendTestEmail()
  const securityOptions: { value: SmtpSecurity; label: string }[] = [
    { value: 'starttls', label: t('admin.web.email.security.starttls') },
    { value: 'tls', label: t('admin.web.email.security.tls') },
    { value: 'none', label: t('admin.web.email.security.none') },
  ]
  const [draft, setDraft] = useState({
    host: smtp?.host ?? '',
    port: String(smtp?.port ?? DEFAULT_PORT.starttls),
    security: smtp?.security ?? 'starttls' as SmtpSecurity,
    username: smtp?.username ?? '',
    password: '',
    from_address: smtp?.from_address ?? '',
    from_name: smtp?.from_name ?? '',
  })
  const set = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    save.mutate({
      host: draft.host.trim(),
      port: Number(draft.port),
      security: draft.security,
      username: draft.username.trim() || null,
      // An empty field keeps the saved password.
      password: draft.password || undefined,
      from_address: draft.from_address.trim(),
      from_name: draft.from_name.trim() || null,
    }, {
      onSuccess: () => toast(t('admin.web.email.saved')),
      onError: (error) => toast.error(problemText(error, t('admin.web.email.saveError'))),
    })
  }

  async function removeServer() {
    const confirmed = await confirmAction({
      title: t('admin.web.email.removeConfirmTitle'),
      description: t('admin.web.email.removeConfirmDescription'),
      confirmLabel: t('admin.web.email.removeConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(undefined, {
      onSuccess: () => toast(t('admin.web.email.removed')),
      onError: (error) => toast.error(problemText(error, t('admin.web.email.removeError'))),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard
        title={t('admin.web.email.title')}
        description={t('admin.web.email.description')}
        actions={smtp ? (
          <>
            <Button type="button" variant="outline" disabled={test.isPending} onClick={() => test.mutate(undefined, {
              onSuccess: () => toast(t('admin.web.email.testSent', { email: currentUser.data?.email ?? t('admin.web.email.you') })),
              onError: (error) => toast.error(problemText(error, t('admin.web.email.testError'))),
            })}>
              {test.isPending ? t('admin.web.email.sending') : t('admin.web.email.sendTest')}
            </Button>
            {cloud ? null : <Button type="button" variant="ghost" className="text-destructive" disabled={locked || remove.isPending} onClick={() => void removeServer()}>{t('admin.web.email.remove')}</Button>}
          </>
        ) : undefined}
      >
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="smtp-host">{t('admin.web.email.host')} <RequiredMark /></FieldLabel>
            <Input id="smtp-host" required placeholder="smtp.example.com" disabled={locked} value={draft.host} onChange={set('host')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-security">{t('admin.web.email.encryption')}</FieldLabel>
            <Select items={securityOptions} value={draft.security} disabled={locked} onValueChange={(value) => {
              const security = value as SmtpSecurity
              setDraft((current) => ({ ...current, security, port: String(DEFAULT_PORT[security]) }))
            }}>
              <SelectTrigger id="smtp-security"><SelectValue /></SelectTrigger>
              <SelectContent>
                {securityOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-port">{t('admin.web.email.port')} <RequiredMark /></FieldLabel>
            <Input id="smtp-port" required type="number" min={1} max={65535} disabled={locked} value={draft.port} onChange={set('port')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-username">{t('admin.web.email.username')}</FieldLabel>
            <Input id="smtp-username" autoComplete="off" disabled={locked} value={draft.username} onChange={set('username')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-password">{t('admin.web.email.password')}</FieldLabel>
            <PasswordInput id="smtp-password" autoComplete="new-password" placeholder={smtp?.password_set ? t('admin.web.email.passwordPlaceholder') : ''} disabled={locked} value={draft.password} onChange={set('password')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-from-address">{t('admin.web.email.fromAddress')} <RequiredMark /></FieldLabel>
            <Input id="smtp-from-address" required type="email" placeholder="orbit@example.com" disabled={locked} value={draft.from_address} onChange={set('from_address')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="smtp-from-name">{t('admin.web.email.fromName')}</FieldLabel>
            <Input id="smtp-from-name" placeholder="Orbit" disabled={locked} value={draft.from_name} onChange={set('from_name')} />
          </Field>
        </FieldGrid>
        <div className="mt-4 flex items-center justify-end gap-3">
          {locked ? <SetByEnvironment variable="ORBIT_SMTP_*" className="mr-auto" /> : null}
          {cloud && smtp && !locked ? <p className="mr-auto text-xs text-muted-foreground">{t('admin.web.email.cloudNeedsServer')}</p> : null}
          <Button type="submit" disabled={locked || save.isPending}>{save.isPending ? t('admin.web.email.saving') : t('admin.web.email.save')}</Button>
        </div>
      </SettingsCard>
    </form>
  )
}
