import type { TFunction } from 'i18next'
import { useState } from 'react'
import { View } from 'react-native'

import { NAME_PATTERNS, proposalRows, type MailDomain, type MailNamePattern } from '../../../data/mail-mailboxes-api'
import { mailProblem } from '../../../data/mail-settings'
import { useBulkPersonalPreview, useMailboxWrites } from '../../../hooks/mail-mailboxes'
import { useTranslation } from '../../../i18n'
import { Button, Input, Text } from '../../../ui'
import { Dialog } from '../Dialog'
import { domainStatusLabel } from './mailI18n'
import { Badge, FieldLabel, Note, Select } from '../Shell'

/**
 * **Create a mailbox for each member**: the admin picks a domain and a pattern, Orbit proposes an address for each
 * member without a personal mailbox and marks the conflicts, the admin edits any address, then confirms. Members whose
 * address still conflicts get no mailbox.
 */
export function BulkPersonalDialog({ domains, onClose, onCreated }: { domains: readonly MailDomain[]; onClose: () => void; onCreated: (text: string) => void }) {
  const { t } = useTranslation()
  const usable = [...domains].sort((a, b) => Number(b.status === 'verified') - Number(a.status === 'verified'))
  const [domainId, setDomainId] = useState(usable[0]?.id ?? '')
  const [pattern, setPattern] = useState<MailNamePattern>('first_dot_last')
  /** The admin's local parts, by membership; cleared when the domain or the pattern changes. */
  const [edits, setEdits] = useState<Record<string, string>>({})
  /** The local parts the server refused at the last confirm, by membership. */
  const [refused, setRefused] = useState<Record<string, string>>({})
  const [created, setCreated] = useState<string>()
  const preview = useBulkPersonalPreview(domainId, pattern)
  const { bulk } = useMailboxWrites()
  const domain = domains.find((entry) => entry.id === domainId)
  const marked = proposalRows(preview.data ?? [], edits, refused)
  const ready = marked.filter((row) => row.problem === null).length
  const conflicts = marked.length - ready

  const reset = () => {
    setEdits({})
    setRefused({})
  }

  const confirm = () => {
    if (!domainId || ready === 0 || bulk.isPending) return
    const overrides = marked.filter((row) => row.edited).map((row) => ({ membership_id: row.membership_id, local_part: row.localPart }))
    bulk.mutate(
      { domain_id: domainId, pattern, overrides },
      {
        onSuccess: (result) => {
          const text = t('mail.mobileSettings.bulk.created', { count: result.created.length })
          if (result.conflicts.length === 0) {
            onCreated(text)
            onClose()
            return
          }
          setCreated(text)
          const asked = new Map(marked.map((row) => [row.membership_id, row.localPart]))
          setRefused(Object.fromEntries(result.conflicts.map((conflict) => [conflict.membership_id, asked.get(conflict.membership_id) ?? conflict.local_part])))
        },
      },
    )
  }

  return (
    <Dialog
      visible
      title={t('mail.mobileSettings.bulk.title')}
      description={t('mail.mobileSettings.bulk.description')}
      onClose={bulk.isPending ? () => {} : onClose}
      footer={
        <>
          <Button label={t('mail.mobileSettings.common.cancel')} variant="outline" onPress={onClose} disabled={bulk.isPending} />
          <Button label={bulk.isPending ? t('mail.mobileSettings.common.creating') : t('mail.mobileSettings.bulk.createCount', { count: ready })} disabled={ready === 0 || bulk.isPending} onPress={confirm} />
        </>
      }
    >
      <View className="gap-4">
        <View className="gap-1.5">
          <FieldLabel>{t('mail.mobileSettings.bulk.domain')}</FieldLabel>
          <Select
            label={t('mail.mobileSettings.bulk.domain')}
            value={domainId}
            options={usable.map((entry) => ({ value: entry.id, label: entry.status === 'verified' ? entry.name : `${entry.name} (${domainStatusLabel(t, entry.status)})` }))}
            onChange={(value) => {
              setDomainId(value)
              reset()
            }}
          />
        </View>
        <View className="gap-1.5">
          <FieldLabel>{t('mail.mobileSettings.bulk.pattern')}</FieldLabel>
          <Select
            label={t('mail.mobileSettings.bulk.pattern')}
            value={pattern}
            options={NAME_PATTERNS}
            onChange={(value) => {
              setPattern(value)
              reset()
            }}
          />
        </View>

        <View accessibilityLabel={t('mail.mobileSettings.bulk.proposedAddresses')} className="rounded-lg border border-border">
          {preview.isPending && domainId ? (
            <View className="p-4">
              <Note loading>{t('mail.mobileSettings.bulk.makingAddresses')}</Note>
            </View>
          ) : null}
          {preview.isError ? (
            <View className="p-4">
              <Note error>{mailProblem(preview.error, t('mail.mobileSettings.bulk.addressesError'))}</Note>
            </View>
          ) : null}
          {preview.isSuccess && marked.length === 0 ? (
            <View className="p-4">
              <Note>{t('mail.mobileSettings.bulk.allHaveMailbox')}</Note>
            </View>
          ) : null}
          {marked.map((row, index) => (
            <View key={row.membership_id} className={`gap-1.5 px-3 py-2.5 ${index === 0 ? '' : 'border-t border-border'}`}>
              <View className="flex-row items-center gap-2">
                <Text numberOfLines={1} className="min-w-0 shrink font-noto-medium text-[13px]">
                  {row.name}
                </Text>
                {row.problem ? <Badge label={problemText(t, row.problem)} tone="destructive" /> : null}
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="min-w-0 flex-1">
                  <Input
                    accessibilityLabel={t('mail.mobileSettings.bulk.addressOf', { name: row.name })}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    value={row.localPart}
                    onChangeText={(value) => setEdits((current) => ({ ...current, [row.membership_id]: value.trim().toLowerCase() }))}
                  />
                </View>
                <Text numberOfLines={1} className="max-w-[50%] text-muted-foreground">
                  @{domain?.name}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {created ? <Note>{created}</Note> : null}
        {bulk.isError ? <Note error>{mailProblem(bulk.error, t('mail.mobileSettings.bulk.createError'))}</Note> : null}
        {marked.length > 0 ? (
          <Text className="text-[12px] text-muted-foreground">
            {`${t('mail.mobileSettings.bulk.toCreate', { count: ready })}${conflicts > 0 ? `, ${t('mail.mobileSettings.bulk.skipped', { count: conflicts })}` : ''}`}
          </Text>
        ) : null}
      </View>
    </Dialog>
  )
}

const PROBLEM_KEYS: Record<string, string> = {
  'Not a valid address': 'mail.mobileSettings.bulk.problemInvalid',
  'Used above': 'mail.mobileSettings.bulk.problemUsed',
  Taken: 'mail.mobileSettings.bulk.problemTaken',
}

function problemText(t: TFunction, problem: string): string {
  return PROBLEM_KEYS[problem] ? t(PROBLEM_KEYS[problem]) : problem
}
