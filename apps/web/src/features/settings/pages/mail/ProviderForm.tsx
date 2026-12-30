import { useId, useState, type FormEvent } from 'react'
import type { MailProviderKind, MailProviderSecretsBody, MailProviderSettings, MailProviderView } from '@orbit/api/generated/types.gen'
import { Modal } from '@/components/common/Modal'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { InfoTip } from '@/components/common/InfoTip'
import { TagInput } from '@/components/common/TagInput'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCreateProvider, useUpdateProvider } from '@/features/mail/api/mutations'
import type { ProviderScope } from '@/features/mail/api/queries'
import { useTranslation } from '@/lib/i18n'
import { defaultMxHosts, mailProblem, PROVIDER_LABELS } from './mailSettingsLib'
import { ProviderLinks } from './ProviderLinks'

const RECOMMENDED: MailProviderKind = 'postshiba'

/** The secrets each kind needs from its provider; Orbit makes Cloudflare's and Postmark's. */
const SECRET_FIELDS: Record<MailProviderKind, { name: keyof MailProviderSecretsBody; labelKey: string; hintKey?: string }[]> = {
  postshiba: [
    { name: 'api_key', labelKey: 'mail.webSettings.providerForm.apiKey', hintKey: 'mail.webSettings.providerForm.postshibaApiKeyHint' },
    { name: 'webhook_secret', labelKey: 'mail.webSettings.providerForm.inboxSigningSecret', hintKey: 'mail.webSettings.providerForm.inboxSigningSecretHint' },
  ],
  cloudflare: [],
  postmark: [],
  mailgun: [{ name: 'signing_key', labelKey: 'mail.webSettings.fields.httpWebhookSigningKey', hintKey: 'mail.webSettings.fields.httpWebhookSigningKeyHelp' }],
  resend: [
    { name: 'api_key', labelKey: 'mail.webSettings.providerForm.apiKey', hintKey: 'mail.webSettings.providerForm.resendApiKeyHint' },
    { name: 'webhook_secret', labelKey: 'mail.webSettings.fields.webhookSigningSecret', hintKey: 'mail.webSettings.providerForm.resendWebhookHint' },
  ],
  ses: [
    { name: 'access_key_id', labelKey: 'mail.webSettings.fields.accessKeyId', hintKey: 'mail.webSettings.providerForm.sesAccessKeyHint' },
    { name: 'secret_access_key', labelKey: 'mail.webSettings.fields.secretAccessKey' },
  ],
}

/** Add a provider (kind, name, its secrets and settings), or change one: secrets left empty stay as they are. */
export function ProviderForm({
  scope,
  provider,
  onClose,
  onCreated,
}: {
  scope: ProviderScope
  provider?: MailProviderView
  onClose: () => void
  onCreated?: (created: MailProviderView) => void
}) {
  const { t } = useTranslation()
  const kindOptions = (Object.keys(PROVIDER_LABELS) as MailProviderKind[]).map((kind) => ({
    value: kind,
    label: kind === RECOMMENDED ? t('mail.webSettings.providerForm.recommendedOption', { provider: PROVIDER_LABELS[kind] }) : PROVIDER_LABELS[kind],
  }))
  const mailgunRegions = [
    { value: 'us', label: t('mail.webSettings.fields.regionUs') },
    { value: 'eu', label: t('mail.webSettings.fields.regionEu') },
  ]
  const ids = useId()
  const create = useCreateProvider(scope)
  const update = useUpdateProvider(scope)
  const [kind, setKind] = useState<MailProviderKind>(provider?.kind ?? RECOMMENDED)
  const [name, setName] = useState(provider?.name ?? '')
  const [secrets, setSecrets] = useState<MailProviderSecretsBody>({})
  const [settings, setSettings] = useState<MailProviderSettings>(provider?.settings ?? { mx_hosts: [] })
  const [mx, setMx] = useState<string[]>(provider?.settings.mx_hosts ?? [])
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error
  const fields = SECRET_FIELDS[kind]
  const secretsGiven = fields.every((field) => (secrets[field.name] ?? '').trim() !== '')
  const secretsTouched = fields.some((field) => (secrets[field.name] ?? '').trim() !== '')
  const setting = (key: 'region' | 'bucket' | 'prefix' | 'topic_arn', value: string) =>
    setSettings((current) => ({ ...current, [key]: value.trim() === '' ? null : value }))

  function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const body = { name: name.trim() || PROVIDER_LABELS[kind], settings: { ...settings, mx_hosts: mx } }
    if (provider) {
      update.mutate(
        { providerId: provider.id, body: { ...body, secrets: secretsTouched ? secrets : null } },
        { onSuccess: onClose },
      )
      return
    }
    create.mutate(
      { kind, ...body, secrets: fields.length > 0 ? secrets : null },
      { onSuccess: (created) => { onCreated?.(created); onClose() } },
    )
  }

  const ready = provider ? !secretsTouched || secretsGiven : secretsGiven
  return (
    <Modal
      title={provider ? t('mail.webSettings.providerForm.changeTitle', { name: provider.name }) : t('mail.webSettings.providerForm.addTitle')}
      description={t('mail.webSettings.providerForm.description')}
      onClose={onClose}
      dismissible={!saving}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${ids}-kind`}>{t('mail.webSettings.providerForm.provider')}</FieldLabel>
            <Select items={kindOptions} value={kind} disabled={Boolean(provider)} onValueChange={(value) => { setKind(value as MailProviderKind); setSecrets({}) }}>
              <SelectTrigger id={`${ids}-kind`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {kindOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${ids}-name`}>{t('mail.webSettings.common.name')}</FieldLabel>
            <Input id={`${ids}-name`} autoComplete="off" placeholder={PROVIDER_LABELS[kind]} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
        </div>
        <ProviderLinks kind={kind} purpose="receive" />
        {fields.length === 0 && !provider ? (
          <p className="m-0 text-[0.8125rem] text-muted-foreground">{t('mail.webSettings.providerForm.orbitMakesSecret')}</p>
        ) : null}
        {fields.map((field) => (
          <Field key={field.name}>
            <FieldLabel htmlFor={`${ids}-${field.name}`}>
              {t(field.labelKey)}
              {field.hintKey ? <InfoTip text={t(field.hintKey)} /> : null}
            </FieldLabel>
            <Input
              id={`${ids}-${field.name}`}
              type="password"
              autoComplete="off"
              placeholder={provider?.secrets_set.includes(field.name) ? t('mail.webSettings.common.setLeaveEmpty') : undefined}
              value={secrets[field.name] ?? ''}
              onChange={(event) => setSecrets((current) => ({ ...current, [field.name]: event.target.value }))}
            />
            <ProviderLinks kind={kind} purpose="receive" field={field.name} />
          </Field>
        ))}
        {kind === 'mailgun' ? (
          <Field>
            <FieldLabel htmlFor={`${ids}-region`}>{t('mail.webSettings.fields.region')}</FieldLabel>
            <Select items={mailgunRegions} value={settings.region === 'eu' ? 'eu' : 'us'} onValueChange={(value) => setting('region', value === 'eu' ? 'eu' : '')}>
              <SelectTrigger id={`${ids}-region`} className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {mailgunRegions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        {kind === 'ses' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${ids}-ses-region`}>{t('mail.webSettings.fields.awsRegion')}</FieldLabel>
              <Input id={`${ids}-ses-region`} autoComplete="off" placeholder="us-east-1" value={settings.region ?? ''} onChange={(event) => setting('region', event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${ids}-bucket`}>{t('mail.webSettings.providerForm.s3Bucket')}</FieldLabel>
              <Input id={`${ids}-bucket`} autoComplete="off" value={settings.bucket ?? ''} onChange={(event) => setting('bucket', event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${ids}-prefix`}>{t('mail.webSettings.providerForm.keyPrefix')}</FieldLabel>
              <Input id={`${ids}-prefix`} autoComplete="off" placeholder={t('mail.webSettings.common.optional')} value={settings.prefix ?? ''} onChange={(event) => setting('prefix', event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${ids}-topic`}>{t('mail.webSettings.fields.snsTopicArn')}</FieldLabel>
              <Input id={`${ids}-topic`} autoComplete="off" placeholder="arn:aws:sns:…" value={settings.topic_arn ?? ''} onChange={(event) => setting('topic_arn', event.target.value)} />
            </Field>
          </div>
        ) : null}
        <Field>
          <FieldLabel htmlFor={`${ids}-mx`}>
            {t('mail.webSettings.providerForm.mxHosts')}
            <InfoTip text={t('mail.webSettings.providerForm.mxHostsTip')} />
          </FieldLabel>
          <TagInput id={`${ids}-mx`} placeholder={kind === 'resend' ? t('mail.webSettings.providerForm.resendMxPlaceholder') : t('mail.webSettings.providerForm.mxPlaceholderEmpty', { hosts: defaultMxHosts(kind, settings.region).join(', ') })} values={mx} onChange={setMx} />
        </Field>
        {error ? <p role="alert" className="text-sm text-destructive">{mailProblem(error, t('mail.webSettings.providerForm.saveError'))}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>{t('mail.webSettings.common.cancel')}</DialogClose>
          <Button type="submit" disabled={saving || !ready}>{saving ? t('mail.webSettings.common.saving') : provider ? t('mail.webSettings.common.save') : t('mail.webSettings.providers.addProvider')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}
