import { useNavigate } from 'react-router'
import { PauseCircle } from 'reicon-react'
import type { MailMeMailbox } from '@orbit/api/generated/types.gen'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/lib/i18n'

/**
 * Over the thread list when a mailbox in view is suspended: it refuses new mail, and the mail already in it stays
 * readable. Managers get the way to resume it; members learn whom to ask.
 */
export function MailboxNotice({ mailboxes, canManage }: { mailboxes: MailMeMailbox[]; canManage: boolean }) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const suspended = mailboxes.filter((mailbox) => mailbox.status === 'suspended')
  if (suspended.length === 0) return null
  const [first] = suspended
  const one = suspended.length === 1
  return (
    <Alert data-slot="mailbox-notice">
      <PauseCircle />
      <AlertTitle>
        {one
          ? t('mail.web.notice.suspendedOne', { name: first.name })
          : t('mail.web.notice.suspendedMany', { count: suspended.length })}
      </AlertTitle>
      <AlertDescription>
        {one && first.primary_address
          ? t('mail.web.notice.refusedAddress', { address: first.primary_address })
          : t('mail.web.notice.refusedThem')}
        {canManage ? null : ` ${t('mail.web.notice.askAdmin')}`}
      </AlertDescription>
      {canManage ? (
        <AlertAction>
          <Button size="sm" variant="outline" onClick={() => navigate('/settings/mail/mailboxes')}>
            {t('mail.web.notice.resume')}
          </Button>
        </AlertAction>
      ) : null}
    </Alert>
  )
}
