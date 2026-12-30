import { toast } from 'sonner'
import { SmsTracking } from 'reicon-react'
import type { MailFailedReceipt, MailRejectedDelivery, MailRejectReason } from '@orbit/api/generated/types.gen'
import { EmptyState } from '@/components/common/EmptyState'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useRetryReceipt } from '@/features/mail/api/mutations'
import { useFailedReceipts } from '@/features/mail/api/queries'
import { useCan } from '@/features/workspaces/permissions'
import { formatSize } from '@/lib/attachmentLib'
import { useTranslation } from '@/lib/i18n'
import { MailManagersOnly } from './MailDomainsPage'
import { dateTime, mailProblem } from './mailSettingsLib'

/**
 * Messages Orbit accepted but could not file into their mailboxes (`failed`), or that have waited for over an hour
 * without a job (`stuck`). The raw message is kept; **Retry** files it again.
 */
export function FailedMailPage() {
  const { t } = useTranslation()
  if (!useCan('mail.manage')) return <MailManagersOnly title={t('mail.webSettings.pageTitles.failedMessages')} />
  return <FailedMail />
}

function FailedMail() {
  const { t } = useTranslation()
  const receipts = useFailedReceipts()
  if (receipts.isPending) return <SettingsCard title={t('mail.webSettings.failedMail.title')}><p role="status">{t('mail.webSettings.failedMail.loading')}</p></SettingsCard>
  if (receipts.isError) {
    return (
      <SettingsCard title={t('mail.webSettings.failedMail.title')}>
        <p role="alert">{mailProblem(receipts.error, t('mail.webSettings.failedMail.loadError'))} <Button variant="ghost" onClick={() => void receipts.refetch()}>{t('mail.webSettings.common.retry')}</Button></p>
      </SettingsCard>
    )
  }
  const { count: total, receipts: rows, rejected } = receipts.data
  if (total === 0 && rejected.length === 0) {
    return <EmptyState icon={SmsTracking} title={t('mail.webSettings.failedMail.emptyTitle')} description={t('mail.webSettings.failedMail.emptyDescription')} />
  }
  const shown = rows.length < total ? ` ${t('mail.webSettings.failedMail.newestShown', { count: rows.length })}` : ''
  return (
    <>
      {total > 0 ? <FailedReceipts total={total} rows={rows} shown={shown} /> : null}
      {rejected.length > 0 ? <NotDelivered rejected={rejected} /> : null}
    </>
  )
}

const REASON_TEXT_KEYS: Record<MailRejectReason, string> = {
  unknown_address: 'mail.webSettings.failedMail.reasonUnknownAddress',
  wrong_route: 'mail.webSettings.failedMail.reasonWrongRoute',
  domain_unavailable: 'mail.webSettings.failedMail.reasonDomainUnavailable',
  mailbox_suspended: 'mail.webSettings.failedMail.reasonMailboxSuspended',
}

/**
 * Mail a provider accepted that Orbit could not deliver, so the sender got no bounce. No body was kept; add an alias
 * or a catch-all for an address that should exist. Kept for 30 days.
 */
function NotDelivered({ rejected }: { rejected: MailRejectedDelivery[] }) {
  const { t } = useTranslation()
  return (
    <SettingsCard
      title={t('mail.webSettings.failedMail.notDeliveredTitle')}
      description={t('mail.webSettings.failedMail.notDeliveredDescription')}
      flush
    >
      <div className="px-2 py-1">
        <Table aria-label={t('mail.webSettings.failedMail.notDeliveredAria')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('mail.webSettings.failedMail.received')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.sender')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.recipient')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.reason')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rejected.map((entry) => (
              <TableRow key={`${entry.received_at}:${entry.recipient}`}>
                <TableCell className="align-top">{dateTime(entry.received_at)}</TableCell>
                <TableCell className="max-w-56 truncate align-top" title={entry.mail_from ?? undefined}>{entry.mail_from ?? t('mail.webSettings.failedMail.nullSender')}</TableCell>
                <TableCell className="max-w-56 truncate align-top" title={entry.recipient}>{entry.recipient}</TableCell>
                <TableCell className="max-w-sm align-top whitespace-normal">
                  <span className="text-xs text-muted-foreground">{t(REASON_TEXT_KEYS[entry.reason])} ({entry.provider_name})</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsCard>
  )
}

function FailedReceipts({ total, rows, shown }: { total: number; rows: MailFailedReceipt[]; shown: string }) {
  const { t } = useTranslation()
  const description = total === 1
    ? t('mail.webSettings.failedMail.receiptsDescriptionOne', { count: total })
    : t('mail.webSettings.failedMail.receiptsDescriptionMany', { count: total })
  return (
    <SettingsCard
      title={t('mail.webSettings.failedMail.title')}
      description={`${description}${shown}`}
      flush
    >
      <div className="px-2 py-1">
        <Table aria-label={t('mail.webSettings.failedMail.title')}>
          <TableHeader>
            <TableRow>
              <TableHead>{t('mail.webSettings.failedMail.received')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.sender')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.size')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.error')}</TableHead>
              <TableHead>{t('mail.webSettings.failedMail.status')}</TableHead>
              <TableHead><span className="sr-only">{t('mail.webSettings.failedMail.actions')}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((receipt) => <ReceiptRow key={receipt.id} receipt={receipt} />)}
          </TableBody>
        </Table>
      </div>
    </SettingsCard>
  )
}

function ReceiptRow({ receipt }: { receipt: MailFailedReceipt }) {
  const { t } = useTranslation()
  const retry = useRetryReceipt()
  const sender = receipt.mail_from ?? t('mail.webSettings.failedMail.nullSender')
  return (
    <TableRow>
      <TableCell className="align-top">{dateTime(receipt.received_at)}</TableCell>
      <TableCell className="max-w-56 truncate align-top" title={sender}>{sender}</TableCell>
      <TableCell className="align-top">{formatSize(receipt.size)}</TableCell>
      <TableCell className="max-w-sm align-top whitespace-normal">
        <span className="text-xs break-words text-muted-foreground">
          {receipt.error ?? (receipt.status === 'stuck' ? t('mail.webSettings.failedMail.waitingWithoutJob') : t('mail.webSettings.failedMail.noErrorRecorded'))}
        </span>
      </TableCell>
      <TableCell className="align-top">
        <div className="flex flex-col items-start gap-0.5">
          <Badge variant={receipt.status === 'failed' ? 'destructive' : 'outline'}>{receipt.status === 'failed' ? t('mail.webSettings.failedMail.failed') : t('mail.webSettings.failedMail.stuck')}</Badge>
          <span className="text-xs text-muted-foreground">
            {receipt.attempts === 1
              ? t('mail.webSettings.counts.attemptsOne', { count: receipt.attempts })
              : t('mail.webSettings.counts.attemptsMany', { count: receipt.attempts })}
          </span>
        </div>
      </TableCell>
      <TableCell className="text-right align-top">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={t('mail.webSettings.failedMail.retryAria', { sender })}
          disabled={retry.isPending}
          onClick={() => retry.mutate(receipt.id, {
            onSuccess: () => toast(t('mail.webSettings.failedMail.retryDone')),
            onError: (error) => toast.error(mailProblem(error, t('mail.webSettings.failedMail.retryError'))),
          })}
        >
          {retry.isPending ? t('mail.webSettings.failedMail.retrying') : t('mail.webSettings.common.retry')}
        </Button>
      </TableCell>
    </TableRow>
  )
}
