import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, Edit as Pencil, Xmark as X, Plus } from 'reicon-react'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Tip } from '@/components/common/Tip'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { LoadingText } from '@/components/ui/spinner'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCreateTaskField, useProjectTaskFields, useSetProjectTaskFields, useTaskFields, useUpdateTaskField } from '@/features/tasks/api/fields'
import { TaskFieldDialog } from '@/features/tasks/components/TaskFieldForm'
import { fieldKindLabel } from '@/features/tasks/fieldsLib'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { useTranslation } from '@/lib/i18n'

/** The gallery fields this project's tasks show, in order: add one (or a new one), reorder, remove. */
export function ProjectFieldsCard({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const shown = useProjectTaskFields(workspace.id, projectId)
  const gallery = useTaskFields(workspace.id)
  const setFields = useSetProjectTaskFields(workspace.id, projectId)
  const createField = useCreateTaskField(workspace.id)
  const updateField = useUpdateTaskField(workspace.id)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string>()
  const list = shown.data ?? []
  const editing = list.find((field) => field.id === editingId)
  const ids = list.map((field) => field.id)
  const addable = (gallery.data ?? []).filter((field) => !ids.includes(field.id))

  const save = (next: string[]) => setFields.mutate(next)
  const move = (index: number, by: -1 | 1) => {
    const next = [...ids]
    const [moved] = next.splice(index, 1)
    next.splice(index + by, 0, moved!)
    save(next)
  }

  return (
    <>
      <SettingsCard
        title={t('tasks.project.nav.fields')}
        description={t('tasks.project.fields.description')}
        actions={!readOnly ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" disabled={setFields.isPending}><Plus className="size-3.5" />{t('tasks.project.fields.add')}</Button>} />
            <DropdownMenuContent align="end" className="w-auto min-w-52">
              {addable.map((field) => (
                <DropdownMenuItem key={field.id} onClick={() => save([...ids, field.id])}>
                  <span className="truncate">{field.name}</span>
                  <span className="ml-auto pl-3 text-xs text-muted-foreground">{fieldKindLabel(field.kind)}</span>
                </DropdownMenuItem>
              ))}
              {addable.length > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem onClick={() => { createField.reset(); setCreating(true) }}>
                <Plus className="size-3.5" />
                {t('tasks.project.fields.new')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : undefined}
        flush
      >
        <div className="flex flex-col divide-y">
          {shown.isPending ? <SettingsRow><LoadingText>{t('tasks.project.fields.loading')}</LoadingText></SettingsRow> : null}
          {shown.isError ? <SettingsRow role="alert">{t('tasks.project.fields.loadFailed')}</SettingsRow> : null}
          {shown.isSuccess && list.length === 0 ? (
            <SettingsRow className="text-sm text-muted-foreground">
              {t('tasks.project.fields.emptyPrefix')}<Link className="text-foreground underline" to="/settings/task-fields">{t('tasks.project.fields.fieldGallery')}</Link>.
            </SettingsRow>
          ) : null}
          {list.map((field, index) => (
            <SettingsRow key={field.id} className="group/row flex-nowrap">
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                {field.name}
                <span className="font-normal text-muted-foreground"> · {fieldKindLabel(field.kind)}</span>
              </span>
              {!readOnly ? (
                <div className="flex shrink-0 gap-1">
                  {field.can_manage ? (
                    <Tip label={t('tasks.project.fields.rename')}><Button variant="ghost" size="icon-sm" aria-label={t('tasks.project.fields.renameNamed', { name: field.name })} disabled={updateField.isPending} onClick={() => { updateField.reset(); setEditingId(field.id) }}><Pencil className="size-3.5" /></Button></Tip>
                  ) : null}
                  <Tip label={t('tasks.project.moveUp')}><Button variant="ghost" size="icon-sm" aria-label={t('tasks.project.moveUpNamed', { name: field.name })} disabled={index === 0 || setFields.isPending} onClick={() => move(index, -1)}><ArrowUp className="size-3.5" /></Button></Tip>
                  <Tip label={t('tasks.project.moveDown')}><Button variant="ghost" size="icon-sm" aria-label={t('tasks.project.moveDownNamed', { name: field.name })} disabled={index === list.length - 1 || setFields.isPending} onClick={() => move(index, 1)}><ArrowDown className="size-3.5" /></Button></Tip>
                  <Tip label={t('tasks.project.removeFromProject')}><Button variant="ghost" size="icon-sm" aria-label={t('tasks.project.removeNamed', { name: field.name })} disabled={setFields.isPending} onClick={() => save(ids.filter((id) => id !== field.id))}><X className="size-3.5" /></Button></Tip>
                </div>
              ) : null}
            </SettingsRow>
          ))}
          {setFields.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{t('tasks.project.fields.saveFailed')}</SettingsRow> : null}
        </div>
      </SettingsCard>
      {creating ? (
        <TaskFieldDialog
          title={t('tasks.project.fields.newTitle')}
          gallery={gallery.data}
          submitLabel={t('tasks.project.fields.createAndAdd')}
          pending={createField.isPending || setFields.isPending}
          error={createField.isError ? t('tasks.project.fields.createFailed') : undefined}
          onClose={() => setCreating(false)}
          onSubmit={async (body) => {
            const field = await createField.mutateAsync(body)
            await setFields.mutateAsync([...ids, field.id])
            setCreating(false)
          }}
        />
      ) : null}
      {editing ? (
        <TaskFieldDialog
          title={t('tasks.project.fields.renameTitle', { name: editing.name })}
          initial={editing}
          submitLabel={t('common.save')}
          pending={updateField.isPending}
          error={updateField.isError ? t('tasks.project.fields.editSaveFailed') : undefined}
          onClose={() => setEditingId(undefined)}
          onSubmit={async ({ name, options }) => {
            await updateField.mutateAsync({ fieldId: editing.id, body: { name, options, expected_version: editing.version } })
            setEditingId(undefined)
          }}
        />
      ) : null}
    </>
  )
}
