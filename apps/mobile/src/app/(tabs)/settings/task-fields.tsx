import { fieldKindLabel } from '@orbit/api/taskFields'
import { OPTIONAL_TASK_PROPERTIES, showsTaskProperty, withTaskProperty } from '@orbit/api/taskProperties'
import { useState } from 'react'
import { View } from 'react-native'

import { ActionSheet, ConfirmDialog, type ConfirmRequest } from '../../../components/settings/Dialog'
import { Note, SettingsCard, SettingsRow, SettingsShell, SmallOutlineButton, Toggle, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { Dot } from '../../../components/tasks/pickers'
import { TaskFieldForm } from '../../../components/tasks/TaskFieldForm'
import type { TaskField } from '../../../data/task-api'
import { projectsText } from '../../../data/task-fields'
import { useSetHiddenTaskProperties } from '../../../hooks/account'
import { useTaskFieldGallery, useTaskFieldWrites } from '../../../hooks/task-fields'
import { useOrbit } from '../../../orbit-context'
import { LabelTip, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** Milestone, cycle and estimate: owners and admins turn them off for the whole workspace. */
function BuiltInPropertiesCard() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const save = useSetHiddenTaskProperties()
  const canChange = workspace.permissions.includes('workspace.update')
  return (
    <SettingsCard
      title={t('settings.mobileWorkspace.taskFields.builtInProperties')}
      description={t('settings.mobileWorkspace.taskFields.builtInPropertiesDescription')}
      flush
    >
      {OPTIONAL_TASK_PROPERTIES.map(({ property, label, help }, index) => (
        <SettingsRow key={property} first={index === 0}>
          <View className="min-w-0 flex-1">
            <LabelTip label={label} text={help} className="font-noto-medium text-[13px] text-foreground" />
          </View>
          <Toggle
            label={label}
            value={showsTaskProperty(workspace, property)}
            disabled={!canChange || save.isPending}
            onChange={(shown) => save.mutate(withTaskProperty(workspace, property, shown))}
          />
        </SettingsRow>
      ))}
      {save.isError ? <SettingsRow><Note error>{t('settings.mobileWorkspace.taskFields.saveFailed')}</Note></SettingsRow> : null}
    </SettingsCard>
  )
}

/**
 * The web's Task fields page: the workspace's field gallery. Every member creates fields; the creator, owners and
 * admins (`can_manage`) edit and delete them. A project adds a field in its settings, under Fields.
 */
export default function TaskFieldsScreen() {
  const { t } = useTranslation()
  const fields = useTaskFieldGallery()
  const writes = useTaskFieldWrites()
  // `field` null: a new field
  const [form, setForm] = useState<{ field: TaskField | null } | null>(null)
  const [menu, setMenu] = useState<TaskField | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const list = fields.data ?? []

  const askDelete = (field: TaskField) =>
    setConfirm({
      title: t('settings.mobileWorkspace.taskFields.deleteTitle', { name: field.name }),
      description: t('settings.mobileWorkspace.taskFields.deleteDescription', { projects: projectsText(field.project_count) }),
      confirmLabel: t('settings.mobileWorkspace.taskFields.delete'),
      danger: true,
      onConfirm: () => writes.remove.mutate(field),
    })

  return (
    <SettingsShell title={t('settings.mobileWorkspace.settingsTitle')} nav={WORKSPACE_NAV} onRefresh={() => fields.refetch()}>
      <BuiltInPropertiesCard />
      <SettingsCard
        title={t('settings.mobileWorkspace.taskFields.title')}
        description={t('settings.mobileWorkspace.taskFields.description')}
        flush
        actions={<SmallOutlineButton label={t('settings.mobileWorkspace.taskFields.newField')} icon="plus" onPress={() => setForm({ field: null })} />}
      >
        {fields.isPending ? <SettingsRow first><Note loading>{t('settings.mobileWorkspace.taskFields.loading')}</Note></SettingsRow> : null}
        {fields.isError ? <SettingsRow first><Note error>{t('settings.mobileWorkspace.taskFields.loadFailed')}</Note></SettingsRow> : null}
        {fields.isSuccess && list.length === 0 ? <SettingsRow first><Note>{t('settings.mobileWorkspace.taskFields.empty')}</Note></SettingsRow> : null}
        {list.map((field, index) => (
          <SettingsRow key={field.id} first={index === 0} label={t('settings.mobileWorkspace.taskFields.rowLabel', { name: field.name, kind: fieldKindLabel(field.kind) })} onPress={field.can_manage ? () => setMenu(field) : undefined}>
            <View className="min-w-0 flex-1 gap-1">
              <Text numberOfLines={1} className="font-noto-medium text-[13px] text-foreground">
                {field.name}
                <Text className="font-noto text-[13px] text-muted-foreground"> · {fieldKindLabel(field.kind)}</Text>
              </Text>
              {field.options.length > 0 ? (
                <View className="flex-row flex-wrap items-center gap-x-2.5 gap-y-1">
                  {field.options.map((option) => (
                    <View key={option.id} className="flex-row items-center gap-1">
                      <Dot color={option.color} size={6} />
                      <Text className="text-[12px] text-muted-foreground/70">{option.name}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
            <Text className="shrink-0 text-[12px] text-muted-foreground">{projectsText(field.project_count)}</Text>
          </SettingsRow>
        ))}
        {writes.remove.isError ? <SettingsRow><Note error>{t('settings.mobileWorkspace.taskFields.deleteFailed')}</Note></SettingsRow> : null}
      </SettingsCard>

      <ActionSheet
        visible={menu !== null}
        title={menu?.name}
        actions={
          menu
            ? [
                { label: t('settings.mobileWorkspace.taskFields.edit'), icon: 'edit', onPress: () => setForm({ field: menu }) },
                { label: t('settings.mobileWorkspace.taskFields.delete'), icon: 'trash', destructive: true, disabled: writes.remove.isPending, onPress: () => askDelete(menu) },
              ]
            : []
        }
        onClose={() => setMenu(null)}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      {form ? (
        <TaskFieldForm
          field={form.field}
          gallery={list}
          submitLabel={form.field ? t('common.save') : t('settings.mobileWorkspace.taskFields.createField')}
          errorText={form.field ? t('settings.mobileWorkspace.taskFields.updateError') : t('settings.mobileWorkspace.taskFields.createError')}
          onClose={() => setForm(null)}
          onSave={(body) => {
            writes.remove.reset()
            const { field } = form
            return field ? writes.update.mutateAsync({ field, changes: { name: body.name, options: body.options } }) : writes.create.mutateAsync(body)
          }}
        />
      ) : null}
    </SettingsShell>
  )
}
