import { useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, View } from 'react-native'
import { showsTaskProperty } from '@orbit/api/taskProperties'

import { ActionSheet, ConfirmDialog, type ConfirmRequest, Dialog, type SheetAction } from '../../../../components/settings/Dialog'
import { Badge, Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../../../../components/settings/Shell'
import { DayPicker } from '../../../../components/tasks/DayPicker'
import { ProjectDocsCard } from '../../../../components/tasks/ProjectDocsCard'
import { ProjectFieldsCard } from '../../../../components/tasks/ProjectFieldsCard'
import type { TaskCycle, TaskMilestone } from '../../../../data/task-api'
import {
  cycleDates,
  cycleErrorMessage,
  cycleLabel,
  cycleLastDay,
  changedCycleSpan,
  cycleTiming,
  isMilestoneLate,
  isNoNextCycle,
  milestoneErrorMessage,
  nextCycleSpan,
  progressLabel,
  sortCycles,
  sortMilestones,
  targetDay,
  targetValue,
} from '../../../../data/tasks'
import { pickImage } from '../../../../hooks/account'
import { fieldKeys } from '../../../../hooks/task-fields'
import { useCycleWrites, useMilestoneWrites, useSetProjectIcon } from '../../../../hooks/tasks'
import { useOrbit } from '../../../../orbit-context'
import type { ProjectRecord } from '../../../../data/orbit'
import { errorMessage } from '../../../../session-context'
import { useCycles, useMilestones, useProjects } from '../../../../queries'
import { alpha, useTheme } from '../../../../theme'
import { useTranslation } from '../../../../i18n'
import { Button, Icon, IconButton, Input, KeyboardSpace, PaneHeader, PullRefresh, SafeAreaView, Text } from '../../../../ui'
import { ProjectMark } from '../../../../ui/ProjectMark'

const longDate = (date: Date) => date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

type Menu = { kind: 'milestone'; milestone: TaskMilestone } | { kind: 'cycle'; cycle: TaskCycle }
/** The open form: `item` null for a new one. */
type Form = { kind: 'milestone'; milestone: TaskMilestone | null } | { kind: 'cycle'; cycle: TaskCycle | null }

/**
 * A project's settings on the phone: its milestones (progress, target date, order) and its cycles (dates, the current
 * one, moving unfinished tasks on), its custom fields and its docs teamspace. Opened from the project's task list.
 * Statuses and labels stay on the web. Milestones and cycles go when the workspace hides them (Settings, Task fields).
 */
export default function ProjectSettingsScreen() {
  const { t } = useTranslation()
  const { projectId } = useLocalSearchParams<{ projectId: string }>()
  const { colors } = useTheme()
  const { workspace, workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const projects = useProjects()
  const milestones = useMilestones(projectId)
  const cycles = useCycles(projectId)
  const milestoneWrites = useMilestoneWrites(projectId)
  const cycleWrites = useCycleWrites(projectId)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const project = projects.data?.find((item) => item.id === projectId)
  const orderedMilestones = sortMilestones(milestones.data ?? [])
  const orderedCycles = sortCycles(cycles.data ?? [])
  const now = new Date()

  const back = () => (router.canGoBack() ? router.back() : router.navigate({ pathname: '/tasks', params: { project: projectId } }))

  const move = (milestone: TaskMilestone, step: -1 | 1) => {
    const list = [...orderedMilestones]
    const from = list.findIndex((item) => item.id === milestone.id)
    const to = from + step
    if (from < 0 || to < 0 || to >= list.length) return
    ;[list[from], list[to]] = [list[to]!, list[from]!]
    milestoneWrites.reorder.mutate(list, { onError: (error) => Alert.alert(t('tasks.mobile.couldNotReorderMilestones'), milestoneErrorMessage(error, t('tasks.mobile.tryAgain'))) })
  }

  const moveUnfinished = (cycle: TaskCycle) =>
    cycleWrites.moveUnfinished.mutate(cycle, {
      onSuccess: ({ moved, to_cycle }) =>
        Alert.alert(
          t('tasks.mobile.tasksMoved'),
          moved === 0
            ? t('tasks.mobile.noUnfinishedTasks', { cycle: cycleLabel(cycle) })
            : moved === 1
              ? t('tasks.mobile.movedUnfinishedOne', { count: moved, cycle: cycleLabel(to_cycle) })
              : t('tasks.mobile.movedUnfinishedMany', { count: moved, cycle: cycleLabel(to_cycle) }),
        ),
      onError: (error) =>
        isNoNextCycle(error)
          ? Alert.alert(t('tasks.mobile.noNextCycleTitle'), t('tasks.mobile.lastCycleDesc', { cycle: cycleLabel(cycle) }), [
              { text: t('tasks.mobile.cancel'), style: 'cancel' },
              { text: t('tasks.mobile.createCycle'), onPress: () => setForm({ kind: 'cycle', cycle: null }) },
            ])
          : Alert.alert(t('tasks.mobile.couldNotMoveTasks'), cycleErrorMessage(error, t('tasks.mobile.tryAgain'))),
    })

  const menuActions = (): SheetAction[] => {
    if (!menu) return []
    if (menu.kind === 'milestone') {
      const { milestone } = menu
      const index = orderedMilestones.findIndex((item) => item.id === milestone.id)
      return [
        { label: t('tasks.mobile.edit'), icon: 'edit', onPress: () => setForm({ kind: 'milestone', milestone }) },
        { label: t('tasks.mobile.moveUp'), icon: 'arrowUp', disabled: index <= 0, onPress: () => move(milestone, -1) },
        { label: t('tasks.mobile.moveDown'), icon: 'arrowDown', disabled: index < 0 || index >= orderedMilestones.length - 1, onPress: () => move(milestone, 1) },
        {
          label: t('tasks.mobile.delete'),
          icon: 'trash',
          destructive: true,
          onPress: () =>
            setConfirm({
              title: t('tasks.mobile.deleteMilestoneTitle', { name: milestone.name }),
              description:
                milestone.task_count > 0
                  ? milestone.task_count === 1
                    ? t('tasks.mobile.milestoneDeleteDescOne', { count: milestone.task_count })
                    : t('tasks.mobile.milestoneDeleteDescMany', { count: milestone.task_count })
                  : t('tasks.mobile.noTaskInMilestone'),
              confirmLabel: t('tasks.mobile.delete'),
              danger: true,
              onConfirm: () => milestoneWrites.remove.mutate(milestone, { onError: (error) => Alert.alert(t('tasks.mobile.couldNotDeleteMilestone'), milestoneErrorMessage(error, t('tasks.mobile.tryAgain'))) }),
            }),
        },
      ]
    }
    const { cycle } = menu
    const unfinished = cycle.task_count - cycle.completed_count
    return [
      { label: t('tasks.mobile.edit'), icon: 'edit', onPress: () => setForm({ kind: 'cycle', cycle }) },
      {
        label: t('tasks.mobile.moveUnfinished'),
        icon: 'forward',
        disabled: unfinished === 0 || cycleWrites.moveUnfinished.isPending,
        detail: unfinished === 0 ? t('tasks.mobile.cycleDone') : unfinished === 1 ? t('tasks.mobile.unfinishedTasksOne', { count: unfinished }) : t('tasks.mobile.unfinishedTasksMany', { count: unfinished }),
        onPress: () => moveUnfinished(cycle),
      },
      {
        label: t('tasks.mobile.delete'),
        icon: 'trash',
        destructive: true,
        onPress: () =>
          setConfirm({
            title: t('tasks.mobile.deleteCycleTitle', { cycle: cycleLabel(cycle) }),
            description:
              cycle.task_count > 0
                ? cycle.task_count === 1
                  ? t('tasks.mobile.cycleDeleteDescOne', { count: cycle.task_count })
                  : t('tasks.mobile.cycleDeleteDescMany', { count: cycle.task_count })
                : t('tasks.mobile.noTaskInCycle'),
            confirmLabel: t('tasks.mobile.delete'),
            danger: true,
            onConfirm: () => cycleWrites.remove.mutate(cycle, { onError: (error) => Alert.alert(t('tasks.mobile.couldNotDeleteCycle'), cycleErrorMessage(error, t('tasks.mobile.tryAgain'))) }),
          }),
      },
    ]
  }

  return (
    <SafeAreaView edges={['left', 'right']} className="flex-1 bg-background">
      <PaneHeader className="min-h-12 px-3">
        <IconButton icon="back" label={t('tasks.mobile.backToTasks')} color={alpha(colors.mutedForeground, 0.7)} onPress={back} />
        <View className="flex-1 flex-row items-center gap-1.5 min-w-0">
          {project ? <ProjectMark project={project} className="size-1.5 rounded-full" iconSize={14} /> : null}
          <Text numberOfLines={1} className="font-noto-medium text-[13px] shrink text-muted-foreground">
            {project?.name ?? t('tasks.mobile.project')}
          </Text>
          <Text className="text-[13px] text-muted-foreground">/</Text>
          <Text accessibilityRole="header" className="font-noto-semibold text-[13px]">
            {t('tasks.mobile.settings')}
          </Text>
        </View>
      </PaneHeader>
      <KeyboardSpace className="flex-1">
        <ScrollView
          contentContainerClassName="px-5 pt-5 pb-8 gap-6"
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <PullRefresh
              onRefresh={() =>
                Promise.all([
                  milestones.refetch(),
                  cycles.refetch(),
                  queryClient.refetchQueries({ queryKey: fieldKeys.project(workspaceId, projectId) }),
                  queryClient.refetchQueries({ queryKey: fieldKeys.gallery(workspaceId) }),
                ])
              }
            />
          }
        >
          {project ? <ProjectIconCard project={project} /> : null}
          {showsTaskProperty(workspace, 'milestone') ? (
            <SettingsCard
              title={t('tasks.mobile.milestones')}
              description={t('tasks.mobile.milestonesDesc')}
              flush={orderedMilestones.length > 0}
              actions={<SmallOutlineButton label={t('tasks.mobile.newMilestone')} icon="plus" onPress={() => setForm({ kind: 'milestone', milestone: null })} />}
            >
              {milestones.isPending ? <Note loading>{t('tasks.mobile.loadingMilestones')}</Note> : null}
              {milestones.isError ? <Note error>{t('tasks.mobile.loadMilestonesFailed')}</Note> : null}
              {milestones.isSuccess && orderedMilestones.length === 0 ? <Note>{t('tasks.mobile.noMilestones')}</Note> : null}
              {orderedMilestones.map((milestone, index) => (
                <SettingsRow key={milestone.id} first={index === 0} label={t('tasks.mobile.milestoneRowLabel', { name: milestone.name, progress: progressLabel(milestone), late: isMilestoneLate(milestone, now) ? t('tasks.mobile.lateSuffix') : '' })} onPress={() => setMenu({ kind: 'milestone', milestone })}>
                  <Icon name="target" size={16} color={colors.mutedForeground} />
                  <RowText
                    title={milestone.name}
                    badges={isMilestoneLate(milestone, now) ? <Text className="text-[12px] text-destructive">{t('tasks.mobile.late')}</Text> : null}
                    subtitle={[milestone.target_at ? t('tasks.mobile.targetDate', { date: longDate(targetDay(milestone.target_at)) }) : null, milestone.description].filter(Boolean).join(' · ') || undefined}
                  />
                  <Text className="font-noto-medium text-[12px] text-muted-foreground">{progressLabel(milestone)}</Text>
                </SettingsRow>
              ))}
            </SettingsCard>
          ) : null}

          {showsTaskProperty(workspace, 'cycle') ? (
            <SettingsCard
              title={t('tasks.mobile.cycles')}
              description={t('tasks.mobile.cyclesDesc')}
              flush={orderedCycles.length > 0}
              actions={<SmallOutlineButton label={t('tasks.mobile.newCycle')} icon="plus" onPress={() => setForm({ kind: 'cycle', cycle: null })} />}
            >
              {cycles.isPending ? <Note loading>{t('tasks.mobile.loadingCycles')}</Note> : null}
              {cycles.isError ? <Note error>{t('tasks.mobile.loadCyclesFailed')}</Note> : null}
              {cycles.isSuccess && orderedCycles.length === 0 ? <Note>{t('tasks.mobile.noCycles')}</Note> : null}
              {orderedCycles.map((cycle, index) => {
                const timing = cycleTiming(cycle, now)
                return (
                  <SettingsRow key={cycle.id} first={index === 0} label={t('tasks.mobile.cycleRowLabel', { cycle: cycleLabel(cycle), dates: cycleDates(cycle), current: timing === 'current' ? t('tasks.mobile.currentSuffix') : '' })} onPress={() => setMenu({ kind: 'cycle', cycle })}>
                    <Icon name="refresh" size={16} color={timing === 'current' ? colors.primary : colors.mutedForeground} />
                    <RowText
                      title={cycleLabel(cycle)}
                      subtitle={cycleDates(cycle)}
                      badges={timing === 'current' ? <Badge label={t('tasks.mobile.current')} /> : timing === 'past' ? <Badge label={t('tasks.mobile.ended')} tone="outline" /> : null}
                    />
                    <Text className="font-noto-medium text-[12px] text-muted-foreground">{progressLabel(cycle)}</Text>
                  </SettingsRow>
                )
              })}
            </SettingsCard>
          ) : null}

          <ProjectFieldsCard projectId={projectId} />

          {project ? <ProjectDocsCard project={project} /> : null}
        </ScrollView>
      </KeyboardSpace>

      <ActionSheet
        visible={menu !== null}
        title={menu ? (menu.kind === 'milestone' ? menu.milestone.name : cycleLabel(menu.cycle)) : undefined}
        actions={menuActions()}
        onClose={() => setMenu(null)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      {form?.kind === 'milestone' ? (
        <MilestoneForm
          milestone={form.milestone}
          onClose={() => setForm(null)}
          onSave={(values) =>
            form.milestone
              ? milestoneWrites.update.mutateAsync({ milestone: form.milestone, changes: values })
              : milestoneWrites.create.mutateAsync({ name: values.name, description: values.description, target_at: values.target_at })
          }
        />
      ) : null}
      {form?.kind === 'cycle' ? (
        <CycleForm
          cycle={form.cycle}
          others={(cycles.data ?? []).filter((item) => item.id !== form.cycle?.id)}
          nextNumber={Math.max(0, ...(cycles.data ?? []).map((item) => item.number)) + 1}
          onClose={() => setForm(null)}
          onSave={(values, span) => (form.cycle ? cycleWrites.update.mutateAsync({ cycle: form.cycle, changes: values }) : cycleWrites.create.mutateAsync({ ...span, ...values }))}
        />
      ) : null}
    </SafeAreaView>
  )
}

/** Shows a write's error under the form and keeps it open; closes it once the write is done. */
/** The web's project Icon field: shown in place of the colour, cropped to a square, saved at once (like the profile picture). */
function ProjectIconCard({ project }: { project: ProjectRecord }) {
  const { t } = useTranslation()
  const setIcon = useSetProjectIcon(project.id)
  const [pickError, setPickError] = useState<string | null>(null)
  const choose = () => {
    setPickError(null)
    setIcon.reset()
    pickImage({ square: true, maxBytes: 512 * 1024 }).then(
      (file) => file && setIcon.mutate(file),
      (error: unknown) => setPickError(errorMessage(error)),
    )
  }
  const error = pickError ?? (setIcon.isError ? errorMessage(setIcon.error) : null)
  return (
    <SettingsCard title={t('tasks.mobile.icon')} description={t('tasks.mobile.iconDesc')}>
      <View className="flex-row flex-wrap items-center gap-3">
        <View className="size-9 items-center justify-center rounded-md border border-border">
          <ProjectMark project={project} className="size-3 rounded-[3px]" iconSize={34} />
        </View>
        <Button label={setIcon.isPending ? t('tasks.mobile.saving') : project.icon_url ? t('tasks.mobile.changeIcon') : t('tasks.mobile.uploadIcon')} variant="outline" disabled={setIcon.isPending} onPress={choose} />
        {project.icon_url ? <Button label={t('tasks.mobile.remove')} variant="ghost" disabled={setIcon.isPending} onPress={() => setIcon.mutate(null)} /> : null}
      </View>
      {error ? <Text className="mt-2 text-[12px] leading-[16px] text-destructive">{error}</Text> : null}
    </SettingsCard>
  )
}

function useSubmit(save: () => Promise<unknown>, onClose: () => void, message: (error: unknown) => string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = () => {
    if (busy) return
    setBusy(true)
    setError(null)
    save().then(onClose, (reason: unknown) => {
      setBusy(false)
      setError(message(reason))
    })
  }
  return { busy, error, submit }
}

/** New milestone or Edit milestone: name, description and an optional target date. */
function MilestoneForm({
  milestone,
  onSave,
  onClose,
}: {
  milestone: TaskMilestone | null
  onSave: (values: { name: string; description: string | null; target_at: string | null }) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(milestone?.name ?? '')
  const [description, setDescription] = useState(milestone?.description ?? '')
  const [target, setTarget] = useState<Date | null>(milestone?.target_at ? targetDay(milestone.target_at) : null)
  const { busy, error, submit } = useSubmit(
    () => onSave({ name: name.trim(), description: description.trim() || null, target_at: targetValue(target) }),
    onClose,
    (reason) => milestoneErrorMessage(reason, t('tasks.mobile.milestoneSaveFailed')),
  )
  return (
    <Dialog
      visible
      title={milestone ? t('tasks.mobile.editMilestone') : t('tasks.mobile.newMilestone')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('tasks.mobile.cancel')} variant="outline" onPress={onClose} />
          <Button label={milestone ? t('tasks.mobile.save') : t('tasks.mobile.createMilestone')} loading={busy} disabled={!name.trim()} onPress={submit} />
        </>
      }
    >
      <Input label={t('tasks.mobile.name')} value={name} onChangeText={setName} placeholder={t('tasks.mobile.milestoneNamePlaceholder')} autoFocus={!milestone} returnKeyType="next" />
      <Input label={t('tasks.mobile.description')} value={description} onChangeText={setDescription} placeholder={t('tasks.mobile.milestoneDescriptionPlaceholder')} multiline />
      <DateField label={t('tasks.mobile.targetDateLabel')} value={target} onChange={setTarget} clearLabel={t('tasks.mobile.noTargetDate')} />
      {error ? <Text className="text-[13px] leading-[19px] text-destructive">{error}</Text> : null}
    </Dialog>
  )
}

/**
 * New cycle or Edit cycle: an optional name and its first and last day. A new cycle starts where the latest one ends
 * and lasts as long.
 */
function CycleForm({
  cycle,
  others,
  nextNumber,
  onSave,
  onClose,
}: {
  cycle: TaskCycle | null
  others: readonly TaskCycle[]
  nextNumber: number
  /** `values` has only the dates picked anew (a day left as shown keeps its stored instant); `span` is the one the form started from. */
  onSave: (values: { name: string | null; starts_at?: string; ends_at?: string }, span: Pick<TaskCycle, 'starts_at' | 'ends_at'>) => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [span] = useState(() => cycle ?? nextCycleSpan(others, new Date()))
  const [name, setName] = useState(cycle?.name ?? '')
  const [first, setFirst] = useState<Date>(() => new Date(span.starts_at))
  const [last, setLast] = useState<Date>(() => cycleLastDay(span))
  const backwards = last.getTime() < first.getTime()
  const { busy, error, submit } = useSubmit(
    () => onSave({ name: name.trim() || null, ...changedCycleSpan(span, first, last) }, span),
    onClose,
    (reason) => cycleErrorMessage(reason, t('tasks.mobile.cycleSaveFailed')),
  )
  return (
    <Dialog
      visible
      title={cycle ? t('tasks.mobile.editCycle', { cycle: cycleLabel(cycle) }) : t('tasks.mobile.newCycle')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('tasks.mobile.cancel')} variant="outline" onPress={onClose} />
          <Button label={cycle ? t('tasks.mobile.save') : t('tasks.mobile.createCycle')} loading={busy} disabled={backwards} onPress={submit} />
        </>
      }
    >
      <Input label={t('tasks.mobile.name')} value={name} onChangeText={setName} placeholder={t('tasks.mobile.cycleNamePlaceholder', { number: cycle?.number ?? nextNumber })} description={t('tasks.mobile.cycleNameDesc')} />
      <DateField label={t('tasks.mobile.firstDay')} value={first} onChange={(day) => day && setFirst(day)} />
      <DateField label={t('tasks.mobile.lastDay')} value={last} onChange={(day) => day && setLast(day)} />
      {backwards ? <Text className="text-[13px] leading-[19px] text-destructive">{t('tasks.mobile.lastDayBeforeFirst')}</Text> : null}
      {error ? <Text className="text-[13px] leading-[19px] text-destructive">{error}</Text> : null}
    </Dialog>
  )
}

/** A day under a label: tap for the system calendar; `clearLabel` adds a way back to no date. */
function DateField({ label, value, onChange, clearLabel }: { label: string; value: Date | null; onChange: (day: Date | null) => void; clearLabel?: string }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const [picking, setPicking] = useState(false)
  // a picked day closes the calendar
  useEffect(() => setPicking(false), [value])
  return (
    <View className="gap-2">
      <Text className="font-noto-medium text-[14px] leading-[19.25px]">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tasks.mobile.labelWithValue', { label, value: value ? longDate(value) : clearLabel ?? t('tasks.mobile.none') })}
          onPress={() => setPicking((open) => !open)}
          className="h-8 flex-1 flex-row items-center gap-2 rounded-lg border border-input px-2.5 dark:bg-input/30 active:bg-input/50"
        >
          <Icon name="calendar" size={14} color={colors.mutedForeground} />
          <Text className={`text-[14px] ${value ? 'text-foreground' : 'text-muted-foreground'}`}>{value ? longDate(value) : clearLabel}</Text>
        </Pressable>
        {clearLabel && value ? <IconButton icon="close" label={t('tasks.mobile.clearField', { label: label.toLowerCase() })} color={colors.mutedForeground} onPress={() => onChange(null)} /> : null}
      </View>
      {picking ? <DayPicker value={value ?? new Date()} onPick={onChange} onCancel={() => setPicking(false)} /> : null}
    </View>
  )
}
