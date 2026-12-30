import { useState } from 'react'
import { SmileCircle } from 'reicon-react'
import { Emoji } from '@/components/common/Emoji'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { i18n, useTranslation } from '@/lib/i18n'
import type { Message } from '../../api/types'
import { useMessageList } from './messageListContext'

/** "Ada, Grace and you". */
function reactorNames(userIds: readonly string[], nameOf: (id: string) => string, currentUserId: string | null): string {
  const names = userIds.filter((id) => id !== currentUserId).map(nameOf)
  if (currentUserId && userIds.includes(currentUserId)) {
    names.push(names.length > 0 ? i18n.t('chat.messages.reactorYou') : i18n.t('chat.messages.reactorYouOnly'))
  }
  if (names.length <= 1) return names.join('')
  if (names.length === 2) return i18n.t('chat.messages.reactorsTwo', { first: names[0], second: names[1] })
  return i18n.t('chat.messages.reactorsMany', { rest: names.slice(0, -1).join(', '), last: names[names.length - 1] })
}

/** Reaction chips under a message. The user's own reaction is tinted pink; the tooltip names who reacted. */
export function MessageReactions({ message }: { message: Message }) {
  const { t } = useTranslation()
  const { currentUserId, people, react, openPicker } = useMessageList()
  // Chips that were there when the row appeared do not animate; one added later scales in.
  const [initial] = useState(() => new Set(message.reactions.map((reaction) => reaction.emoji)))
  if (message.reactions.length === 0 || message.deleted) return null

  return (
    <div data-slot="message-reactions" className="mt-1 flex flex-wrap gap-1">
      {message.reactions.map((reaction) => {
        const own = currentUserId !== null && reaction.userIds.includes(currentUserId)
        const names = reactorNames(reaction.userIds, (id) => people.byId.get(id)?.name ?? t('chat.messages.unknownName'), currentUserId)
        return (
          <Tooltip key={reaction.emoji}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  data-slot="reaction"
                  data-own={own ? '' : undefined}
                  data-new={initial.has(reaction.emoji) ? undefined : ''}
                  aria-pressed={own}
                  aria-label={t('chat.messages.reactionAria', { emoji: reaction.emoji, count: reaction.userIds.length, names })}
                  className="inline-flex h-6 min-w-10 items-center justify-center gap-1 rounded-full border border-border bg-muted/50 px-2 text-xs font-medium text-muted-foreground tabular-nums outline-none transition-[scale] duration-[120ms] ease-out animation-duration-150 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] data-new:animate-in data-new:fade-in-0 data-new:zoom-in-90 data-own:border-primary/40 data-own:bg-primary/10 data-own:text-foreground hover-fine:not-data-own:hover:bg-muted"
                  onClick={() => react(message, reaction.emoji)}
                />
              }
            >
              <Emoji value={reaction.emoji} />
              {reaction.userIds.length}
            </TooltipTrigger>
            <TooltipContent>
              {t('chat.messages.reactedWith', { names, emoji: reaction.emoji })}
            </TooltipContent>
          </Tooltip>
        )
      })}
      {/* Add a reaction without the hover toolbar, as in Discord: shown while the pointer is on the row, always on touch. */}
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              data-slot="reaction-add"
              aria-label={t('chat.messages.addReaction')}
              aria-haspopup="dialog"
              className="invisible inline-flex h-6 w-9 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground outline-none transition-[scale] duration-[120ms] ease-out group-has-[:focus-visible]/message:visible focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] pointer-coarse:visible group-data-menu-open/message:visible hover-fine:group-hover/message:visible hover-fine:hover:bg-muted hover-fine:hover:text-foreground"
              onClick={(event) => openPicker(message, event.currentTarget, 'start')}
            />
          }
        >
          <SmileCircle className="size-4" />
        </TooltipTrigger>
        <TooltipContent>{t('chat.messages.addReaction')}</TooltipContent>
      </Tooltip>
    </div>
  )
}
