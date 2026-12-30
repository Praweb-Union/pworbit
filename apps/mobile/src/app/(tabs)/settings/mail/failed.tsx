import type { TFunction } from 'i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'

import { MailManagerPage } from '../../../../components/settings/mail/MailboxManagersOnly'
import { Badge, Note, SettingsCard, SettingsRow } from '../../../../components/settings/Shell'
import { mailSettingsKeys, type MailFailedReceipt, type MailRejectedDelivery } from '../../../../data/mail-mailboxes-api'
import { dateTime, mailProblem } from '../../../../data/mail-settings'
import { formatSize } from '../../../../data/workspace-settings-api'
import { useFailedReceipts, useRetryReceipt } from '../../../../hooks/mail-mailboxes'
import { useTranslation } from '../../../../i18n'
import { useOrbit } from '../../../../orbit-context'
import { Button, EmptyState, Text } from '../../../../ui'

/**
 * The web's Settings → Mail → Failed messages: messages Orbit accepted but could not file into their mailboxes
 * (`failed`), or that have waited for over an hour without a job (`stuck`), and the deliveries no mailbox took.
 */
export default function FailedMailScreen() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { workspaceId } = useOrbit()
  return (
    <MailManagerPage title={t('mail.mobileSettings.failed.title')} onRefresh={() => queryClient.refetchQueries({ queryKey: mailSettingsKeys.receipts(workspaceId) })}>
      <FailedMail />
    </MailManagerPage>
  )
}

function FailedMail() {
  const { t } = useTranslation()
  const receipts = useFailedReceipts()
  if (receipts.isPending) {
    return (
      <SettingsCard title={t('mail.mobileSettings.failed.title')}>
        <Note loading>{t('mail.mobileSettings.failed.loading')}</Note>
      </SettingsCard>
    )
  }
  if (receipts.isError) {
    return (
      <SettingsCard title={t('mail.mobileSettings.failed.title')}>
        <View className="flex-row items-center gap-2">
          <View className="min-w-0 flex-1">
            <Note error>{mailProblem(receipts.error, t('mail.mobileSettings.failed.loadFailed'))}</Note>
          </View>
          <Button label={t('mail.mobileSettings.common.retry')} variant="ghost" onPress={() => void receipts.refetch()} />
        </View>
      </SettingsCard>
    )
  }
  const { count: total, receipts: rows, rejected } = receipts.data
  if (total === 0 && rejected.length === 0) return <EmptyState icon="smsTracking" title={t('mail.mobileSettings.failed.emptyTitle')} description={t('mail.mobileSettings.failed.emptyDescription')} />
  const shown = rows.length < total ? ` ${t('mail.mobileSettings.failed.newestShown', { count: rows.length })}` : ''
  return (
    <>
      {total > 0 ? (
        <SettingsCard title={t('mail.mobileSettings.failed.title')} description={`${t('mail.mobileSettings.failed.countDescription', { count: total })}${shown}`} flush>
          {rows.map((receipt, index) => (
            <ReceiptRow key={receipt.id} receipt={receipt} first={index === 0} />
          ))}
        </SettingsCard>
      ) : null}
      {rejected.length > 0 ? <NotDelivered rejected={rejected} /> : null}
    </>
  )
}

/** The web's table row as a list row: a phone has no room for its six columns. */
function ReceiptRow({ receipt, first }: { receipt: MailFailedReceipt; first: boolean }) {
  const { t } = useTranslation()
  const retry = useRetryReceipt()
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>()
  const sender = receipt.mail_from ?? t('mail.mobileSettings.failed.nullSender')
  return (
    <SettingsRow first={first}>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Badge label={receipt.status === 'failed' ? t('mail.mobileSettings.failed.statusFailed') : t('mail.mobileSettings.failed.statusStuck')} tone={receipt.status === 'failed' ? 'destructive' : 'outline'} />
          <Text numberOfLines={1} className="min-w-0 shrink font-noto-medium text-[13px]">
            {sender}
          </Text>
        </View>
        <Text className="text-[12px] leading-[16px] text-muted-foreground">
          {`${dateTime(receipt.received_at)} · ${formatSize(receipt.size)} · ${t('mail.mobileSettings.failed.attempts', { count: receipt.attempts })}`}
        </Text>
        <Text className="text-[12px] leading-[16px] text-muted-foreground">
          {receipt.error ?? (receipt.status === 'stuck' ? t('mail.mobileSettings.failed.waitingLong') : t('mail.mobileSettings.failed.noError'))}
        </Text>
        {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
      </View>
      <Button
        label={retry.isPending ? t('mail.mobileSettings.common.retrying') : t('mail.mobileSettings.common.retry')}
        variant="outline"
        size="sm"
        disabled={retry.isPending}
        onPress={() => {
          setNotice(undefined)
          retry.mutate(receipt.id, {
            onSuccess: () => setNotice({ text: t('mail.mobileSettings.failed.retrySuccess') }),
            onError: (error) => setNotice({ text: mailProblem(error, t('mail.mobileSettings.failed.retryFailed')), error: true }),
          })
        }}
      />
    </SettingsRow>
  )
}

/** Mail a provider accepted that Orbit could not deliver, so the sender got no bounce. Kept for 30 days. */
function NotDelivered({ rejected }: { rejected: MailRejectedDelivery[] }) {
  const { t } = useTranslation()
  return (
    <SettingsCard
      title={t('mail.mobileSettings.failed.notDeliveredTitle')}
      description={t('mail.mobileSettings.failed.notDeliveredDescription')}
      flush
    >
      {rejected.map((entry, index) => (
        <SettingsRow key={`${entry.received_at}:${entry.recipient}`} first={index === 0}>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text numberOfLines={1} className="font-noto-medium text-[13px]">
              {entry.recipient}
            </Text>
            <Text numberOfLines={1} className="text-[12px] leading-[16px] text-muted-foreground">
              {t('mail.mobileSettings.failed.fromLine', { sender: entry.mail_from ?? t('mail.mobileSettings.failed.nullSender'), time: dateTime(entry.received_at) })}
            </Text>
            <Text className="text-[12px] leading-[16px] text-muted-foreground">{`${rejectReason(t, entry.reason)} (${entry.provider_name})`}</Text>
          </View>
        </SettingsRow>
      ))}
    </SettingsCard>
  )
}

const REJECT_KEYS: Record<string, string> = {
  unknown_address: 'mail.mobileSettings.failed.rejectUnknownAddress',
  wrong_route: 'mail.mobileSettings.failed.rejectWrongRoute',
  domain_unavailable: 'mail.mobileSettings.failed.rejectDomainUnavailable',
  mailbox_suspended: 'mail.mobileSettings.failed.rejectMailboxSuspended',
}

function rejectReason(t: TFunction, reason: string): string {
  return REJECT_KEYS[reason] ? t(REJECT_KEYS[reason]) : reason
}
