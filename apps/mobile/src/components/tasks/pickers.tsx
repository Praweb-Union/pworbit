/**
 * The contents of the task sheets: each picker renders its rows into the one `Sheet` of its screen. Shared by the
 * task detail page and the New task dialog.
 */
import { router } from 'expo-router'
import { type ReactNode, useState } from 'react'
import { Platform, Pressable, View } from 'react-native'

import type { Person } from '../../data/chat'
import type { TaskRecurrence, TaskRecurrenceBase, TaskRecurrenceFrequency } from '@orbit/api/generated/types.gen'
import { DEFAULT_RECURRENCE, MAX_RECURRENCE_INTERVAL, normalizeRecurrence, RECURRENCE_FREQUENCIES, RECURRENCE_WEEKDAYS, recurrenceUnit } from '@orbit/api/recurrence'

import type { LabelRecord, StatusRecord, TaskRecord } from '../../data/orbit'
import { canInProject } from '../../data/permissions'
import {
  cycleDates,
  cycleLabel,
  cyclesForPicker,
  cycleTiming,
  DEFAULT_DUE_TIME,
  dayAfter,
  dueOn,
  type DueRange,
  dueWeek,
  ESTIMATE_CHOICES,
  estimateLabel,
  identifier,
  LABEL_PALETTE,
  labelChoices,
  nextLabelColor,
  PRIORITY_CHOICES,
  PRIORITY_LABEL,
  type Priority,
  progressLabel,
  projectLabels,
  sortMilestones,
  sourceValue,
  taskCandidates,
  timeOf,
  toggleId,
} from '../../data/tasks'
import { useCreateLabel, useTaskSearch } from '../../hooks/tasks'
import { useOrbit } from '../../orbit-context'
import { useCycles, useLabels, useMilestones, useProjects, useStatuses } from '../../queries'
import { useTheme } from '../../theme'
import { useTranslation } from '../../i18n'
import { Avatar, Button, Icon, IconButton, type IconName, Input, LabelTip, PriorityIcon, StatusIcon, Text } from '../../ui'
import { Segmented } from '../settings/Shell'
import { DayPicker } from './DayPicker'
import { SheetList, SheetNote, SheetRow, SheetSearch } from './Sheet'

export function PriorityChoices({ value, onSelect }: { value: string; onSelect: (priority: Priority) => void }) {
  return (
    <SheetList>
      {PRIORITY_CHOICES.map((priority) => (
        <SheetRow key={priority} label={PRIORITY_LABEL[priority]} leading={<PriorityIcon priority={priority} />} checked={priority === value} onPress={() => onSelect(priority)} />
      ))}
    </SheetList>
  )
}

export function StatusChoices({ statuses, value, onSelect }: { statuses: readonly StatusRecord[]; value: string | undefined; onSelect: (statusId: string) => void }) {
  return (
    <SheetList>
      {statuses.map((status) => (
        <SheetRow key={status.id} label={status.name} leading={<StatusIcon status={status} />} checked={status.id === value} onPress={() => onSelect(status.id)} />
      ))}
    </SheetList>
  )
}

/** Opens the project's settings from an empty milestone or cycle picker. */
function SettingsLink({ projectId, onOpen }: { projectId: string; onOpen: () => void }) {
  const { t } = useTranslation()
  return (
    <SheetRow
      label={t('tasks.mobile.openProjectSettings')}
      icon="settings"
      onPress={() => {
        onOpen()
        router.push(`/tasks/settings/${projectId}`)
      }}
    />
  )
}

/** The project's milestones in their order, with their progress, and No milestone. One tap picks and closes. */
export function MilestoneChoices({ projectId, value, onSelect, onOpenSettings }: { projectId: string; value: string | null; onSelect: (milestoneId: string | null) => void; /** Offers project settings when the list is empty (not in the New task dialog, which would lose its draft). */ onOpenSettings?: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const milestones = useMilestones(projectId)
  const rows = sortMilestones(milestones.data ?? [])
  return (
    <SheetList>
      {rows.map((milestone) => (
        <SheetRow
          key={milestone.id}
          label={milestone.name}
          subtitle={progressLabel(milestone)}
          leading={<Icon name="target" size={18} color={colors.mutedForeground} />}
          checked={milestone.id === value}
          onPress={() => onSelect(milestone.id)}
        />
      ))}
      {value ? <SheetRow label={t('tasks.mobile.noMilestone')} icon="close" onPress={() => onSelect(null)} /> : null}
      {milestones.isPending ? <SheetNote>{t('tasks.mobile.loadingMilestones')}</SheetNote> : null}
      {milestones.isError ? <SheetNote tone="destructive">{t('tasks.mobile.loadMilestonesFailedShort')}</SheetNote> : null}
      {milestones.isSuccess && rows.length === 0 ? (
        <>
          <SheetNote>{t('tasks.mobile.noMilestonesPicker')}</SheetNote>
          {onOpenSettings ? <SettingsLink projectId={projectId} onOpen={onOpenSettings} /> : null}
        </>
      ) : null}
    </SheetList>
  )
}

/** The project's cycles, the current one first and marked, then the upcoming and past ones, and No cycle. */
export function CycleChoices({ projectId, value, onSelect, onOpenSettings }: { projectId: string; value: string | null; onSelect: (cycleId: string | null) => void; onOpenSettings?: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const cycles = useCycles(projectId)
  const now = new Date()
  const rows = cyclesForPicker(cycles.data ?? [], now)
  return (
    <SheetList>
      {rows.map((cycle) => {
        const timing = cycleTiming(cycle, now)
        return (
          <SheetRow
            key={cycle.id}
            label={timing === 'current' ? t('tasks.mobile.cycleCurrentLabel', { cycle: cycleLabel(cycle) }) : cycleLabel(cycle)}
            subtitle={timing === 'past' ? t('tasks.mobile.cycleEndedLabel', { dates: cycleDates(cycle) }) : cycleDates(cycle)}
            leading={<Icon name="refresh" size={18} color={timing === 'current' ? colors.primary : colors.mutedForeground} />}
            checked={cycle.id === value}
            onPress={() => onSelect(cycle.id)}
          />
        )
      })}
      {value ? <SheetRow label={t('tasks.mobile.noCycle')} icon="close" onPress={() => onSelect(null)} /> : null}
      {cycles.isPending ? <SheetNote>{t('tasks.mobile.loadingCycles')}</SheetNote> : null}
      {cycles.isError ? <SheetNote tone="destructive">{t('tasks.mobile.loadCyclesFailedShort')}</SheetNote> : null}
      {cycles.isSuccess && rows.length === 0 ? (
        <>
          <SheetNote>{t('tasks.mobile.noCyclesPicker')}</SheetNote>
          {onOpenSettings ? <SettingsLink projectId={projectId} onOpen={onOpenSettings} /> : null}
        </>
      ) : null}
    </SheetList>
  )
}

/** The estimate points, a value set elsewhere (an import's 4) at the top, and No estimate. */
export function EstimateChoices({ value, onSelect }: { value: number | null; onSelect: (estimate: number | null) => void }) {
  const { t } = useTranslation()
  const choices = value !== null && !ESTIMATE_CHOICES.includes(value) ? [value, ...ESTIMATE_CHOICES] : ESTIMATE_CHOICES
  return (
    <SheetList>
      {choices.map((points) => (
        <SheetRow key={points} label={estimateLabel(points)} icon="chart" checked={points === value} onPress={() => onSelect(points)} />
      ))}
      {value !== null ? <SheetRow label={t('tasks.mobile.noEstimate')} icon="close" onPress={() => onSelect(null)} /> : null}
    </SheetList>
  )
}

/** The workspace members with a check each: every tap changes the assignees and the sheet stays open. */
export function PeopleChoices({ people, value, onChange }: { people: readonly Person[]; value: readonly string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const shown = people.filter((person) => !needle || person.name.toLowerCase().includes(needle))
  return (
    <>
      <SheetSearch value={query} onChange={setQuery} placeholder={t('tasks.mobile.changeAssigneesPlaceholder')} />
      <SheetList>
        {shown.map((person) => (
          <SheetRow key={person.id} label={person.name} leading={<Avatar id={person.id} name={person.name} size={20} />} checked={value.includes(person.id)} onPress={() => onChange(toggleId(value, person.id))} />
        ))}
        {shown.length === 0 ? <SheetNote>{t('tasks.mobile.noMembersMatch')}</SheetNote> : null}
      </SheetList>
    </>
  )
}

/**
 * The project's labels with a check each, like the web's label picker: the labels the task had when the sheet
 * opened come first, a name no label has becomes a "Create" row with the palette under it (preset to the colour
 * the project uses least), and the new label is added at once. Creating needs `projects.manage` in the project; without
 * it the sheet only picks existing labels.
 */
export function LabelChoices({ projectId, value, onChange }: { projectId: string; value: readonly string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const labels = useLabels()
  const create = useCreateLabel()
  const { workspace } = useOrbit()
  const canCreate = canInProject(workspace, 'projects.manage', projectId)
  const [pinned] = useState(value)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string>()
  const all = labels.data ?? []
  const choices = labelChoices(all, projectId, query, pinned)
  const rows = choices.rows
  const name = canCreate ? choices.create : null
  const color = picked ?? nextLabelColor(projectLabels(all, projectId))
  const own = projectLabels(all, projectId)
  const toggle = (id: string) => {
    if (!create.isPending) onChange(toggleId(value, id))
  }
  const add = () => {
    if (!name || create.isPending) return
    create.mutate(
      { projectId, name, color },
      {
        onSuccess: (label) => {
          onChange(value.includes(label.id) ? [...value] : [...value, label.id])
          setQuery('')
          setPicked(undefined)
        },
      },
    )
  }
  return (
    <>
      <SheetSearch value={query} onChange={setQuery} placeholder={own.length > 0 || !canCreate ? t('tasks.mobile.changeLabelsPlaceholder') : t('tasks.mobile.newLabelNamePlaceholder')} />
      <SheetList>
        {rows.map((label) => (
          <SheetRow key={label.id} label={label.name} leading={<Dot color={label.color} />} checked={value.includes(label.id)} onPress={() => toggle(label.id)} />
        ))}
        {name ? (
          <>
            <SheetRow label={t('tasks.mobile.createLabelRow', { action: create.isPending ? t('tasks.mobile.creatingVerb') : t('tasks.mobile.createVerb'), name })} leading={<Icon name="plus" size={18} color={colors.mutedForeground} />} onPress={add} />
            <Swatches value={color} onChange={setPicked} />
          </>
        ) : null}
        {own.length === 0 && !query.trim() ? <SheetNote>{canCreate ? t('tasks.mobile.noLabelsTypeToCreate') : t('tasks.mobile.noLabelsYet')}</SheetNote> : null}
        {query.trim() && rows.length === 0 && !name ? <SheetNote>{t('tasks.mobile.noLabelsMatch')}</SheetNote> : null}
        {create.isError ? <SheetNote tone="destructive">{t('tasks.mobile.labelCreateFailed')}</SheetNote> : null}
      </SheetList>
    </>
  )
}

/** The label palette as round swatches; the chosen one wears a ring in its own colour. */
export function Swatches({ value, onChange, label, className = 'px-4 pt-1 pb-3' }: { value: string; onChange: (color: string) => void; label?: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label ?? t('tasks.mobile.labelColor')} className={`flex-row flex-wrap gap-2.5 ${className}`}>
      {LABEL_PALETTE.map((swatch) => {
        const checked = swatch.color === value
        return (
          <Pressable
            key={swatch.color}
            accessibilityRole="radio"
            accessibilityLabel={swatch.name}
            accessibilityState={{ checked }}
            hitSlop={4}
            onPress={() => onChange(swatch.color)}
            className="size-6.5 rounded-full items-center justify-center border-[1.5px]" style={{ borderColor: checked ? swatch.color : 'transparent' }}
          >
            <View className="size-4.5 rounded-full" style={{ backgroundColor: swatch.color }} />
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * Another task to pick (parent, relation, duplicate target): recently updated tasks, or the server search as the
 * user types. `excludeDuplicates` leaves out tasks that are duplicates themselves.
 */
export function TaskChoices({ excludeIds, excludeDuplicates = false, onSelect }: { excludeIds: readonly string[]; excludeDuplicates?: boolean; onSelect: (task: TaskRecord) => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const search = useTaskSearch(query, true)
  const projects = useProjects()
  const statuses = useStatuses()
  const duplicateStatusIds = excludeDuplicates ? (statuses.data ?? []).filter((status) => status.category === 'duplicate').map((status) => status.id) : undefined
  const candidates = taskCandidates(search.data ?? [], projects.data ?? [], { query, excludeIds, duplicateStatusIds })
  return (
    <>
      <SheetSearch value={query} onChange={setQuery} placeholder={t('tasks.mobile.searchTasksPlaceholder')} autoFocus={Platform.OS !== 'web'} />
      <SheetList>
        {candidates.map((task) => (
          <SheetRow
            key={task.id}
            label={task.title || t('tasks.mobile.untitled')}
            subtitle={`${identifier(task, projects.data ?? [])} · ${projects.data?.find((project) => project.id === task.project_id)?.name ?? ''}`}
            leading={<StatusIcon status={statuses.data?.find((status) => status.id === task.status_id)} />}
            onPress={() => onSelect(task)}
          />
        ))}
        {candidates.length === 0 ? <SheetNote>{search.isFetching || search.isPending ? t('tasks.mobile.searching') : search.isError ? t('tasks.mobile.taskSearchFailed') : t('tasks.mobile.noMatchingTasks')}</SheetNote> : null}
      </SheetList>
    </>
  )
}

/**
 * The due date at phone size: Today, Tomorrow, the web's This week / Next week shortcuts, a day from the system
 * calendar, and No due date. A pick keeps the time the task had (else 09:00) and closes the sheet.
 */
export function DueDateChoices({ dueAt, onChange }: { dueAt: string | null | undefined; onChange: (due: DueRange | null) => void }) {
  const { t } = useTranslation()
  const [picking, setPicking] = useState(false)
  const time = dueAt ? timeOf(new Date(dueAt)) : DEFAULT_DUE_TIME
  const now = new Date()
  const rows: { key: string; label: string; icon: IconName; due: () => DueRange }[] = [
    { key: 'today', label: t('tasks.mobile.today'), icon: 'calendar', due: () => dueOn(dayAfter(now, 0), time) },
    { key: 'tomorrow', label: t('tasks.mobile.tomorrow'), icon: 'calendar', due: () => dueOn(dayAfter(now, 1), time) },
    { key: 'week', label: t('tasks.mobile.thisWeek'), icon: 'calendarTick', due: () => dueWeek(0, time, now) },
    { key: 'next', label: t('tasks.mobile.nextWeek'), icon: 'calendarTick', due: () => dueWeek(1, time, now) },
  ]
  return (
    <SheetList>
      {rows.map((row) => (
        <SheetRow key={row.key} label={row.label} icon={row.icon} onPress={() => onChange(row.due())} />
      ))}
      <SheetRow label={t('tasks.mobile.pickDate')} icon="calendar" checked={picking} onPress={() => setPicking((value) => !value)} />
      {picking ? <DayPicker value={dueAt ? new Date(dueAt) : now} onPick={(day) => onChange(dueOn(day, time))} onCancel={() => setPicking(false)} /> : null}
      {dueAt ? <SheetRow label={t('tasks.mobile.noDueDate')} icon="close" onPress={() => onChange(null)} /> : null}
    </SheetList>
  )
}

/** The web's Repeat popover: the rule is a draft until Save (or Repeat); Stop repeating removes it. */
export function RecurrenceForm({ value, onSave, onStop }: { value: TaskRecurrence | null | undefined; onSave: (rule: TaskRecurrence) => void; onStop: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const [draft, setDraft] = useState<TaskRecurrence>(value ?? DEFAULT_RECURRENCE)
  const update = (changes: Partial<TaskRecurrence>) => setDraft((current) => normalizeRecurrence({ ...current, ...changes }))
  const unit = recurrenceUnit(draft.frequency, draft.interval)
  return (
    <View className="px-4 pb-2 gap-4">
      <View className="flex-row items-center gap-2">
        <Text className="font-noto-medium text-[13px]">{t('tasks.mobile.every')}</Text>
        <IconButton icon="minus" label={t('tasks.mobile.fewer')} size={32} disabled={draft.interval <= 1} onPress={() => update({ interval: draft.interval - 1 })} />
        <Text accessibilityLabel={t('tasks.mobile.intervalA11y', { count: draft.interval })} className="min-w-8 text-center font-noto-semibold text-[15px] tabular-nums">{draft.interval}</Text>
        <IconButton icon="plus" label={t('tasks.mobile.more')} size={32} disabled={draft.interval >= MAX_RECURRENCE_INTERVAL} onPress={() => update({ interval: draft.interval + 1 })} />
        <Text className="font-noto-medium text-[13px]">{unit}</Text>
      </View>
      <Segmented<TaskRecurrenceFrequency>
        label={t('tasks.mobile.frequency')}
        value={draft.frequency}
        options={RECURRENCE_FREQUENCIES.map((frequency) => ({ value: frequency, label: capitalize(recurrenceUnit(frequency, 1)) }))}
        onChange={(frequency) => update({ frequency })}
      />
      {draft.frequency === 'weekly' && draft.base === 'due' ? (
        <View className="gap-2">
          <Text className="font-noto-medium text-[12px] text-muted-foreground">{t('tasks.mobile.on')}</Text>
          <View accessibilityRole="none" className="flex-row gap-1.5">
            {RECURRENCE_WEEKDAYS.map((day) => {
              const selected = draft.weekdays.includes(day.value)
              return (
                <Pressable
                  key={day.value}
                  accessibilityRole="checkbox"
                  accessibilityLabel={day.label}
                  accessibilityState={{ checked: selected }}
                  onPress={() => update({ weekdays: selected ? draft.weekdays.filter((item) => item !== day.value) : [...draft.weekdays, day.value] })}
                  className={`size-9 items-center justify-center rounded-lg border ${selected ? 'border-primary bg-primary' : 'border-input'}`}
                >
                  <Text className="font-noto-medium text-[13px]" style={{ color: selected ? colors.primaryForeground : colors.foreground }}>{day.letter}</Text>
                </Pressable>
              )
            })}
          </View>
        </View>
      ) : null}
      <View className="gap-2">
        <LabelTip label={t('tasks.mobile.nextDateFrom')} text={t('tasks.mobile.recurrenceBaseHelp')} className="font-noto-medium text-[12px] text-muted-foreground" />
        <Segmented<TaskRecurrenceBase>
          label={t('tasks.mobile.nextDateFrom')}
          value={draft.base}
          options={[
            { value: 'due', label: t('tasks.mobile.dueDate') },
            { value: 'completion', label: t('tasks.mobile.completionDate') },
          ]}
          onChange={(base) => update({ base })}
        />
      </View>
      <View className="flex-row justify-end gap-2">
        {value ? <Button label={t('tasks.mobile.stopRepeating')} variant="ghost" onPress={onStop} /> : null}
        <Button label={value ? t('tasks.mobile.save') : t('tasks.mobile.repeat')} onPress={() => onSave(draft)} />
      </View>
    </View>
  )
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The source URL form of the web's "Add source" popover: Save sets it, an empty field (or Remove) clears it. */
export function SourceForm({ value, onSave }: { value: string | null | undefined; onSave: (url: string | null) => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(value ?? '')
  return (
    <View className="px-4 pb-2 gap-3">
      <Input
        label={t('tasks.mobile.sourceUrl')}
        value={draft}
        onChangeText={setDraft}
        placeholder={t('tasks.mobile.urlPlaceholder')}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => onSave(sourceValue(draft))}
      />
      <View className="flex-row justify-end gap-2">
        {value ? <Button label={t('tasks.mobile.remove')} variant="ghost" onPress={() => onSave(null)} /> : null}
        <Button label={t('tasks.mobile.save')} onPress={() => onSave(sourceValue(draft))} />
      </View>
    </View>
  )
}

/** Rows that each run an action (the web's dropdown menus). */
export function MenuChoices<K extends string>({ items, onSelect }: { items: readonly { key: K; label: string; icon?: IconName }[]; onSelect: (key: K) => void }) {
  return (
    <SheetList>
      {items.map((item) => (
        <SheetRow key={item.key} label={item.label} icon={item.icon} onPress={() => onSelect(item.key)} />
      ))}
    </SheetList>
  )
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <View className="rounded-full" style={{ width: size, height: size, backgroundColor: color }} />
}

/** A label: the round outline pill with its colour dot, as on the web. */
export function LabelPill({ label, children }: { label: Pick<LabelRecord, 'name' | 'color'>; children?: ReactNode }) {
  return (
    <View className="h-5 flex-row items-center gap-1 px-2 rounded-full border border-input bg-input/30">
      <Dot color={label.color} size={6} />
      <Text numberOfLines={1} className="font-noto-medium text-[12px] leading-[16px]">
        {label.name}
      </Text>
      {children}
    </View>
  )
}
