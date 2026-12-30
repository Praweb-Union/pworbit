import { useState } from 'react'
import type { S3Body, S3View } from '@orbit/api/generated/types.gen'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Switch } from '@/components/ui/switch'
import { useTranslation } from '@/lib/i18n'
import { FieldGrid, RequiredMark } from '@/features/settings/components/SettingsParts'

/** The form of an S3-compatible bucket, for the installation (Admin → Storage) and for one workspace. */
export function S3BucketForm({ s3, title, description, endpointPlaceholder, saving, removing, disabled = false, onSave, onRemove, children }: {
  s3: S3View | null
  title: string
  description: string
  endpointPlaceholder: string
  saving: boolean
  removing: boolean
  /** Shows the saved bucket read-only: no field, switch or button can change it. */
  disabled?: boolean
  onSave: (body: S3Body) => void
  /** Absent: no Remove button. */
  onRemove?: () => void
  /** Status lines under the fields. */
  children?: React.ReactNode
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState({
    endpoint: s3?.endpoint ?? '',
    region: s3?.region ?? '',
    bucket: s3?.bucket ?? '',
    prefix: s3?.prefix ?? '',
    access_key_id: s3?.access_key_id ?? '',
    secret_access_key: '',
    path_style: s3?.path_style ?? false,
  })
  const set = (field: keyof typeof draft) => (event: React.ChangeEvent<HTMLInputElement>) => setDraft((current) => ({ ...current, [field]: event.target.value }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    onSave({
      endpoint: draft.endpoint.trim(),
      region: draft.region.trim() || null,
      bucket: draft.bucket.trim(),
      prefix: draft.prefix.trim() || null,
      access_key_id: draft.access_key_id.trim(),
      // An empty field keeps the saved secret key.
      secret_access_key: draft.secret_access_key || undefined,
      path_style: draft.path_style,
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard title={title} description={description}>
        <FieldGrid>
          <Field>
            <FieldLabel htmlFor="s3-endpoint">{t('settings.webCore.s3.endpoint')} <RequiredMark /></FieldLabel>
            <Input id="s3-endpoint" required type="url" placeholder={endpointPlaceholder} disabled={disabled} value={draft.endpoint} onChange={set('endpoint')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="s3-region">{t('settings.webCore.s3.region')}</FieldLabel>
            <Input id="s3-region" placeholder={t('settings.webCore.s3.regionPlaceholder')} disabled={disabled} value={draft.region} onChange={set('region')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="s3-bucket">{t('settings.webCore.s3.bucket')} <RequiredMark /></FieldLabel>
            <Input id="s3-bucket" required placeholder={t('settings.webCore.s3.bucketPlaceholder')} disabled={disabled} value={draft.bucket} onChange={set('bucket')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="s3-prefix">{t('settings.webCore.s3.prefix')}</FieldLabel>
            <Input id="s3-prefix" placeholder={t('settings.webCore.s3.prefixPlaceholder')} disabled={disabled} value={draft.prefix} onChange={set('prefix')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="s3-access-key">{t('settings.webCore.s3.accessKeyId')} <RequiredMark /></FieldLabel>
            <Input id="s3-access-key" required autoComplete="off" disabled={disabled} value={draft.access_key_id} onChange={set('access_key_id')} />
          </Field>
          <Field>
            <FieldLabel htmlFor="s3-secret-key">{t('settings.webCore.s3.secretAccessKey')} {s3 ? null : <RequiredMark />}</FieldLabel>
            <PasswordInput id="s3-secret-key" autoComplete="new-password" required={!s3} placeholder={s3 ? t('settings.webCore.s3.secretPlaceholder') : ''} disabled={disabled} value={draft.secret_access_key} onChange={set('secret_access_key')} />
          </Field>
        </FieldGrid>
        {children}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <label className="flex items-center gap-2 text-[0.8125rem]">
              <Switch checked={draft.path_style} disabled={disabled} onCheckedChange={(checked: boolean) => setDraft((current) => ({ ...current, path_style: checked }))} />
              {t('settings.webCore.s3.pathStyle')}
            </label>
            <InfoTip text={t('settings.webCore.s3.pathStyleTip')} />
          </div>
          <div className="flex items-center gap-2">
            {onRemove ? <Button type="button" variant="ghost" className="text-destructive" disabled={disabled || removing} onClick={onRemove}>{t('settings.webCore.s3.remove')}</Button> : null}
            <Button type="submit" disabled={disabled || saving}>{saving ? t('settings.webCore.s3.testing') : t('settings.webCore.s3.save')}</Button>
          </div>
        </div>
      </SettingsCard>
    </form>
  )
}
