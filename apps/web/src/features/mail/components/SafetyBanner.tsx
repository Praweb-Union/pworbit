import type { ComponentType, ReactNode } from 'react'
import { Danger, DocumentText, ProfileCircle, ShieldCross } from 'reicon-react'
import type { MailMessageView } from '@orbit/api/generated/types.gen'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { useTranslation } from '@/lib/i18n'

const domainOf = (address: string | undefined) => address?.split('@').pop() ?? ''

function Banner({
  kind,
  icon: Icon,
  title,
  variant,
  children,
}: {
  kind: string
  icon: ComponentType<{ className?: string }>
  title: string
  variant?: 'destructive'
  children: ReactNode
}) {
  return (
    <Alert variant={variant} data-kind={kind}>
      <Icon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

/**
 * The warnings over a message (spec §8.3): failed authentication (DMARC), a sender that uses a member's name, a
 * message from outside that joined a conversation started inside, and a message that could not
 * be read in full.
 */
export function SafetyBanner({ message }: { message: MailMessageView }) {
  const { t } = useTranslation()
  const address = message.from?.address
  const domain = domainOf(address)
  const banners: ReactNode[] = []
  if (message.auth.dmarc === 'fail') {
    banners.push(
      <Banner key="auth" kind="auth" icon={ShieldCross} variant="destructive" title={t('mail.web.safety.authTitle')}>
        {t('mail.web.safety.authDescription', { domain: domain || t('mail.web.safety.aDomain') })}
      </Banner>,
    )
  }
  if (message.lookalike_member) {
    banners.push(
      <Banner key="lookalike" kind="lookalike" icon={ProfileCircle} variant="destructive" title={t('mail.web.safety.lookalikeTitle')}>
        {t('mail.web.safety.lookalikeDescription', {
          member: message.lookalike_member,
          address: address ?? t('mail.web.safety.thisAddress'),
        })}
      </Banner>,
    )
  }
  if (message.external) {
    banners.push(
      <Banner key="joined" kind="joined" icon={Danger} title={t('mail.web.safety.joinedTitle')}>
        {t('mail.web.safety.joinedDescription')}
      </Banner>,
    )
  }
  if (message.warning) {
    banners.push(
      <Banner key="warning" kind="warning" icon={DocumentText} title={t('mail.web.safety.plainTitle')}>
        {message.warning === 'limit' ? t('mail.web.safety.limit') : t('mail.web.safety.unreadable')}
      </Banner>,
    )
  }
  if (banners.length === 0) return null
  return <div className="mt-3 flex flex-col gap-2">{banners}</div>
}
