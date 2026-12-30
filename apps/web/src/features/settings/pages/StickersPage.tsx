import { useRef, useState, type FormEvent } from 'react'
import { Sticker } from 'reicon-react'
import type { CustomStickerRecord } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { EmptyState } from '@/components/common/EmptyState'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FieldGrid, RequiredMark, SettingsRow } from '@/features/settings/components/SettingsParts'
import { useMembers } from '@/features/workspaces/api'
import { useCreateCustomSticker, useCustomStickers, useDeleteCustomSticker } from '@/features/workspaces/customStickers'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { STICKER_IMAGE_TYPES, STICKER_NAME_MAX, stickerNameFromFile, stickerProblem } from '@/lib/customSticker'
import { shortDate } from '@/lib/format'
import { LoadingText } from '@/components/ui/spinner'
import { i18n, useTranslation } from '@/lib/i18n'

/** What the server can answer to a new sticker or a delete, in words for the page. */
const SERVER_PROBLEM_KEYS: Record<string, string> = {
  chat_forbidden: 'settings.webWorkspace.stickers.problems.chatForbidden',
  sticker_too_large: 'settings.webWorkspace.stickers.problems.tooLarge',
  storage_quota_exceeded: 'settings.webWorkspace.stickers.problems.storageQuota',
  invalid_sticker: 'settings.webWorkspace.stickers.problems.invalid',
  validation_failed: 'settings.webWorkspace.stickers.problems.validation',
  sticker_name_taken: 'settings.webWorkspace.stickers.problems.taken',
  sticker_limit_reached: 'settings.webWorkspace.stickers.problems.limit',
}

/** The reason in words: ours for a known code, else what the server said (with the status), else that it did not answer. */
function serverProblem(error: unknown, fallback: string): string {
  if (!(error instanceof ApiProblem)) return i18n.t('settings.webWorkspace.stickers.serverOffline', { fallback })
  const key = SERVER_PROBLEM_KEYS[error.code]
  return key ? i18n.t(key) : i18n.t('settings.webWorkspace.stickers.serverDetail', { fallback, detail: error.detail, status: error.status, code: error.code })
}

/** The stickers of the workspace: add one from an image, delete one. Owners and administrators only (`chat.manage`). */
export function StickersPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const canManage = useCan('chat.manage')
  const stickers = useCustomStickers(workspace.id, canManage)
  const members = useMembers(canManage ? workspace.id : null)
  const createSticker = useCreateCustomSticker(workspace.id)
  const deleteSticker = useDeleteCustomSticker(workspace.id)
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  /** From the click to the answer: a second click must not send a second sticker. */
  const [submitting, setSubmitting] = useState(false)

  if (!canManage) return <SettingsCard title={t('settings.webWorkspace.stickers.title')}><p className="m-0 text-muted-foreground">{t('settings.webWorkspace.stickers.noAccess')}</p></SettingsCard>

  const memberNames = new Map<string, string>(members.data?.map((member) => [member.id, member.name]))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!file || submitting) return
    const refused = stickerProblem(file, name, stickers.data?.map((entry) => entry.name) ?? [])
    setProblem(refused)
    if (refused) return
    setSubmitting(true)
    try {
      await createSticker.mutateAsync({ name: name.trim(), file })
      setFile(null)
      setName('')
      if (fileInput.current) fileInput.current.value = ''
    } catch (error) {
      setProblem(serverProblem(error, t('settings.webWorkspace.stickers.addFailed')))
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(entry: CustomStickerRecord) {
    if (!await confirmAction({ title: t('settings.webWorkspace.stickers.deleteTitle', { name: entry.name }), description: t('settings.webWorkspace.stickers.deleteDescription'), confirmLabel: t('settings.webWorkspace.stickers.delete'), danger: true })) return
    deleteSticker.mutate(entry)
  }

  return <>
    <SettingsCard title={t('settings.webWorkspace.stickers.addTitle')} description={t('settings.webWorkspace.stickers.addDescription')}>
      <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <FieldGrid>
          <Field>
            <div className="flex items-center gap-1.5"><FieldLabel htmlFor="sticker-file">{t('settings.webWorkspace.stickers.image')} <RequiredMark /></FieldLabel><InfoTip text={t('settings.webWorkspace.stickers.imageTip')} /></div>
            <Input
              ref={fileInput}
              id="sticker-file"
              type="file"
              accept={STICKER_IMAGE_TYPES.join(',')}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null
                setFile(chosen)
                setProblem(null)
                if (chosen) setName(stickerNameFromFile(chosen.name))
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="sticker-name" className="items-center gap-1.5">{t('settings.webWorkspace.stickers.nameLabel')} <RequiredMark /> <InfoTip text={t('settings.webWorkspace.stickers.nameTip')} /></FieldLabel>
            <Input id="sticker-name" value={name} maxLength={STICKER_NAME_MAX} placeholder={t('settings.webWorkspace.stickers.namePlaceholder')} onChange={(event) => { setName(event.target.value); setProblem(null) }} />
          </Field>
        </FieldGrid>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={!file || !name.trim() || submitting}>{t('settings.webWorkspace.stickers.addButton')}</Button>
          {problem ? <p className="text-xs text-destructive" role="alert">{problem}</p> : null}
        </div>
      </form>
    </SettingsCard>
    {stickers.data?.length === 0 ? (
      <EmptyState icon={Sticker} title={t('settings.webWorkspace.stickers.emptyTitle')} description={t('settings.webWorkspace.stickers.emptyDescription')} />
    ) : (
      <SettingsCard title={t('settings.webWorkspace.stickers.title')} description={stickers.data ? t('settings.webWorkspace.stickers.usage', { count: stickers.data.length }) : undefined} flush>
        <div className="flex flex-col divide-y">
          {stickers.isPending ? <SettingsRow><LoadingText>{t('settings.webWorkspace.stickers.loading')}</LoadingText></SettingsRow> : null}
          {stickers.isError ? <SettingsRow role="alert">{t('settings.webWorkspace.stickers.loadFailed')}</SettingsRow> : null}
          {stickers.data?.map((entry) => (
            <SettingsRow className="flex-nowrap" key={entry.id}>
              <img src={entry.url} alt="" draggable={false} loading="lazy" className="size-16 shrink-0 object-contain" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-[0.8125rem] font-medium text-foreground">{entry.name}</span>
                <span className="truncate text-xs text-muted-foreground/70">{t('settings.webWorkspace.stickers.addedBy', { name: memberNames.get(entry.created_by) ?? t('settings.webWorkspace.stickers.formerMember'), date: shortDate(entry.created_at) })}</span>
              </div>
              <Button variant="ghost" type="button" aria-label={t('settings.webWorkspace.stickers.deleteAria', { name: entry.name })} disabled={deleteSticker.isPending} onClick={() => void remove(entry)}>{t('settings.webWorkspace.stickers.delete')}</Button>
            </SettingsRow>
          ))}
          {deleteSticker.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{serverProblem(deleteSticker.error, t('settings.webWorkspace.stickers.deleteFailed'))}</SettingsRow> : null}
        </div>
      </SettingsCard>
    )}
  </>
}
