import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ApiProblem } from '@orbit/api/problem'
import type { BackupItem, BackupItemKind, BackupSummary, RestoredItem } from '@orbit/api/generated/types.gen'
import { Modal } from '@/components/common/Modal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useBackupItems, useBackupWorkspaces, useRestoreBackupItem } from '@/features/admin/api'
import { switchWorkspaceHref } from '@/features/workspaces/navigation'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { relativeTime } from '@/lib/format'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { useTranslation } from '@/lib/i18n'

function failure(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.problem.detail : fallback
}

/** Lists the pages and tasks of one backup and restores one of them as a copy into its live workspace. */
export function BackupBrowseDialog({ backup, onClose }: { backup: BackupSummary; onClose: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const workspaces = useBackupWorkspaces(backup.id)
  const [chosen, setChosen] = useState<string | null>(null)
  const [kind, setKind] = useState<BackupItemKind>('page')
  const [query, setQuery] = useState('')
  const search = useDebouncedValue(query.trim(), 250)
  const { workspace: current, workspaces: mine } = useWorkspace()
  const memberOf = new Set(mine.map((workspace) => workspace.id))
  const live = workspaces.data?.filter((workspace) => workspace.live) ?? []
  // The admin's own workspace first: only there can they open the copy.
  const workspaceId = chosen ?? (live.find((workspace) => workspace.id === current.id) ?? live.find((workspace) => memberOf.has(workspace.id)) ?? live[0])?.id ?? null
  const items = useBackupItems(backup.id, workspaceId, kind, search)
  const restore = useRestoreBackupItem(backup.id, workspaceId ?? '')

  function restoreItem(item: BackupItem, includeChildren: boolean) {
    if (!workspaceId) return
    const target = workspaceId
    restore.mutate({ kind: item.kind, id: item.id, include_children: includeChildren }, {
      onSuccess: (restored: RestoredItem) => {
        const url = new URL(restored.path, window.location.origin)
        toast.success(t('admin.web.backupBrowse.restoredAs', { title: restored.title }), {
          description: restored.missing_files > 0
            ? (restored.missing_files === 1
                ? t('admin.web.backupBrowse.missingFile', { count: restored.missing_files })
                : t('admin.web.backupBrowse.missingFiles', { count: restored.missing_files }))
            : undefined,
          action: memberOf.has(target) ? { label: t('admin.web.backupBrowse.open'), onClick: () => navigate(switchWorkspaceHref(url.pathname, url.search, target)) } : undefined,
        })
      },
      onError: (error) => toast.error(failure(error, t('admin.web.backupBrowse.restoreError'))),
    })
  }

  const names = (workspaces.data ?? []).map((workspace) => workspace.name)
  // Two workspaces can share a name; a short id tells them apart.
  const label = (workspace: { id: string; name: string }) => names.filter((name) => name === workspace.name).length > 1 ? `${workspace.name} · ${workspace.id.slice(-4)}` : workspace.name
  const workspaceItems = (workspaces.data ?? []).map((workspace) => ({ value: workspace.id, label: label(workspace) }))
  const noun = kind === 'page' ? t('admin.web.backupBrowse.noun.pages') : t('admin.web.backupBrowse.noun.tasks')
  return (
    <Modal
      title={t('admin.web.backupBrowse.title', { date: new Date(backup.created_at).toLocaleString() })}
      description={t('admin.web.backupBrowse.description')}
      dismissible={!restore.isPending}
      onClose={onClose}
    >
      {workspaces.isPending ? (
        <div role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Spinner />
          {t('admin.web.backupBrowse.opening')}
        </div>
      ) : workspaces.isError ? (
        <div role="alert" className="flex items-center gap-2 py-6 text-sm text-destructive">
          {failure(workspaces.error, t('admin.web.backupBrowse.openError'))}
          <Button variant="ghost" size="sm" onClick={() => void workspaces.refetch()}>{t('admin.web.backupBrowse.retry')}</Button>
        </div>
      ) : workspaces.data.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">{t('admin.web.backupBrowse.noWorkspaces')}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select items={workspaceItems} value={workspaceId} onValueChange={(value) => { if (value) setChosen(value) }}>
              <SelectTrigger aria-label={t('admin.web.backupBrowse.workspaceAria')} className="w-56 max-sm:w-full">
                <SelectValue placeholder={t('admin.web.backupBrowse.chooseWorkspace')} />
              </SelectTrigger>
              <SelectContent>
                {workspaces.data.map((workspace) => (
                  <SelectItem key={workspace.id} value={workspace.id} disabled={!workspace.live}>
                    {label(workspace)}
                    {workspace.live ? null : <span className="text-xs text-muted-foreground">{t('admin.web.backupBrowse.deleted')}</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tabs value={kind} onValueChange={(value) => setKind(value as BackupItemKind)}>
              <TabsList>
                <TabsTrigger value="page">{t('admin.web.backupBrowse.pages')}</TabsTrigger>
                <TabsTrigger value="task">{t('admin.web.backupBrowse.tasks')}</TabsTrigger>
              </TabsList>
            </Tabs>
            <Input type="search" aria-label={t('admin.web.backupBrowse.searchAria', { noun })} placeholder={t('admin.web.backupBrowse.searchPlaceholder', { noun })} value={query} onChange={(event) => setQuery(event.target.value)} className="h-8 min-w-40 flex-1" />
          </div>
          {workspaceId === null ? (
            <p className="py-6 text-sm text-muted-foreground">{t('admin.web.backupBrowse.noLiveWorkspace')}</p>
          ) : items.isPending ? (
            <div role="status" className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner />{t('admin.web.backupBrowse.loadingNoun', { noun })}</div>
          ) : items.isError ? (
            <p role="alert" className="py-6 text-sm text-destructive">{failure(items.error, t('admin.web.backupBrowse.nounLoadError', { noun }))}</p>
          ) : items.data.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{search ? t('admin.web.backupBrowse.noMatch', { noun, search }) : t('admin.web.backupBrowse.emptyNoun', { noun })}</p>
          ) : (
            <ul aria-label={kind === 'page' ? t('admin.web.backupBrowse.pages') : t('admin.web.backupBrowse.tasks')} className="-mx-1 flex max-h-[50vh] flex-col divide-y overflow-y-auto text-[0.8125rem]">
              {items.data.map((item) => (
                <BackupItemRow
                  key={item.id}
                  item={item}
                  restoring={restore.isPending && restore.variables?.id === item.id}
                  disabled={restore.isPending}
                  onRestore={(includeChildren) => restoreItem(item, includeChildren)}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}

function BackupItemRow({ item, restoring, disabled, onRestore }: { item: BackupItem; restoring: boolean; disabled: boolean; onRestore: (includeChildren: boolean) => void }) {
  const { t } = useTranslation()
  const updated = new Date(item.updated_at).toISOString()
  const meta = (item.kind === 'page'
    ? [item.parent_title ? t('admin.web.backupBrowse.inParent', { title: item.parent_title }) : null, item.child_count > 0 ? (item.child_count === 1 ? t('admin.web.backupBrowse.subPageOne', { count: item.child_count }) : t('admin.web.backupBrowse.subPageMany', { count: item.child_count })) : null]
    : [item.project_name, item.number === null ? null : `#${item.number}`]).filter(Boolean).join(' · ')
  return (
    <li className="flex items-center gap-3 px-1 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
          <span className="truncate" title={item.title}>{item.title || t('admin.web.backupBrowse.untitled')}</span>
          {item.deleted ? <Badge variant="secondary">{t('admin.web.backupBrowse.inTrash')}</Badge> : null}
        </span>
        <span className="truncate text-xs text-muted-foreground/70">
          {meta ? `${meta} · ` : null}
          <time dateTime={updated} title={new Date(item.updated_at).toLocaleString()}>{relativeTime(updated)}</time>
        </span>
      </div>
      {item.kind === 'page' && item.child_count > 0
        ? <RestorePageButton title={item.title} restoring={restoring} disabled={disabled} onRestore={onRestore} />
        : (
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => onRestore(false)} aria-label={t('admin.web.backupBrowse.restoreCopyAria', { title: item.title })}>
            {restoring ? t('admin.web.backupBrowse.restoring') : t('admin.web.backupBrowse.restoreCopy')}
          </Button>
        )}
    </li>
  )
}

/** A page with sub-pages asks first whether to copy them too. */
function RestorePageButton({ title, restoring, disabled, onRestore }: { title: string; restoring: boolean; disabled: boolean; onRestore: (includeChildren: boolean) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [includeChildren, setIncludeChildren] = useState(true)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<Button variant="outline" size="sm" disabled={disabled} aria-label={t('admin.web.backupBrowse.restoreCopyAria', { title })} />}>
        {restoring ? t('admin.web.backupBrowse.restoring') : t('admin.web.backupBrowse.restoreCopy')}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60">
        <Label className="font-normal">
          <Checkbox checked={includeChildren} onCheckedChange={setIncludeChildren} />
          {t('admin.web.backupBrowse.includeSubPages')}
        </Label>
        <Button size="sm" onClick={() => { setOpen(false); onRestore(includeChildren) }}>{t('admin.web.backupBrowse.restoreCopy')}</Button>
      </PopoverContent>
    </Popover>
  )
}
