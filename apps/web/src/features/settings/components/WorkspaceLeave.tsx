import { Link, useNavigate } from 'react-router'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { useCurrentUser } from '@/features/auth/api'
import { useLeaveWorkspace, useMembers } from '@/features/workspaces/api'
import { useBillingEnabled } from '@/features/workspaces/billing'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { useTranslation } from '@/lib/i18n'

/** Any member may leave a workspace; its owner must transfer ownership first (`can_remove` on the caller's own row). */
export function WorkspaceLeave() {
  const { t } = useTranslation()
  const { workspace, workspaces } = useWorkspace()
  const userId = useCurrentUser().data?.id
  const members = useMembers(workspace.id)
  const leave = useLeaveWorkspace(workspace.id)
  const navigate = useNavigate()
  const membership = members.data?.find((member) => member.id === userId)
  // Orbit Cloud refuses ownership transfer.
  const billing = useBillingEnabled()

  // The server allows everyone but the owner to leave.
  if (membership && !membership.can.remove) return (
    <SettingsCard title={t('settings.webCore.leave.title')}>
      {billing ? (
        <p className="text-[0.8125rem] text-muted-foreground">
          {t('settings.webCore.leave.ownerCloudPrefix')}<Link to="/settings/danger-zone" className="text-foreground underline underline-offset-4">{t('settings.webCore.leave.dangerZone')}</Link>{t('settings.webCore.leave.period')}
        </p>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {t('settings.webCore.leave.ownerPrefix')}<Link to="/settings/members" className="text-foreground underline underline-offset-4">{t('settings.webCore.leave.members')}</Link>{t('settings.webCore.leave.ownerMiddle')}<Link to="/settings/danger-zone" className="text-foreground underline underline-offset-4">{t('settings.webCore.leave.dangerZone')}</Link>{t('settings.webCore.leave.period')}
        </p>
      )}
    </SettingsCard>
  )

  async function leaveConfirmed() {
    if (!membership || leave.isPending) return
    const confirmed = await confirmAction({
      title: t('settings.webCore.leave.confirmTitle', { name: workspace.name }),
      description: t('settings.webCore.leave.confirmDescription'),
      confirmLabel: t('settings.webCore.leave.confirmLabel'),
      danger: true,
    })
    if (!confirmed) return
    try {
      await leave.mutateAsync(membership)
    } catch {
      return // The card shows the error.
    }
    // With no other workspace, `WorkspaceProvider` opens the onboarding (or Admin, for an operator).
    const next = workspaces.find((item) => item.id !== workspace.id)
    if (next) navigate(`/tasks?${new URLSearchParams({ workspace: next.id })}`, { replace: true })
  }

  return (
    <SettingsCard title={t('settings.webCore.leave.title')}>
      <div className="flex flex-col items-start gap-2">
        <Button type="button" variant="destructive" disabled={!membership || leave.isPending} onClick={() => void leaveConfirmed()}>
          {leave.isPending ? t('settings.webCore.leave.leaving') : t('settings.webCore.leave.title')}
        </Button>
        {leave.isError ? <p role="alert" className="text-[0.8125rem] text-destructive">{t('settings.webCore.leave.failed')}</p> : null}
      </div>
    </SettingsCard>
  )
}
