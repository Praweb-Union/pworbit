import { useState } from 'react'
import { Copy } from 'reicon-react'
import type { MailAdmin, MailAuthResult, MailTestAddress, MailTestResult } from '@orbit/api/generated/types.gen'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Tip } from '@/components/common/Tip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { useCreateTestAddress } from '@/features/mail/api/mutations'
import { useTestAddress } from '@/features/mail/api/queries'
import { copyText, dateTime, mailProblem } from '@/features/settings/pages/mail/mailSettingsLib'
import { timeOfDay } from '@/lib/format'
import { useTranslation } from '@/lib/i18n'

const RESULT_VARIANTS: Partial<Record<MailAuthResult, 'secondary' | 'destructive'>> = { pass: 'secondary', fail: 'destructive', permerror: 'destructive' }

function AuthBadge({ check, result }: { check: string; result: MailAuthResult }) {
  return <Badge variant={RESULT_VARIANTS[result] ?? 'outline'}>{check}: {result}</Badge>
}

/**
 * **Test message**: a one-time address `check-…@<verified domain>`, valid for an hour. Mail sent to it from outside
 * proves MX, port 25, TLS and the checks; the card asks for the result every 3 s until it arrives or expires.
 */
export function MailTestCard({ admin, hasProviders }: { admin: MailAdmin; hasProviders: boolean }) {
  const { t } = useTranslation()
  const create = useCreateTestAddress()
  const [domainId, setDomainId] = useState(admin.test_domains[0]?.id ?? '')
  const [test, setTest] = useState<MailTestAddress | null>(null)
  const result = useTestAddress(test?.id)
  const options = admin.test_domains.map((domain) => ({ value: domain.id, label: domain.name }))
  const chosen = options.some((option) => option.value === domainId) ? domainId : (options[0]?.value ?? '')
  // mail from a provider reaches the test address too, so the listener is needed only without one
  const unavailable = !admin.enabled && !hasProviders
    ? t('admin.web.mailTest.unavailableNoProvider')
    : options.length === 0
      ? t('admin.web.mailTest.unavailableNoDomain')
      : null

  return (
    <SettingsCard
      title={t('admin.web.mailTest.title')}
      description={t('admin.web.mailTest.description')}
      flush
    >
      <div className="flex flex-col divide-y">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          {unavailable ? <p className="m-0 flex-1 text-[0.8125rem] text-muted-foreground">{unavailable}</p> : (
            <>
              <Select items={options} value={chosen} onValueChange={(value) => setDomainId(value as string)}>
                <SelectTrigger aria-label={t('admin.web.mailTest.domainAria')} className="w-56"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="button" disabled={!chosen || create.isPending} onClick={() => create.mutate(chosen, { onSuccess: setTest })}>
                {create.isPending ? t('admin.web.mailTest.makingAddress') : test ? t('admin.web.mailTest.newTestAddress') : t('admin.web.mailTest.makeTestAddress')}
              </Button>
              {create.isError ? <p role="alert" className="m-0 text-xs text-destructive">{mailProblem(create.error, t('admin.web.mailTest.createError'))}</p> : null}
            </>
          )}
        </div>
        {test ? <TestResult test={test} result={result.data} failed={result.isError} /> : null}
      </div>
    </SettingsCard>
  )
}

function TestResult({ test, result, failed }: { test: MailTestAddress; result: MailTestResult | undefined; failed: boolean }) {
  const { t } = useTranslation()
  const status = result?.status ?? 'waiting'
  return (
    <div className="flex flex-col gap-3 px-4 py-3 text-[0.8125rem]" data-slot="test-result" data-status={status}>
      <div className="flex flex-wrap items-center gap-2">
        <code className="font-mono">{test.address}</code>
        <Tip label={t('admin.web.mailTest.copyAddress')}>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={t('admin.web.mailTest.copyAddress')} onClick={() => copyText(test.address, t('admin.web.mailTest.addressLabel'))}><Copy /></Button>
        </Tip>
        <span className="text-xs text-muted-foreground">{t('admin.web.mailTest.validUntil', { time: timeOfDay(test.expires_at) })}</span>
      </div>
      {status === 'waiting' ? (
        <p role="status" className="m-0 flex items-center gap-2 text-muted-foreground">
          {failed ? null : <Spinner role="presentation" aria-hidden aria-label={undefined} className="size-3.5" />}
          {failed ? t('admin.web.mailTest.resultError') : t('admin.web.mailTest.waiting')}
        </p>
      ) : null}
      {status === 'expired' ? <p role="status" className="m-0 text-muted-foreground">{t('admin.web.mailTest.expired')}</p> : null}
      {status === 'received' && result ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="m-0 font-medium text-emerald-700 dark:text-emerald-400">{t('admin.web.mailTest.arrived', { when: result.received_at ? t('admin.web.mailTest.atTime', { time: dateTime(result.received_at) }) : '' })}</p>
          <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-xs">
            <dt className="text-muted-foreground">{t('admin.web.mailTest.clientAddress')}</dt>
            <dd className="m-0 font-mono">{result.peer_ip ?? t('admin.web.mailTest.unknown')}</dd>
            <dt className="text-muted-foreground">HELO</dt>
            <dd className="m-0 font-mono break-all">{result.helo ?? '—'}</dd>
            <dt className="text-muted-foreground">{t('admin.web.mailTest.sender')}</dt>
            <dd className="m-0 font-mono break-all">{result.mail_from ?? '<>'}</dd>
            <dt className="text-muted-foreground">TLS</dt>
            <dd className="m-0">{result.tls ? `${result.tls.version} (${result.tls.cipher})` : t('admin.web.mailTest.tlsNone')}</dd>
          </dl>
          {result.auth ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <AuthBadge check="SPF" result={result.auth.spf} />
              <AuthBadge check="DKIM" result={result.auth.dkim} />
              <AuthBadge check="DMARC" result={result.auth.dmarc} />
              {result.auth.aligned_domain ? <span className="text-xs text-muted-foreground">{t('admin.web.mailTest.alignedWith', { domain: result.auth.aligned_domain })}</span> : null}
            </div>
          ) : <p className="m-0 text-xs text-muted-foreground">{t('admin.web.mailTest.noAuthResults')}</p>}
        </div>
      ) : null}
    </div>
  )
}
