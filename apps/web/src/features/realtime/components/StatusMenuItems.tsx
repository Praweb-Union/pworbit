import { Edit, SmileCircle, Xmark } from 'reicon-react'
import type { Presence } from '@orbit/api/generated/types.gen'
import { StatusMark } from '@/components/common/StatusMark'
import { DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useSetStatus } from '@/features/auth/api'
import { useOwnStatus } from '@/features/realtime/useOwnStatus'
import { useTranslation } from '@/lib/i18n'

const PRESENCE_OPTIONS: { value: Presence; labelKey: string; descriptionKey?: string }[] = [
  { value: 'online', labelKey: 'chat.status.presence.online' },
  { value: 'idle', labelKey: 'chat.status.presence.idle' },
  { value: 'dnd', labelKey: 'chat.status.presence.dnd', descriptionKey: 'chat.status.presence.dndDescription' },
  { value: 'invisible', labelKey: 'chat.status.presence.invisible', descriptionKey: 'chat.status.presence.invisibleDescription' },
]

/**
 * The signed-in user's status controls, as items of a `DropdownMenuContent`: the presence choice, then the custom
 * status. The dialog for the custom status belongs to the host (`onEditCustom`), because the menu closes on a click.
 */
export function StatusMenuItems({ onEditCustom }: { onEditCustom: () => void }) {
  const { t } = useTranslation()
  const status = useOwnStatus()
  const setStatus = useSetStatus()
  const custom = { emoji: status.emoji, text: status.text, expires_at: status.expiresAt }
  const hasCustom = status.emoji !== null || status.text !== null

  return (
    <>
      <DropdownMenuRadioGroup aria-label={t('chat.status.label')} value={status.presence} onValueChange={(value) => setStatus.mutate({ presence: value as Presence, ...custom })}>
        {PRESENCE_OPTIONS.map((option) => (
          <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick className="gap-2">
            <StatusMark status={option.value} size={10} className="bg-popover *:bg-popover" />
            <span className="flex min-w-0 flex-col">
              <span>{t(option.labelKey)}</span>
              {option.descriptionKey ? <span className="text-xs text-muted-foreground">{t(option.descriptionKey)}</span> : null}
            </span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onEditCustom}>
        {hasCustom ? <Edit /> : <SmileCircle />}
        {hasCustom ? t('chat.status.editCustom') : t('chat.status.setCustom')}
      </DropdownMenuItem>
      {hasCustom ? (
        <DropdownMenuItem onClick={() => setStatus.mutate({ presence: status.presence, emoji: null, text: null, expires_at: null })}>
          <Xmark />
          {t('chat.status.clearCustom')}
        </DropdownMenuItem>
      ) : null}
    </>
  )
}
