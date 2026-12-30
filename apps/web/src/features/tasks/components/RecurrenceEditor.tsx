import { useState } from 'react'
import type { TaskRecurrence, TaskRecurrenceBase, TaskRecurrenceFrequency } from '@orbit/api/generated/types.gen'
import {
  DEFAULT_RECURRENCE,
  MAX_RECURRENCE_INTERVAL,
  normalizeRecurrence,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_WEEKDAYS,
  recurrenceUnit,
} from '@orbit/api/recurrence'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { InfoTip } from '@/components/common/InfoTip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslation } from '@/lib/i18n'

/**
 * The repeat rule of a task, edited as a draft: Save sends it, Stop repeating removes it. Weekdays show only for a
 * weekly rule counted from the due date, the one rule they apply to.
 */
export function RecurrenceEditor({ value, onSave, onStop }: {
  value: TaskRecurrence | null | undefined
  onSave: (rule: TaskRecurrence) => void
  onStop: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<TaskRecurrence>(value ?? DEFAULT_RECURRENCE)
  const [intervalText, setIntervalText] = useState(String(draft.interval))
  const update = (changes: Partial<TaskRecurrence>) => setDraft((current) => normalizeRecurrence({ ...current, ...changes }))
  const frequencies = RECURRENCE_FREQUENCIES.map((frequency) => ({ value: frequency, label: recurrenceUnit(frequency, draft.interval) }))
  const showsWeekdays = draft.frequency === 'weekly' && draft.base === 'due'
  return (
    <form
      className="flex w-72 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(draft)
      }}
    >
      <div className="flex items-center gap-2 text-sm">
        <span>{t('tasks.task.recurrenceEvery')}</span>
        <Input
          aria-label={t('tasks.task.recurrenceInterval')}
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_RECURRENCE_INTERVAL}
          className="w-16"
          value={intervalText}
          onChange={(event) => {
            setIntervalText(event.target.value)
            const count = Number(event.target.value)
            if (Number.isFinite(count) && count >= 1) update({ interval: count })
          }}
          onBlur={() => setIntervalText(String(draft.interval))}
        />
        <Select items={frequencies} value={draft.frequency} onValueChange={(next) => next && update({ frequency: next as TaskRecurrenceFrequency })}>
          <SelectTrigger aria-label={t('tasks.task.recurrenceFrequency')} className="flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {frequencies.map((option) => (
              <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {showsWeekdays ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t('tasks.task.recurrenceOn')}</span>
          <ToggleGroup
            aria-label={t('tasks.task.recurrenceWeekdays')}
            variant="outline"
            size="sm"
            spacing={0}
            multiple
            value={draft.weekdays}
            onValueChange={(days: string[]) => update({ weekdays: days as TaskRecurrence['weekdays'] })}
          >
            {RECURRENCE_WEEKDAYS.map((day) => (
              <ToggleGroupItem key={day.value} value={day.value} aria-label={day.label} className="w-8 px-0 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80">
                {day.letter}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
          {t('tasks.task.recurrenceNextDateFrom')} <InfoTip text={t('tasks.task.recurrenceBaseHelp')} size={12} />
        </span>
        <ToggleGroup
          aria-label={t('tasks.task.recurrenceNextDateFrom')}
          variant="outline"
          size="sm"
          spacing={0}
          value={[draft.base]}
          onValueChange={(next: string[]) => {
            const base = next.at(-1) as TaskRecurrenceBase | undefined
            if (base) update({ base })
          }}
        >
          <ToggleGroupItem value="due" className="aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80">{t('tasks.task.recurrenceDueDate')}</ToggleGroupItem>
          <ToggleGroupItem value="completion" className="aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/80">{t('tasks.task.recurrenceCompletionDate')}</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="flex items-center justify-between gap-2">
        {value ? (
          <Button type="button" variant="ghost" size="sm" className="-ml-2 text-destructive hover:text-destructive" onClick={onStop}>
            {t('tasks.task.stopRepeating')}
          </Button>
        ) : <span />}
        <Button type="submit" size="sm">{value ? t('tasks.task.save') : t('tasks.task.repeat')}</Button>
      </div>
    </form>
  )
}
