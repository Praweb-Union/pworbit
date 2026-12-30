import { useRef, useState, type FormEvent } from 'react'
import { SmileCircle } from 'reicon-react'
import type { CustomEmojiRecord } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { emojiNamed, loadEmojiIndex } from '@/features/chat/lib/emojiSearch'
import { FieldGrid, RequiredMark, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useMembers } from '@/features/workspaces/api'
import { useCreateCustomEmoji, useCustomEmoji, useDeleteCustomEmoji } from '@/features/workspaces/customEmoji'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { EMOJI_IMAGE_TYPES, emojiNameFromFile, emojiProblem } from '@/lib/customEmoji'
import { shortDate } from '@/lib/format'
import { EMOJI_SHORTCODES } from '@/lib/markdown'
import { LoadingText } from '@/components/ui/spinner'
import { i18n, useTranslation } from '@/lib/i18n'

/** What the server can answer to a new emoji or a delete, in words for the page. */
const SERVER_PROBLEM_KEYS: Record<string, string> = {
  chat_forbidden: 'settings.webWorkspace.emoji.problems.chatForbidden',
  emoji_too_large: 'settings.webWorkspace.emoji.problems.tooLarge',
  invalid_emoji: 'settings.webWorkspace.emoji.problems.invalid',
  validation_failed: 'settings.webWorkspace.emoji.problems.validation',
  emoji_name_taken: 'settings.webWorkspace.emoji.problems.taken',
  emoji_limit_reached: 'settings.webWorkspace.emoji.problems.limit',
  storage_quota_exceeded: 'settings.webWorkspace.emoji.problems.storageQuota',
}

/** The reason in words: ours for a known code, else what the server said (with the status), else that it did not answer. */
function serverProblem(error: unknown, fallback: string): string {
  if (!(error instanceof ApiProblem)) return i18n.t('settings.webWorkspace.emoji.serverOffline', { fallback })
  const key = SERVER_PROBLEM_KEYS[error.code]
  return key ? i18n.t(key) : i18n.t('settings.webWorkspace.emoji.serverDetail', { fallback, detail: error.detail, status: error.status, code: error.code })
}

/** The custom emoji of the workspace: add one from an image, delete one. Owners and administrators only (`chat.manage`). */
export function EmojiPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const canManage = useCan('chat.manage')
  const emoji = useCustomEmoji(workspace.id, canManage)
  const members = useMembers(canManage ? workspace.id : null)
  const createEmoji = useCreateCustomEmoji(workspace.id)
  const deleteEmoji = useDeleteCustomEmoji(workspace.id)
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  /** From the click to the answer: the emoji data loads before the request, and a second click must not send a second one. */
  const [submitting, setSubmitting] = useState(false)

  if (!canManage) return <SettingsCard title={t('settings.webWorkspace.emoji.title')}><p className="m-0 text-muted-foreground">{t('settings.webWorkspace.emoji.noAccess')}</p></SettingsCard>

  const memberNames = new Map<string, string>(members.data?.map((member) => [member.id, member.name]))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!file || submitting) return
    setSubmitting(true)
    // A standard emoji keeps its name (`:joy:` becomes the character as it is typed); without the data only the server's rules apply.
    const standard = await loadEmojiIndex().catch(() => [])
    const taken = (candidate: string) =>
      Boolean(emoji.data?.some((entry) => entry.name === candidate)) || Object.hasOwn(EMOJI_SHORTCODES, candidate) || emojiNamed(standard, candidate) !== null
    const refused = emojiProblem(file, name, taken)
    setProblem(refused)
    try {
      if (refused) return
      await createEmoji.mutateAsync({ name, file })
      setFile(null)
      setName('')
      if (fileInput.current) fileInput.current.value = ''
    } catch (error) {
      setProblem(serverProblem(error, t('settings.webWorkspace.emoji.addFailed')))
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(entry: CustomEmojiRecord) {
    if (!await confirmAction({ title: t('settings.webWorkspace.emoji.deleteTitle', { name: entry.name }), description: t('settings.webWorkspace.emoji.deleteDescription'), confirmLabel: t('settings.webWorkspace.emoji.delete'), danger: true })) return
    deleteEmoji.mutate(entry)
  }

  return <>
    <SettingsCard title={t('settings.webWorkspace.emoji.addTitle')} description={t('settings.webWorkspace.emoji.addDescription')}>
      <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <FieldGrid>
          <Field>
            <div className="flex items-center gap-1.5"><FieldLabel htmlFor="emoji-file">{t('settings.webWorkspace.emoji.image')} <RequiredMark /></FieldLabel><InfoTip text={t('settings.webWorkspace.emoji.imageTip')} /></div>
            <Input
              ref={fileInput}
              id="emoji-file"
              type="file"
              accept={EMOJI_IMAGE_TYPES.join(',')}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null
                setFile(chosen)
                setProblem(null)
                if (chosen) setName(emojiNameFromFile(chosen.name))
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="emoji-name" className="items-center gap-1.5">{t('settings.webWorkspace.emoji.nameLabel')} <RequiredMark /> <InfoTip text={t('settings.webWorkspace.emoji.nameTip', { name: name || t('settings.webWorkspace.emoji.nameFallback') })} /></FieldLabel>
            <Input id="emoji-name" value={name} maxLength={32} placeholder={t('settings.webWorkspace.emoji.namePlaceholder')} onChange={(event) => { setName(event.target.value.toLowerCase()); setProblem(null) }} />
          </Field>
        </FieldGrid>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!file || !name || submitting}>{t('settings.webWorkspace.emoji.addButton')}</Button>
          {problem ? <p className="text-xs text-destructive" role="alert">{problem}</p> : null}
        </div>
      </form>
    </SettingsCard>
    {emoji.data?.length === 0 ? (
      <EmptyState icon={SmileCircle} title={t('settings.webWorkspace.emoji.emptyTitle')} description={t('settings.webWorkspace.emoji.emptyDescription')} />
    ) : (
      <SettingsCard title={t('settings.webWorkspace.emoji.title')} description={emoji.data ? t('settings.webWorkspace.emoji.usage', { count: emoji.data.length }) : undefined} flush>
        <div className="flex flex-col divide-y">
          {emoji.isPending ? <SettingsRow><LoadingText>{t('settings.webWorkspace.emoji.loading')}</LoadingText></SettingsRow> : null}
          {emoji.isError ? <SettingsRow role="alert">{t('settings.webWorkspace.emoji.loadFailed')}</SettingsRow> : null}
          {emoji.data?.map((entry) => (
            <SettingsRow className="flex-nowrap" key={entry.id}>
              <RowIcon><img src={entry.url} alt="" draggable={false} className="size-6 object-contain" /></RowIcon>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[0.8125rem] font-medium text-foreground">:{entry.name}:</span>
                <span className="truncate text-xs text-muted-foreground/70">{t('settings.webWorkspace.emoji.addedBy', { name: memberNames.get(entry.created_by) ?? t('settings.webWorkspace.emoji.formerMember'), date: shortDate(entry.created_at) })}</span>
              </div>
              <Button variant="ghost" type="button" aria-label={t('settings.webWorkspace.emoji.deleteAria', { name: entry.name })} disabled={deleteEmoji.isPending} onClick={() => void remove(entry)}>{t('settings.webWorkspace.emoji.delete')}</Button>
            </SettingsRow>
          ))}
          {deleteEmoji.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{serverProblem(deleteEmoji.error, t('settings.webWorkspace.emoji.deleteFailed'))}</SettingsRow> : null}
        </div>
      </SettingsCard>
    )}
  </>
}
