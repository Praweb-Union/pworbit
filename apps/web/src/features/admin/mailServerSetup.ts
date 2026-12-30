import type { MailAdmin } from '@orbit/api/generated/types.gen'
import type { SetupStep } from '@/features/settings/pages/mail/domainSetup'
import { i18n } from '@/lib/i18n'

// The setup of this server's own MX as steps in task order, from the Mail switch to a test message from outside.

export type ServerStepKey = 'mail' | 'listener' | 'hostname' | 'address' | 'certificate' | 'domain' | 'test' | 'ptr'

export interface ServerStep extends Omit<SetupStep, 'key'> {
  key: ServerStepKey
  /** What to do when the step is not done. */
  fix?: string
}

function step(key: ServerStepKey, title: string, help: string, state: SetupStep['state'], summary: string, fix?: string, optional = false): ServerStep {
  return { key, title, help, state, summary, fix: state === 'done' ? undefined : fix, optional, records: [] }
}

export function serverSteps(admin: MailAdmin, hasProviders: boolean): ServerStep[] {
  const { hostname, listener } = admin
  const cert = listener.cert
  const needsHostname = i18n.t('admin.web.mailServer.needsHostname')
  const steps: ServerStep[] = [
    step('mail', i18n.t('admin.web.mailServer.mail.title'), i18n.t('admin.web.mailServer.mail.help'), admin.mail_enabled ? 'done' : 'todo', admin.mail_enabled ? i18n.t('admin.web.mailServer.on') : i18n.t('admin.web.mailServer.off')),
    !admin.enabled
      ? step('listener', i18n.t('admin.web.mailServer.listener.title'), i18n.t('admin.web.mailServer.listener.helpWithProviders'), 'todo', i18n.t('admin.web.mailServer.off'),
          hasProviders
            ? i18n.t('admin.web.mailServer.listener.fixProviders')
            : i18n.t('admin.web.mailServer.listener.fixNoProviders'))
      : listener.running
        ? step('listener', i18n.t('admin.web.mailServer.listener.title'), i18n.t('admin.web.mailServer.listener.help'), 'done', i18n.t('admin.web.mailServer.listener.runningOn', { address: listener.address ?? i18n.t('admin.web.mailServer.listener.itsPort') }))
        : step('listener', i18n.t('admin.web.mailServer.listener.title'), i18n.t('admin.web.mailServer.listener.help'), 'problem', i18n.t('admin.web.mailServer.notRunning'),
            i18n.t('admin.web.mailServer.listener.fixNotRunning')),
    step('hostname', i18n.t('admin.web.mailServer.hostname.title'), i18n.t('admin.web.mailServer.hostname.help'),
      hostname ? 'done' : 'todo', hostname ?? i18n.t('admin.web.mailServer.none'), i18n.t('admin.web.mailServer.hostname.fix')),
    addressStep(admin),
  ]

  const certHelp = i18n.t('admin.web.mailServer.certificate.help')
  const relay = admin.mode === 'relay'
  if (!hostname) steps.push({ ...step('certificate', i18n.t('admin.web.mailServer.certificate.title'), certHelp, 'blocked', needsHostname), optional: relay })
  else if (!cert) {
    steps.push(step('certificate', i18n.t('admin.web.mailServer.certificate.title'), certHelp, 'todo', i18n.t('admin.web.mailServer.none'),
      relay
        ? i18n.t('admin.web.mailServer.certificate.fixRelay')
        : i18n.t('admin.web.mailServer.certificate.fix'),
      relay))
  } else if (!cert.covers_hostname) {
    steps.push(step('certificate', i18n.t('admin.web.mailServer.certificate.title'), certHelp, 'problem', i18n.t('admin.web.mailServer.certificate.names', { names: cert.names.join(', ') }), i18n.t('admin.web.mailServer.certificate.fixNames', { hostname }), relay))
  } else if (cert.expires_soon) {
    steps.push(step('certificate', i18n.t('admin.web.mailServer.certificate.title'), certHelp, 'todo', i18n.t('admin.web.mailServer.certificate.expiresSoon'), i18n.t('admin.web.mailServer.certificate.fixRenew'), relay))
  } else {
    steps.push(step('certificate', i18n.t('admin.web.mailServer.certificate.title'), certHelp, 'done', i18n.t('admin.web.mailServer.certificate.covers', { hostname }), undefined, relay))
  }

  const domains = admin.test_domains.length
  steps.push(step('domain', i18n.t('admin.web.mailServer.domain.title'), i18n.t('admin.web.mailServer.domain.help'),
    domains > 0 ? 'done' : 'todo', domains > 0 ? i18n.t('admin.web.mailServer.domain.verified', { count: domains }) : i18n.t('admin.web.mailServer.domain.noneVerified'),
    i18n.t('admin.web.mailServer.domain.fix')))
  steps.push(testStep(admin))
  // only directly sent mail leaves from this server's address, so only then do receivers check its PTR
  if (admin.direct_sending) steps.push(ptrStep(admin))
  return steps
}

function addressStep(admin: MailAdmin): ServerStep {
  const title = i18n.t('admin.web.mailServer.address.title')
  const help = i18n.t('admin.web.mailServer.address.help')
  const addresses = admin.ptr.addresses.map((address) => address.ip).join(', ')
  const needsHostname = i18n.t('admin.web.mailServer.needsHostname')
  if (!admin.hostname) return step('address', title, help, 'blocked', needsHostname)
  switch (admin.ptr.status) {
    case 'no_hostname':
      return step('address', title, help, 'blocked', needsHostname)
    case 'no_address':
      return step('address', title, help, 'todo', i18n.t('admin.web.mailServer.address.noRecord'), i18n.t('admin.web.mailServer.address.fix', { hostname: admin.hostname }))
    case 'unknown':
      return step('address', title, help, 'unknown', i18n.t('admin.web.mailServer.dnsDidNotAnswer'), i18n.t('admin.web.mailServer.address.fixUnknown'))
    default:
      return step('address', title, help, 'done', addresses)
  }
}

function testStep(admin: MailAdmin): ServerStep {
  const title = i18n.t('admin.web.mailServer.test.title')
  const help = i18n.t('admin.web.mailServer.test.help')
  const { listener } = admin
  if (!admin.enabled) return step('test', title, help, 'todo', i18n.t('admin.web.mailServer.test.notYet'), i18n.t('admin.web.mailServer.test.fixUseCard'))
  if (listener.bridge_peers > 0) {
    return step('test', title, help, 'problem', i18n.t('admin.web.mailServer.test.addressLost'),
      i18n.t('admin.web.mailServer.test.fixBridge', {
        count: listener.bridge_peers,
        connections: listener.bridge_peers === 1 ? i18n.t('admin.web.mailServer.connectionOne') : i18n.t('admin.web.mailServer.connectionMany', { count: listener.bridge_peers }),
      }))
  }
  if (listener.loopback_peers > 0) {
    return step('test', title, help, 'problem', i18n.t('admin.web.mailServer.test.addressLost'),
      i18n.t('admin.web.mailServer.test.fixLoopback', {
        count: listener.loopback_peers,
        connections: listener.loopback_peers === 1 ? i18n.t('admin.web.mailServer.connectionOne') : i18n.t('admin.web.mailServer.connectionMany', { count: listener.loopback_peers }),
      }))
  }
  if (listener.last_peer_ip) return step('test', title, help, 'done', i18n.t('admin.web.mailServer.test.lastClient', { ip: listener.last_peer_ip }))
  return step('test', title, help, 'todo', i18n.t('admin.web.mailServer.test.noMail'), i18n.t('admin.web.mailServer.test.fixUseCard'))
}

function ptrStep(admin: MailAdmin): ServerStep {
  const title = i18n.t('admin.web.mailServer.ptr.title')
  const help = i18n.t('admin.web.mailServer.ptr.help')
  const addresses = admin.ptr.addresses.map((address) => `${address.ip} → ${address.names.join(', ') || i18n.t('admin.web.mailServer.ptr.noPtr')}`).join('; ')
  switch (admin.ptr.status) {
    case 'ok':
      return step('ptr', title, help, 'done', i18n.t('admin.web.mailServer.ptr.matches'), undefined, true)
    case 'mismatch':
      return step('ptr', title, help, 'todo', addresses, i18n.t('admin.web.mailServer.ptr.fix', { hostname: admin.hostname }), true)
    case 'unknown':
      return step('ptr', title, help, 'unknown', i18n.t('admin.web.mailServer.dnsDidNotAnswer'), i18n.t('admin.web.mailServer.checkAgain'), true)
    default:
      return step('ptr', title, help, 'blocked', i18n.t('admin.web.mailServer.ptr.pointFirst'), undefined, true)
  }
}

export const firstOpenServerStep = (steps: ServerStep[]): ServerStepKey | null =>
  steps.find((item) => item.state !== 'done' && item.state !== 'blocked' && !item.optional)?.key ?? null
