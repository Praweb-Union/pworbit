import { useState, type FormEvent } from 'react'
import type { LabelRecord } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { useCreateLabel, useDeleteLabel, useLabels, useUpdateLabel } from '@/features/tasks/api/labels'
import { LABEL_COLORS, LabelColorPicker, LabelPill } from '@/features/tasks/components/TaskLabels'
import { projectLabels } from '@/features/tasks/taskMeta'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

function LabelForm({ initial, submitLabel, pending, onSubmit, onCancel }: { initial?: LabelRecord; submitLabel: string; pending: boolean; onSubmit: (name: string, color: string) => Promise<void>; onCancel?: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState(initial?.color ?? LABEL_COLORS[0]!)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || pending) return
    try {
      await onSubmit(trimmed, color)
      if (!initial) setName('')
    } catch {
      // The page shows the mutation error.
    }
  }
  return (
    <form className="flex w-full flex-wrap items-center gap-3" onSubmit={(event) => void submit(event)}>
      <Input className="w-full max-w-[260px]" aria-label={t('tasks.project.labels.name')} placeholder={t('tasks.project.labels.name')} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} autoFocus={Boolean(initial)} />
      {/* A color outside the palette (e.g. the GitHub label) shows no selected swatch and is kept unless another is picked. */}
      <LabelColorPicker value={color} onChange={setColor} />
      <div className="flex gap-2">
        <Button type="submit" disabled={!name.trim() || pending}>{submitLabel}</Button>
        {onCancel ? <Button type="button" variant="ghost" onClick={onCancel}>{t('tasks.project.cancel')}</Button> : null}
      </div>
    </form>
  )
}

/** The project's labels: create, rename, recolor and delete. Other projects keep their own. */
export function ProjectLabelsCard({ projectId, readOnly }: { projectId: string; readOnly: boolean }) {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const labels = useLabels(workspace.id)
  const createLabel = useCreateLabel(workspace.id)
  const updateLabel = useUpdateLabel(workspace.id)
  const deleteLabel = useDeleteLabel(workspace.id)
  const [editingId, setEditingId] = useState<string>()
  const sorted = projectLabels(labels.data ?? [], projectId).sort((a, b) => a.name.localeCompare(b.name))

  const remove = async (label: LabelRecord) => {
    if (!await confirmAction({ title: t('tasks.project.labels.deleteTitle', { name: label.name }), description: t('tasks.project.labels.deleteDescription'), confirmLabel: t('tasks.project.delete'), danger: true })) return
    deleteLabel.mutate(label)
  }

  return (
    <SettingsCard title={t('tasks.project.nav.labels')} description={t('tasks.project.labels.description')} flush>
      <div className="flex flex-col divide-y">
        {readOnly ? null : <SettingsRow>
          <LabelForm submitLabel={t('tasks.project.labels.create')} pending={createLabel.isPending} onSubmit={async (name, color) => { await createLabel.mutateAsync({ projectId, name, color }) }} />
        </SettingsRow>}
        {createLabel.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{t('tasks.project.labels.createFailed')}</SettingsRow> : null}
        {labels.isPending ? <SettingsRow><LoadingText>{t('tasks.project.labels.loading')}</LoadingText></SettingsRow> : null}
        {labels.isError ? <SettingsRow role="alert">{t('tasks.project.labels.loadFailed')}</SettingsRow> : null}
        {labels.isSuccess && sorted.length === 0 ? <SettingsRow>{t('tasks.project.labels.empty')}</SettingsRow> : null}
        {sorted.map((label) => editingId === label.id
          ? <SettingsRow key={label.id}>
              <LabelForm initial={label} submitLabel={t('tasks.project.save')} pending={updateLabel.isPending} onCancel={() => setEditingId(undefined)} onSubmit={async (name, color) => { await updateLabel.mutateAsync({ label, name, color }); setEditingId(undefined) }} />
            </SettingsRow>
          : <SettingsRow key={label.id}>
              <div className="min-w-0 flex-1"><LabelPill label={label} /></div>
              {readOnly ? null : <>
                <Button variant="ghost" type="button" aria-label={t('tasks.project.labels.editNamed', { name: label.name })} onClick={() => { updateLabel.reset(); setEditingId(label.id) }}>{t('tasks.project.edit')}</Button>
                <Button variant="ghost" type="button" aria-label={t('tasks.project.labels.deleteNamed', { name: label.name })} disabled={deleteLabel.isPending} onClick={() => void remove(label)}>{t('tasks.project.delete')}</Button>
              </>}
            </SettingsRow>)}
        {updateLabel.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{t('tasks.project.labels.saveFailed')}</SettingsRow> : null}
        {deleteLabel.isError ? <SettingsRow className="text-xs text-destructive" role="alert">{t('tasks.project.labels.deleteFailed')}</SettingsRow> : null}
      </div>
    </SettingsCard>
  )
}
