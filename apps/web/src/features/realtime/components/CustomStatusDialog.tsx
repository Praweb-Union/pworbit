import { useId, useState } from 'react'
import { SmileCircle } from 'reicon-react'
import { Emoji } from '@/components/common/Emoji'
import { EmojiPicker } from '@/components/common/EmojiPicker'
import { Modal } from '@/components/common/Modal'
import { Button } from '@/components/ui/button'
import { Tip } from '@/components/common/Tip'
import { DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSetStatus } from '@/features/auth/api'
import { useOwnStatus } from '@/features/realtime/useOwnStatus'
import { useTranslation } from '@/lib/i18n'

type ClearAfter = 'keep' | 'never' | '30m' | '1h' | '4h' | 'today'

interface ClearAfterOption {
  value: ClearAfter
  /** Translation key of the label. */
  labelKey: string
  /** Formatted end time of a status that keeps its current end. */
  time?: string
}

const CLEAR_AFTER_OPTIONS: ClearAfterOption[] = [
  { value: 'never', labelKey: 'chat.status.clearAfterNever' },
  { value: '30m', labelKey: 'chat.status.clearAfter30m' },
  { value: '1h', labelKey: 'chat.status.clearAfter1h' },
  { value: '4h', labelKey: 'chat.status.clearAfter4h' },
  { value: 'today', labelKey: 'chat.status.clearAfterToday' },
]

const MINUTES: Partial<Record<ClearAfter, number>> = { '30m': 30, '1h': 60, '4h': 240 }

/** When the custom status ends; "Today" is the end of the local day. `keep` leaves the end that is set. */
function clearAfterTime(choice: ClearAfter, current: string | null, now = new Date()): string | null {
  if (choice === 'keep') return current
  if (choice === 'never') return null
  if (choice === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString()
  return new Date(now.getTime() + (MINUTES[choice] ?? 0) * 60_000).toISOString()
}

/**
 * Sets or clears the signed-in user's custom status (emoji, text and when it ends). The presence stays as it is.
 * Callers mount it while it is open.
 */
export function CustomStatusDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const status = useOwnStatus()
  const setStatus = useSetStatus()
  const [emoji, setEmoji] = useState(status.emoji)
  const [text, setText] = useState(status.text ?? '')
  // A status that already has an end keeps it unless the user picks another one.
  const [options] = useState<ClearAfterOption[]>(() =>
    status.expiresAt
      ? [{
          value: 'keep',
          labelKey: 'chat.status.clearAfterKeep',
          time: new Date(status.expiresAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
        }, ...CLEAR_AFTER_OPTIONS]
      : CLEAR_AFTER_OPTIONS,
  )
  const items = options.map((option) => ({
    value: option.value,
    label: option.time === undefined ? t(option.labelKey) : t(option.labelKey, { time: option.time }),
  }))
  const [clearAfter, setClearAfter] = useState<ClearAfter>(options[0].value)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const textId = useId()
  const hadCustom = status.emoji !== null || status.text !== null

  const save = (custom: { emoji: string | null; text: string | null; expires_at: string | null }) => {
    if (setStatus.isPending) return
    // a failure keeps the dialog and what was typed; the mutation says what went wrong
    setStatus.mutate({ presence: status.presence, ...custom }, { onSuccess: onClose })
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = text.trim() || null
    const empty = emoji === null && trimmed === null
    save({ emoji, text: trimmed, expires_at: empty ? null : clearAfterTime(clearAfter, status.expiresAt) })
  }

  return (
    <Modal title={t('chat.status.dialogTitle')} onClose={onClose} className="sm:max-w-md" dismissible={!setStatus.isPending}>
      <form className="grid gap-4" onSubmit={submit}>
        <Field>
          <FieldLabel htmlFor={textId}>{t('chat.status.label')}</FieldLabel>
          <div className="flex items-center gap-2">
            <Popover open={emojiOpen} onOpenChange={setEmojiOpen} modal={false}>
              <Tip label={emoji ? t('chat.status.changeEmoji') : t('chat.status.addEmoji')}>
                <PopoverTrigger render={<Button type="button" variant="outline" size="icon" aria-label={emoji ? t('chat.status.changeEmoji') : t('chat.status.addEmoji')} />}>
                  {emoji ? <Emoji value={emoji} /> : <SmileCircle className="text-muted-foreground" />}
                </PopoverTrigger>
              </Tip>
              <PopoverContent align="start" className="w-auto gap-0 p-0">
                <EmojiPicker
                  onPick={(picked) => {
                    setEmoji(picked)
                    setEmojiOpen(false)
                  }}
                  onRemove={
                    emoji
                      ? () => {
                          setEmoji(null)
                          setEmojiOpen(false)
                        }
                      : undefined
                  }
                />
              </PopoverContent>
            </Popover>
            <Input
              id={textId}
              autoFocus
              className="min-w-0 flex-1"
              maxLength={100}
              placeholder={t('chat.status.placeholder')}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
        </Field>
        <Field>
          <FieldLabel>{t('chat.status.clearAfter')}</FieldLabel>
          <Select items={items} value={clearAfter} onValueChange={(value) => setClearAfter(value as ClearAfter)}>
            <SelectTrigger aria-label={t('chat.status.clearAfter')} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={!hadCustom || setStatus.isPending} onClick={() => save({ emoji: null, text: null, expires_at: null })}>
            {t('chat.status.clear')}
          </Button>
          <Button type="submit" disabled={setStatus.isPending || (!hadCustom && emoji === null && !text.trim())}>
            {t('chat.status.save')}
          </Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}
