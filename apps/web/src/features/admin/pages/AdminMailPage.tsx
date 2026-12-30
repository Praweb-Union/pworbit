import { type ReactNode, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import type { MailAdmin } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { firstOpenServerStep, serverSteps, type ServerStepKey } from '@/features/admin/mailServerSetup'
import { useSetAdminMail, useSetMailHostname } from '@/features/mail/api/mutations'
import { useAdminMail, useMailProviders } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { SetupStepRow, StepNote } from '@/features/settings/pages/mail/MailDomainRecords'
import { mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { GetCertificateButton, MailCertificateCard } from '@/features/admin/components/MailCertificateCard'
import { MailTestCard } from '@/features/admin/components/MailTestCard'
import { MailConnections } from '@/features/settings/pages/mail/MailProvidersPage'
import { useTranslation } from '@/lib/i18n'

/**
 * Admin → Mail → Server: the switches, the steps to receive mail on this server, the certificate and a test message. The
 * providers are on Admin → Mail → Providers, the send limits on the Limits page.
 */
export function AdminMailPage() {
  const { t } = useTranslation()
  const admin = useAdminMail()
  const providers = useMailProviders('instance')
  const hasProviders = (providers.data?.providers.length ?? 0) > 0
  if (admin.isPending) return <SettingsCard title={t('admin.web.mail.title')}><p role="status">{t('admin.web.mail.loading')}</p></SettingsCard>
  if (admin.isError) {
    return <SettingsCard title={t('admin.web.mail.title')}><p role="alert">{mailProblem(admin.error, t('admin.web.mail.loadError'))} <Button variant="ghost" onClick={() => void admin.refetch()}>{t('admin.web.mail.retry')}</Button></p></SettingsCard>
  }
  return (
    <>
      <DomainsCard admin={admin.data} />
      <ReceiveSetupCard admin={admin.data} hasProviders={hasProviders} refreshing={admin.isFetching} onRefresh={() => void admin.refetch()} />
      {admin.data.enabled ? <MailCertificateCard /> : null}
      <MailTestCard admin={admin.data} hasProviders={hasProviders} />
    </>
  )
}

/** Admin → Mail → Providers: the server's incoming providers and outgoing routes, which every workspace can use. */
export function AdminMailProvidersPage() {
  const admin = useAdminMail()
  // the host name fills the SPF of a direct route; the list itself does not wait for it
  return <MailConnections scope="instance" hostname={admin.data?.hostname} />
}

function DomainsCard({ admin }: { admin: MailAdmin }) {
  const { t } = useTranslation()
  const save = useSetAdminMail()
  const enabled = admin.mail_enabled
  const toggle = (
    <Button
      type="button"
      variant={enabled ? 'outline' : 'default'}
      disabled={save.isPending}
      onClick={async () => {
        const confirmed = await confirmAction(enabled
          ? {
              title: t('admin.web.mail.disableConfirmTitle'),
              description: t('admin.web.mail.disableConfirmDescription'),
              confirmLabel: t('admin.web.mail.disableConfirmLabel'),
              danger: true,
            }
          : {
              title: t('admin.web.mail.enableConfirmTitle'),
              description: t('admin.web.mail.enableConfirmDescription'),
              confirmLabel: t('admin.web.mail.enableConfirmLabel'),
            })
        if (!confirmed) return
        save.mutate({ mail_enabled: !enabled }, {
          onSuccess: () => toast(enabled ? t('admin.web.mail.mailOff') : t('admin.web.mail.mailOn')),
          onError: (error) => toast.error(mailProblem(error, t('admin.web.mail.settingSaveError'))),
        })
      }}
    >
      {enabled ? t('admin.web.mail.disable') : t('admin.web.mail.enable')}
    </Button>
  )
  return (
    <SettingsCard
      title={t('admin.web.mail.title')}
      description={t('admin.web.mail.description')}
      actions={toggle}
      flush
    >
      <div className="flex flex-col divide-y">
        <SettingsRow className="flex-nowrap">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
            {t('admin.web.mail.workspaceProvidersLabel')}
            <InfoTip text={t('admin.web.mail.workspaceProvidersTip')} />
          </span>
          <Switch
            aria-label={t('admin.web.mail.workspaceProvidersLabel')}
            checked={admin.workspace_providers_enabled}
            disabled={save.isPending}
            onCheckedChange={(checked: boolean) => save.mutate({ workspace_providers_enabled: checked }, {
              onSuccess: () => toast(checked ? t('admin.web.mail.workspaceProvidersOn') : t('admin.web.mail.workspaceProvidersOff')),
              onError: (error) => toast.error(mailProblem(error, t('admin.web.mail.settingSaveError'))),
            })}
          />
        </SettingsRow>
        <SettingsRow>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
            <span className="font-medium text-foreground">{t('admin.web.mail.mode')}</span>
            <span className="text-xs text-muted-foreground">
              {admin.mode === 'relay'
                ? t('admin.web.mail.modeRelay')
                : t('admin.web.mail.modeDirect')}
            </span>
          </div>
          <Badge variant="outline">{admin.mode === 'relay' ? t('admin.web.mail.modeRelayBadge') : t('admin.web.mail.modeDirectBadge')}</Badge>
        </SettingsRow>
      </div>
    </SettingsCard>
  )
}

/**
 * The steps to receive mail on this server's own MX, in task order. The first open step that is not done opens;
 * each step says what to do and, where Orbit can do it, has the button.
 */
function ReceiveSetupCard({ admin, hasProviders, refreshing, onRefresh }: { admin: MailAdmin; hasProviders: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation()
  const steps = serverSteps(admin, hasProviders)
  const firstOpen = firstOpenServerStep(steps)
  const [toggled, setToggled] = useState<Partial<Record<ServerStepKey, boolean>>>({})
  const isOpen = (key: ServerStepKey) => toggled[key] ?? key === firstOpen
  const done = steps.filter((step) => step.state === 'done').length
  const extras: Partial<Record<ServerStepKey, ReactNode>> = {
    mail: <EnableMailButton />,
    hostname: <HostnameForm admin={admin} />,
    certificate: admin.hostname ? <div><GetCertificateButton /></div> : null,
    domain: <div><Button variant="outline" size="sm" render={<Link to="/settings/mail/domains" />}>{t('admin.web.mail.openMailDomains')}</Button></div>,
  }
  return (
    <SettingsCard
      title={t('admin.web.mail.receiveTitle')}
      description={t('admin.web.mail.receiveDescription')}
      actions={(
        <>
          <span className="text-xs text-muted-foreground tabular-nums">{t('admin.web.mail.stepsDone', { done, total: steps.length })}</span>
          <Button type="button" variant="outline" disabled={refreshing} onClick={onRefresh}>{refreshing ? t('admin.web.mail.checking') : t('admin.web.mail.checkAgain')}</Button>
        </>
      )}
      flush
    >
      <ol className="m-0 flex list-none flex-col divide-y p-0">
        {steps.map((step, index) => (
          <SetupStepRow
            key={step.key}
            step={step}
            index={index}
            open={isOpen(step.key)}
            onToggle={() => setToggled((value) => ({ ...value, [step.key]: !isOpen(step.key) }))}
            zone=""
            checked
            extra={(
              <>
                {step.fix ? <StepNote>{step.fix}</StepNote> : null}
                {step.state === 'done' && step.key !== 'hostname' ? null : extras[step.key]}
              </>
            )}
          />
        ))}
      </ol>
    </SettingsCard>
  )
}

function EnableMailButton() {
  const { t } = useTranslation()
  const save = useSetAdminMail()
  return (
    <div>
      <Button
        type="button"
        size="sm"
        disabled={save.isPending}
        onClick={() => save.mutate({ mail_enabled: true }, {
          onSuccess: () => toast(t('admin.web.mail.mailOn')),
          onError: (error) => toast.error(mailProblem(error, t('admin.web.mail.settingSaveError'))),
        })}
      >
        {t('admin.web.mail.enableMail')}
      </Button>
    </div>
  )
}

function HostnameForm({ admin }: { admin: MailAdmin }) {
  const { t } = useTranslation()
  const save = useSetMailHostname()
  const [draft, setDraft] = useState(admin.hostname ?? '')
  // a name saved elsewhere (another admin, the other app) replaces a draft that was not edited
  const [savedName, setSavedName] = useState(admin.hostname ?? '')
  if (savedName !== (admin.hostname ?? '')) {
    setSavedName(admin.hostname ?? '')
    if (draft === savedName) setDraft(admin.hostname ?? '')
  }
  const fromEnvironment = admin.hostname_source === 'environment'
  const value = draft.trim().toLowerCase()
  const changed = value !== (admin.hostname ?? '')
  const submit = async () => {
    if (admin.hostname) {
      const confirmed = await confirmAction({
        title: value ? t('admin.web.mail.hostname.changeConfirmTitle', { hostname: value }) : t('admin.web.mail.hostname.removeConfirmTitle'),
        description: t('admin.web.mail.hostname.changeConfirmDescription'),
        confirmLabel: value ? t('admin.web.mail.hostname.changeConfirmLabel') : t('admin.web.mail.hostname.removeConfirmLabel'),
        danger: true,
      })
      if (!confirmed) return
    }
    save.mutate(value || null, {
      onSuccess: (certificate) => {
        setDraft(certificate.hostname ?? '')
        toast(certificate.hostname ? t('admin.web.mail.hostname.saved', { hostname: certificate.hostname }) : t('admin.web.mail.hostname.removed'))
      },
      onError: (error) => toast.error(mailProblem(error, t('admin.web.mail.hostname.saveError'))),
    })
  }
  return (
    <div className="flex items-center gap-1.5 text-[0.8125rem]">
      {fromEnvironment
        ? <><code className="font-mono">{admin.hostname}</code><InfoTip text={t('admin.web.mail.hostname.envTip', { help: t('admin.web.mail.hostname.help') })} /></>
        : (
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              <Input
                aria-label={t('admin.web.mail.hostname.label')}
                className="h-8 w-56 font-mono text-[0.8125rem]"
                placeholder="mx.example.com"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                disabled={save.isPending}
              />
              <Button type="submit" size="sm" variant="outline" disabled={!changed || save.isPending}>{t('admin.web.mail.hostname.save')}</Button>
            </form>
          )}
    </div>
  )
}
