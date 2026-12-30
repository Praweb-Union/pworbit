import { DirectboxNotif, TickCircle } from 'reicon-react'
import type { CommandId } from '@/shortcuts/commands'
import { Shortcut } from '@/shortcuts/Shortcut'
import { useTranslation } from '@/lib/i18n'

/** The keys the idle pane teaches: the ones used many times a day. */
const KEYS: Array<{ id: CommandId; labelKey: string }> = [
  { id: 'mail.compose', labelKey: 'mail.web.idle.keyNewMessage' },
  { id: 'mail.down', labelKey: 'mail.web.idle.keyNext' },
  { id: 'mail.up', labelKey: 'mail.web.idle.keyPrevious' },
  { id: 'mail.open', labelKey: 'mail.web.idle.keyOpen' },
  { id: 'mail.reply', labelKey: 'mail.web.actions.reply' },
  { id: 'mail.archive', labelKey: 'mail.web.actions.archive' },
  { id: 'mail.search', labelKey: 'mail.web.idle.keySearch' },
]

/**
 * The reading pane with no conversation open: how much is unread (or that all is read), and the keys that make the
 * list fast. Not a dead "select a conversation".
 */
export function MailIdlePane({ unread, inbox }: { unread: number; inbox: boolean }) {
  const { t } = useTranslation()
  const caughtUp = inbox && unread === 0
  const Icon = caughtUp ? TickCircle : DirectboxNotif
  return (
    <div data-slot="mail-idle" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <div className="flex flex-col items-center gap-2">
        <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-5" />
        </span>
        <p className="m-0 text-sm font-medium text-foreground">
          {caughtUp
            ? t('mail.web.idle.caughtUp')
            : unread > 0
              ? t('mail.web.idle.unread', { count: unread > 999 ? '999+' : unread })
              : t('mail.web.idle.noConversation')}
        </p>
        <p className="m-0 max-w-64 text-xs text-muted-foreground">
          {caughtUp ? t('mail.web.idle.caughtUpHint') : t('mail.web.idle.pickHint')}
        </p>
      </div>
      <dl className="m-0 grid w-full max-w-64 grid-cols-[1fr_auto] gap-x-6 gap-y-2 rounded-xl border bg-card/50 px-4 py-3 text-left text-xs">
        {KEYS.map((key) => (
          <div key={key.id} className="contents">
            <dt className="text-muted-foreground">{t(key.labelKey)}</dt>
            <dd className="m-0 justify-self-end"><Shortcut id={key.id} /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
