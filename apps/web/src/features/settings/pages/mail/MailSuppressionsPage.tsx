import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { ShieldCross } from 'reicon-react'
import type { MailSuppression } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAddSuppression, useDeleteSuppression } from '@/features/mail/api/mutations'
import { useSuppressions } from '@/features/mail/api/queries'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCan } from '@/features/workspaces/permissions'
import { useTranslation } from '@/lib/i18n'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { MailManagersOnly } from './MailDomainsPage'
import { mailProblem, since } from './mailSettingsLib'

const REASON_LABEL_KEYS: Record<string, string> = {
  hard_bounce: 'mail.webSettings.suppressions.reasonBounced',
  complaint: 'mail.webSettings.suppressions.reasonComplained',
  manual: 'mail.webSettings.suppressions.reasonManual',
}

/** Settings → Mail → Suppressions: addresses Orbit no longer sends to, with search, **Add** and **Remove**. */
export function MailSuppressionsPage() {
  const { t } = useTranslation()
  if (!useCan('mail.manage')) return <MailManagersOnly title={t('mail.webSettings.pageTitles.suppressions')} />
  return <Suppressions />
}

function Suppressions() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query, 250)
  const list = useSuppressions(search)
  const rows = list.data ?? []

  return (
    <SettingsCard
      title={t('mail.webSettings.suppressions.title')}
      description={t('mail.webSettings.suppressions.description')}
      actions={
        <Input
          type="search"
          aria-label={t('mail.webSettings.suppressions.searchAria')}
          className="w-64 max-w-[50vw]"
          placeholder={t('mail.webSettings.suppressions.searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      }
      flush
    >
      <AddSuppressionForm />
      {list.isPending ? <p role="status" className="m-0 p-4 text-sm text-muted-foreground">{t('mail.webSettings.suppressions.loading')}</p> : null}
      {list.isError ? (
        <p role="alert" className="m-0 p-4 text-sm text-destructive">
          {mailProblem(list.error, t('mail.webSettings.suppressions.loadError'))}{' '}
          <Button variant="ghost" onClick={() => void list.refetch()}>{t('mail.webSettings.common.retry')}</Button>
        </p>
      ) : null}
      {list.isSuccess && rows.length === 0 ? (
        <EmptyState
          icon={ShieldCross}
          title={search.trim() ? t('mail.webSettings.suppressions.emptyMatchTitle') : t('mail.webSettings.suppressions.emptyTitle')}
          description={search.trim() ? undefined : t('mail.webSettings.suppressions.emptyDescription')}
        />
      ) : null}
      <ul className="m-0 flex list-none flex-col divide-y p-0">
        {rows.map((row) => <SuppressionRow key={row.address} row={row} />)}
      </ul>
      {list.hasNextPage ? (
        <div className="border-t p-2 text-center">
          <Button type="button" variant="ghost" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
            {list.isFetchingNextPage ? t('mail.webSettings.common.loading') : t('mail.webSettings.suppressions.showMore')}
          </Button>
        </div>
      ) : null}
    </SettingsCard>
  )
}

function AddSuppressionForm() {
  const { t } = useTranslation()
  const add = useAddSuppression()
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = address.trim()
    if (!trimmed || add.isPending) return
    add.mutate({ address: trimmed, detail: note.trim() || undefined }, {
      onSuccess: (entry) => {
        setAddress('')
        setNote('')
        toast(t('mail.webSettings.suppressions.added', { address: entry.address }))
      },
    })
  }

  return (
    <div className="border-b">
      <SettingsRow>
        <form className="flex w-full flex-wrap items-center gap-2" onSubmit={submit}>
          <Input
            type="email"
            aria-label={t('mail.webSettings.suppressions.addressAria')}
            className="w-64 max-w-full"
            placeholder="name@example.com"
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
          <Input
            aria-label={t('mail.webSettings.suppressions.noteAria')}
            className="min-w-40 flex-1"
            placeholder={t('mail.webSettings.suppressions.notePlaceholder')}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <Button type="submit" disabled={!address.trim() || add.isPending}>{t('mail.webSettings.suppressions.addAddress')}</Button>
        </form>
      </SettingsRow>
      {add.isError ? (
        <p role="alert" className="m-0 px-4 pb-3 text-xs text-destructive">{mailProblem(add.error, t('mail.webSettings.suppressions.addError'))}</p>
      ) : null}
    </div>
  )
}

function SuppressionRow({ row }: { row: MailSuppression }) {
  const { t } = useTranslation()
  const remove = useDeleteSuppression()

  async function removeRow() {
    const confirmed = await confirmAction({
      title: t('mail.webSettings.suppressions.removeTitle', { address: row.address }),
      description: t('mail.webSettings.suppressions.removeDescription'),
      confirmLabel: t('mail.webSettings.common.remove'),
    })
    if (!confirmed) return
    remove.mutate(row.address, {
      onSuccess: () => toast(t('mail.webSettings.suppressions.removed', { address: row.address })),
      onError: (error) => toast.error(mailProblem(error, t('mail.webSettings.suppressions.removeError'))),
    })
  }

  const reasonKey = REASON_LABEL_KEYS[row.reason]
  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 font-mono text-xs break-all">{row.address}</span>
          <Badge variant={row.reason === 'complaint' ? 'destructive' : 'outline'}>{reasonKey ? t(reasonKey) : row.reason}</Badge>
        </div>
        <span className="text-xs text-muted-foreground">{t('mail.webSettings.suppressions.addedAt', { when: since(row.created_at) })}</span>
        {row.detail ? <span className="text-xs break-words text-muted-foreground">{row.detail}</span> : null}
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => void removeRow()}>{t('mail.webSettings.common.remove')}</Button>
    </li>
  )
}
