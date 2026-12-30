import { trashedNotice, trashIdentifier } from '@orbit/api/trash'
import { router, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'

import { Attachments, type ShownFile } from '../../../../../components/tasks/Attachments'
import { LabelPill } from '../../../../../components/tasks/pickers'
import { confirmDeleteForever, Property, TrashBanner, TrashPreview } from '../../../../../components/tasks/TrashPreview'
import { markdownToText } from '../../../../../data/markdown'
import { canPurgeTask } from '../../../../../data/permissions'
import { dueDateLabel, PRIORITY_LABEL, priorityOf, splitInlineFiles } from '../../../../../data/tasks'
import { useTaskTrash, useTaskTrashWrites, useTrashedTask } from '../../../../../hooks/tasks'
import { useOrbit } from '../../../../../orbit-context'
import { usePeople, useProjects } from '../../../../../queries'
import { errorMessage } from '../../../../../session-context'
import { useTranslation } from '../../../../../i18n'
import { Avatar, Button, PriorityIcon, StatusIcon, Text } from '../../../../../ui'

/** The web's `/tasks-trash/task/:taskId`: a trashed task, read-only, with Restore and Delete forever. */
export default function TrashedTaskScreen() {
  const { t } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const { workspace } = useOrbit()
  const task = useTrashedTask(id)
  const liveProjects = useProjects()
  const { projects: trashedProjects } = useTaskTrash()
  const people = usePeople()
  const writes = useTaskTrashWrites()
  if (task.isError) return <TrashPreview title="" gone="task" />
  if (!task.data || liveProjects.isPending || trashedProjects.isPending) return <TrashPreview title="" loading />
  const record = task.data
  const trashedProject = trashedProjects.data?.find((project) => project.id === record.project_id)
  const project = trashedProject ?? liveProjects.data?.find((item) => item.id === record.project_id)
  const subject = trashIdentifier(record, () => project?.key)
  const canPurge = canPurgeTask(workspace, record.project_id)
  const busy = writes.restoreTask.isPending || writes.purgeTask.isPending
  const failure = writes.restoreTask.error ?? writes.purgeTask.error
  const nameOf = (userId: string | null) => people.find((person) => person.id === userId)?.name
  const description = splitInlineFiles(record.description)
  const descriptionText = markdownToText(description.text)
  const files: ShownFile[] = description.files.map((file) => ({ key: file.path, ...file }))
  const priority = priorityOf(record)
  const assignees = record.assignee_ids.flatMap((userId) => people.filter((person) => person.id === userId))
  const banner = trashedProject ? (
    <TrashBanner text={t('tasks.mobile.projectInTrash', { name: trashedProject.name })}>
      <Button label={t('tasks.mobile.openProject')} size="sm" variant="outline" onPress={() => router.push(`/tasks/trash/project/${trashedProject.id}`)} />
    </TrashBanner>
  ) : (
    <TrashBanner text={trashedNotice('task', nameOf(record.deleted_by), record.deleted_at ?? record.updated_at)}>
      <Button label={t('tasks.mobile.restoreTask')} icon="refresh" size="sm" variant="outline" disabled={busy} onPress={() => writes.restoreTask.mutate(record, { onSuccess: (restored) => router.replace(`/tasks/${restored.id}`) })} />
      {canPurge ? (
        <Button
          label={t('tasks.mobile.deleteForever')}
          icon="trash"
          size="sm"
          variant="destructive"
          disabled={busy}
          onPress={() =>
            confirmDeleteForever(record.title || t('tasks.mobile.untitledTask'), t('tasks.mobile.deleteTaskTrashedDesc'), () =>
              writes.purgeTask.mutate(record.id, { onSuccess: () => router.navigate('/tasks/trash') }),
            )
          }
        />
      ) : null}
    </TrashBanner>
  )
  return (
    <TrashPreview title={subject ?? t('tasks.mobile.task')} banner={banner} error={failure ? errorMessage(failure) : null}>
      <Text selectable className="font-noto-semibold text-[20px] leading-[26px]">
        {record.title || t('tasks.mobile.untitledTask')}
      </Text>
      <View className="mt-4 gap-1">
        <Property name={t('tasks.mobile.project')}>
          <Text className="text-[13px]">{project?.name ?? t('tasks.mobile.unknownProject')}</Text>
        </Property>
        <Property name={t('tasks.mobile.status')}>
          <StatusIcon status={record.status} size={14} />
          <Text className="text-[13px]">{record.status.name}</Text>
        </Property>
        <Property name={t('tasks.mobile.priority')}>
          <PriorityIcon priority={priority} />
          <Text className="text-[13px]">{PRIORITY_LABEL[priority]}</Text>
        </Property>
        <Property name={t('tasks.mobile.assignees')}>
          {assignees.length > 0 ? (
            assignees.map((person) => (
              <View key={person.id} className="flex-row items-center gap-1.5 mr-2">
                <Avatar id={person.id} name={person.name} size={18} />
                <Text className="text-[13px]">{person.name}</Text>
              </View>
            ))
          ) : (
            <Text className="text-[13px] text-muted-foreground">{t('tasks.mobile.noAssignee')}</Text>
          )}
        </Property>
        <Property name={t('tasks.mobile.labels')}>
          {record.labels.length > 0 ? record.labels.map((label) => <LabelPill key={label.id} label={label} />) : <Text className="text-[13px] text-muted-foreground">{t('tasks.mobile.noLabels')}</Text>}
        </Property>
        <Property name={t('tasks.mobile.due')}>
          {record.due_at ? <Text className="text-[13px]">{dueDateLabel(record.due_at, record.due_start_at)}</Text> : <Text className="text-[13px] text-muted-foreground">{t('tasks.mobile.noDueDate')}</Text>}
        </Property>
      </View>
      {descriptionText ? (
        <Text selectable className="text-[16px] leading-[24px] mt-[19px]">
          {descriptionText}
        </Text>
      ) : null}
      <Attachments files={files} />
    </TrashPreview>
  )
}
