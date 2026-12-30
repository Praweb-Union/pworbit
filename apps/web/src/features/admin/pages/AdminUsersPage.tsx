import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Copy } from 'reicon-react'
import type { AdminUser } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { confirmAction } from '@/components/common/confirmAction'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ADMIN_USER_RESULTS, useAdminUsers, useAdminUserSummary, useChangeUserEmail, useCreateRecoveryLink, useResetTwoFactor, useSetInstanceAdmin, useSetSuspension } from '@/features/admin/api'
import { useAuthOptions, useCurrentUser } from '@/features/auth/api'
import { useIsRoot } from '@/features/workspaces/permissions'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { writeClipboard } from '@/lib/clipboard'
import { useTranslation } from '@/lib/i18n'

function failure(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.problem.detail : fallback
}

function MenuItemReason({ children }: { children: string }) {
  return <span className="block text-xs text-muted-foreground">{children}</span>
}

/** A row of labelled numbers; `–` until the value loads. */
function StatGrid({ stats }: { stats: { label: string; value: number | undefined }[] }) {
  return (
    <dl className="grid grid-flow-col auto-cols-fr divide-x">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col gap-1 px-4 py-3">
          <dt className="text-xs text-muted-foreground">{stat.label}</dt>
          <dd className="text-xl font-semibold text-foreground tabular-nums">{stat.value ?? '–'}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The number of accounts and, on Orbit Cloud, of workspaces on a trial and with an expired trial; then the daily,
 * weekly and monthly active users.
 */
function SummaryCard() {
  const { t } = useTranslation()
  const summary = useAdminUserSummary().data
  return (
    <>
      <SettingsCard title={t('admin.web.users.overviewTitle')} description={t('admin.web.users.overviewDescription')} flush>
        <StatGrid
          stats={[
            { label: t('admin.web.users.stats.users'), value: summary?.users },
            ...(summary?.trials ? [
              { label: t('admin.web.users.stats.trialsOngoing'), value: summary.trials.ongoing },
              { label: t('admin.web.users.stats.trialsExpired'), value: summary.trials.expired },
            ] : []),
          ]}
        />
      </SettingsCard>
      <SettingsCard title={t('admin.web.users.activeTitle')} description={t('admin.web.users.activeDescription')} flush>
        <StatGrid
          stats={[
            { label: t('admin.web.users.stats.daily'), value: summary?.active.daily },
            { label: t('admin.web.users.stats.weekly'), value: summary?.active.weekly },
            { label: t('admin.web.users.stats.monthly'), value: summary?.active.monthly },
          ]}
        />
      </SettingsCard>
    </>
  )
}

/**
 * Accounts on the instance, found by a search on the server; the page lists nobody until you search. Nobody manages the root account, their own account or
 * a deleted one here, except that an admin may change their own email; only the root user manages instance admins
 * (the server enforces the same rules).
 */
export function AdminUsersPage() {
  const { t } = useTranslation()
  const suspension = useSetSuspension()
  const recovery = useCreateRecoveryLink()
  const instanceAdmin = useSetInstanceAdmin()
  const twoFactorReset = useResetTwoFactor()
  const viewerIsRoot = useIsRoot()
  const viewerId = useCurrentUser().data?.id
  const options = useAuthOptions().data
  const cloud = options?.billing_enabled === true
  const mailBlocked = cloud && !options.email_enabled
  const [link, setLink] = useState<{ user: AdminUser; url: string; expiresAt: string } | null>(null)
  const [emailUser, setEmailUser] = useState<AdminUser | null>(null)
  const [query, setQuery] = useState('')
  const manageable = (user: AdminUser) => !user.deleted && !user.root && user.id !== viewerId && !(user.admin && !viewerIsRoot)
  const search = useDebouncedValue(query.trim(), 250)
  const users = useAdminUsers(search)

  async function suspend(user: AdminUser) {
    const confirmed = await confirmAction({
      title: t('admin.web.users.suspendConfirmTitle', { name: user.display_name }),
      description: t('admin.web.users.suspendConfirmDescription'),
      confirmLabel: t('admin.web.users.suspendConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    suspension.mutate({ userId: user.id, suspended: true }, {
      onSuccess: () => toast(t('admin.web.users.suspended', { name: user.display_name })),
      onError: (error) => toast.error(failure(error, t('admin.web.users.suspendError'))),
    })
  }

  function reinstate(user: AdminUser) {
    suspension.mutate({ userId: user.id, suspended: false }, {
      onSuccess: () => toast(t('admin.web.users.reinstated', { name: user.display_name })),
      onError: (error) => toast.error(failure(error, t('admin.web.users.reinstateError'))),
    })
  }

  async function setAdmin(user: AdminUser, admin: boolean) {
    if (admin) {
      const confirmed = await confirmAction({
        title: t('admin.web.users.makeAdminConfirmTitle', { name: user.display_name }),
        description: t('admin.web.users.makeAdminConfirmDescription'),
        confirmLabel: t('admin.web.users.makeAdminConfirmLabel'),
      })
      if (!confirmed) return
    }
    instanceAdmin.mutate({ userId: user.id, admin }, {
      onSuccess: () => toast(admin ? t('admin.web.users.nowAdmin', { name: user.display_name }) : t('admin.web.users.noLongerAdmin', { name: user.display_name })),
      onError: (error) => toast.error(failure(error, t('admin.web.users.adminRoleError'))),
    })
  }

  async function resetTwoFactor(user: AdminUser) {
    const confirmed = await confirmAction({
      title: t('admin.web.users.resetTwoFactorConfirmTitle', { name: user.display_name }),
      description: cloud ? t('admin.web.users.resetTwoFactorDescriptionCloud') : t('admin.web.users.resetTwoFactorDescription'),
      confirmLabel: t('admin.web.users.resetTwoFactorConfirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    twoFactorReset.mutate(user.id, {
      onSuccess: () => toast(t('admin.web.users.twoFactorOff', { name: user.display_name })),
      onError: (error) => toast.error(failure(error, t('admin.web.users.resetTwoFactorError'))),
    })
  }

  function createLink(user: AdminUser) {
    recovery.mutate(user.id, {
      onSuccess: (created) => {
        if (created.url) setLink({ user, url: created.url, expiresAt: created.expires_at })
        else toast(t('admin.web.users.resetEmailSent'), { description: t('admin.web.users.resetEmailSentTo', { email: created.sent_to ?? user.email }) })
      },
      onError: (error) => toast.error(failure(error, cloud ? t('admin.web.users.resetEmailError') : t('admin.web.users.recoveryLinkError'))),
    })
  }

  return (
    <>
      <SummaryCard />
      <SettingsCard
        title={t('admin.web.users.title')}
        actions={<Input type="search" aria-label={t('admin.web.users.searchAria')} placeholder={t('admin.web.users.searchPlaceholder')} value={query} onChange={(event) => setQuery(event.target.value)} className="h-8 w-60 max-sm:w-40" />}
        flush
      >
        <div className="flex flex-col divide-y text-[0.8125rem]">
          {!search ? <SettingsRow role="status" className="text-muted-foreground">{t('admin.web.users.searchPrompt')}</SettingsRow> : null}
          {search && users.isPending ? <SettingsRow role="status">{t('admin.web.users.searching')}</SettingsRow> : null}
          {users.isError ? <SettingsRow role="alert">{t('admin.web.users.loadError')} <Button variant="ghost" onClick={() => void users.refetch()}>{t('admin.web.users.retry')}</Button></SettingsRow> : null}
          {search && users.data?.users.length === 0 ? <SettingsRow role="status">{t('admin.web.users.noMatch', { search })}</SettingsRow> : null}
          {search ? users.data?.users.map((user) => (
            <SettingsRow key={user.id} className="flex-nowrap" data-admin-user={user.id}>
              <Avatar size="sm" className="size-8">
                <AvatarFallback className="rounded-lg text-[0.6875rem] font-semibold">{(user.display_name || user.email).charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <span className="truncate">{user.display_name}</span>
                  {user.deleted ? <Badge variant="secondary">{t('admin.web.users.badgeDeleted')}</Badge> : (
                    <>
                      {user.root ? <Badge>{t('admin.web.users.badgeRoot')}</Badge> : user.admin ? <Badge variant="secondary">{t('admin.web.users.badgeAdmin')}</Badge> : null}
                      {user.two_factor ? <Badge variant="outline">2FA</Badge> : null}
                      {user.suspended ? <Badge variant="destructive">{t('admin.web.users.badgeSuspended')}</Badge> : null}
                    </>
                  )}
                </span>
                {/* a deleted account's email is a placeholder that frees the address */}
                <span className="truncate text-xs text-muted-foreground">{user.deleted ? t('admin.web.users.anonymized') : user.email}</span>
              </div>
              <span className="text-xs text-muted-foreground/70 max-[899px]:hidden">
                {user.workspace_count} {user.workspace_count === 1 ? t('admin.web.users.workspaceOne') : t('admin.web.users.workspaceMany')} · {user.last_active_at ? t('admin.web.users.active', { date: new Date(user.last_active_at).toLocaleDateString() }) : t('admin.web.users.neverSignedIn')}
              </span>
              <div className="flex w-24 justify-end">
                {user.deleted || (user.id !== viewerId && !manageable(user)) ? null : (
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="text-[0.6875rem]" aria-label={t('admin.web.users.manageAria', { name: user.display_name })} />}>
                      {t('admin.web.users.manage')}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto min-w-52">
                      <DropdownMenuItem disabled={mailBlocked} onClick={() => setEmailUser(user)}>
                        <span>{t('admin.web.users.changeEmail')}{mailBlocked ? <MenuItemReason>{t('admin.web.users.needsMailServer')}</MenuItemReason> : null}</span>
                      </DropdownMenuItem>
                      {manageable(user) ? (
                        <>
                          {viewerIsRoot && user.admin ? <DropdownMenuItem onClick={() => void setAdmin(user, false)}>{t('admin.web.users.removeAdmin')}</DropdownMenuItem> : null}
                          {viewerIsRoot && !user.admin && !user.suspended ? <DropdownMenuItem onClick={() => void setAdmin(user, true)}>{t('admin.web.users.makeAdmin')}</DropdownMenuItem> : null}
                          {user.suspended ? (
                            <DropdownMenuItem onClick={() => reinstate(user)}>{t('admin.web.users.reinstate')}</DropdownMenuItem>
                          ) : (
                            <>
                              <DropdownMenuItem disabled={mailBlocked} onClick={() => createLink(user)}>
                                <span>{cloud ? t('admin.web.users.sendPasswordReset') : t('admin.web.users.createRecoveryLink')}{mailBlocked ? <MenuItemReason>{t('admin.web.users.needsMailServer')}</MenuItemReason> : null}</span>
                              </DropdownMenuItem>
                              {user.two_factor ? (
                                <DropdownMenuItem disabled={mailBlocked} onClick={() => void resetTwoFactor(user)}>
                                  <span>{t('admin.web.users.resetTwoFactor')}{mailBlocked ? <MenuItemReason>{t('admin.web.users.needsMailServer')}</MenuItemReason> : null}</span>
                                </DropdownMenuItem>
                              ) : null}
                              <DropdownMenuSeparator />
                              {/* data-danger (not variant="destructive"): the menu popup forces destructive items to the accent colour */}
                              <DropdownMenuItem
                                className="text-destructive focus:bg-destructive/10 focus:text-destructive focus:**:text-destructive"
                                data-danger="true"
                                onClick={() => void suspend(user)}
                              >
                                {t('admin.web.users.suspendAccount')}
                              </DropdownMenuItem>
                            </>
                          )}
                        </>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </SettingsRow>
          )) : null}
          {search && users.data?.more ? (
            <SettingsRow role="status" className="text-muted-foreground">{t('admin.web.users.showingFirst', { count: ADMIN_USER_RESULTS })}</SettingsRow>
          ) : null}
        </div>
      </SettingsCard>
      {link ? <RecoveryLinkDialog user={link.user} url={link.url} expiresAt={link.expiresAt} onClose={() => setLink(null)} /> : null}
      {emailUser ? <ChangeEmailDialog user={emailUser} cloud={cloud} onClose={() => setEmailUser(null)} /> : null}
    </>
  )
}

/** Self-hosted only: Orbit Cloud emails the link instead of showing it. */
function RecoveryLinkDialog({ user, url, expiresAt, onClose }: { user: AdminUser; url: string; expiresAt: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await writeClipboard(url)
      setCopied(true)
      toast(t('admin.web.users.recoveryLinkCopied'))
    } catch {
      toast.error(t('admin.web.users.copyLinkError'))
    }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('admin.web.users.recoveryLinkTitle', { name: user.display_name })}</DialogTitle>
          <DialogDescription>
            {t('admin.web.users.recoveryLinkDescription', { email: user.email, time: new Date(expiresAt).toLocaleTimeString() })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input aria-label={t('admin.web.users.recoveryLinkAria')} value={url} readOnly onFocus={(event) => event.target.select()} />
          <Button type="button" variant="outline" onClick={() => void copy()}>
            <Copy className="size-3.5" />
            {copied ? t('admin.web.users.copied') : t('admin.web.users.copy')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** A 422 or a taken address is about the field; the rest shows under the form. */
function ChangeEmailDialog({ user, cloud, onClose }: { user: AdminUser; cloud: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const change = useChangeUserEmail()
  const [email, setEmail] = useState('')
  const emailId = useId()
  const problem = change.error instanceof ApiProblem ? change.error : null
  const fieldError = problem !== null && (problem.status === 422 || problem.code === 'email_taken')
  const detail = problem?.detail ?? t('admin.web.users.changeEmailError')

  return (
    <Modal
      title={t('admin.web.users.changeEmailTitle', { name: user.display_name })}
      description={cloud ? t('admin.web.users.changeEmailDescriptionCloud') : t('admin.web.users.changeEmailDescription')}
      onClose={onClose}
      dismissible={!change.isPending}
      className="sm:max-w-120"
    >
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault()
        change.mutate({ userId: user.id, email: email.trim() }, {
          onSuccess: () => {
            toast(t('admin.web.users.emailChanged', { name: user.display_name, email: email.trim() }))
            onClose()
          },
        })
      }}>
        <FieldGroup>
          <Field data-invalid={fieldError || undefined}>
            <FieldLabel htmlFor={emailId}>{t('admin.web.users.newEmail')}</FieldLabel>
            <Input id={emailId} type="email" required autoFocus autoComplete="off" aria-invalid={fieldError || undefined} value={email} onChange={(event) => setEmail(event.target.value)} />
            {fieldError ? <FieldError>{detail}</FieldError> : <FieldDescription>{t('admin.web.users.nowEmail', { email: user.email })}</FieldDescription>}
          </Field>
        </FieldGroup>
        {change.error && !fieldError ? <p role="alert" className="text-[0.8125rem] text-destructive">{detail}</p> : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="ghost" disabled={change.isPending} />}>{t('admin.web.users.cancel')}</DialogClose>
          <Button type="submit" disabled={change.isPending || !email.trim()}>{change.isPending ? t('admin.web.users.saving') : t('admin.web.users.changeEmail')}</Button>
        </DialogFooter>
      </form>
    </Modal>
  )
}
