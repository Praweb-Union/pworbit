import { useContext, type ComponentType } from 'react'
import { useTranslation } from '@/lib/i18n'
import { ArchiveBox, Flag, Message as MessageSquare, UserBlock, Brush, Card, Chart, ClipboardText, CloudConnection, Cpu, SecurityUser, Driver, Key, Keyboard, Link2, Lock, Login, Notification as Bell, Setting2 as Settings, ShieldTick as ShieldCheck, SmileCircle, Sms as Mail, Sticker, Danger as TriangleAlert, DocumentDownload, Import, User, People as Users, Global, Routing, DirectInbox, Tag, SmsTracking, Send2, ShieldCross, UserTag, TaskSquare, Monitor } from 'reicon-react'
import type { Permission } from '@orbit/api/generated/types.gen'
import { RobotIcon } from '@/components/common/icons/RobotIcon'
import { WorkspaceContext } from '@/features/workspaces/workspaceContext'
import { useBillingEnabled } from '@/features/workspaces/billing'
import { useMailEnabled } from '@/features/mail/enabled'
import { guestMayOpen } from '@/app/shell/productNavigation'

export interface SettingsNavItem {
  to: string
  label: string
  icon: ComponentType<{ className?: string }>
  end?: boolean
  /** Shown only to roles that hold this permission. */
  permission?: Permission
  alternatePermission?: Permission
  /** Shown only in Orbit Cloud (billing on). */
  cloud?: boolean
  /** Shown only while Mail is on for the server. */
  mail?: boolean
}

export interface SettingsNavSection {
  label: string
  items: SettingsNavItem[]
}

export type SettingsAreaName = 'settings' | 'profile' | 'admin'

interface SettingsArea {
  title: string
  icon: SettingsNavItem['icon']
  sections: SettingsNavSection[]
}

const AREAS: Record<SettingsAreaName, SettingsArea> = {
  /** The workspace's settings. */
  settings: {
    title: 'settingsAreas.settings',
    icon: Settings,
    sections: [
      {
        label: 'settingsSections.workspace',
        items: [
          { to: '/settings', label: 'settingsNav.general', icon: Settings, end: true },
          { to: '/settings/members', label: 'settingsNav.members', icon: Users },
          { to: '/settings/roles', label: 'settingsNav.roles', icon: UserTag, permission: 'roles.manage' },
          { to: '/settings/billing', label: 'settingsNav.billing', icon: Card, cloud: true },
        ],
      },
      {
        label: 'settingsSections.tasks',
        items: [{ to: '/settings/task-fields', label: 'settingsNav.taskFields', icon: TaskSquare }],
      },
      {
        label: 'settingsSections.chat',
        items: [
          { to: '/settings/emoji', label: 'settingsNav.emoji', icon: SmileCircle, permission: 'chat.manage' },
          { to: '/settings/stickers', label: 'settingsNav.stickers', icon: Sticker, permission: 'chat.manage' },
          { to: '/settings/reports', label: 'settingsNav.reports', icon: Flag, permission: 'chat.manage' },
        ],
      },
      {
        label: 'settingsSections.mail',
        items: [
          { to: '/settings/mail/domains', label: 'settingsNav.domains', icon: Global, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/providers', label: 'settingsNav.providers', icon: Routing, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/mailboxes', label: 'settingsNav.mailboxes', icon: DirectInbox, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/labels', label: 'settingsNav.mailLabels', icon: Tag, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/sending', label: 'settingsNav.sending', icon: Send2, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/suppressions', label: 'settingsNav.suppressions', icon: ShieldCross, permission: 'mail.manage', mail: true },
          { to: '/settings/mail/failed', label: 'settingsNav.failedMessages', icon: SmsTracking, permission: 'mail.manage', mail: true },
          // every member's own: signatures, undo send, snippets, vacation reply
          { to: '/settings/mail/me', label: 'settingsNav.mailPreferences', icon: Mail, mail: true },
        ],
      },
      {
        label: 'settingsSections.integrations',
        items: [
          { to: '/settings/file-storage', label: 'settingsNav.fileStorage', icon: CloudConnection },
          { to: '/settings/github', label: 'settingsNav.github', icon: Link2 },
          // MCP setup, API tokens (every member but a guest may create a personal export token) and connected apps
          { to: '/settings/api', label: 'settingsNav.apiMcp', icon: Key },
          { to: '/settings/webhooks', label: 'settingsNav.webhooks', icon: Global, permission: 'integrations.manage' },
          { to: '/settings/custom-pages', label: 'settingsNav.customPages', icon: Monitor, permission: 'workspace.update' },
        ],
      },
      {
        label: 'settingsSections.advanced',
        items: [
          { to: '/settings/import', label: 'settingsNav.import', icon: Import },
          { to: '/settings/export', label: 'settingsNav.export', icon: DocumentDownload, permission: 'workspace.export', alternatePermission: 'workspace.export_personal' },
          { to: '/settings/danger-zone', label: 'settingsNav.dangerZone', icon: TriangleAlert, permission: 'workspace.delete' },
        ],
      },
    ],
  },
  /** What belongs to the signed-in person, in every workspace. */
  profile: {
    title: 'settingsAreas.profile',
    icon: User,
    sections: [
      {
        label: 'settingsSections.account',
        items: [
          { to: '/profile', label: 'settingsNav.profile', icon: User, end: true },
          { to: '/profile/security', label: 'settingsNav.security', icon: Lock },
          { to: '/profile/sessions', label: 'settingsNav.sessions', icon: ShieldCheck },
          { to: '/profile/github', label: 'settingsNav.github', icon: Link2 },
          { to: '/profile/blocked', label: 'settingsNav.blockedPeople', icon: UserBlock },
        ],
      },
      {
        label: 'settingsSections.preferences',
        items: [
          { to: '/profile/appearance', label: 'settingsNav.appearance', icon: Brush },
          { to: '/profile/notifications', label: 'settingsNav.notifications', icon: Bell },
          { to: '/profile/shortcuts', label: 'settingsNav.keyboardShortcuts', icon: Keyboard },
        ],
      },
      {
        label: 'settingsSections.advanced',
        items: [
          { to: '/profile/agentic', label: 'settingsNav.agentic', icon: RobotIcon },
          { to: '/profile/storage', label: 'settingsNav.storage', icon: Driver },
        ],
      },
    ],
  },
  /** What belongs to the whole Orbit instance. Only the root user (the account created at setup) sees it. */
  admin: {
    title: 'settingsAreas.admin',
    icon: SecurityUser,
    sections: [
      {
        label: 'settingsSections.instance',
        items: [
          { to: '/admin', label: 'settingsNav.general', icon: Settings, end: true },
          { to: '/admin/alerts', label: 'settingsNav.alerts', icon: TriangleAlert },
          { to: '/admin/users', label: 'settingsNav.users', icon: Users },
          { to: '/admin/sign-in-providers', label: 'settingsNav.signInProviders', icon: Login },
          { to: '/admin/limits', label: 'settingsNav.limits', icon: Chart },
        ],
      },
      {
        // the Mail app's server settings, and the SMTP server of Orbit's own messages
        label: 'settingsSections.mail',
        items: [
          { to: '/admin/chat', label: 'settingsNav.chat', icon: MessageSquare },
          { to: '/admin/mail/server', label: 'settingsNav.server', icon: DirectInbox },
          { to: '/admin/mail/providers', label: 'settingsNav.providers', icon: Routing },
          { to: '/admin/email', label: 'settingsNav.systemEmail', icon: Mail },
        ],
      },
      {
        label: 'settingsSections.data',
        items: [
          { to: '/admin/storage', label: 'settingsNav.storage', icon: CloudConnection },
          { to: '/admin/backups', label: 'settingsNav.backups', icon: ArchiveBox },
        ],
      },
      {
        label: 'settingsSections.monitoring',
        items: [
          { to: '/admin/audit', label: 'settingsNav.auditLog', icon: ClipboardText },
          { to: '/admin/jobs', label: 'settingsNav.backgroundJobs', icon: Cpu },
        ],
      },
    ],
  },
}

/**
 * Where a link opens on a phone. There the area's root (`/settings`) is its menu, so the root page (`end`) has its
 * own path below it.
 */
export const phonePath = (item: SettingsNavItem) => (item.end ? `${item.to}/general` : item.to)

const under = (pathname: string, root: string) => pathname === root || pathname.startsWith(`${root}/`)

/** Admin → Limits has its own sidebar menu: one page for each kind of limit. */
export const ADMIN_LIMITS_ITEMS: SettingsNavItem[] = [
  { to: '/admin/limits/workspaces', label: 'settingsNav.workspaces', icon: Users },
  { to: '/admin/limits/email', label: 'settingsNav.email', icon: Mail, mail: true },
]

/** The path opens a page of Admin → Limits. */
export const isAdminLimitsPath = (pathname: string) => under(pathname, '/admin/limits')

/** The Limits pages this server has: Email only while Mail is on. */
export function useAdminLimitsItems(): SettingsNavItem[] {
  const { t } = useTranslation()
  const mail = useMailEnabled()
  return ADMIN_LIMITS_ITEMS.filter((item) => !item.mail || mail).map((item) => ({ ...item, label: t(item.label) }))
}

/** The settings area a route belongs to; the sidebar shows that area's links instead of the app links. */
export function settingsAreaOf(pathname: string): SettingsAreaName | null {
  if (under(pathname, '/settings')) return 'settings'
  if (under(pathname, '/profile')) return 'profile'
  if (under(pathname, '/admin')) return 'admin'
  return null
}

/** An area's title, icon and the links this person may open. */
/** `profileOnly`: just the Profile page, all that someone with no workspace who is not an operator may open. */
export function useSettingsArea(name: SettingsAreaName, profileOnly = false): SettingsArea {
  const workspace = useContext(WorkspaceContext)?.workspace
  const permissions = workspace?.permissions ?? []
  // a guest sees only the pages it may open (`guestMayOpen`)
  const guest = workspace?.role === 'guest'
  const { t } = useTranslation()
  const cloud = useBillingEnabled()
  const mail = useMailEnabled()
  const rawArea = AREAS[name]
  const area = { ...rawArea, title: t(rawArea.title) }
  const sections = rawArea.sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => (!item.permission || permissions.includes(item.permission) || (item.alternatePermission && permissions.includes(item.alternatePermission))) && (!item.cloud || cloud) && (!item.mail || mail) && (!profileOnly || item.to === '/profile') && (!guest || guestMayOpen(item.to))),
    }))
    .map((section) => ({
      label: t(section.label),
      items: section.items.map((item) => ({ ...item, label: t(item.label) })),
    }))
    .filter((section) => section.items.length > 0)
  return { ...area, sections }
}
