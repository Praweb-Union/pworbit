import { useState } from 'react'
import { toast } from 'sonner'
import type { EnvironmentView, LimitsView } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { InfoTip } from '@/components/common/InfoTip'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useInstanceSettings, useSaveLimits } from '@/features/admin/api'
import { SendPoliciesCard, TierDefaultsCard } from '@/features/admin/components/MailSendingAdmin'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { useMailEnabled } from '@/features/mail/enabled'
import { FieldGrid } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** Limits → Workspaces: what one account and one workspace may use. */
export function AdminLimitsPage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.limits.title')}><p><LoadingText>{t('admin.web.limits.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.limits.title')}><p role="alert">{t('admin.web.limits.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.limits.retry')}</Button></p></SettingsCard>
  // Remount on save so the forms show what the server stored.
  const key = JSON.stringify(settings.data.limits)
  return (
    <>
      <LimitsCard key={key} limits={settings.data.limits} />
      <ImageFetchesCard key={`images-${key}`} limits={settings.data.limits} environment={settings.data.environment} />
    </>
  )
}

/** Limits → Email: the send limits of the tiers and of each workspace. */
export function AdminEmailLimitsPage() {
  const { t } = useTranslation()
  if (!useMailEnabled()) return <SettingsCard title={t('admin.web.limits.emailTitle')}><p className="m-0 text-sm text-muted-foreground">{t('admin.web.limits.mailOff')}</p></SettingsCard>
  return (
    <>
      <TierDefaultsCard />
      <SendPoliciesCard />
    </>
  )
}

const BYTES_PER_GB = 1_000_000_000

/** A whole number above 0, or `null` (unlimited) for an empty field or 0. `undefined` when it is not a number. */
function parseLimit(value: string, scale = 1): number | null | undefined {
  if (!value.trim()) return null
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) return undefined
  return number === 0 ? null : Math.round(number * scale)
}

const CHAT_CHARS_MIN = 100
const CHAT_CHARS_MAX = 40_000

/** A whole number of characters in the allowed range; `undefined` otherwise. Chat messages always have a limit. */
function parseChatLimit(value: string): number | undefined {
  const number = Number(value)
  return Number.isInteger(number) && number >= CHAT_CHARS_MIN && number <= CHAT_CHARS_MAX ? number : undefined
}

function LimitsCard({ limits }: { limits: LimitsView }) {
  const { t } = useTranslation()
  const save = useSaveLimits()
  const [workspaces, setWorkspaces] = useState(limits.max_owned_workspaces ? String(limits.max_owned_workspaces) : '')
  const [storage, setStorage] = useState(limits.workspace_storage_quota_bytes ? String(limits.workspace_storage_quota_bytes / BYTES_PER_GB) : '')
  const [chatChars, setChatChars] = useState(String(limits.chat_message_max_chars))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const maxOwnedWorkspaces = parseLimit(workspaces)
    const storageQuota = parseLimit(storage, BYTES_PER_GB)
    if (maxOwnedWorkspaces === undefined || storageQuota === undefined) {
      toast.error(t('admin.web.limits.numberError'))
      return
    }
    const chatMessageMaxChars = parseChatLimit(chatChars)
    if (chatMessageMaxChars === undefined) {
      toast.error(t('admin.web.limits.chatLengthError', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX }))
      return
    }
    save.mutate({ max_owned_workspaces: maxOwnedWorkspaces, workspace_storage_quota_bytes: storageQuota, chat_message_max_chars: chatMessageMaxChars }, {
      onSuccess: () => toast(t('admin.web.limits.saved')),
      onError: (error) => toast.error(problemText(error, t('admin.web.limits.saveError'))),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard title={t('admin.web.limits.title')} description={t('admin.web.limits.description')}>
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="limit-workspaces">{t('admin.web.limits.workspacesLabel')} <InfoTip text={t('admin.web.limits.workspacesTip')} /></FieldLabel>
            <Input id="limit-workspaces" type="number" min={0} step={1} placeholder={t('admin.web.limits.noLimitPlaceholder')} value={workspaces} onChange={(event) => setWorkspaces(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="limit-storage">{t('admin.web.limits.storageLabel')} <InfoTip text={t('admin.web.limits.storageTip')} /></FieldLabel>
            <Input id="limit-storage" type="number" min={0} step="any" placeholder={t('admin.web.limits.noLimitPlaceholder')} value={storage} onChange={(event) => setStorage(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="limit-chat-chars">{t('admin.web.limits.chatCharsLabel')} <InfoTip text={t('admin.web.limits.chatCharsTip', { min: CHAT_CHARS_MIN, max: CHAT_CHARS_MAX })} /></FieldLabel>
            <Input id="limit-chat-chars" type="number" required min={CHAT_CHARS_MIN} max={CHAT_CHARS_MAX} step={1} value={chatChars} onChange={(event) => setChatChars(event.target.value)} />
          </Field>
        </FieldGrid>
        <div className="mt-4 flex justify-end">
          <Button type="submit" disabled={save.isPending}>{save.isPending ? t('admin.web.limits.saving') : t('admin.web.limits.saveLimits')}</Button>
        </div>
      </SettingsCard>
    </form>
  )
}

/** Outside images that one server loads at once through Orbit (mail, messages, pages, link cards). */
function ImageFetchesCard({ limits, environment }: { limits: LimitsView; environment: EnvironmentView }) {
  const { t } = useTranslation()
  const save = useSaveLimits()
  const [fetches, setFetches] = useState(String(limits.image_proxy_fetches))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const value = Number(fetches)
    if (!Number.isInteger(value) || value < 1 || value > 256) {
      toast.error(t('admin.web.limits.fetchesError'))
      return
    }
    // The other limits go along unchanged: a save sets all of them.
    save.mutate({ max_owned_workspaces: limits.max_owned_workspaces, workspace_storage_quota_bytes: limits.workspace_storage_quota_bytes, image_proxy_fetches: value }, {
      onSuccess: () => toast(t('admin.web.limits.imageSaved')),
      onError: (error) => toast.error(problemText(error, t('admin.web.limits.imageSaveError'))),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard title={t('admin.web.limits.imagesTitle')} description={t('admin.web.limits.imagesDescription')}>
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="limit-image-fetches">{t('admin.web.limits.imageFetchesLabel')} <InfoTip text={t('admin.web.limits.imageFetchesTip')} /></FieldLabel>
            <Input id="limit-image-fetches" type="number" min={1} max={256} step={1} value={fetches} disabled={environment.image_proxy_fetches || save.isPending} onChange={(event) => setFetches(event.target.value)} />
            {environment.image_proxy_fetches ? <SetByEnvironment variable="ORBIT_IMAGE_PROXY_FETCHES" /> : null}
          </Field>
        </FieldGrid>
        {environment.image_proxy_fetches ? null : (
          <div className="mt-4 flex justify-end">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? t('admin.web.limits.saving') : t('admin.web.limits.saveImageLimit')}</Button>
          </div>
        )}
      </SettingsCard>
    </form>
  )
}
