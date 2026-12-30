import { Monitor, Mobile as Smartphone } from 'reicon-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { relativeTime } from '@/lib/format'
import { SessionRevocationError, useRevokeSessions, useSessions } from '@/features/settings/api/sessions'
import { SettingsCard } from '@/components/common/SettingsCard'
import { useSlowPending } from '@/lib/useDebouncedValue'
import { RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { ListPager, usePagedList } from '@/components/common/ListPager'
import { useTranslation } from '@/lib/i18n'

/** Account view: the current user's signed-in devices. */
export function SessionsPage() {
  const { t } = useTranslation()
  const sessionsQuery = useSessions()
  const revokeSessions = useRevokeSessions()
  const revoking = useSlowPending(revokeSessions.isPending)
  const sessions = sessionsQuery.data ?? []
  const others = sessions.filter((s) => !s.current)
  // The current session stays first, so it is always on page 1.
  const ordered = [...sessions.filter((s) => s.current), ...others]
  const { visible, pager } = usePagedList(ordered)
  const failure = revokeSessions.error instanceof SessionRevocationError ? revokeSessions.error : null

  return (
    <>
      <SettingsCard
        title={t('settings.webCore.sessions.title')}
        description={t('settings.webCore.sessions.description')}
        actions={
          others.length > 0 ? (
            <Button type="button" variant="outline" disabled={revokeSessions.isPending} onClick={() => revokeSessions.mutate(others.map((session) => session.id))}>
              {t('settings.webCore.sessions.signOutAll')}
            </Button>
          ) : undefined
        }
        flush
      >
        <div className="flex flex-col divide-y">
          {sessionsQuery.isPending ? <SettingsRow><LoadingText>{t('settings.webCore.sessions.loading')}</LoadingText></SettingsRow> : null}
          {sessionsQuery.isError ? <SettingsRow role="alert">{t('settings.webCore.sessions.loadFailed')} <Button variant="ghost" onClick={() => void sessionsQuery.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
          {visible.map((session) => {
            return (
              <SettingsRow key={session.id} className="flex-nowrap">
                <RowIcon>
                  {session.device.toLowerCase().includes('iphone') || session.device.toLowerCase().includes('android') ? <Smartphone /> : <Monitor />}
                </RowIcon>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground">
                    {session.device} · {session.browser}
                    {session.current ? <Badge>{t('settings.webCore.sessions.current')}</Badge> : null}
                  </span>
                  <span className="text-xs text-muted-foreground/70">{t('settings.webCore.sessions.lastActive', { time: relativeTime(session.last_activity_at) })}</span>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  <Avatar size="sm" className="size-7">
                    <AvatarFallback className="rounded-lg text-[0.6875rem] font-semibold">{session.user.display_name.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  {session.user.display_name}
                </span>
                {!session.current ? (
                  <Button type="button" variant="ghost" disabled={revokeSessions.isPending} onClick={() => revokeSessions.mutate([session.id])}>
                    {t('settings.webCore.sessions.revoke')}
                  </Button>
                ) : null}
              </SettingsRow>
            )
          })}
          {revokeSessions.isError ? <SettingsRow role="alert">{failure ? t('settings.webCore.sessions.revokeFailed', { failed: failure.failedIds.length, total: failure.total }) : t('settings.webCore.sessions.revokeFailedGeneric')} <Button variant="ghost" onClick={() => revokeSessions.mutate(failure?.failedIds ?? revokeSessions.variables ?? [])}>{failure ? t('settings.webCore.sessions.retryFailed') : t('common.retry')}</Button></SettingsRow> : null}
          {revoking ? <SettingsRow role="status">{revokeSessions.variables?.length === 1 ? t('settings.webCore.sessions.revokingOne', { count: 1 }) : t('settings.webCore.sessions.revokingMany', { count: revokeSessions.variables?.length ?? 1 })}</SettingsRow> : null}
        </div>
        {pager.lastPage > 1 ? <ListPager {...pager} /> : null}
      </SettingsCard>
    </>
  )
}
