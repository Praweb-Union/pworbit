/** The web's `ProviderForm.tsx`: add an incoming provider, or change one (secrets left empty stay as they are). */
import type { TFunction } from 'i18next'
import { useState } from 'react'
import { View } from 'react-native'

import type { MailProviderKind, MailProviderSecretsBody, MailProviderSettings } from '@orbit/api/generated/types.gen'
import type { MailProviderView, ProviderScope } from '../../../data/mail-domains-api'
import { defaultMxHosts, mailProblem, PROVIDER_LABELS } from '../../../data/mail-settings'
import { useProviderWrites } from '../../../hooks/mail-domains'
import { useTranslation } from '../../../i18n'
import { Button, Input, LabelTip, Text } from '../../../ui'
import { Dialog } from '../Dialog'
import { FieldLabel, Note, Segmented, Select } from '../Shell'
import { ProviderLinks } from './ProviderLinks'

const RECOMMENDED: MailProviderKind = 'postshiba'
const kindOptions = (t: TFunction) =>
  (Object.keys(PROVIDER_LABELS) as MailProviderKind[]).map((kind) => ({
    value: kind,
    label: kind === RECOMMENDED ? t('mail.mobileSettings.providerForm.recommended', { provider: PROVIDER_LABELS[kind] }) : PROVIDER_LABELS[kind],
  }))

const MAILGUN_REGIONS = [
  { value: 'us', label: 'US' },
  { value: 'eu', label: 'EU' },
] as const

/** The secrets each kind needs from its provider; Orbit makes Cloudflare's and Postmark's. */
const secretFields = (t: TFunction): Record<MailProviderKind, { name: keyof MailProviderSecretsBody; label: string; hint?: string }[]> => ({
  postshiba: [
    { name: 'api_key', label: t('mail.mobileSettings.providerForm.apiKey'), hint: t('mail.mobileSettings.providerForm.postshibaApiKeyHelp') },
    { name: 'webhook_secret', label: t('mail.mobileSettings.providerForm.inboxSigningSecret'), hint: t('mail.mobileSettings.providerForm.postshibaWebhookHelp') },
  ],
  cloudflare: [],
  postmark: [],
  mailgun: [{ name: 'signing_key', label: t('mail.mobileSettings.providerForm.httpWebhookSigningKey'), hint: t('mail.mobileSettings.providerForm.mailgunSigningKeyHelp') }],
  resend: [
    { name: 'api_key', label: t('mail.mobileSettings.providerForm.apiKey'), hint: t('mail.mobileSettings.providerForm.resendApiKeyHelp') },
    { name: 'webhook_secret', label: t('mail.mobileSettings.providerForm.webhookSigningSecret'), hint: t('mail.mobileSettings.providerForm.resendWebhookHelp') },
  ],
  ses: [
    { name: 'access_key_id', label: t('mail.mobileSettings.providerForm.accessKeyId'), hint: t('mail.mobileSettings.providerForm.sesAccessKeyHelp') },
    { name: 'secret_access_key', label: t('mail.mobileSettings.providerForm.secretAccessKey') },
  ],
})

/** The web's tag input as one field: hosts separated by commas, spaces or new lines. */
const parseHosts = (text: string) => text.split(/[\s,]+/).filter((host) => host !== '')

const plain = { autoCapitalize: 'none', autoCorrect: false, autoComplete: 'off' } as const

export function ProviderForm({ scope, provider, onClose, onCreated }: { scope: ProviderScope; provider?: MailProviderView; onClose: () => void; onCreated?: (created: MailProviderView) => void }) {
  const { t } = useTranslation()
  const { create, update } = useProviderWrites(scope)
  const [kind, setKind] = useState<MailProviderKind>(provider?.kind ?? RECOMMENDED)
  const [name, setName] = useState(provider?.name ?? '')
  const [secrets, setSecrets] = useState<MailProviderSecretsBody>({})
  const [settings, setSettings] = useState<MailProviderSettings>(provider?.settings ?? { mx_hosts: [] })
  const [mx, setMx] = useState((provider?.settings.mx_hosts ?? []).join(', '))
  const saving = create.isPending || update.isPending
  const error = create.error ?? update.error
  const fields = secretFields(t)[kind]
  const secretsGiven = fields.every((field) => (secrets[field.name] ?? '').trim() !== '')
  const secretsTouched = fields.some((field) => (secrets[field.name] ?? '').trim() !== '')
  const setting = (key: 'region' | 'bucket' | 'prefix' | 'topic_arn', value: string) => setSettings((current) => ({ ...current, [key]: value.trim() === '' ? null : value }))
  const ready = provider ? !secretsTouched || secretsGiven : secretsGiven

  function submit() {
    if (saving || !ready) return
    const body = { name: name.trim() || PROVIDER_LABELS[kind], settings: { ...settings, mx_hosts: parseHosts(mx) } }
    if (provider) {
      update.mutate({ providerId: provider.id, body: { ...body, secrets: secretsTouched ? secrets : null } }, { onSuccess: onClose })
      return
    }
    create.mutate(
      { kind, ...body, secrets: fields.length > 0 ? secrets : null },
      {
        onSuccess: (created) => {
          onCreated?.(created)
          onClose()
        },
      },
    )
  }

  return (
    <Dialog
      visible
      title={provider ? t('mail.mobileSettings.providerForm.changeTitle', { name: provider.name }) : t('mail.mobileSettings.providerForm.addTitle')}
      description={t('mail.mobileSettings.providerForm.description')}
      onClose={saving ? () => undefined : onClose}
      footer={
        <>
          <Button label={t('mail.mobileSettings.common.cancel')} variant="outline" disabled={saving} onPress={onClose} />
          <Button label={saving ? t('mail.mobileSettings.common.saving') : provider ? t('mail.mobileSettings.common.save') : t('mail.mobileSettings.providers.add')} disabled={saving || !ready} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <View className="gap-1.5">
          <FieldLabel>{t('mail.mobileSettings.providerForm.provider')}</FieldLabel>
          <Select
            label={t('mail.mobileSettings.providerForm.provider')}
            value={kind}
            options={kindOptions(t)}
            disabled={Boolean(provider)}
            onChange={(value) => {
              setKind(value)
              setSecrets({})
            }}
          />
        </View>
        <Input label={t('mail.mobileSettings.common.name')} placeholder={PROVIDER_LABELS[kind]} value={name} onChangeText={setName} {...plain} />
        <ProviderLinks kind={kind} purpose="receive" />
        {fields.length === 0 && !provider ? <Text className="text-[13px] leading-[19px] text-muted-foreground">{t('mail.mobileSettings.providerForm.orbitMakesSecret')}</Text> : null}
        {fields.map((field) => (
          <View key={field.name} className="gap-1.5">
            <Input
              label={field.label}
              help={field.hint}
              secureTextEntry
              placeholder={provider?.secrets_set.includes(field.name) ? t('mail.mobileSettings.common.setLeaveEmpty') : undefined}
              value={secrets[field.name] ?? ''}
              onChangeText={(value) => setSecrets((current) => ({ ...current, [field.name]: value }))}
              {...plain}
            />
            <ProviderLinks kind={kind} purpose="receive" field={field.name} />
          </View>
        ))}
        {kind === 'mailgun' ? (
          <View className="gap-1.5">
            <FieldLabel>{t('mail.mobileSettings.providerForm.region')}</FieldLabel>
            <Segmented label={t('mail.mobileSettings.providerForm.region')} value={settings.region === 'eu' ? 'eu' : 'us'} options={MAILGUN_REGIONS} onChange={(value) => setting('region', value === 'eu' ? 'eu' : '')} />
          </View>
        ) : null}
        {kind === 'ses' ? (
          <>
            <Input label={t('mail.mobileSettings.providerForm.awsRegion')} placeholder="us-east-1" value={settings.region ?? ''} onChangeText={(value) => setting('region', value)} {...plain} />
            <Input label={t('mail.mobileSettings.providerForm.s3Bucket')} value={settings.bucket ?? ''} onChangeText={(value) => setting('bucket', value)} {...plain} />
            <Input label={t('mail.mobileSettings.providerForm.keyPrefix')} placeholder={t('mail.mobileSettings.common.optional')} value={settings.prefix ?? ''} onChangeText={(value) => setting('prefix', value)} {...plain} />
            <Input label={t('mail.mobileSettings.providerForm.snsTopicArn')} placeholder="arn:aws:sns:…" value={settings.topic_arn ?? ''} onChangeText={(value) => setting('topic_arn', value)} {...plain} />
          </>
        ) : null}
        <View className="gap-1.5">
          <LabelTip
            label={t('mail.mobileSettings.providerForm.mxHosts')}
            text={t('mail.mobileSettings.providerForm.mxHostsHelp')}
          />
          <Input
            accessibilityLabel={t('mail.mobileSettings.providerForm.mxHosts')}
            placeholder={kind === 'resend' ? t('mail.mobileSettings.providerForm.mxPlaceholderResend') : t('mail.mobileSettings.providerForm.mxPlaceholderEmpty', { hosts: defaultMxHosts(kind, settings.region).join(', ') })}
            value={mx}
            onChangeText={setMx}
            keyboardType="url"
            {...plain}
          />
        </View>
        {error ? <Note error>{mailProblem(error, t('mail.mobileSettings.providerForm.saveFailed'))}</Note> : null}
      </View>
    </Dialog>
  )
}
