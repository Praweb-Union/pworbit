import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { MailCertificate, MailCertificateMethod } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  useCancelMailCertificateOrder,
  useClearMailDnsProvider,
  useSetMailDnsProvider,
  useStartMailCertificate,
  useVerifyMailCertificate,
} from '@/features/mail/api/mutations'
import { useMailCertificate } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { CopyButton } from '@/features/settings/pages/mail/MailDomainRecords'
import { dateTime, mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { useTranslation } from '@/lib/i18n'

const METHOD_KEYS: Record<MailCertificateMethod, string> = {
  http: 'admin.web.mailCertificate.methodHttp',
  dns: 'admin.web.mailCertificate.methodDns',
}

type Translate = ReturnType<typeof useTranslation>['t']

function Row({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  return (
    <SettingsRow>
      <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[0.8125rem] font-medium text-foreground">
        {label}
        {tip ? <InfoTip text={tip} /> : null}
      </span>
      <span className="min-w-0 text-right text-[0.8125rem] break-words text-muted-foreground">{children}</span>
    </SettingsRow>
  )
}

/**
 * **Certificate**: the SMTP listener's certificate for `STARTTLS`. Orbit gets one from Let's Encrypt for the mail
 * hostname: with a connected Cloudflare token, through a TXT record that Orbit adds itself; else an HTTP check
 * through the reverse proxy, with a TXT record the admin adds as the fallback. Files from
 * `ORBIT_MAIL_TLS_CERT` / `ORBIT_MAIL_TLS_KEY` win and make this card read only.
 */
export function MailCertificateCard() {
  const { t } = useTranslation()
  const certificate = useMailCertificate()
  const description = t('admin.web.mailCertificate.description')
  if (certificate.isPending) return <SettingsCard title={t('admin.web.mailCertificate.title')} description={description}><p role="status" className="m-0 text-[0.8125rem]">{t('admin.web.mailCertificate.loading')}</p></SettingsCard>
  if (certificate.isError) {
    return (
      <SettingsCard title={t('admin.web.mailCertificate.title')} description={description}>
        <p role="alert" className="m-0 text-[0.8125rem]">{mailProblem(certificate.error, t('admin.web.mailCertificate.loadError'))} <Button variant="ghost" onClick={() => void certificate.refetch()}>{t('admin.web.mailCertificate.retry')}</Button></p>
      </SettingsCard>
    )
  }
  return <CertificateBody certificate={certificate.data} description={description} />
}

function requestCallbacks(t: Translate) {
  return {
    onSuccess: (next: MailCertificate) => {
      if (next.last_error) toast.error(t('admin.web.mailCertificate.noCertificate'))
      else if (next.pending && next.dns_provider) toast(t('admin.web.mailCertificate.checkingCloudflare'))
      else if (next.pending?.method === 'dns') toast(t('admin.web.mailCertificate.addTxtThenVerify'))
      else toast(t('admin.web.mailCertificate.certificateLoaded'))
    },
    onError: (error: unknown) => toast.error(mailProblem(error, t('admin.web.mailCertificate.requestError'))),
  }
}

/**
 * The setup step's shortcut to the card's request: through Cloudflare when it is connected, else the HTTP check.
 * Hidden when the files from the environment win, when there is no hostname, or while a DNS request runs (the card
 * shows that step).
 */
export function GetCertificateButton() {
  const { t } = useTranslation()
  const certificate = useMailCertificate()
  const start = useStartMailCertificate()
  const data = certificate.data
  if (!data || data.source === 'environment' || !data.hostname || data.pending?.method === 'dns') return null
  return (
    <Button type="button" size="sm" variant="outline" disabled={start.isPending} onClick={() => start.mutate(data.dns_provider ? 'dns' : 'http', requestCallbacks(t))}>
      {start.isPending ? <><Spinner /> {t('admin.web.mailCertificate.gettingCertificate')}</> : data.active ? t('admin.web.mailCertificate.renewNow') : t('admin.web.mailCertificate.getCertificate')}
    </Button>
  )
}

function CertificateBody({ certificate, description }: { certificate: MailCertificate; description: string }) {
  const { t } = useTranslation()
  const start = useStartMailCertificate()
  const verify = useVerifyMailCertificate()
  const cancel = useCancelMailCertificateOrder()
  const busy = start.isPending || verify.isPending || cancel.isPending
  const { active, pending, hostname, dns_provider: provider } = certificate
  const fromEnvironment = certificate.source === 'environment'
  const request = (method: MailCertificateMethod) => start.mutate(method, requestCallbacks(t))
  const primary: MailCertificateMethod = provider ? 'dns' : 'http'
  const actions = fromEnvironment || !hostname || pending?.method === 'dns' ? null : (
    <>
      {provider ? null : <Button type="button" variant="outline" disabled={busy} onClick={() => request('dns')}>{t('admin.web.mailCertificate.useDnsRecord')}</Button>}
      <Button type="button" disabled={busy} onClick={() => request(primary)}>
        {start.isPending && start.variables === primary ? <><Spinner /> {t('admin.web.mailCertificate.gettingCertificate')}</> : active ? t('admin.web.mailCertificate.renewNow') : t('admin.web.mailCertificate.getCertificate')}
      </Button>
    </>
  )

  return (
    <SettingsCard title={t('admin.web.mailCertificate.title')} description={description} actions={actions} flush>
      <div className="flex flex-col divide-y">
        {fromEnvironment ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">
              {t('admin.web.mailCertificate.fromEnvironment')}
            </p>
          </SettingsRow>
        ) : !hostname ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">{t('admin.web.mailCertificate.setHostname')}</p>
          </SettingsRow>
        ) : null}
        {active ? (
          <>
            <Row label={t('admin.web.mailCertificate.names')}>
              {active.names.join(', ')}
              {active.covers_hostname ? null : <Badge variant="destructive" className="ml-2">{t('admin.web.mailCertificate.notHostname', { hostname })}</Badge>}
            </Row>
            <Row label={t('admin.web.mailCertificate.expires')}>{dateTime(active.not_after)}</Row>
            {active.method ? (
              <Row label={t('admin.web.mailCertificate.checkedWith')} tip={t('admin.web.mailCertificate.checkedWithTip')}>
                {t(METHOD_KEYS[active.method])}{active.issued_at ? `, ${dateTime(active.issued_at)}` : ''}
              </Row>
            ) : null}
            {certificate.renew_after ? <Row label={t('admin.web.mailCertificate.renewsAfter')}>{dateTime(certificate.renew_after)}</Row> : null}
          </>
        ) : !fromEnvironment && hostname ? (
          <SettingsRow>
            <p className="m-0 text-[0.8125rem] text-muted-foreground">
              {t('admin.web.mailCertificate.noCertYet')}
              <InfoTip text={t('admin.web.mailCertificate.noCertYetTip', { hostname })} />
            </p>
          </SettingsRow>
        ) : null}
        {!fromEnvironment && hostname ? <DnsProviderRow certificate={certificate} /> : null}
        {pending?.method === 'dns' && provider && !start.isPending ? (
          <SettingsRow><p role="status" className="m-0 text-[0.8125rem] text-muted-foreground">{t('admin.web.mailCertificate.cloudflareChecking', { hostname })}</p></SettingsRow>
        ) : null}
        {pending?.method === 'dns' && !provider && pending.dns_name && pending.dns_value ? (
          <DnsStep
            name={pending.dns_name}
            value={pending.dns_value}
            busy={busy}
            verifying={verify.isPending}
            onVerify={() => verify.mutate(undefined, {
              onSuccess: (next) => (next.last_error ? toast.error(t('admin.web.mailCertificate.noCertificate')) : toast(t('admin.web.mailCertificate.certificateLoaded'))),
              onError: (error) => toast.error(mailProblem(error, t('admin.web.mailCertificate.verifyError'))),
            })}
            onCancel={() => cancel.mutate(undefined, { onError: (error) => toast.error(mailProblem(error, t('admin.web.mailCertificate.cancelError'))) })}
          />
        ) : null}
        {pending?.method === 'http' && !start.isPending ? (
          <SettingsRow><p role="status" className="m-0 text-[0.8125rem] text-muted-foreground">{t('admin.web.mailCertificate.httpChecking', { hostname })}</p></SettingsRow>
        ) : null}
        {certificate.last_error ? (
          <SettingsRow>
            <div className="flex min-w-0 flex-1 flex-col gap-1 text-[0.8125rem]">
              <p role="alert" className="m-0 text-destructive">
                {t('admin.web.mailCertificate.lastRequestFailed', {
                  when: certificate.last_attempt_at ? ` (${dateTime(certificate.last_attempt_at)})` : '',
                  error: certificate.last_error,
                })}
              </p>
              <p className="m-0 text-muted-foreground">
                {provider ? t('admin.web.mailCertificate.cloudflareHelp') : t('admin.web.mailCertificate.httpHelp', { hostname })}
              </p>
            </div>
          </SettingsRow>
        ) : null}
      </div>
    </SettingsCard>
  )
}

/** Cloudflare: connect a token (the dialog) or remove it. */
function DnsProviderRow({ certificate }: { certificate: MailCertificate }) {
  const { t } = useTranslation()
  const clear = useClearMailDnsProvider()
  const [connecting, setConnecting] = useState(false)
  const provider = certificate.dns_provider
  const remove = async () => {
    const confirmed = await confirmAction({
      title: t('admin.web.mailCertificate.removeCloudflareTitle'),
      description: t('admin.web.mailCertificate.removeCloudflareDescription'),
      confirmLabel: t('admin.web.mailCertificate.removeConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    clear.mutate(undefined, {
      onSuccess: () => toast(t('admin.web.mailCertificate.cloudflareRemoved')),
      onError: (error) => toast.error(mailProblem(error, t('admin.web.mailCertificate.tokenRemoveError'))),
    })
  }
  return (
    <Row label={t('admin.web.mailCertificate.dnsProvider')} tip={t('admin.web.mailCertificate.dnsProviderTip')}>
      {provider ? (
        <span className="inline-flex items-center gap-2">
          Cloudflare · {provider.zone_name ?? provider.zone_id}
          <Button type="button" size="sm" variant="ghost" disabled={clear.isPending} onClick={() => void remove()}>{t('admin.web.mailCertificate.remove')}</Button>
        </span>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setConnecting(true)}>{t('admin.web.mailCertificate.connectCloudflare')}</Button>
      )}
      {connecting ? <CloudflareDialog onClose={() => setConnecting(false)} /> : null}
    </Row>
  )
}

function CloudflareDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const ids = useId()
  const save = useSetMailDnsProvider()
  const [zoneId, setZoneId] = useState('')
  const [token, setToken] = useState('')
  const ready = zoneId.trim() !== '' && token.trim() !== ''

  function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending || !ready) return
    save.mutate(
      { provider: 'cloudflare', zone_id: zoneId.trim(), api_token: token.trim() },
      { onSuccess: () => { toast(t('admin.web.mailCertificate.cloudflareConnected')); onClose() } },
    )
  }

  return (
    <Modal
      title={t('admin.web.mailCertificate.connectCloudflare')}
      description={t('admin.web.mailCertificate.cloudflareDialogDescription')}
      onClose={onClose}
      dismissible={!save.isPending}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${ids}-zone`}>
            {t('admin.web.mailCertificate.zoneIdLabel')}
            <InfoTip text={t('admin.web.mailCertificate.zoneIdTip')} />
          </FieldLabel>
          <Input id={`${ids}-zone`} autoComplete="off" spellCheck={false} placeholder={t('admin.web.mailCertificate.zoneIdPlaceholder')} value={zoneId} onChange={(event) => setZoneId(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${ids}-token`}>
            {t('admin.web.mailCertificate.apiTokenLabel')}
            <InfoTip text={t('admin.web.mailCertificate.apiTokenTip')} />
          </FieldLabel>
          <Input id={`${ids}-token`} type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
        </Field>
        <a className="text-[0.8125rem] underline" href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noreferrer">{t('admin.web.mailCertificate.openApiTokens')}</a>
        {save.error ? <p role="alert" className="m-0 text-sm text-destructive">{mailProblem(save.error, t('admin.web.mailCertificate.cloudflareConnectError'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('admin.web.mailCertificate.cancel')}</DialogClose>
          <Button type="submit" disabled={save.isPending || !ready}>{save.isPending ? <><Spinner /> {t('admin.web.mailCertificate.checking')}</> : t('admin.web.mailCertificate.connect')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}

function DnsStep({ name, value, busy, verifying, onVerify, onCancel }: {
  name: string
  value: string
  busy: boolean
  verifying: boolean
  onVerify: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-3 px-4 py-3 text-[0.8125rem]" data-slot="certificate-dns-step">
      <p className="m-0 text-foreground">
        {t('admin.web.mailCertificate.addTxtRecord')}
        <InfoTip text={t('admin.web.mailCertificate.addTxtRecordTip')} />
      </p>
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">{t('admin.web.mailCertificate.name')}</dt>
        <dd className="m-0 font-mono text-xs break-all">{name}</dd>
        <dd className="m-0"><CopyButton text={name} label={t('admin.web.mailCertificate.name')} /></dd>
        <dt className="text-muted-foreground">{t('admin.web.mailCertificate.type')}</dt>
        <dd className="m-0 font-mono text-xs">TXT</dd>
        <dd className="m-0" />
        <dt className="text-muted-foreground">{t('admin.web.mailCertificate.value')}</dt>
        <dd className="m-0 font-mono text-xs break-all">{value}</dd>
        <dd className="m-0"><CopyButton text={value} label={t('admin.web.mailCertificate.value')} /></dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onVerify}>{verifying ? <><Spinner /> {t('admin.web.mailCertificate.verifying')}</> : t('admin.web.mailCertificate.verify')}</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>{t('admin.web.mailCertificate.cancel')}</Button>
      </div>
    </div>
  )
}
