import type { ComponentType } from 'react'
import type { OptionalTaskProperty, WorkspaceRecord } from '@orbit/api/generated/types.gen'
import { showsTaskProperty } from '@orbit/api/taskProperties'
import { Calendar, Category, Danger, DocumentText, Flag, Hierarchy, Link2, Lock, Setting2 as Settings, Tag, TaskSquare } from 'reicon-react'
import { i18n } from '@/lib/i18n'

export type ProjectSettingsSection = 'general' | 'access' | 'statuses' | 'labels' | 'fields' | 'sub-issues' | 'milestones' | 'cycles' | 'docs' | 'github' | 'danger-zone'

export interface ProjectSettingsGroup {
  label: string
  /** `property`: the built-in task property the page sets up; the page goes when the workspace hides it. */
  items: { section: ProjectSettingsSection; label: string; icon: ComponentType<{ className?: string }>; property?: OptionalTaskProperty }[]
}

/** The project settings pages, grouped as the sidebar shows them. */
const PROJECT_SETTINGS_GROUPS: ProjectSettingsGroup[] = [
  {
    get label() { return i18n.t('tasks.project.nav.groups.project') },
    items: [
      { section: 'general', get label() { return i18n.t('tasks.project.nav.general') }, icon: Settings },
      { section: 'access', get label() { return i18n.t('tasks.project.nav.access') }, icon: Lock },
    ],
  },
  {
    get label() { return i18n.t('tasks.project.nav.groups.workflow') },
    items: [
      { section: 'statuses', get label() { return i18n.t('tasks.project.nav.statuses') }, icon: Category },
      { section: 'labels', get label() { return i18n.t('tasks.project.nav.labels') }, icon: Tag },
      { section: 'fields', get label() { return i18n.t('tasks.project.nav.fields') }, icon: TaskSquare },
      { section: 'sub-issues', get label() { return i18n.t('tasks.project.nav.subIssues') }, icon: Hierarchy },
    ],
  },
  {
    get label() { return i18n.t('tasks.project.nav.groups.planning') },
    items: [
      { section: 'milestones', get label() { return i18n.t('tasks.project.nav.milestones') }, icon: Flag, property: 'milestone' },
      { section: 'cycles', get label() { return i18n.t('tasks.project.nav.cycles') }, icon: Calendar, property: 'cycle' },
    ],
  },
  {
    get label() { return i18n.t('tasks.project.nav.groups.integrations') },
    items: [
      { section: 'docs', get label() { return i18n.t('tasks.project.nav.docs') }, icon: DocumentText },
      { section: 'github', get label() { return i18n.t('tasks.project.nav.github') }, icon: Link2 },
    ],
  },
  {
    get label() { return i18n.t('tasks.project.nav.groups.advanced') },
    items: [{ section: 'danger-zone', get label() { return i18n.t('tasks.project.nav.dangerZone') }, icon: Danger }],
  },
]

type TaskPropertyScope = Pick<WorkspaceRecord, 'hidden_task_properties'> | null | undefined

/** The settings pages the workspace shows: without those of a built-in property it hides (Settings, Task fields). */
export function projectSettingsGroups(workspace: TaskPropertyScope): ProjectSettingsGroup[] {
  return PROJECT_SETTINGS_GROUPS
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.property || showsTaskProperty(workspace, item.property)) }))
    .filter((group) => group.items.length > 0)
}

/** The page of a `:section` route segment; an unknown or hidden one is `null`. */
export function projectSettingsItem(section: string, workspace: TaskPropertyScope) {
  return projectSettingsGroups(workspace).flatMap((group) => group.items).find((item) => item.section === section) ?? null
}

export function projectSettingsPath(projectId: string, section: ProjectSettingsSection): string {
  return `/tasks/projects/${projectId}/settings/${section}`
}

/** The project whose settings the path opens. */
export function projectSettingsProjectOf(pathname: string): string | null {
  return /^\/tasks\/projects\/([^/]+)\/settings(\/|$)/.exec(pathname)?.[1] ?? null
}
