/** The cards of the web's `MyMailPage.tsx` (Settings → Mail → Mail preferences): signatures, undo send, snippets and the vacation reply. */
import { useRef, useState } from 'react'
import { View } from 'react-native'

import { htmlToText } from '../../../data/mail-compose'
import type { MailFromAddress } from '../../../data/mail-api'
import type { MailSnippet } from '../../../data/mail-sending-api'
import { mailProblem, UNDO_SECONDS } from '../../../data/mail-settings'
import { SWIPE_ACTIONS, type SwipeSettings } from '../../../data/mail-swipe'
import { useFromAddresses, useMailMe } from '../../../hooks/mail'
import { setMailSwipes, useMailSwipes } from '../../../hooks/mail-swipe'
import { useMailSettingsMe, useSaveMailSettings, useSaveSignature, useSignatures, useSnippets, useSnippetWrites } from '../../../hooks/mail-sending'
import { useTranslation } from '../../../i18n'
import { Button, EmptyState, Input, Text } from '../../../ui'
import { ConfirmDialog, type ConfirmRequest, Dialog } from '../Dialog'
import { Note, OptionText, Select, SettingsCard, SettingsRow } from '../Shell'
import { swipeLabel } from './mailI18n'
import { MailBodyField, VacationForm } from './VacationForm'

export function SignaturesCard() {
  const { t } = useTranslation()
  const addresses = useFromAddresses()
  const list = addresses.data ?? []
  const signatures = useSignatures(list.map((address) => address.address_id))
  const [editing, setEditing] = useState<{ address: MailFromAddress; saved: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const savedFor = (address: MailFromAddress) => signatures.data?.find((signature) => signature.address_id === address.address_id)?.body_html ?? ''
  return (
    <>
      <SettingsCard title={t('mail.mobileSettings.signatures.title')} description={t('mail.mobileSettings.signatures.description')} flush>
        {addresses.isPending || (list.length > 0 && signatures.isPending) ? (
          <SettingsRow first>
            <Note loading>{t('mail.mobileSettings.signatures.loading')}</Note>
          </SettingsRow>
        ) : null}
        {addresses.isError || signatures.isError ? (
          <SettingsRow first>
            <Note error>{mailProblem(addresses.error ?? signatures.error, t('mail.mobileSettings.signatures.loadFailed'))}</Note>
          </SettingsRow>
        ) : null}
        {addresses.isSuccess && list.length === 0 ? (
          <SettingsRow first>
            <Note>{t('mail.mobileSettings.signatures.noAddress')}</Note>
          </SettingsRow>
        ) : null}
        {signatures.data
          ? list.map((address, index) => {
              const saved = savedFor(address)
              return (
                <SettingsRow key={address.address_id} first={index === 0}>
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text numberOfLines={1} className="font-noto-medium text-[13px] text-foreground">
                      {address.display_name} <Text className="font-mono text-[12px] text-muted-foreground">&lt;{address.address}&gt;</Text>
                    </Text>
                    <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                      {htmlToText(saved) || t('mail.mobileSettings.signatures.none')}
                    </Text>
                  </View>
                  <Button
                    label={saved.trim() ? t('mail.mobileSettings.common.change') : t('mail.mobileSettings.signatures.set')}
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      setNotice(null)
                      setEditing({ address, saved })
                    }}
                  />
                </SettingsRow>
              )
            })
          : null}
        {notice ? (
          <SettingsRow>
            <Note>{notice}</Note>
          </SettingsRow>
        ) : null}
      </SettingsCard>
      {editing ? (
        <SignatureDialog
          address={editing.address}
          saved={editing.saved}
          onClose={(saved) => {
            setEditing(null)
            if (saved !== undefined) setNotice(saved ? t('mail.mobileSettings.signatures.saved') : t('mail.mobileSettings.signatures.removed'))
          }}
        />
      ) : null}
    </>
  )
}

/** `onClose` gets whether a signature was saved (`false` when it was removed), or `undefined` on cancel. */
function SignatureDialog({ address, saved, onClose }: { address: MailFromAddress; saved: string; onClose: (saved?: boolean) => void }) {
  const { t } = useTranslation()
  const save = useSaveSignature()
  const html = useRef(saved)

  function submit() {
    if (save.isPending) return
    save.mutate({ addressId: address.address_id, bodyHtml: html.current }, { onSuccess: () => onClose(html.current.trim() !== '') })
  }

  return (
    <Dialog
      visible
      title={t('mail.mobileSettings.signatures.forAddress', { address: address.address })}
      onClose={() => (save.isPending ? undefined : onClose())}
      footer={
        <>
          <Button label={t('mail.mobileSettings.common.cancel')} variant="outline" disabled={save.isPending} onPress={() => onClose()} />
          <Button label={save.isPending ? t('mail.mobileSettings.common.saving') : t('mail.mobileSettings.common.save')} disabled={save.isPending} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <MailBodyField
          accessibilityLabel={t('mail.mobileSettings.signatures.forAddress', { address: address.address })}
          placeholder={t('mail.mobileSettings.signatures.placeholder')}
          initialHtml={saved}
          onChange={(next) => {
            html.current = next
          }}
        />
        {save.error ? <Note error>{mailProblem(save.error, t('mail.mobileSettings.signatures.saveFailed'))}</Note> : null}
      </View>
    </Dialog>
  )
}

export function UndoSendCard() {
  const { t } = useTranslation()
  const undoOptions = UNDO_SECONDS.map((seconds) => ({ value: String(seconds), label: seconds === 0 ? t('mail.mobileSettings.common.off') : t('mail.mobileSettings.undo.seconds', { count: seconds }) }))
  const settings = useMailSettingsMe()
  const save = useSaveMailSettings()
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null)
  return (
    <SettingsCard title={t('mail.mobileSettings.undo.title')} flush>
      <SettingsRow first>
        <OptionText title={t('mail.mobileSettings.undo.timeTitle')} help={t('mail.mobileSettings.undo.timeHelp')}>
          {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
          {settings.isError ? <Note error>{mailProblem(settings.error, t('mail.mobileSettings.undo.loadFailed'))}</Note> : null}
        </OptionText>
        <View className="w-36">
          <Select
            label={t('mail.mobileSettings.undo.timeTitle')}
            value={settings.data ? String(settings.data.undo_send_seconds) : ''}
            options={undoOptions}
            disabled={!settings.data || save.isPending}
            onChange={(value) => {
              setNotice(null)
              save.mutate(Number(value), {
                onSuccess: () => setNotice({ text: t('mail.mobileSettings.undo.saved'), error: false }),
                onError: (error) => setNotice({ text: mailProblem(error, t('mail.mobileSettings.undo.saveFailed')), error: true }),
              })
            }}
          />
        </View>
      </SettingsRow>
    </SettingsCard>
  )
}

/** The mail list's swipe actions: kept on this device, as only a touch screen swipes. */
export function SwipeActionsCard() {
  const { t } = useTranslation()
  const swipes = useMailSwipes()
  const options = SWIPE_ACTIONS.map((value) => ({ value, label: swipeLabel(t, value) }))
  const sides: readonly { side: keyof SwipeSettings; title: string }[] = [
    { side: 'left', title: t('mail.mobileSettings.swipe.left') },
    { side: 'right', title: t('mail.mobileSettings.swipe.right') },
  ]
  return (
    <SettingsCard title={t('mail.mobileSettings.swipe.title')} description={t('mail.mobileSettings.swipe.description')} flush>
      {sides.map(({ side, title }, index) => (
        <SettingsRow key={side} first={index === 0}>
          <OptionText title={title} />
          <View className="w-44">
            <Select label={title} value={swipes[side]} options={options} onChange={(value) => setMailSwipes({ ...swipes, [side]: value })} />
          </View>
        </SettingsRow>
      ))}
    </SettingsCard>
  )
}

export function SnippetsCard() {
  const { t } = useTranslation()
  const snippets = useSnippets()
  const { remove } = useSnippetWrites()
  const [editing, setEditing] = useState<MailSnippet | 'new' | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const removeSnippet = (snippet: MailSnippet) =>
    setConfirm({
      title: t('mail.mobileSettings.snippets.deleteTitle', { name: snippet.name }),
      description: t('mail.mobileSettings.snippets.deleteDescription'),
      confirmLabel: t('mail.mobileSettings.common.delete'),
      danger: true,
      onConfirm: () => {
        setProblem(null)
        remove.mutate(snippet.id, { onError: (error) => setProblem(mailProblem(error, t('mail.mobileSettings.snippets.deleteFailed'))) })
      },
    })

  return (
    <>
      <SettingsCard title={t('mail.mobileSettings.snippets.title')} description={t('mail.mobileSettings.snippets.description')} actions={<Button label={t('mail.mobileSettings.snippets.add')} icon="plus" onPress={() => setEditing('new')} />} flush>
        {snippets.isPending ? (
          <SettingsRow first>
            <Note loading>{t('mail.mobileSettings.snippets.loading')}</Note>
          </SettingsRow>
        ) : null}
        {snippets.isError ? (
          <SettingsRow first>
            <Note error>{mailProblem(snippets.error, t('mail.mobileSettings.snippets.loadFailed'))}</Note>
          </SettingsRow>
        ) : null}
        {snippets.data?.length === 0 ? <EmptyState icon="noteText" title={t('mail.mobileSettings.snippets.empty')} /> : null}
        {snippets.data?.map((snippet, index) => (
          <SettingsRow key={snippet.id} first={index === 0}>
            <View className="min-w-0 flex-1 gap-0.5">
              <Text className="font-noto-medium text-[13px] text-foreground">{snippet.name}</Text>
              <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
                {htmlToText(snippet.body_html) || t('mail.mobileSettings.snippets.emptyBody')}
              </Text>
            </View>
            <Button label={t('mail.mobileSettings.common.change')} size="sm" variant="ghost" onPress={() => setEditing(snippet)} />
            <Button label={t('mail.mobileSettings.common.delete')} size="sm" variant="destructive" disabled={remove.isPending} onPress={() => removeSnippet(snippet)} />
          </SettingsRow>
        ))}
        {problem ? (
          <SettingsRow>
            <Note error>{problem}</Note>
          </SettingsRow>
        ) : null}
      </SettingsCard>
      {editing ? <SnippetDialog snippet={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

function SnippetDialog({ snippet, onClose }: { snippet?: MailSnippet; onClose: () => void }) {
  const { t } = useTranslation()
  const { create, update } = useSnippetWrites()
  const [name, setName] = useState(snippet?.name ?? '')
  const body = useRef(snippet?.body_html ?? '')
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error

  function submit() {
    const trimmed = name.trim()
    if (!trimmed || saving) return
    const payload = { name: trimmed, body_html: body.current }
    if (snippet) update.mutate({ snippetId: snippet.id, body: payload }, { onSuccess: onClose })
    else create.mutate(payload, { onSuccess: onClose })
  }

  return (
    <Dialog
      visible
      title={snippet ? t('mail.mobileSettings.snippets.changeTitle', { name: snippet.name }) : t('mail.mobileSettings.snippets.addTitle')}
      onClose={() => (saving ? undefined : onClose())}
      footer={
        <>
          <Button label={t('mail.mobileSettings.common.cancel')} variant="outline" disabled={saving} onPress={onClose} />
          <Button label={saving ? t('mail.mobileSettings.common.saving') : snippet ? t('mail.mobileSettings.common.save') : t('mail.mobileSettings.snippets.add')} disabled={!name.trim() || saving} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <Input label={t('mail.mobileSettings.snippets.name')} maxLength={80} autoComplete="off" value={name} onChangeText={setName} />
        <MailBodyField
          label={t('mail.mobileSettings.snippets.text')}
          accessibilityLabel={t('mail.mobileSettings.snippets.textLabel')}
          placeholder={t('mail.mobileSettings.snippets.placeholder')}
          initialHtml={snippet?.body_html ?? ''}
          onChange={(html) => {
            body.current = html
          }}
        />
        {error ? <Note error>{mailProblem(error, t('mail.mobileSettings.snippets.saveFailed'))}</Note> : null}
      </View>
    </Dialog>
  )
}

export function VacationCard() {
  const { t } = useTranslation()
  const me = useMailMe()
  const personal = me.data?.mailboxes.find((mailbox) => mailbox.kind === 'personal')
  return (
    <SettingsCard title={t('mail.mobileSettings.vacation.title')} description={t('mail.mobileSettings.vacation.cardDescription')}>
      {me.isPending ? <Note loading>{t('mail.mobileSettings.common.loading')}</Note> : null}
      {me.isError ? <Note error>{mailProblem(me.error, t('mail.mobileSettings.vacation.mailboxesLoadFailed'))}</Note> : null}
      {me.isSuccess && !personal ? <Note>{t('mail.mobileSettings.vacation.noPersonalMailbox')}</Note> : null}
      {personal ? <VacationForm mailboxId={personal.id} mailboxName={personal.primary_address ?? personal.name} /> : null}
    </SettingsCard>
  )
}
