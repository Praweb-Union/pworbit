import { useId, useState } from 'react'
import { toast } from 'sonner'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { PasswordInput } from '@/components/ui/password-input'
import { LoadingText } from '@/components/ui/spinner'
import { useInstanceSettings, useRemoveKlipy, useSaveKlipy } from '@/features/admin/api'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { useTranslation } from '@/lib/i18n'

const KLIPY_PARTNER_URL = 'https://partner.klipy.com'

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** The instance's chat: the KLIPY key that lets members send GIFs and stickers. */
export function AdminChatPage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.chat.title')}><p><LoadingText>{t('admin.web.chat.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.chat.title')}><p role="alert">{t('admin.web.chat.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.chat.retry')}</Button></p></SettingsCard>
  return <KlipyCard keySet={settings.data.klipy.key_set} locked={settings.data.environment.klipy} />
}

/** `locked`: `ORBIT_KLIPY_API_KEY` sets the key, so it cannot be saved or removed here. */
function KlipyCard({ keySet, locked }: { keySet: boolean; locked: boolean }) {
  const { t } = useTranslation()
  const save = useSaveKlipy()
  const remove = useRemoveKlipy()
  const [apiKey, setApiKey] = useState('')
  const id = useId()
  // one write at a time: a late answer would put stale settings in the cache
  const busy = save.isPending || remove.isPending

  async function removeKey() {
    const confirmed = await confirmAction({
      title: t('admin.web.chat.removeConfirmTitle'),
      description: t('admin.web.chat.removeConfirmDescription'),
      confirmLabel: t('admin.web.chat.removeConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    remove.mutate(undefined, {
      onSuccess: () => toast(t('admin.web.chat.removed')),
      onError: (error) => toast.error(problemText(error, t('admin.web.chat.removeError'))),
    })
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(
          { api_key: apiKey.trim() },
          {
            onSuccess: () => {
              setApiKey('')
              toast(t('admin.web.chat.saved'))
            },
            onError: (error) => toast.error(problemText(error, t('admin.web.chat.saveError'))),
          },
        )
      }}
    >
      <SettingsCard
        title={t('admin.web.chat.title')}
        description={t('admin.web.chat.description')}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-key`}>
            {t('admin.web.chat.apiKeyLabel')} <InfoTip text={t('admin.web.chat.apiKeyTip')} />
          </FieldLabel>
          <PasswordInput
            id={`${id}-key`}
            autoComplete="new-password"
            spellCheck={false}
            required
            maxLength={200}
            placeholder={keySet ? t('admin.web.chat.keyPlaceholder') : ''}
            disabled={locked}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </Field>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          {locked ? (
            <SetByEnvironment variable="ORBIT_KLIPY_API_KEY" className="mr-auto" />
          ) : (
            <p className="mr-auto text-xs text-muted-foreground">
              {keySet ? t('admin.web.chat.keySet') : t('admin.web.chat.keyUnset')}{' '}
              <a href={KLIPY_PARTNER_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
                {t('admin.web.chat.getKey')}
              </a>
            </p>
          )}
          {keySet && !locked ? (
            <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void removeKey()}>
              {t('admin.web.chat.remove')}
            </Button>
          ) : null}
          <Button type="submit" disabled={locked || busy || apiKey.trim() === ''}>
            {save.isPending ? t('admin.web.chat.saving') : t('admin.web.chat.saveKey')}
          </Button>
        </div>
      </SettingsCard>
    </form>
  )
}
