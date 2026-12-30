/** The web's `ProviderLinks.tsx`: links to each provider's dashboard pages and guides, by the field they help fill. */
import * as WebBrowser from 'expo-web-browser'
import { Pressable, View } from 'react-native'

import { useTranslation } from '../../../i18n'
import { useTheme } from '../../../theme'
import { Icon, Text } from '../../../ui'

interface Link {
  labelKey: string
  href: string
}

type Purpose = 'receive' | 'send'

const POSTSHIBA = { labelKey: 'mail.mobileSettings.providerLinks.postshiba', href: 'https://www.postshiba.com' }
const POSTSHIBA_SIGNATURES = { labelKey: 'mail.mobileSettings.providerLinks.webhookSignatures', href: 'https://www.postshiba.com/docs/webhooks/verify-webhooks-requests' }
const MAILGUN = { labelKey: 'mail.mobileSettings.providerLinks.mailgun', href: 'https://app.mailgun.com' }
const MAILGUN_SIGNING = { labelKey: 'mail.mobileSettings.providerLinks.signingKeyGuide', href: 'https://documentation.mailgun.com/docs/mailgun/user-manual/webhooks/securing-webhooks' }
const RESEND_KEYS = { labelKey: 'mail.mobileSettings.providerLinks.apiKeys', href: 'https://resend.com/api-keys' }
const RESEND_WEBHOOKS = { labelKey: 'mail.mobileSettings.providerLinks.webhooks', href: 'https://resend.com/webhooks' }
const SES_CONSOLE = { labelKey: 'mail.mobileSettings.providerLinks.sesConsole', href: 'https://console.aws.amazon.com/ses/home' }
const IAM_USERS = { labelKey: 'mail.mobileSettings.providerLinks.iamUsers', href: 'https://console.aws.amazon.com/iam/home#/users' }
const POSTMARK_SERVERS = { labelKey: 'mail.mobileSettings.providerLinks.postmarkServers', href: 'https://account.postmarkapp.com/servers' }

/**
 * Where to get each provider's keys and set it up, for receiving and for sending, by the input they help fill.
 * The key `''` holds the links of the provider as a whole (no input of its own). `smtp` and `direct` have none.
 */
const LINKS: Record<string, Record<Purpose, Record<string, Link[]>>> = {
  postshiba: {
    receive: {
      api_key: [POSTSHIBA, { labelKey: 'mail.mobileSettings.providerLinks.receivingGuide', href: 'https://www.postshiba.com/docs/dashboard/receiving/get-email-content' }],
      webhook_secret: [POSTSHIBA_SIGNATURES],
    },
    send: {
      host: [POSTSHIBA],
      webhook_secret: [POSTSHIBA_SIGNATURES],
    },
  },
  cloudflare: {
    receive: {
      '': [
        { labelKey: 'mail.mobileSettings.providerLinks.emailRouting', href: 'https://dash.cloudflare.com/?to=/:account/:zone/email/routing' },
        { labelKey: 'mail.mobileSettings.providerLinks.emailWorkersGuide', href: 'https://developers.cloudflare.com/email-routing/email-workers/' },
      ],
    },
    send: {
      '': [{ labelKey: 'mail.mobileSettings.providerLinks.emailServiceGuide', href: 'https://developers.cloudflare.com/email-service/' }],
      api_token: [{ labelKey: 'mail.mobileSettings.providerLinks.apiTokens', href: 'https://dash.cloudflare.com/profile/api-tokens' }],
    },
  },
  postmark: {
    receive: {
      '': [POSTMARK_SERVERS, { labelKey: 'mail.mobileSettings.providerLinks.inboundGuide', href: 'https://postmarkapp.com/developer/user-guide/inbound/configure-an-inbound-server' }],
    },
    send: {
      '': [{ labelKey: 'mail.mobileSettings.providerLinks.smtpGuide', href: 'https://postmarkapp.com/developer/user-guide/send-email-with-smtp' }],
      server_token: [POSTMARK_SERVERS],
    },
  },
  mailgun: {
    receive: {
      '': [{ labelKey: 'mail.mobileSettings.providerLinks.receivingRoutesGuide', href: 'https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/receive-http' }],
      signing_key: [MAILGUN, MAILGUN_SIGNING],
    },
    send: {
      api_key: [MAILGUN],
      webhook_signing_key: [MAILGUN_SIGNING],
    },
  },
  resend: {
    receive: {
      api_key: [RESEND_KEYS],
      webhook_secret: [RESEND_WEBHOOKS, { labelKey: 'mail.mobileSettings.providerLinks.receivingGuide', href: 'https://resend.com/docs/webhooks/emails/received' }],
    },
    send: {
      api_key: [RESEND_KEYS],
      webhook_secret: [RESEND_WEBHOOKS],
    },
  },
  ses: {
    receive: {
      '': [SES_CONSOLE, { labelKey: 'mail.mobileSettings.providerLinks.receivingGuide', href: 'https://docs.aws.amazon.com/ses/latest/dg/receiving-email.html' }],
      access_key_id: [IAM_USERS],
    },
    send: {
      '': [SES_CONSOLE],
      access_key_id: [IAM_USERS],
      topic_arn: [{ labelKey: 'mail.mobileSettings.providerLinks.eventPublishingGuide', href: 'https://docs.aws.amazon.com/ses/latest/dg/monitor-using-event-publishing.html' }],
    },
  },
}

/**
 * Links that open the provider's dashboard pages and guides in the browser: those that help fill `field` (put them
 * under its input), or without `field` those of the provider as a whole. Nothing when there are none.
 */
export function ProviderLinks({ kind, purpose, field = '' }: { kind: string; purpose: Purpose; field?: string }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const links = LINKS[kind]?.[purpose][field] ?? []
  if (links.length === 0) return null
  return (
    <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
      {links.map((link) => (
        <Pressable key={link.href} accessibilityRole="link" accessibilityLabel={t(link.labelKey)} hitSlop={6} onPress={() => void WebBrowser.openBrowserAsync(link.href).catch(() => undefined)} className="flex-row items-center gap-0.5">
          <Text className="font-noto-medium text-[12px] text-primary">{t(link.labelKey)}</Text>
          <Icon name="arrowUpRight" size={12} color={colors.primary} />
        </Pressable>
      ))}
    </View>
  )
}
