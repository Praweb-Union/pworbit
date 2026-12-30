import { router } from 'expo-router'
import { useState } from 'react'
import { Alert } from 'react-native'

import type { Teamspace } from '../../data/orbit'
import { useTeamspaceWrites } from '../../hooks/docs'
import { usePages, useTeamspaces } from '../../queries'
import { useTheme } from '../../theme'
import { useTranslation } from '../../i18n'
import { Icon } from '../../ui'
import { ActionSheet, type SheetAction } from '../settings/Dialog'
import { Note, RowText, SettingsCard, SettingsRow } from '../settings/Shell'

/** The teamspace that holds the project's docs (#64), as on the web's project settings: pick one, make one, or open it. */
export function ProjectDocsCard({ project }: { project: { id: string; name: string } }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const teamspaces = useTeamspaces()
  const pages = usePages()
  const writes = useTeamspaceWrites()
  const [picking, setPicking] = useState(false)
  const all = teamspaces.data ?? []
  const linked = all.find((teamspace) => teamspace.project_id === project.id)
  // A teamspace of another project is not offered: a project has one, and a teamspace holds one project.
  const choices = all.filter((teamspace) => !teamspace.project_id || teamspace.project_id === project.id)
  const firstPage = linked ? pages.data?.find((page) => page.teamspace_id === linked.id && !page.parent_id) : undefined
  const busy = writes.save.isPending || writes.create.isPending

  const link = (teamspace: Teamspace, projectId: string | null) => writes.save.mutateAsync({ teamspace, project_id: projectId })
  const choose = async (next: Teamspace | null) => {
    if ((next?.id ?? null) === (linked?.id ?? null)) return
    try {
      if (linked) await link(linked, null)
      if (next) await link(next, project.id)
    } catch {
      Alert.alert(t('tasks.mobile.couldNotChangeDocsTeamspace'), t('tasks.mobile.tryAgain'))
    }
  }
  const create = async () => {
    try {
      await link(await writes.create.mutateAsync(project.name.slice(0, 100)), project.id)
    } catch {
      Alert.alert(t('tasks.mobile.couldNotCreateDocsTeamspace'), t('tasks.mobile.tryAgain'))
    }
  }

  const actions: SheetAction[] = [
    { label: t('tasks.mobile.noDocsTeamspace'), icon: linked ? undefined : 'check', onPress: () => void choose(null) },
    ...choices.map((teamspace): SheetAction => ({ label: teamspace.name, icon: teamspace.id === linked?.id ? 'check' : 'people', onPress: () => void choose(teamspace) })),
    ...(linked ? [] : [{ label: t('tasks.mobile.createDocsTeamspace'), icon: 'plus', onPress: () => void create() } satisfies SheetAction]),
  ]

  return (
    <SettingsCard
      title={t('tasks.mobile.docs')}
      description={t('tasks.mobile.docsCardDesc')}
      flush={teamspaces.isSuccess}
    >
      {teamspaces.isPending ? <Note loading>{t('tasks.mobile.loadingTeamspaces')}</Note> : null}
      {teamspaces.isError ? <Note error>{t('tasks.mobile.loadTeamspacesFailed')}</Note> : null}
      {teamspaces.isSuccess ? (
        <>
          <SettingsRow first label={t('tasks.mobile.docsTeamspaceLabel', { name: linked?.name ?? t('tasks.mobile.none') })} onPress={busy ? undefined : () => setPicking(true)}>
            <Icon name="people" size={16} color={colors.mutedForeground} />
            <RowText title={linked?.name ?? t('tasks.mobile.noDocsTeamspace')} subtitle={linked ? (firstPage ? undefined : t('tasks.mobile.noPagesYet')) : t('tasks.mobile.tapToPickTeamspace')} />
          </SettingsRow>
          {firstPage ? (
            <SettingsRow label={t('tasks.mobile.openDocs')} onPress={() => router.push(`/docs/${firstPage.id}`)}>
              <Icon name="docs" size={16} color={colors.mutedForeground} />
              <RowText title={t('tasks.mobile.openDocs')} />
            </SettingsRow>
          ) : null}
        </>
      ) : null}
      <ActionSheet visible={picking} title={t('tasks.mobile.docsTeamspace')} actions={actions} onClose={() => setPicking(false)} />
    </SettingsCard>
  )
}
