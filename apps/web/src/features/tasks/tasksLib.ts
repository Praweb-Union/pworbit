import { recurrenceChangeText } from '@orbit/api/recurrence'
import type { Cycle, Milestone, StatusCategory, Task, TaskActivity, TaskChange, TaskComment, TaskPriority, TaskStatusDef, TaskViewState, TimeEntry } from '@/features/tasks/api/models'
import { relativeTime, shortDate } from '@/lib/format'
import { i18n } from '@/lib/i18n'
import { cycleName, estimateLabel } from './planningLib'
import { defaultStatusOf, PRIORITY_LABEL, sortStatuses, statusKeyOf } from './taskMeta'

/** Local quick search (never saved): title, description or identifier contains the text. */
export function quickSearchTasks(tasks: Task[], search: string): Task[] {
  const needle = search.trim().toLowerCase()
  if (!needle) return tasks
  return tasks.filter((task) => [task.title, task.description, task.identifier].some((value) => value.toLowerCase().includes(needle)))
}

/** A status column/group: one status per project merged by key (same category + name). */
export interface StatusGroup {
  key: string
  name: string
  category: StatusCategory
  /** Representative definition (icon color). */
  status: TaskStatusDef
  statusIds: string[]
}

/** Groups for the given statuses (all projects or one), in workflow order, including empty ones. */
export function statusGroups(statuses: TaskStatusDef[], projectId: string | null): StatusGroup[] {
  const groups: StatusGroup[] = []
  for (const status of sortStatuses(projectId ? statuses.filter((s) => s.projectId === projectId) : statuses)) {
    const key = statusKeyOf(status)
    const existing = groups.find((g) => g.key === key)
    if (existing) existing.statusIds.push(status.id)
    else groups.push({ key, name: status.name, category: status.category, status, statusIds: [status.id] })
  }
  return groups
}

/** The status of `projectId` that belongs to a group key; falls back to the project's default status. */
export function resolveStatusId(statuses: TaskStatusDef[], projectId: string, key: string | null): string | undefined {
  const match = key ? statuses.find((s) => s.projectId === projectId && statusKeyOf(s) === key) : undefined
  return (match ?? defaultStatusOf(statuses, projectId))?.id
}

export interface CommentThread {
  root: TaskComment
  replies: TaskComment[]
}

/** Top-level comments (oldest first) with their replies. */
export function commentThreads(task: Task): CommentThread[] {
  const byTime = (a: TaskComment, b: TaskComment) => a.createdAt.localeCompare(b.createdAt)
  return task.comments
    .filter((c) => !c.parentId)
    .sort(byTime)
    .map((root) => ({ root, replies: task.comments.filter((c) => c.parentId === root.id).sort(byTime) }))
}

/** "2d ago" style label; falls back to a short date for older items. */
export function agoLabel(iso: string): string {
  const label = relativeTime(iso)
  if (label === 'now') return i18n.t('tasks.task.justNow')
  return /^\d+[mhd]$/.test(label) ? i18n.t('tasks.task.ago', { label }) : label
}

export type FeedEntry =
  | { kind: 'activity'; at: string; items: TaskActivity[] }
  | { kind: 'thread'; at: string; thread: CommentThread }
  | { kind: 'time'; at: string; entry: TimeEntry }

/**
 * Activity events, comment threads and time entries in one chronological list (time entries by when they were
 * logged, not by their work day); consecutive events share a timeline block.
 */
export function buildFeed(task: Task, timeEntries: TimeEntry[] = []): FeedEntry[] {
  const events = [...task.activity].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const threads = commentThreads(task)
  // time logged with a comment (`/spend`) shows on that comment
  const commentIds = new Set(task.comments.map((comment) => comment.id))
  timeEntries = timeEntries.filter((entry) => !entry.comment_id || !commentIds.has(entry.comment_id))
  const mixed: Array<{ at: string; event?: TaskActivity; thread?: CommentThread; entry?: TimeEntry }> = [
    ...events.map((event) => ({ at: event.createdAt, event })),
    ...threads.map((thread) => ({ at: thread.root.createdAt, thread })),
    ...timeEntries.map((entry) => ({ at: entry.created_at, entry })),
  ].sort((a, b) => a.at.localeCompare(b.at))

  const feed: FeedEntry[] = []
  for (const item of mixed) {
    if (item.thread) {
      feed.push({ kind: 'thread', at: item.at, thread: item.thread })
    } else if (item.entry) {
      feed.push({ kind: 'time', at: item.at, entry: item.entry })
    } else if (item.event) {
      const last = feed[feed.length - 1]
      if (last && last.kind === 'activity') last.items.push(item.event)
      else feed.push({ kind: 'activity', at: item.at, items: [item.event] })
    }
  }
  return feed
}

/** Activity sentence for one changed field, e.g. "Changed status from Backlog to Done". Deleted statuses, members and labels get a neutral word. */
export function activityChangeText(
  change: TaskChange,
  state: Pick<TaskViewState, 'users' | 'statuses' | 'labels'>,
  /** The task's project's; a milestone or cycle of another project (before a move) gets a neutral word. */
  planning: { milestones: Milestone[]; cycles: Cycle[] } = { milestones: [], cycles: [] },
): string {
  const names = (ids: string[], all: Array<{ id: string; name: string }>, unknown: string) =>
    ids.map((id) => all.find((item) => item.id === id)?.name ?? unknown).join(', ')
  // "assigned Ada and unassigned Bo"
  const both = (added: string, removed: string) => (added && removed ? i18n.t('tasks.task.activityBoth', { added, removed }) : added || removed)
  const t = i18n.t.bind(i18n)
  switch (change.field) {
    case 'status': {
      const from = state.statuses.find((status) => status.id === change.from)?.name
      const to = state.statuses.find((status) => status.id === change.to)?.name ?? t('tasks.task.activityAnotherStatus')
      return from
        ? t('tasks.task.activityStatusFromTo', { from, to })
        : t('tasks.task.activityStatusTo', { to })
    }
    case 'priority':
      return change.to === 'none'
        ? t('tasks.task.activityRemovedPriority')
        : t('tasks.task.activitySetPriority', { priority: PRIORITY_LABEL[change.to as TaskPriority] ?? change.to })
    case 'assignees':
      return both(
        change.added.length > 0 ? t('tasks.task.activityAssigned', { names: names(change.added, state.users, t('tasks.task.activitySomeone')) }) : '',
        change.removed.length > 0 ? t('tasks.task.activityUnassigned', { names: names(change.removed, state.users, t('tasks.task.activitySomeone')) }) : '',
      )
    case 'labels': {
      const labelNames = (ids: string[]) => names(ids, state.labels, t('tasks.task.activityDeletedLabel'))
      return both(
        change.added.length > 0
          ? t(change.added.length > 1 ? 'tasks.task.activityAddedLabels' : 'tasks.task.activityAddedLabel', { names: labelNames(change.added) })
          : '',
        change.removed.length > 0
          ? t(change.removed.length > 1 ? 'tasks.task.activityRemovedLabels' : 'tasks.task.activityRemovedLabel', { names: labelNames(change.removed) })
          : '',
      )
    }
    case 'due':
      if (!change.end) return t('tasks.task.activityRemovedDueDate')
      return t('tasks.task.activitySetDueDate', { date: `${change.start ? `${shortDate(change.start)} – ` : ''}${shortDate(change.end)}` })
    case 'title':
      return t('tasks.task.activityChangedTitle', { from: change.from, to: change.to })
    case 'project':
      return t('tasks.task.activityMovedProject', { from: change.from, to: change.to })
    case 'description':
      return t('tasks.task.activityDescription')
    case 'source_url':
      return t('tasks.task.activitySourceLink')
    case 'recurrence':
      return recurrenceChangeText(change.rule)
    case 'milestone': {
      if (!change.to) return t('tasks.task.activityRemovedMilestone')
      return t('tasks.task.activitySetMilestone', {
        milestone: planning.milestones.find((milestone) => milestone.id === change.to)?.name ?? t('tasks.task.activityAnotherMilestone'),
      })
    }
    case 'cycle': {
      if (!change.to) return t('tasks.task.activityRemovedCycle')
      const cycle = planning.cycles.find((item) => item.id === change.to)
      return t('tasks.task.activityMovedCycle', { cycle: cycle ? cycleName(cycle) : t('tasks.task.activityAnotherCycle') })
    }
    case 'estimate':
      return change.to === null
        ? t('tasks.task.activityRemovedEstimate')
        : t('tasks.task.activitySetEstimate', { estimate: estimateLabel(change.to) })
  }
}
