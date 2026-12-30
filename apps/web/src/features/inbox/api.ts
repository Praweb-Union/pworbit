import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { pullPath, type PullRef } from '@orbit/api/github'
import { apiClient } from '@/api/client'
import { queryKeys } from '@/api/queryKeys'
import {
  listNotifications,
  readAllNotifications,
  readNotification,
} from '@orbit/api/generated/sdk.gen'
import type { NotificationRecord } from '@orbit/api/generated/types.gen'
import { fetchAllPages } from '@/api/pagination'
import { taskPath } from '@/lib/taskLinks'
import { i18n } from '@/lib/i18n'
import type { StatusCategory } from '@/features/tasks/api/models'

function required<T>(data: T | undefined, message: string): T {
  if (data === undefined) throw new Error(message)
  return data
}

export function useNotifications(workspaceId: string, unread = false) {
  return useQuery({
    queryKey: queryKeys.notifications(workspaceId, unread),
    queryFn: async () => {
      const page = await fetchAllPages(async (cursor) => {
        const { data } = await listNotifications({
          client: apiClient,
          path: { workspace_id: workspaceId },
          query: { unread, cursor, limit: 100 },
          throwOnError: true,
        })
        return required(data, i18n.t('chat.inbox.api.notificationsEmpty'))
      })
      return page.items
    },
  })
}

/** The newest notifications (or the newest unread ones), for the bell's popover: one page, not the whole list. */
/** `more` is true when the server has more after this page. */
export function useLatestNotifications(workspaceId: string, { unread = false, limit }: { unread?: boolean; limit: number }) {
  return useQuery({
    // under the list's key, so what refreshes the inbox refreshes this
    queryKey: [...queryKeys.notifications(workspaceId, unread), 'latest', limit] as const,
    queryFn: async () => {
      const { data } = await listNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        query: { unread, limit },
        throwOnError: true,
      })
      const page = required(data, i18n.t('chat.inbox.api.notificationsEmpty'))
      return { items: page.items, more: Boolean(page.next_cursor) }
    },
  })
}

/** Whether the inbox has an unread notification: one row is enough to know. */
/** `enabled` is off for a guest: it has no Activity. */
export function useHasUnreadNotifications(workspaceId: string, enabled = true) {
  return useQuery({
    enabled,
    // under the list's key, so what refreshes the inbox refreshes this
    queryKey: [...queryKeys.notifications(workspaceId, true), 'any'] as const,
    queryFn: async () => {
      const { data } = await listNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        query: { unread: true, limit: 1 },
        throwOnError: true,
      })
      return required(data, i18n.t('chat.inbox.api.notificationsEmpty')).items.length > 0
    },
  })
}

export function useMarkNotificationRead(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (notificationId: string) => {
      const { data } = await readNotification({
        client: apiClient,
        path: { workspace_id: workspaceId, notification_id: notificationId },
        throwOnError: true,
      })
      return required(data, i18n.t('chat.inbox.api.readNotificationEmpty'))
    },
    // the dot goes at once in every list (the page, the bell's popover); the refresh after it confirms it
    onMutate: async (notificationId) => {
      const lists = { queryKey: [...queryKeys.workspace(workspaceId), 'notifications'] }
      // a refresh already on its way would bring the dot back
      await queryClient.cancelQueries(lists)
      const readAt = new Date().toISOString()
      const read = (items: NotificationRecord[]) =>
        items.map((item) => (item.id === notificationId && !item.read_at ? { ...item, read_at: readAt } : item))
      queryClient.setQueriesData(lists, (data: unknown) => {
        if (Array.isArray(data)) return read(data as NotificationRecord[])
        if (data && typeof data === 'object' && 'items' in data) return { ...data, items: read((data as { items: NotificationRecord[] }).items) }
        return data
      })
    },
    // after a failure too: the refresh puts the dot back
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.workspace(workspaceId) })
    },
  })
}

export function useMarkAllNotificationsRead(workspaceId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const { data } = await readAllNotifications({
        client: apiClient,
        path: { workspace_id: workspaceId },
        throwOnError: true,
      })
      return required(data, i18n.t('chat.inbox.api.readAllEmpty'))
    },
    // Stay pending until the unread count refreshes, so the button does not re-enable for a moment.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.workspace(workspaceId) }),
  })
}

const IMPORTS: Record<string, { name: string; page: string }> = {
  asana: { name: 'Asana', page: '/tasks-import' },
  linear: { name: 'Linear', page: '/tasks-import/linear' },
  trello: { name: 'Trello', page: '/tasks-import/trello' },
  notion: { name: 'Notion', page: '/docs/import' },
  obsidian: { name: 'Obsidian', page: '/docs/import/obsidian' },
}

/** The pull request a GitHub notice is about; it opens over the Inbox. */
export function notificationPull(notification: NotificationRecord): PullRef | null {
  if (!notification.kind.startsWith('github_')) return null
  const [owner, repo] = (notification.github_repository ?? '').split('/')
  return owner && repo && notification.github_pull_number ? { owner, repo, number: notification.github_pull_number } : null
}

/** Where a notification leads: the task, the page with the comment thread open, the page at the mention, the chat message, or the import. */
export function notificationTarget(notification: NotificationRecord): string | null {
  if (notification.kind.startsWith('github_')) {
    const [owner, repo] = (notification.github_repository ?? '').split('/')
    return owner && repo && notification.github_pull_number ? pullPath({ owner, repo, number: notification.github_pull_number }) : null
  }
  if (notification.kind === 'chat_reported') return '/settings/reports'
  if (notification.kind === 'import_finished') {
    const source = IMPORTS[notification.import_source ?? '']
    return source && notification.import_id ? `${source.page}/${notification.import_id}` : null
  }
  if (notification.kind === 'chat_mentioned' && notification.chat_conversation_id) {
    const message = notification.chat_message_id ? `?m=${encodeURIComponent(notification.chat_message_id)}` : ''
    return `/chat/${notification.chat_conversation_id}${message}`
  }
  if (notification.kind === 'page_mentioned' && notification.page_id) {
    const block = notification.page_block_id ? `?block=${encodeURIComponent(notification.page_block_id)}` : ''
    return `/docs/${notification.page_id}${block}`
  }
  if (notification.kind === 'page_comment_mentioned' && notification.page_id) {
    const thread = notification.page_thread_id ? `?thread=${encodeURIComponent(notification.page_thread_id)}` : ''
    return `/docs/${notification.page_id}${thread}`
  }
  // the task page replaces the id with the identifier once the task loads
  return notification.task_id ? taskPath({ id: notification.task_id }) : null
}

/** The second line of a notice: the Orbit actor and the body. Imports are the user's own, and a GitHub notice names
 *  the GitHub account in its title (it may have no Orbit account), so those show the body alone. */
export function notificationLine(notification: NotificationRecord, body: string, actorName: string | undefined): string {
  if (!actorName || notification.import_id || notification.kind.startsWith('github_')) return body
  return `${actorName} · ${body}`
}

/** The current status of a task notification's task; `done` when the task is completed, cancelled or a duplicate. */
export function notificationTaskStatus(notification: NotificationRecord) {
  const { task_status_name: name, task_status_color: color, task_status_category: category } = notification
  if (!name || !color || !category) return undefined
  return { name, color, category: category as StatusCategory, done: category === 'completed' || category === 'cancelled' || category === 'duplicate' }
}

/** Mentions in task comments and descriptions, page comments, page bodies and chat. */
export function isMention(notification: NotificationRecord): boolean {
  return ['comment_mentioned', 'description_mentioned', 'page_comment_mentioned', 'page_mentioned', 'chat_mentioned'].includes(
    notification.kind,
  )
}

export function notificationCopy(notification: NotificationRecord, pageTitle?: string, actorName?: string): { title: string; body: string } {
  if (notification.kind.startsWith('github_')) {
    // the GitHub login: who acted may have no Orbit account
    const who = notification.github_actor_login ?? i18n.t('chat.inbox.copy.someone')
    const body = `${notification.github_repository ?? ''}#${notification.github_pull_number ?? ''}`
    if (notification.kind === 'github_review_requested') return { title: i18n.t('chat.inbox.copy.githubReviewRequested', { who }), body }
    if (notification.kind === 'github_merged') return { title: i18n.t('chat.inbox.copy.githubMerged', { who }), body }
    if (notification.github_review_state === 'approved') return { title: i18n.t('chat.inbox.copy.githubApproved', { who }), body }
    if (notification.github_review_state === 'changes_requested') return { title: i18n.t('chat.inbox.copy.githubChangesRequested', { who }), body }
    return { title: i18n.t('chat.inbox.copy.githubCommented', { who }), body }
  }
  if (notification.kind === 'import_finished') {
    const name = IMPORTS[notification.import_source ?? '']?.name ?? i18n.t('chat.inbox.copy.importFallbackName')
    return notification.import_status === 'failed'
      ? { title: i18n.t('chat.inbox.copy.importFailed', { name }), body: i18n.t('chat.inbox.copy.importFailedBody') }
      : { title: i18n.t('chat.inbox.copy.importComplete', { name }), body: i18n.t('chat.inbox.copy.importCompleteBody') }
  }
  if (notification.kind === 'chat_mentioned') {
    const name = actorName ?? i18n.t('chat.inbox.copy.someone')
    return { title: i18n.t('chat.inbox.copy.chatMentioned', { name }), body: i18n.t('chat.inbox.copy.chatMentionedBody') }
  }
  if (notification.kind === 'chat_reported') {
    const name = actorName ?? i18n.t('chat.inbox.copy.someone')
    return { title: i18n.t('chat.inbox.copy.chatReported', { name }), body: i18n.t('chat.inbox.copy.chatReportedBody') }
  }
  if (notification.kind === 'page_mentioned') {
    const name = actorName ?? i18n.t('chat.inbox.copy.someone')
    const title = pageTitle === undefined
      ? i18n.t('chat.inbox.copy.pageMentionedAny', { name })
      : i18n.t('chat.inbox.copy.pageMentioned', { name, title: pageTitle.trim() || i18n.t('chat.inbox.copy.untitled') })
    return { title, body: i18n.t('chat.inbox.copy.pageBody') }
  }
  if (notification.kind === 'page_comment_mentioned') {
    const body = pageTitle === undefined
      ? i18n.t('chat.inbox.copy.pageCommentBodyAny')
      : i18n.t('chat.inbox.copy.pageCommentBody', { title: pageTitle.trim() || i18n.t('chat.inbox.copy.untitled') })
    return { title: i18n.t('chat.inbox.copy.pageCommentTitle'), body }
  }
  if (notification.kind === 'comment_mentioned') {
    return { title: i18n.t('chat.inbox.copy.mentionedTitle'), body: i18n.t('chat.inbox.copy.commentMentionBody') }
  }
  if (notification.kind === 'description_mentioned') {
    return { title: i18n.t('chat.inbox.copy.mentionedTitle'), body: i18n.t('chat.inbox.copy.descriptionMentionBody') }
  }
  return { title: i18n.t('chat.inbox.copy.taskAssignedTitle'), body: i18n.t('chat.inbox.copy.taskAssignedBody') }
}
