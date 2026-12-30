import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { SettingsCard } from '@/components/common/SettingsCard'
import { WorkspaceDangerZone } from '@/features/settings/components/WorkspaceDangerZone'
import { useTranslation } from '@/lib/i18n'

export function DangerZonePage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  if (!useCan('workspace.delete')) return (
    <SettingsCard title={t('settings.webCore.dangerZone.title')}>
      <p>{t('settings.webCore.dangerZone.ownerOnly')}</p>
    </SettingsCard>
  )
  return <WorkspaceDangerZone key={workspace.id} />
}
