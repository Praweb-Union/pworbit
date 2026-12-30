import { fieldKindLabel } from '@orbit/api/taskFields'
import { router } from 'expo-router'
import { useState } from 'react'

import { canInProject } from '../../data/permissions'
import type { TaskField } from '../../data/task-api'
import { moveId } from '../../data/task-fields'
import { useSetProjectTaskFields, useTaskFieldGallery, useTaskFieldWrites } from '../../hooks/task-fields'
import { useOrbit } from '../../orbit-context'
import { useTheme } from '../../theme'
import { useTranslation } from '../../i18n'
import { Icon, Text } from '../../ui'
import { ActionSheet } from '../settings/Dialog'
import { Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../settings/Shell'
import { Sheet, SheetList, SheetRow } from './Sheet'
import { useProjectTaskFields } from './TaskFields'
import { TaskFieldForm } from './TaskFieldForm'

/**
 * The gallery fields this project's tasks show, in order (the web's `ProjectFieldsCard`): add one (or a new one),
 * move, remove. Without `projects.manage` the list is read-only.
 */
export function ProjectFieldsCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const { colors } = useTheme()
  const canManage = canInProject(workspace, 'projects.manage', projectId)
  const shown = useProjectTaskFields(projectId)
  const gallery = useTaskFieldGallery()
  const setFields = useSetProjectTaskFields(projectId)
  const { create, update } = useTaskFieldWrites()
  const [adding, setAdding] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<TaskField | null>(null)
  const [menu, setMenu] = useState<TaskField | null>(null)
  const list = shown.data ?? []
  const ids = list.map((field) => field.id)
  const addable = (gallery.data ?? []).filter((field) => !ids.includes(field.id))
  const index = menu ? ids.indexOf(menu.id) : -1

  const save = (next: string[]) => setFields.mutate(next)
  const openGallery = () => router.push('/settings/task-fields')

  return (
    <SettingsCard
      title={t('tasks.mobile.fields')}
      description={t('tasks.mobile.fieldsDesc')}
      flush
      actions={canManage ? <SmallOutlineButton label={t('tasks.mobile.addField')} icon="plus" onPress={() => setAdding(true)} /> : undefined}
    >
      {shown.isPending ? <SettingsRow first><Note loading>{t('tasks.mobile.loadingFields')}</Note></SettingsRow> : null}
      {shown.isError ? <SettingsRow first><Note error>{t('tasks.mobile.loadFieldsFailed')}</Note></SettingsRow> : null}
      {shown.isSuccess && list.length === 0 ? (() => {
        const [before, after] = t('tasks.mobile.noFieldsNote', { link: '\u0000' }).split('\u0000')
        return (
          <SettingsRow first>
            <Note>
              {before}
              <Text accessibilityRole="link" onPress={openGallery} className="text-[13px] leading-[19px] text-foreground underline">
                {t('tasks.mobile.fieldGalleryLink')}
              </Text>
              {after}
            </Note>
          </SettingsRow>
        )
      })() : null}
      {list.map((field, at) => (
        <SettingsRow key={field.id} first={at === 0} label={t('tasks.mobile.fieldRowLabel', { name: field.name, kind: fieldKindLabel(field.kind) })} onPress={canManage ? () => setMenu(field) : undefined}>
          <RowText title={field.name} subtitle={fieldKindLabel(field.kind)} />
          {canManage ? <Icon name="more" size={16} color={colors.mutedForeground} /> : null}
        </SettingsRow>
      ))}
      {setFields.isError ? <SettingsRow><Note error>{t('tasks.mobile.fieldsSaveFailed')}</Note></SettingsRow> : null}

      <ActionSheet
        visible={menu !== null}
        title={menu?.name}
        actions={[
          ...(menu?.can_manage ? [{ label: t('tasks.mobile.renameField'), icon: 'edit' as const, onPress: () => { const field = menu; setMenu(null); setEditing(field) } }] : []),
          { label: t('tasks.mobile.moveUp'), icon: 'arrowUp', disabled: index <= 0 || setFields.isPending, onPress: () => save(moveId(ids, index, -1)) },
          { label: t('tasks.mobile.moveDown'), icon: 'arrowDown', disabled: index < 0 || index >= ids.length - 1 || setFields.isPending, onPress: () => save(moveId(ids, index, 1)) },
          { label: t('tasks.mobile.removeFromProject'), icon: 'close', destructive: true, disabled: setFields.isPending, onPress: () => menu && save(ids.filter((id) => id !== menu.id)) },
        ]}
        onClose={() => setMenu(null)}
      />
      <Sheet visible={adding} title={t('tasks.mobile.addField')} onClose={() => setAdding(false)}>
        <SheetList>
          {addable.map((field) => (
            <SheetRow
              key={field.id}
              label={field.name}
              subtitle={fieldKindLabel(field.kind)}
              onPress={() => {
                setAdding(false)
                save([...ids, field.id])
              }}
            />
          ))}
          <SheetRow
            label={t('tasks.mobile.newFieldEllipsis')}
            icon="plus"
            onPress={() => {
              setAdding(false)
              setCreating(true)
            }}
          />
          <SheetRow
            label={t('tasks.mobile.manageFieldGallery')}
            icon="settings"
            onPress={() => {
              setAdding(false)
              openGallery()
            }}
          />
        </SheetList>
      </Sheet>
      {editing ? (
        <TaskFieldForm
          field={editing}
          gallery={gallery.data ?? []}
          submitLabel={t('common.save')}
          errorText={t('tasks.mobile.fieldSaveFailed')}
          onClose={() => setEditing(null)}
          onSave={(body) => update.mutateAsync({ field: editing, changes: { name: body.name, options: body.options } })}
        />
      ) : null}
      {creating ? (
        <TaskFieldForm
          field={null}
          gallery={gallery.data ?? []}
          submitLabel={t('tasks.mobile.createAndAdd')}
          errorText={t('tasks.mobile.fieldCreateFailed')}
          onClose={() => setCreating(false)}
          onSave={async (body) => {
            const field = await create.mutateAsync(body)
            await setFields.mutateAsync([...ids, field.id])
          }}
        />
      ) : null}
    </SettingsCard>
  )
}
