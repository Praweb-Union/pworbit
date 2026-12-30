import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import { queryKeys } from '@/api/queryKeys'
import { listSessions, revokeSession } from '@orbit/api/generated/sdk.gen'
import type { SessionRecord } from '@orbit/api/generated/types.gen'
import { i18n } from '@/lib/i18n'

export interface SessionView extends SessionRecord {
  current: boolean
  device: string
  browser: string
}

export function sessionView(session: SessionRecord): SessionView {
  return { ...session, device: i18n.t('settings.webCore.sessions.device'), browser: i18n.t('settings.webCore.sessions.browser') }
}

export function useSessions() {
  return useQuery({
    queryKey: queryKeys.sessions,
    queryFn: async () => {
      const { data } = await listSessions({ client: apiClient, throwOnError: true })
      if (!data) throw new Error(i18n.t('settings.webCore.sessions.empty'))
      return data.map(sessionView)
    },
  })
}

export class SessionRevocationError extends Error {
  failedIds: string[]
  total: number

  constructor(failedIds: string[], total: number) {
    super(i18n.t('settings.webCore.sessions.revokeFailed', { failed: failedIds.length, total }))
    this.failedIds = failedIds
    this.total = total
  }
}

export function useRevokeSessions() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (sessionIds: string[]) => {
      const failedIds: string[] = []
      for (const id of sessionIds) {
        try {
          await revokeSession({ client: apiClient, path: { id }, throwOnError: true })
        } catch {
          failedIds.push(id)
        }
      }
      if (failedIds.length > 0) throw new SessionRevocationError(failedIds, sessionIds.length)
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.sessions }),
  })
}
