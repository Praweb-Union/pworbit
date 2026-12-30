import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import type { MailboxAddress, MailDomain, MailMailbox } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { Modal } from '@/components/common/Modal'
import { InfoTip } from '@/components/common/InfoTip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MemberPicker } from '@/features/chat/components/dialogs/MemberPicker'
import {
  useAddMailboxAlias,
  useAddMailboxMember,
  useDeleteMailbox,
  useRemoveMailboxAddress,
  useRemoveMailboxMember,
  useSetMailboxStatus,
  useUpdateMailbox,
  useUpdateMailboxAddress,
} from '@/features/mail/api/mutations'
import type { User } from '@/features/workspaces/models'
import { useTranslation } from '@/lib/i18n'
import { AddressFields } from './MailboxForm'
import { mailProblem } from './mailSettingsLib'
import { VacationForm } from './VacationForm'

const failed = (fallback: string) => (error: unknown) => toast.error(mailProblem(error, fallback))

/** One mailbox opened from the list: name, addresses, members, a shared one's vacation reply, suspend and delete. */
export function MailboxDetails({ mailbox, domains, members }: { mailbox: MailMailbox; domains: MailDomain[]; members: User[] }) {
  const { t } = useTranslation()
  const ids = useId()
  const rename = useUpdateMailbox()
  const removeAddress = useRemoveMailboxAddress()
  const addMember = useAddMailboxMember()
  const removeMember = useRemoveMailboxMember()
  const setStatus = useSetMailboxStatus()
  const remove = useDeleteMailbox()
  const [name, setName] = useState(mailbox.name)
  const [addingAlias, setAddingAlias] = useState(false)
  const ownerLeft = mailbox.kind === 'personal' && !mailbox.owner_membership_id
  const owner = members.find((member) => member.membershipId === mailbox.owner_membership_id)
  const readerIds = mailbox.member_ids.flatMap((membershipId) => members.find((member) => member.membershipId === membershipId)?.id ?? [])

  function saveName(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || trimmed === mailbox.name) return
    rename.mutate({ mailboxId: mailbox.id, name: trimmed }, {
      onSuccess: () => toast(t('mail.webSettings.mailboxDetails.senderNameSaved')),
      onError: failed(t('mail.webSettings.mailboxDetails.senderNameError')),
    })
  }

  async function removeAlias(address: MailboxAddress) {
    const confirmed = await confirmAction({
      title: t('mail.webSettings.mailboxDetails.removeAliasTitle', { address: address.address }),
      description: t('mail.webSettings.mailboxDetails.removeAliasDescription'),
      confirmLabel: t('mail.webSettings.common.remove'),
      danger: true,
    })
    if (confirmed) removeAddress.mutate({ mailboxId: mailbox.id, addressId: address.id }, { onError: failed(t('mail.webSettings.mailboxDetails.removeAliasError')) })
  }

  /** `MemberPicker` reports the whole new list; one person changes at a time. */
  function changeReaders(next: string[]) {
    const added = next.find((userId) => !readerIds.includes(userId))
    const removed = readerIds.find((userId) => !next.includes(userId))
    const membershipOf = (userId: string) => members.find((member) => member.id === userId)?.membershipId
    const addedMembership = added ? membershipOf(added) : undefined
    const removedMembership = removed ? membershipOf(removed) : undefined
    if (addedMembership) addMember.mutate({ mailboxId: mailbox.id, membershipId: addedMembership }, { onError: failed(t('mail.webSettings.mailboxDetails.addMemberError')) })
    if (removedMembership) removeMember.mutate({ mailboxId: mailbox.id, membershipId: removedMembership }, { onError: failed(t('mail.webSettings.mailboxDetails.removeMemberError')) })
  }

  async function deleteMailbox() {
    const confirmed = await confirmAction({
      title: t('mail.webSettings.mailboxDetails.deleteTitle', { name: mailbox.name }),
      description: t('mail.webSettings.mailboxDetails.deleteDescription'),
      confirmLabel: t('mail.webSettings.common.delete'),
      danger: true,
    })
    if (confirmed) remove.mutate(mailbox.id, {
      onSuccess: () => toast(t('mail.webSettings.mailboxDetails.deleted', { name: mailbox.name })),
      onError: failed(t('mail.webSettings.mailboxDetails.deleteError')),
    })
  }

  return (
    <div className="flex flex-col gap-5 border-t bg-muted/30 px-4 py-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={saveName}>
        <Field className="w-64">
          <FieldLabel htmlFor={`${ids}-name`}>{t('mail.webSettings.mailboxDetails.senderName')} <InfoTip text={t('mail.webSettings.mailboxDetails.senderNameTip')} /></FieldLabel>
          <Input id={`${ids}-name`} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Button type="submit" variant="outline" disabled={!name.trim() || name.trim() === mailbox.name || rename.isPending}>{t('mail.webSettings.common.save')}</Button>
      </form>

      <section aria-label={t('mail.webSettings.mailboxDetails.addresses')} className="flex flex-col gap-2">
        <h4 className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
          {t('mail.webSettings.mailboxDetails.addresses')} <InfoTip text={t('mail.webSettings.mailboxDetails.addressesTip')} />
        </h4>
        {/* one grid for all rows, so the sender name fields and the buttons line up */}
        <ul className="grid grid-cols-[max-content_minmax(0,16rem)_max-content] items-center gap-x-3 gap-y-2">
          {mailbox.addresses.map((address) => (
            <AddressRow
              // a new saved name (from here or elsewhere) resets the field
              key={`${address.id}:${address.sender_name ?? ''}`}
              mailboxId={mailbox.id}
              mailboxName={mailbox.name}
              address={address}
              removing={removeAddress.isPending}
              onRemove={() => void removeAlias(address)}
            />
          ))}
        </ul>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setAddingAlias(true)}>{t('mail.webSettings.mailboxDetails.addAlias')}</Button>
        </div>
      </section>
      {addingAlias ? <AliasDialog mailbox={mailbox} domains={domains} onClose={() => setAddingAlias(false)} /> : null}

      <section aria-label={t('mail.webSettings.mailboxDetails.members')} className="flex flex-col gap-2">
        <h4 className="text-xs font-medium text-muted-foreground">{mailbox.kind === 'personal' ? t('mail.webSettings.mailboxDetails.owner') : t('mail.webSettings.mailboxDetails.members')}</h4>
        {mailbox.kind === 'shared' ? (
          <div className="max-w-md">
            <MemberPicker label={t('mail.webSettings.mailboxDetails.membersOf', { name: mailbox.name })} people={members} selectedIds={readerIds} onChange={changeReaders} />
          </div>
        ) : (
          <p className="m-0 text-[0.8125rem]">
            {ownerLeft
              ? t('mail.webSettings.mailboxDetails.ownerLeftDescription')
              : owner
                ? t('mail.webSettings.mailboxDetails.ownerDescription', { name: owner.name, email: owner.email })
                : t('mail.webSettings.mailboxDetails.formerMember')}
          </p>
        )}
      </section>

      {mailbox.kind === 'shared' ? (
        <section aria-label={t('mail.webSettings.mailboxDetails.vacationReply')} className="flex max-w-2xl flex-col gap-2">
          <VacationForm mailboxId={mailbox.id} mailboxName={mailbox.name} />
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {ownerLeft ? null : (
          <Button
            type="button"
            variant="outline"
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate({ mailboxId: mailbox.id, status: mailbox.status === 'active' ? 'suspended' : 'active' }, {
              onSuccess: (updated) => toast(updated.status === 'active' ? t('mail.webSettings.mailboxDetails.resumed') : t('mail.webSettings.mailboxDetails.suspendedToast')),
              onError: failed(t('mail.webSettings.mailboxDetails.statusError')),
            })}
          >
            {mailbox.status === 'active' ? t('mail.webSettings.mailboxDetails.suspend') : t('mail.webSettings.mailboxDetails.resume')}
          </Button>
        )}
        <span className="flex-1 text-xs text-muted-foreground">
          {mailbox.status === 'active' ? t('mail.webSettings.mailboxDetails.activeHint') : t('mail.webSettings.mailboxDetails.suspendedHint')}
        </span>
        <Button type="button" variant="ghost" className="text-destructive" disabled={remove.isPending} onClick={() => void deleteMailbox()}>{t('mail.webSettings.mailboxDetails.deleteMailbox')}</Button>
      </div>
    </div>
  )
}

/** One address: its sender name (empty: the mailbox's) and, for an alias, **Remove**. */
function AddressRow({ mailboxId, mailboxName, address, removing, onRemove }: {
  mailboxId: string
  mailboxName: string
  address: MailboxAddress
  removing: boolean
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const update = useUpdateMailboxAddress()
  const [senderName, setSenderName] = useState(address.sender_name ?? '')
  const changed = senderName.trim() !== (address.sender_name ?? '')

  function save(event: FormEvent) {
    event.preventDefault()
    if (!changed) return
    update.mutate(
      { mailboxId, addressId: address.id, senderName: senderName.trim() || null },
      {
        onSuccess: () => toast(t('mail.webSettings.mailboxDetails.senderNameSaved')),
        onError: failed(t('mail.webSettings.mailboxDetails.senderNameError')),
      },
    )
  }

  return (
    <li className="col-span-3 grid grid-cols-subgrid items-center">
      <form className="contents" onSubmit={save}>
        <span className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-mono text-xs">{address.address}</span>
          <Badge variant={address.kind === 'primary' ? 'secondary' : 'outline'}>{address.kind === 'primary' ? t('mail.webSettings.mailboxDetails.primary') : t('mail.webSettings.mailboxDetails.alias')}</Badge>
        </span>
        <Input
          className="h-7 text-xs"
          maxLength={80}
          aria-label={t('mail.webSettings.mailboxDetails.senderNameFor', { address: address.address })}
          placeholder={mailboxName}
          value={senderName}
          onChange={(event) => setSenderName(event.target.value)}
        />
        <span className="flex items-center gap-1">
          {changed ? <Button type="submit" variant="outline" size="sm" disabled={update.isPending}>{t('mail.webSettings.common.save')}</Button> : null}
          {address.kind === 'alias' ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label={t('mail.webSettings.mailboxDetails.removeAddressAria', { address: address.address })}
              disabled={removing}
              onClick={onRemove}
            >
              {t('mail.webSettings.common.remove')}
            </Button>
          ) : null}
        </span>
      </form>
    </li>
  )
}

/** **Add alias**: the address and, if it should differ from the mailbox's, its sender name. */
function AliasDialog({ mailbox, domains, onClose }: { mailbox: MailMailbox; domains: MailDomain[]; onClose: () => void }) {
  const { t } = useTranslation()
  const ids = useId()
  const addAlias = useAddMailboxAlias()
  const [localPart, setLocalPart] = useState('')
  const [domainId, setDomainId] = useState(domains[0]?.id ?? '')
  const [senderName, setSenderName] = useState('')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!localPart || !domainId) return
    addAlias.mutate(
      { mailboxId: mailbox.id, local_part: localPart, domain_id: domainId, sender_name: senderName.trim() || null },
      { onSuccess: () => { toast(t('mail.webSettings.mailboxDetails.aliasAdded')); onClose() } },
    )
  }

  return (
    <Modal title={t('mail.webSettings.mailboxDetails.addAliasTitle', { name: mailbox.name })} onClose={onClose} className="sm:max-w-lg" dismissible={!addAlias.isPending}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={`${ids}-local`}>{t('mail.webSettings.mailboxDetails.address')} <InfoTip text={t('mail.webSettings.mailboxDetails.addressCatchAll', { localPart: localPart || t('mail.webSettings.mailboxForm.namePlaceholder') })} /></FieldLabel>
          <AddressFields id={`${ids}-local`} localPart={localPart} domainId={domainId} domains={domains} onLocalPart={setLocalPart} onDomain={setDomainId} />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${ids}-sender`}>{t('mail.webSettings.mailboxDetails.senderName')} <InfoTip text={t('mail.webSettings.mailboxDetails.aliasSenderNameTip')} /></FieldLabel>
          <Input id={`${ids}-sender`} maxLength={80} placeholder={mailbox.name} value={senderName} onChange={(event) => setSenderName(event.target.value)} />
        </Field>
        {addAlias.isError ? <p role="alert" className="text-sm text-destructive">{mailProblem(addAlias.error, t('mail.webSettings.mailboxDetails.addAliasError'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('mail.webSettings.common.cancel')}</DialogClose>
          <Button type="submit" disabled={!localPart || !domainId || addAlias.isPending}>{addAlias.isPending ? t('mail.webSettings.common.adding') : t('mail.webSettings.mailboxDetails.addAlias')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}
