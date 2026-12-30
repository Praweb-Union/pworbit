import { useTranslation } from '@/lib/i18n'
import type { CommandId } from '@/shortcuts/commands'
import { Shortcut, ShortcutKeys } from '@/shortcuts/Shortcut'

const HINTS: { ids: CommandId[]; labelKey: string }[] = [
  { ids: ['pull.nextFile', 'pull.prevFile'], labelKey: 'tasks.pulls.hintFiles' },
  { ids: ['pull.nextThread', 'pull.prevThread'], labelKey: 'tasks.pulls.hintThreads' },
  { ids: ['pull.toggleViewed'], labelKey: 'tasks.pulls.hintViewed' },
  { ids: ['pull.comment'], labelKey: 'tasks.pulls.hintComment' },
  { ids: ['pull.review'], labelKey: 'tasks.pulls.hintReview' },
]

/** The few keys that make a review fast, always in sight on a wide screen. */
export function PullKeyHints() {
  const { t } = useTranslation()
  return <footer aria-label={t('tasks.pulls.keyboardShortcuts')} className="flex h-8 shrink-0 items-center gap-4 border-t px-3 text-[11px] text-muted-foreground max-[899px]:hidden">
    {HINTS.map((hint) => <span key={hint.labelKey} className="flex items-center gap-1.5">{hint.ids.map((id) => <Shortcut key={id} id={id} />)}{t(hint.labelKey)}</span>)}
    <span className="ml-auto flex items-center gap-1.5"><ShortcutKeys keys="Escape" />{t('tasks.pulls.hintClose')}</span>
    <span className="flex items-center gap-1.5"><Shortcut id="help.open" />{t('tasks.pulls.allShortcuts')}</span>
  </footer>
}
