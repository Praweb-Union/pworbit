import { router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { View } from 'react-native'
import * as WebBrowser from 'expo-web-browser'

import type { MailAuthResult, MailCertificateMethod } from '@orbit/api/generated/types.gen'
import { CopyButton, SetupStepRow, StepNote } from '../../../../../components/settings/mail/DomainRecords'
import { ConfirmDialog, Dialog, type ConfirmRequest } from '../../../../../components/settings/Dialog'
import { AdminShell, Badge, type BadgeTone, Note, OptionHint, OptionText, Select, SettingsCard, SettingsRow, Toggle } from '../../../../../components/settings/Shell'
import { firstOpenServerStep, type MailAdmin, type MailCertificate, type MailTestAddress, type MailTestResult, serverSteps, type ServerStepKey } from '../../../../../data/admin-mail-api'
import { timeOfDay } from '../../../../../data/format'
import { dateTime, mailProblem } from '../../../../../data/mail-settings'
import { useAdminMail, useCertificateWrites, useCreateTestAddress, useMailCertificate, useSetAdminMail, useSetMailHostname, useTestAddress } from '../../../../../hooks/admin-mail'
import { useMailProviders } from '../../../../../hooks/mail-domains'
import { i18n, useTranslation } from '../../../../../i18n'
import { useTheme } from '../../../../../theme'
import { Button, Input, LabelTip, Spinner, Text } from '../../../../../ui'

/** A result line under a card's rows: the web shows these as toasts. */
type Notice = { text: string; error?: boolean } | null

/**
 * The web's Admin → Mail → Server: the switches, the steps to receive mail on this server, the certificate and a test
 * message. The providers are on Admin → Mail → Providers, the send limits on the Limits page.
 */
export default function AdminMailScreen() {
  const { t } = useTranslation()
  const admin = useAdminMail()
  const providers = useMailProviders('instance')
  const hasProviders = (providers.data?.providers.length ?? 0) > 0
  return (
    <AdminShell onRefresh={() => Promise.all([admin.refetch(), providers.refetch()])}>
      {admin.isPending ? <SettingsCard title={t('admin.mobile.mail.title')}><Note loading>{t('admin.mobile.mail.loading')}</Note></SettingsCard> : null}
      {admin.isError ? (
        <SettingsCard title={t('admin.mobile.mail.title')}>
          <View className="flex-row flex-wrap items-center gap-2">
            <Note error>{mailProblem(admin.error, t('admin.mobile.mail.loadFailed'))}</Note>
            <Button label={t('admin.mobile.mail.retry')} variant="ghost" onPress={() => void admin.refetch()} />
          </View>
        </SettingsCard>
      ) : null}
      {admin.data ? (
        <>
          <DomainsCard admin={admin.data} />
          <ReceiveSetupCard admin={admin.data} hasProviders={hasProviders} refreshing={admin.isFetching} onRefresh={() => void admin.refetch()} />
          {admin.data.enabled ? <CertificateCard /> : null}
          <TestCard admin={admin.data} hasProviders={hasProviders} />
        </>
      ) : null}
    </AdminShell>
  )
}

function DomainsCard({ admin }: { admin: MailAdmin }) {
  const { t } = useTranslation()
  const save = useSetAdminMail()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const enabled = admin.mail_enabled
  const saveSwitch = (body: Parameters<typeof save.mutate>[0], done: string) => {
    setNotice(null)
    save.mutate(body, {
      onSuccess: () => setNotice({ text: done }),
      onError: (error) => setNotice({ text: mailProblem(error, t('admin.mobile.mail.saveFailed')), error: true }),
    })
  }
  const toggle = () =>
    setConfirm(enabled
      ? {
          title: t('admin.mobile.mail.disableConfirmTitle'),
          description: t('admin.mobile.mail.disableConfirmDesc'),
          confirmLabel: t('admin.mobile.mail.disable'),
          danger: true,
          onConfirm: () => saveSwitch({ mail_enabled: false }, t('admin.mobile.mail.mailOff')),
        }
      : {
          title: t('admin.mobile.mail.enableConfirmTitle'),
          description: t('admin.mobile.mail.enableConfirmDesc'),
          confirmLabel: t('admin.mobile.mail.enable'),
          onConfirm: () => saveSwitch({ mail_enabled: true }, t('admin.mobile.mail.mailOn')),
        })

  return (
    <SettingsCard
      title={t('admin.mobile.mail.title')}
      description={t('admin.mobile.mail.domainsDescription')}
      actions={<Button label={enabled ? t('admin.mobile.mail.disable') : t('admin.mobile.mail.enable')} variant={enabled ? 'outline' : 'primary'} disabled={save.isPending} onPress={toggle} />}
      flush
    >
      <SettingsRow first>
        <OptionText
          title={t('admin.mobile.mail.workspaceProviders')}
          help={t('admin.mobile.mail.workspaceProvidersHelp')}
        />
        <Toggle
          label={t('admin.mobile.mail.workspaceProviders')}
          value={admin.workspace_providers_enabled}
          disabled={save.isPending}
          onChange={(checked) => saveSwitch({ workspace_providers_enabled: checked }, checked ? t('admin.mobile.mail.workspaceProvidersOn') : t('admin.mobile.mail.workspaceProvidersOff'))}
        />
      </SettingsRow>
      <SettingsRow>
        <OptionText title={t('admin.mobile.mail.mode')}>
          <OptionHint>
            {admin.mode === 'relay'
              ? t('admin.mobile.mail.modeRelayHelp')
              : t('admin.mobile.mail.modeDirectHelp')}
          </OptionHint>
        </OptionText>
        <Badge label={admin.mode === 'relay' ? t('admin.mobile.mail.modeRelay') : t('admin.mobile.mail.modeDirect')} tone="outline" />
      </SettingsRow>
      {notice ? <SettingsRow><Note error={notice.error}>{notice.text}</Note></SettingsRow> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

/**
 * The steps to receive mail on this server's own MX, in task order. The first open step that is not done opens;
 * each step says what to do and, where Orbit can do it, has the button.
 */
function ReceiveSetupCard({ admin, hasProviders, refreshing, onRefresh }: { admin: MailAdmin; hasProviders: boolean; refreshing: boolean; onRefresh: () => void }) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const steps = serverSteps(admin, hasProviders)
  const firstOpen = firstOpenServerStep(steps)
  const [toggled, setToggled] = useState<Partial<Record<ServerStepKey, boolean>>>({})
  const isOpen = (key: ServerStepKey) => toggled[key] ?? key === firstOpen
  const done = steps.filter((step) => step.state === 'done').length
  const extras: Partial<Record<ServerStepKey, ReactNode>> = {
    mail: <EnableMailButton setNotice={setNotice} />,
    hostname: <HostnameForm admin={admin} setConfirm={setConfirm} setNotice={setNotice} />,
    certificate: admin.hostname ? <GetCertificateButton /> : null,
    domain: <View className="items-start"><Button label={t('admin.mobile.mail.openMailDomains')} size="sm" variant="outline" onPress={() => router.push('/settings/mail/domains')} /></View>,
  }
  return (
    <SettingsCard
      title={t('admin.mobile.mail.receiveTitle')}
      description={t('admin.mobile.mail.receiveDescription')}
      actions={
        <>
          <Text className="text-[12px] text-muted-foreground tabular-nums">{t('admin.mobile.mail.stepsDone', { done, total: steps.length })}</Text>
          <Button label={refreshing ? t('admin.mobile.mail.checking') : t('admin.mobile.mail.checkAgain')} variant="outline" disabled={refreshing} onPress={onRefresh} />
        </>
      }
      flush
    >
      {steps.map((step, index) => (
        <SetupStepRow
          key={step.key}
          first={index === 0}
          step={step}
          index={index}
          open={isOpen(step.key)}
          onToggle={() => setToggled((value) => ({ ...value, [step.key]: !isOpen(step.key) }))}
          zone=""
          checked
          extra={
            <>
              {step.fix ? <StepNote>{step.fix}</StepNote> : null}
              {step.state === 'done' && step.key !== 'hostname' ? null : extras[step.key]}
            </>
          }
        />
      ))}
      {notice ? <SettingsRow><Note error={notice.error}>{notice.text}</Note></SettingsRow> : null}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </SettingsCard>
  )
}

function EnableMailButton({ setNotice }: { setNotice: (notice: Notice) => void }) {
  const { t } = useTranslation()
  const save = useSetAdminMail()
  return (
    <View className="items-start">
      <Button
        label={t('admin.mobile.mail.enableMail')}
        size="sm"
        disabled={save.isPending}
        onPress={() => {
          setNotice(null)
          save.mutate({ mail_enabled: true }, {
            onSuccess: () => setNotice({ text: t('admin.mobile.mail.mailOn') }),
            onError: (error) => setNotice({ text: mailProblem(error, t('admin.mobile.mail.saveFailed')), error: true }),
          })
        }}
      />
    </View>
  )
}

function HostnameForm({ admin, setConfirm, setNotice }: { admin: MailAdmin; setConfirm: (request: ConfirmRequest) => void; setNotice: (notice: Notice) => void }) {
  const { t } = useTranslation()
  const save = useSetMailHostname()
  const [draft, setDraft] = useState(admin.hostname ?? '')
  // a name saved elsewhere (another admin, the other app) replaces a draft that was not edited
  const [savedName, setSavedName] = useState(admin.hostname ?? '')
  if (savedName !== (admin.hostname ?? '')) {
    setSavedName(admin.hostname ?? '')
    if (draft === savedName) setDraft(admin.hostname ?? '')
  }
  const value = draft.trim().toLowerCase()
  const changed = value !== (admin.hostname ?? '')
  if (admin.hostname_source === 'environment') {
    return <LabelTip label={admin.hostname ?? ''} text={t('admin.mobile.mail.hostnameSetByEnv', { help: t('admin.mobile.mail.hostnameHelp') })} className="font-mono text-[13px]" />
  }
  const store = () => {
    setNotice(null)
    save.mutate(value || null, {
      onSuccess: (certificate) => {
        setDraft(certificate.hostname ?? '')
        setNotice({ text: certificate.hostname ? t('admin.mobile.mail.hostnameSaved', { hostname: certificate.hostname }) : t('admin.mobile.mail.hostnameRemoved') })
      },
      onError: (error) => setNotice({ text: mailProblem(error, t('admin.mobile.mail.hostnameSaveFailed')), error: true }),
    })
  }
  const submit = () =>
    admin.hostname
      ? setConfirm({
          title: value ? t('admin.mobile.mail.hostnameChangeConfirmTitle', { hostname: value }) : t('admin.mobile.mail.hostnameRemoveConfirmTitle'),
          description: t('admin.mobile.mail.hostnameConfirmDesc'),
          confirmLabel: value ? t('admin.mobile.mail.change') : t('admin.mobile.mail.remove'),
          danger: true,
          onConfirm: store,
        })
      : store()
  return (
    <Input
      accessibilityLabel={t('admin.mobile.mail.hostnameA11y')}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="url"
      placeholder={t('admin.mobile.mail.hostnamePlaceholder')}
      value={draft}
      onChangeText={setDraft}
      editable={!save.isPending}
      onSubmitEditing={() => changed && submit()}
      accessory={<Button label={t('admin.mobile.mail.save')} variant="outline" disabled={!changed || save.isPending} onPress={submit} />}
    />
  )
}

/**
 * The certificate step's shortcut to the card's request: through Cloudflare when it is connected, else the HTTP check.
 * Hidden when the files from the environment win, when there is no hostname, or while a DNS request runs (the card
 * shows that step).
 */
function GetCertificateButton() {
  const { t } = useTranslation()
  const certificate = useMailCertificate()
  const { start } = useCertificateWrites()
  const [notice, setNotice] = useState<Notice>(null)
  const data = certificate.data
  if (!data || data.source === 'environment' || !data.hostname || data.pending?.method === 'dns') return null
  const request = () => {
    setNotice(null)
    start.mutate(data.dns_provider ? 'dns' : 'http', {
      onSuccess: (next) => setNotice(requestResult(next)),
      onError: (error) => setNotice({ text: mailProblem(error, t('admin.mobile.mail.certRequestFailed')), error: true }),
    })
  }
  return (
    <View className="mt-1.5 items-start gap-1.5">
      <Button
        label={start.isPending ? t('admin.mobile.mail.gettingCert') : data.active ? t('admin.mobile.mail.renewNow') : t('admin.mobile.mail.getCert')}
        size="sm"
        variant="outline"
        loading={start.isPending}
        disabled={start.isPending}
        onPress={request}
      />
      {notice ? <Note error={notice.error}>{notice.text}</Note> : null}
    </View>
  )
}

const CERTIFICATE_DESCRIPTION_KEY = 'admin.mobile.mail.certDescription'

/** The line under the card or the certificate step after a request: the web shows it as a toast. */
function requestResult(next: MailCertificate): Notice {
  if (next.last_error) return { text: i18n.t('admin.mobile.mail.certNoCertificate'), error: true }
  if (next.pending && next.dns_provider) return { text: i18n.t('admin.mobile.mail.certCloudflareChecking') }
  if (next.pending?.method === 'dns') return { text: i18n.t('admin.mobile.mail.certAddTxt') }
  return { text: i18n.t('admin.mobile.mail.certLoaded') }
}

const METHOD_WORDS: Record<MailCertificateMethod, string> = { http: 'admin.mobile.mail.methodHttp', dns: 'admin.mobile.mail.methodDns' }

/**
 * **Certificate**: Orbit gets one from Let's Encrypt for the mail hostname: with a connected Cloudflare token, through
 * a TXT record that Orbit adds itself; else an HTTP check, with a TXT record the admin adds as the fallback. Files from
 * `ORBIT_MAIL_TLS_CERT` / `ORBIT_MAIL_TLS_KEY` win and make this card read only.
 */
function CertificateCard() {
  const { t } = useTranslation()
  const certificate = useMailCertificate()
  if (certificate.isPending) return <SettingsCard title={t('admin.mobile.mail.certificate')} description={t(CERTIFICATE_DESCRIPTION_KEY)}><Note loading>{t('admin.mobile.mail.loadingCertificate')}</Note></SettingsCard>
  if (certificate.isError) {
    return (
      <SettingsCard title={t('admin.mobile.mail.certificate')} description={t(CERTIFICATE_DESCRIPTION_KEY)}>
        <View className="flex-row flex-wrap items-center gap-2">
          <Note error>{mailProblem(certificate.error, t('admin.mobile.mail.certLoadFailed'))}</Note>
          <Button label={t('admin.mobile.mail.retry')} variant="ghost" onPress={() => void certificate.refetch()} />
        </View>
      </SettingsCard>
    )
  }
  return <CertificateBody certificate={certificate.data} />
}

function CertRow({ label, tip, children, first = false }: { label: string; tip?: string; children: ReactNode; first?: boolean }) {
  return (
    <SettingsRow first={first}>
      <View className="flex-1 min-w-0">
        {tip ? <LabelTip label={label} text={tip} className="font-noto-medium text-[13px]" /> : <Text className="font-noto-medium text-[13px]">{label}</Text>}
      </View>
      <View className="shrink items-end">{children}</View>
    </SettingsRow>
  )
}

function CertificateBody({ certificate }: { certificate: MailCertificate }) {
  const { t } = useTranslation()
  const { start, verify, cancel } = useCertificateWrites()
  const [notice, setNotice] = useState<Notice>(null)
  const busy = start.isPending || verify.isPending || cancel.isPending
  const { active, pending, hostname, dns_provider: provider } = certificate
  const fromEnvironment = certificate.source === 'environment'
  const failed = (fallback: string) => (error: unknown) => setNotice({ text: mailProblem(error, fallback), error: true })
  const loaded = (next: MailCertificate) => setNotice(next.last_error ? { text: t('admin.mobile.mail.certNoCertificateCard'), error: true } : { text: t('admin.mobile.mail.certLoaded') })
  const request = (method: MailCertificateMethod) => {
    setNotice(null)
    start.mutate(method, { onSuccess: (next) => setNotice(requestResult(next)), onError: failed(t('admin.mobile.mail.certRequestFailed')) })
  }
  const primary: MailCertificateMethod = provider ? 'dns' : 'http'
  const actions = fromEnvironment || !hostname || pending?.method === 'dns' ? undefined : (
    <>
      {provider ? null : <Button label={t('admin.mobile.mail.useDnsRecord')} variant="outline" disabled={busy} onPress={() => request('dns')} />}
      <Button
        label={start.isPending && start.variables === primary ? t('admin.mobile.mail.gettingCert') : active ? t('admin.mobile.mail.renewNow') : t('admin.mobile.mail.getCert')}
        loading={start.isPending && start.variables === primary}
        disabled={busy}
        onPress={() => request(primary)}
      />
    </>
  )
  const muted = 'text-[13px] leading-[19px] text-muted-foreground'

  return (
    <SettingsCard title={t('admin.mobile.mail.certificate')} description={t(CERTIFICATE_DESCRIPTION_KEY)} actions={actions} flush>
      <>
        {fromEnvironment ? (
          <SettingsRow first>
            <Text className={`flex-1 ${muted}`}>{t('admin.mobile.mail.certFromEnv')}</Text>
          </SettingsRow>
        ) : !hostname ? (
          <SettingsRow first>
            <Text className={`flex-1 ${muted}`}>{t('admin.mobile.mail.certSetHostname')}</Text>
          </SettingsRow>
        ) : null}
        {active ? (
          <>
            <CertRow label={t('admin.mobile.mail.names')} first={!fromEnvironment && !!hostname}>
              <Text className={`text-right ${muted}`}>{active.names.join(', ')}</Text>
              {active.covers_hostname ? null : <Badge label={t('admin.mobile.mail.notHostname', { hostname })} tone="destructive" />}
            </CertRow>
            <CertRow label={t('admin.mobile.mail.expires')}><Text className={`text-right ${muted}`}>{dateTime(active.not_after)}</Text></CertRow>
            {active.method ? (
              <CertRow label={t('admin.mobile.mail.checkedWith')} tip={t('admin.mobile.mail.checkedWithTip')}>
                <Text className={`text-right ${muted}`}>{t(METHOD_WORDS[active.method])}{active.issued_at ? `, ${dateTime(active.issued_at)}` : ''}</Text>
              </CertRow>
            ) : null}
            {certificate.renew_after ? <CertRow label={t('admin.mobile.mail.renewsAfter')}><Text className={`text-right ${muted}`}>{dateTime(certificate.renew_after)}</Text></CertRow> : null}
          </>
        ) : !fromEnvironment && hostname ? (
          <SettingsRow first>
            <View className="flex-1 min-w-0">
              <LabelTip
                label={t('admin.mobile.mail.noCertYet')}
                text={t('admin.mobile.mail.noCertYetTip', { hostname })}
                className={muted}
              />
            </View>
          </SettingsRow>
        ) : null}
        {!fromEnvironment && hostname ? <DnsProviderRow certificate={certificate} onNotice={setNotice} /> : null}
        {pending?.method === 'dns' && provider && !start.isPending ? (
          <SettingsRow><Text accessibilityRole="text" className={`flex-1 ${muted}`}>{t('admin.mobile.mail.certDnsCloudflare', { hostname })}</Text></SettingsRow>
        ) : null}
        {pending?.method === 'dns' && !provider && pending.dns_name && pending.dns_value ? (
          <DnsStep
            name={pending.dns_name}
            value={pending.dns_value}
            busy={busy}
            verifying={verify.isPending}
            onVerify={() => {
              setNotice(null)
              verify.mutate(undefined, { onSuccess: loaded, onError: failed(t('admin.mobile.mail.verifyFailed')) })
            }}
            onCancel={() => {
              setNotice(null)
              cancel.mutate(undefined, { onError: failed(t('admin.mobile.mail.cancelFailed')) })
            }}
          />
        ) : null}
        {pending?.method === 'http' && !start.isPending ? (
          <SettingsRow><Text accessibilityRole="text" className={`flex-1 ${muted}`}>{t('admin.mobile.mail.certHttpChecking', { hostname })}</Text></SettingsRow>
        ) : null}
        {certificate.last_error ? (
          <SettingsRow>
            <View className="flex-1 min-w-0 gap-1">
              <Text accessibilityRole="alert" className="text-[13px] leading-[19px] text-destructive">
                {t('admin.mobile.mail.lastRequestFailed', { when: certificate.last_attempt_at ? ` (${dateTime(certificate.last_attempt_at)})` : '', error: certificate.last_error })}
              </Text>
              <Text className={muted}>{provider ? t('admin.mobile.mail.checkCloudflareToken') : t('admin.mobile.mail.checkPort80', { hostname: hostname ?? '' })}</Text>
            </View>
          </SettingsRow>
        ) : null}
        {notice ? <SettingsRow><Note error={notice.error}>{notice.text}</Note></SettingsRow> : null}
      </>
    </SettingsCard>
  )
}

/** Cloudflare: connect a token (the dialog) or remove it. */
function DnsProviderRow({ certificate, onNotice }: { certificate: MailCertificate; onNotice: (notice: Notice) => void }) {
  const { t } = useTranslation()
  const { removeDnsProvider } = useCertificateWrites()
  const [connecting, setConnecting] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const provider = certificate.dns_provider
  const remove = () =>
    setConfirm({
      title: t('admin.mobile.mail.removeCloudflareTitle'),
      description: t('admin.mobile.mail.removeCloudflareDesc'),
      confirmLabel: t('admin.mobile.mail.remove'),
      danger: true,
      onConfirm: () => {
        onNotice(null)
        removeDnsProvider.mutate(undefined, {
          onSuccess: () => onNotice({ text: t('admin.mobile.mail.cloudflareRemoved') }),
          onError: (error) => onNotice({ text: mailProblem(error, t('admin.mobile.mail.tokenRemoveFailed')), error: true }),
        })
      },
    })
  return (
    <CertRow label={t('admin.mobile.mail.dnsProvider')} tip={t('admin.mobile.mail.dnsProviderTip')}>
      {provider ? (
        <View className="flex-row items-center gap-2">
          <Text className="text-right text-[13px] leading-[19px] text-muted-foreground">{t('admin.mobile.mail.cloudflareZone', { zone: provider.zone_name ?? provider.zone_id })}</Text>
          <Button label={t('admin.mobile.mail.remove')} size="sm" variant="ghost" disabled={removeDnsProvider.isPending} onPress={remove} />
        </View>
      ) : (
        <Button label={t('admin.mobile.mail.connectCloudflare')} size="sm" variant="outline" onPress={() => setConnecting(true)} />
      )}
      <CloudflareDialog
        visible={connecting}
        onClose={() => setConnecting(false)}
        onConnected={() => {
          setConnecting(false)
          onNotice({ text: t('admin.mobile.mail.cloudflareConnected') })
        }}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </CertRow>
  )
}

function CloudflareDialog({ visible, onClose, onConnected }: { visible: boolean; onClose: () => void; onConnected: () => void }) {
  const { t } = useTranslation()
  const { connectCloudflare } = useCertificateWrites()
  const [zoneId, setZoneId] = useState('')
  const [token, setToken] = useState('')
  const ready = zoneId.trim() !== '' && token.trim() !== ''
  const close = () => {
    if (connectCloudflare.isPending) return
    connectCloudflare.reset()
    setZoneId('')
    setToken('')
    onClose()
  }
  const submit = () => {
    if (connectCloudflare.isPending || !ready) return
    connectCloudflare.mutate(
      { zoneId: zoneId.trim(), token: token.trim() },
      {
        onSuccess: () => {
          setZoneId('')
          setToken('')
          onConnected()
        },
      },
    )
  }
  return (
    <Dialog
      visible={visible}
      title={t('admin.mobile.mail.connectCloudflare')}
      description={t('admin.mobile.mail.cloudflareDialogDesc')}
      onClose={close}
      footer={
        <>
          <Button label={t('admin.mobile.mail.cancel')} variant="outline" disabled={connectCloudflare.isPending} onPress={close} />
          <Button label={connectCloudflare.isPending ? t('admin.mobile.mail.checking') : t('admin.mobile.mail.connect')} loading={connectCloudflare.isPending} disabled={connectCloudflare.isPending || !ready} onPress={submit} />
        </>
      }
    >
      <Input
        label={t('admin.mobile.mail.zoneId')}
        help={t('admin.mobile.mail.zoneIdHelp')}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('admin.mobile.mail.zoneIdPlaceholder')}
        value={zoneId}
        onChangeText={setZoneId}
      />
      <Input
        label={t('admin.mobile.mail.apiToken')}
        help={t('admin.mobile.mail.apiTokenHelp')}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
        value={token}
        onChangeText={setToken}
      />
      <Button
        label={t('admin.mobile.mail.openApiTokens')}
        variant="ghost"
        onPress={() => void WebBrowser.openBrowserAsync('https://dash.cloudflare.com/profile/api-tokens').catch(() => undefined)}
      />
      {connectCloudflare.error ? <Note error>{mailProblem(connectCloudflare.error, t('admin.mobile.mail.cloudflareConnectFailed'))}</Note> : null}
    </Dialog>
  )
}

function DnsStep({ name, value, busy, verifying, onVerify, onCancel }: { name: string; value: string; busy: boolean; verifying: boolean; onVerify: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <View className="gap-3 border-t border-border px-4 py-3">
      <LabelTip
        label={t('admin.mobile.mail.addTxtLabel')}
        text={t('admin.mobile.mail.addTxtTip')}
        className="text-[13px] leading-[19px] text-foreground"
      />
      <View className="gap-1">
        <RecordLine label={t('admin.mobile.mail.recordName')} value={name} copy />
        <RecordLine label={t('admin.mobile.mail.recordType')} value="TXT" />
        <RecordLine label={t('admin.mobile.mail.recordValue')} value={value} copy />
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button label={verifying ? t('admin.mobile.mail.verifying') : t('admin.mobile.mail.verify')} loading={verifying} disabled={busy} onPress={onVerify} />
        <Button label={t('admin.mobile.mail.cancel')} variant="outline" disabled={busy} onPress={onCancel} />
      </View>
    </View>
  )
}

function RecordLine({ label, value, copy = false }: { label: string; value: string; copy?: boolean }) {
  return (
    <View className="min-h-7 flex-row items-center gap-3">
      <Text className="w-12 text-[13px] text-muted-foreground">{label}</Text>
      <Text selectable className="flex-1 font-mono text-[12px]">{value}</Text>
      {copy ? <CopyButton text={value} label={label} /> : <View className="size-7" />}
    </View>
  )
}

const RESULT_TONES: Partial<Record<MailAuthResult, BadgeTone>> = { pass: 'secondary', fail: 'destructive', permerror: 'destructive' }

/**
 * **Test message**: a one-time address `check-…@<verified domain>`, valid for an hour. Mail sent to it from outside
 * proves MX, port 25, TLS and the checks; the card asks for the result every 3 s until it arrives or expires.
 */
function TestCard({ admin, hasProviders }: { admin: MailAdmin; hasProviders: boolean }) {
  const { t } = useTranslation()
  const create = useCreateTestAddress()
  const [domainId, setDomainId] = useState(admin.test_domains[0]?.id ?? '')
  const [test, setTest] = useState<MailTestAddress | null>(null)
  const result = useTestAddress(test?.id)
  const options = admin.test_domains.map((domain) => ({ value: domain.id, label: domain.name }))
  const chosen = options.some((option) => option.value === domainId) ? domainId : (options[0]?.value ?? '')
  // mail from a provider reaches the test address too, so the listener is needed only without one
  const unavailable = !admin.enabled && !hasProviders
    ? t('admin.mobile.mail.testUnavailableProvider')
    : options.length === 0
      ? t('admin.mobile.mail.testUnavailableDomain')
      : null

  return (
    <SettingsCard
      title={t('admin.mobile.mail.testTitle')}
      description={t('admin.mobile.mail.testDescription')}
      flush
    >
      <View className="gap-2 px-4 py-3">
        {unavailable ? <Note>{unavailable}</Note> : (
          <>
            <Select label={t('admin.mobile.mail.testDomain')} value={chosen} options={options} onChange={setDomainId} />
            <View className="flex-row">
              <Button
                label={create.isPending ? t('admin.mobile.mail.makingAddress') : test ? t('admin.mobile.mail.newTestAddress') : t('admin.mobile.mail.makeTestAddress')}
                disabled={!chosen || create.isPending}
                onPress={() => create.mutate(chosen, { onSuccess: setTest })}
              />
            </View>
            {create.isError ? <Note error>{mailProblem(create.error, t('admin.mobile.mail.testAddressFailed'))}</Note> : null}
          </>
        )}
      </View>
      {test ? <TestResult test={test} result={result.data} failed={result.isError} /> : null}
    </SettingsCard>
  )
}

function TestResult({ test, result, failed }: { test: MailTestAddress; result: MailTestResult | undefined; failed: boolean }) {
  const { t } = useTranslation()
  const status = result?.status ?? 'waiting'
  const okText = useTheme().scheme === 'dark' ? 'text-emerald-400' : 'text-emerald-700'
  return (
    <View className="gap-3 border-t border-border px-4 py-3">
      <View className="flex-row flex-wrap items-center gap-2">
        <Text selectable className="font-mono text-[13px]">{test.address}</Text>
        <CopyButton text={test.address} label={t('admin.mobile.mail.address')} />
        <Text className="text-[12px] text-muted-foreground">{t('admin.mobile.mail.validUntil', { time: timeOfDay(test.expires_at) })}</Text>
      </View>
      {status === 'waiting' ? (
        <View className="flex-row items-center gap-2">
          {failed ? null : <Spinner />}
          <Note>{failed ? t('admin.mobile.mail.resultFailed') : t('admin.mobile.mail.waitingMessage')}</Note>
        </View>
      ) : null}
      {status === 'expired' ? <Note>{t('admin.mobile.mail.addressExpired')}</Note> : null}
      {status === 'received' && result ? (
        <View className="gap-2">
          <Text className={`font-noto-medium text-[13px] ${okText}`}>{t('admin.mobile.mail.messageArrived', { when: result.received_at ? ` at ${dateTime(result.received_at)}` : '' })}</Text>
          <View className="gap-1">
            <ResultLine label={t('admin.mobile.mail.clientAddress')} value={result.peer_ip ?? t('admin.mobile.mail.unknown')} mono />
            <ResultLine label="HELO" value={result.helo ?? '—'} mono />
            <ResultLine label={t('admin.mobile.mail.sender')} value={result.mail_from ?? '<>'} mono />
            <ResultLine label="TLS" value={result.tls ? t('admin.mobile.mail.tlsValue', { version: result.tls.version, cipher: result.tls.cipher }) : t('admin.mobile.mail.tlsNone')} />
          </View>
          {result.auth ? (
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Badge label={t('admin.mobile.mail.authSpf', { result: result.auth.spf })} tone={RESULT_TONES[result.auth.spf] ?? 'outline'} />
              <Badge label={t('admin.mobile.mail.authDkim', { result: result.auth.dkim })} tone={RESULT_TONES[result.auth.dkim] ?? 'outline'} />
              <Badge label={t('admin.mobile.mail.authDmarc', { result: result.auth.dmarc })} tone={RESULT_TONES[result.auth.dmarc] ?? 'outline'} />
              {result.auth.aligned_domain ? <Text className="text-[12px] text-muted-foreground">{t('admin.mobile.mail.alignedWith', { domain: result.auth.aligned_domain })}</Text> : null}
            </View>
          ) : <Text className="text-[12px] text-muted-foreground">{t('admin.mobile.mail.noAuthResults')}</Text>}
        </View>
      ) : null}
    </View>
  )
}

function ResultLine({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <View className="flex-row gap-4">
      <Text className="w-28 text-[12px] text-muted-foreground">{label}</Text>
      <Text selectable className={`flex-1 text-[12px] ${mono ? 'font-mono' : ''}`}>{value}</Text>
    </View>
  )
}
