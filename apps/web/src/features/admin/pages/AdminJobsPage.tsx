import { useState } from 'react'
import { toast } from 'sonner'
import type { JobLimitView } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useJobLimits, useSaveJobLimits } from '@/features/admin/api'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

const KIND_LABEL_KEYS: Record<string, string> = {
  'notion.scan': 'admin.web.jobs.kind.notionScan',
  'notion.import': 'admin.web.jobs.kind.notionImport',
  'obsidian.scan': 'admin.web.jobs.kind.obsidianScan',
  'obsidian.import': 'admin.web.jobs.kind.obsidianImport',
  'asana.scan': 'admin.web.jobs.kind.asanaScan',
  'asana.import': 'admin.web.jobs.kind.asanaImport',
  'linear.scan': 'admin.web.jobs.kind.linearScan',
  'linear.import': 'admin.web.jobs.kind.linearImport',
  'trello.scan': 'admin.web.jobs.kind.trelloScan',
  'trello.import': 'admin.web.jobs.kind.trelloImport',
  'workspace.export': 'admin.web.jobs.kind.workspaceExport',
}

type Draft = Record<string, { concurrency: string; workspace_concurrency: string }>

const text = (limit: number | null | undefined) => (limit == null ? '' : String(limit))
const limit = (value: string) => (value.trim() === '' ? null : Number(value))

function draftOf(kinds: JobLimitView[], useDefaults = false): Draft {
  return Object.fromEntries(kinds.map((kind) => [kind.kind, {
    concurrency: text(useDefaults ? kind.default_concurrency : kind.concurrency),
    workspace_concurrency: text(useDefaults ? kind.default_workspace_concurrency : kind.workspace_concurrency),
  }]))
}

/** How many background jobs of each kind may run at once, on all servers and per workspace. */
export function AdminJobsPage() {
  const { t } = useTranslation()
  const limits = useJobLimits()
  if (limits.isPending) return <SettingsCard title={t('admin.web.jobs.title')}><p><LoadingText>{t('admin.web.jobs.loading')}</LoadingText></p></SettingsCard>
  if (limits.isError) return <SettingsCard title={t('admin.web.jobs.title')}><p role="alert">{t('admin.web.jobs.loadError')} <Button variant="ghost" onClick={() => void limits.refetch()}>{t('admin.web.jobs.retry')}</Button></p></SettingsCard>
  // Remount on save so the form shows what the server stored.
  return <JobLimitsForm key={JSON.stringify(limits.data.kinds)} kinds={limits.data.kinds} />
}

function JobLimitsForm({ kinds }: { kinds: JobLimitView[] }) {
  const { t } = useTranslation()
  const save = useSaveJobLimits()
  const [draft, setDraft] = useState(() => draftOf(kinds))
  const set = (kind: string, field: 'concurrency' | 'workspace_concurrency') => (event: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((current) => ({ ...current, [kind]: { ...current[kind], [field]: event.target.value } }))

  function submit(event: React.FormEvent) {
    event.preventDefault()
    save.mutate({
      kinds: kinds.map((kind) => ({
        kind: kind.kind,
        concurrency: limit(draft[kind.kind].concurrency),
        workspace_concurrency: limit(draft[kind.kind].workspace_concurrency),
      })),
    }, {
      onSuccess: () => toast(t('admin.web.jobs.saved')),
      onError: (error) => toast.error(error instanceof ApiProblem ? error.detail : t('admin.web.jobs.saveError')),
    })
  }

  return (
    <form onSubmit={submit}>
      <SettingsCard
        title={t('admin.web.jobs.title')}
        description={t('admin.web.jobs.description')}
        actions={(
          <>
            <Button type="button" variant="ghost" onClick={() => setDraft(draftOf(kinds, true))}>{t('admin.web.jobs.resetDefaults')}</Button>
            <Button type="submit" disabled={save.isPending}>{save.isPending ? t('admin.web.jobs.saving') : t('admin.web.jobs.saveLimits')}</Button>
          </>
        )}
        flush
      >
        <div className="divide-y">
          {kinds.map((kind) => {
            const label = KIND_LABEL_KEYS[kind.kind] ? t(KIND_LABEL_KEYS[kind.kind]) : kind.kind
            const allText = kind.default_concurrency == null ? t('admin.web.jobs.noLimit') : String(kind.default_concurrency)
            const workspaceText = kind.default_workspace_concurrency == null ? t('admin.web.jobs.noLimit') : String(kind.default_workspace_concurrency)
            return (
              <SettingsRow key={kind.kind}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
                  <span className="font-medium text-foreground">{label}</span>
                  <span className="text-xs text-muted-foreground">
                    {t('admin.web.jobs.defaults', { all: allText, ws: workspaceText })}
                  </span>
                </div>
                <Field className="w-32">
                  <FieldLabel htmlFor={`${kind.kind}-concurrency`}>{t('admin.web.jobs.allServers')}</FieldLabel>
                  <Input id={`${kind.kind}-concurrency`} aria-label={t('admin.web.jobs.allServersAria', { label })} type="number" min={1} max={100} placeholder={t('admin.web.jobs.noLimitPlaceholder')} value={draft[kind.kind].concurrency} onChange={set(kind.kind, 'concurrency')} />
                </Field>
                <Field className="w-32">
                  <FieldLabel htmlFor={`${kind.kind}-workspace`}>{t('admin.web.jobs.perWorkspace')}</FieldLabel>
                  <Input id={`${kind.kind}-workspace`} aria-label={t('admin.web.jobs.perWorkspaceAria', { label })} type="number" min={1} max={100} placeholder={t('admin.web.jobs.noLimitPlaceholder')} value={draft[kind.kind].workspace_concurrency} onChange={set(kind.kind, 'workspace_concurrency')} />
                </Field>
              </SettingsRow>
            )
          })}
        </div>
      </SettingsCard>
    </form>
  )
}
