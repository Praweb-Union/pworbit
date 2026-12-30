import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { createProject, projectDraft, projects, type ProjectRecord } from '../data/orbit'
import { keys } from '../data/keys'
import { useOrbit } from '../orbit-context'
import { Button, Input } from '../ui'
import { useTranslation } from '../i18n'
import { ChoiceGroup } from './chat/Sheet'
import { Dialog } from './settings/Dialog'

/** The web's `NewProjectModal`: a name and who sees it, then Create project. A failure keeps the dialog and the name for a retry. */
export function NewProjectSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (project: ProjectRecord) => void }) {
  const { t } = useTranslation()
  const { client, workspaceId } = useOrbit()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [access, setAccess] = useState<'workspace' | 'private'>('workspace')
  const create = useMutation({
    mutationFn: async ({ projectName, isPrivate }: { projectName: string; isPrivate: boolean }) => {
      // A fresh list, so the key skips the keys of projects that other members made since the last load.
      const existing = await projects(client, workspaceId)
      return createProject(client, workspaceId, { ...projectDraft(projectName, existing.map((project) => project.key)), private: isPrivate })
    },
    // The creator gets `projects.manage` in the new project: refetch the workspace too, so its
    // `project_permissions` unlock the project's settings before the project opens.
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.projects(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: keys.workspaces }),
    ]),
  })
  const close = () => {
    if (create.isPending) return
    setName('')
    setAccess('workspace')
    create.reset()
    onClose()
  }
  const submit = () => {
    const projectName = name.trim()
    if (!projectName || create.isPending) return
    create.mutate({ projectName, isPrivate: access === 'private' }, {
      onSuccess: (project) => {
        setName('')
        setAccess('workspace')
        create.reset()
        onCreated(project)
      },
    })
  }
  return (
    <Dialog
      visible={visible}
      title={t('tasks.mobile.newProject')}
      onClose={close}
      footer={
        <>
          <Button label={t('tasks.mobile.cancel')} variant="outline" disabled={create.isPending} onPress={close} />
          <Button label={create.isPending ? t('tasks.mobile.creating') : t('tasks.mobile.createProject')} disabled={!name.trim() || create.isPending} onPress={submit} />
        </>
      }
    >
      <Input
        label={t('tasks.mobile.projectName')}
        required
        autoFocus
        value={name}
        editable={!create.isPending}
        onChangeText={setName}
        returnKeyType="done"
        onSubmitEditing={submit}
        error={create.isError ? t('tasks.mobile.projectCreateFailed') : undefined}
      />
      <ChoiceGroup
        label={t('tasks.mobile.access')}
        value={access}
        onChange={setAccess}
        options={[
          { value: 'workspace', label: t('tasks.mobile.workspace'), description: t('tasks.mobile.workspaceAccessDesc'), icon: 'people' },
          { value: 'private', label: t('tasks.mobile.private'), description: t('tasks.mobile.privateAccessDesc'), icon: 'lock' },
        ]}
      />
    </Dialog>
  )
}
