import { toast } from 'sonner'
import { useState, type FormEvent } from 'react'
import { UserTag } from 'reicon-react'
import { ApiProblem } from '@orbit/api/problem'
import type { MemberProjectGrant, Permission, ProjectRecord, RoleProjectGrant, WorkspaceRoleRecord } from '@orbit/api/generated/types.gen'
import { confirmAction } from '@/components/common/confirmAction'
import { InfoTip } from '@/components/common/InfoTip'
import { Modal } from '@/components/common/Modal'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { LoadingText } from '@/components/ui/spinner'
import { useProjects } from '@/features/tasks/api/projects'
import { useCreateWorkspaceRole, useDeleteWorkspaceRole, useMembers, useProjectGrants, useRevokeProjectGrant, useSetProjectGrant, useUpdateWorkspaceRole, useWorkspaceRoles } from '@/features/workspaces/api'
import { useCan } from '@/features/workspaces/permissions'
import { useWorkspace } from '@/features/workspaces/workspaceContext'
import { RequiredMark, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { i18n, useTranslation } from '@/lib/i18n'

type GrantablePermission = Exclude<Permission, 'workspace.delete' | 'workspace.transfer' | 'billing.manage' | 'roles.manage' | 'workspace.export_personal'>

const PERMISSION_KEYS: Record<GrantablePermission, string> = {
  'workspace.update': 'settings.webWorkspace.roles.permissionLabels.workspaceUpdate',
  'members.manage': 'settings.webWorkspace.roles.permissionLabels.membersManage',
  'audit.view': 'settings.webWorkspace.roles.permissionLabels.auditView',
  'api_tokens.manage': 'settings.webWorkspace.roles.permissionLabels.apiTokensManage',
  'integrations.manage': 'settings.webWorkspace.roles.permissionLabels.integrationsManage',
  'teamspaces.delete': 'settings.webWorkspace.roles.permissionLabels.teamspacesDelete',
  'pages.purge': 'settings.webWorkspace.roles.permissionLabels.pagesPurge',
  'tasks.purge': 'settings.webWorkspace.roles.permissionLabels.tasksPurge',
  'projects.view_private': 'settings.webWorkspace.roles.permissionLabels.projectsViewPrivate',
  'projects.manage': 'settings.webWorkspace.roles.permissionLabels.projectsManage',
  'views.manage_shared': 'settings.webWorkspace.roles.permissionLabels.viewsManageShared',
  'comments.moderate': 'settings.webWorkspace.roles.permissionLabels.commentsModerate',
  'time.manage': 'settings.webWorkspace.roles.permissionLabels.timeManage',
  'chat.manage': 'settings.webWorkspace.roles.permissionLabels.chatManage',
  'mail.manage': 'settings.webWorkspace.roles.permissionLabels.mailManage',
  'storage.manage': 'settings.webWorkspace.roles.permissionLabels.storageManage',
  'workspace.export': 'settings.webWorkspace.roles.permissionLabels.workspaceExport',
}

const permissionLabel = (permission: Permission) => {
  const key = PERMISSION_KEYS[permission as GrantablePermission]
  return key ? i18n.t(key) : permission
}

const failure = (error: unknown, fallback: string) => error instanceof ApiProblem ? error.detail : fallback

const memberCount = (count: number) => count === 1
  ? i18n.t('settings.webWorkspace.roles.memberCount.one', { count })
  : i18n.t('settings.webWorkspace.roles.memberCount.other', { count })

/** One project row in the role dialog; `rowId` keeps the row's identity while its project changes. */
type GrantRow = { rowId: number; projectId: string; permissions: Permission[] }

let nextRowId = 0
const grantRow = (projectId: string, permissions: Permission[] = []): GrantRow => ({ rowId: nextRowId++, projectId, permissions })

export function RolesPage() {
  const { t } = useTranslation()
  const { workspace } = useWorkspace()
  const canManage = useCan('roles.manage')
  const roles = useWorkspaceRoles(workspace.id, canManage)
  const projects = useProjects(workspace.id, canManage)
  const deleteRole = useDeleteWorkspaceRole(workspace.id)
  const [editing, setEditing] = useState<WorkspaceRoleRecord | 'new'>()

  if (!canManage) return <SettingsCard title={t('settings.webWorkspace.roles.title')}><p className="m-0 text-muted-foreground">{t('settings.webWorkspace.roles.noAccess')}</p></SettingsCard>

  async function remove(role: WorkspaceRoleRecord) {
    const description = role.member_count > 0 ? t('settings.webWorkspace.roles.deleteDescription', { members: memberCount(role.member_count) }) : undefined
    if (!await confirmAction({ title: t('settings.webWorkspace.roles.deleteTitle', { name: role.name }), description, confirmLabel: t('settings.webWorkspace.roles.delete'), danger: true })) return
    deleteRole.mutate(role.id, { onError: (error) => toast.error(failure(error, t('settings.webWorkspace.roles.deleteFailed'))) })
  }

  return <>
    <SettingsCard
      title={t('settings.webWorkspace.roles.title')}
      description={t('settings.webWorkspace.roles.description')}
      actions={<Button type="button" disabled={!roles.data} onClick={() => setEditing('new')}>{t('settings.webWorkspace.roles.addRole')}</Button>}
      flush
    >
      <div className="flex flex-col divide-y">
        {roles.isPending ? <SettingsRow><LoadingText>{t('settings.webWorkspace.roles.loading')}</LoadingText></SettingsRow> : null}
        {roles.isError ? <SettingsRow role="alert">{t('settings.webWorkspace.roles.loadFailed')} <Button variant="ghost" onClick={() => void roles.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
        {roles.data?.items.length === 0 ? <SettingsRow className="text-muted-foreground">{t('settings.webWorkspace.roles.empty')}</SettingsRow> : null}
        {roles.data?.items.map((role) => <SettingsRow key={role.id} data-role-row className="flex-nowrap">
          <RowIcon><UserTag /></RowIcon>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">{role.name}<span className="text-xs font-normal text-muted-foreground">{memberCount(role.member_count)}</span></span>
            <span className="flex flex-wrap gap-1">
              {role.permissions.length > 0
                ? role.permissions.map((permission) => <Badge key={permission} variant="secondary">{permissionLabel(permission)}</Badge>)
                : <span className="text-xs text-muted-foreground">{t('settings.webWorkspace.roles.noExtraPermissions')}</span>}
              {projects.data ? role.project_grants.map((grant) => <Badge key={grant.project_id} variant="outline" data-project-grant>
                {projects.data.find((project) => project.id === grant.project_id)?.name ?? t('settings.webWorkspace.roles.unknownProject')}: {grant.permissions.map(permissionLabel).join(', ')}
              </Badge>) : null}
            </span>
          </div>
          <span className="flex shrink-0 gap-1">
            <Button variant="ghost" type="button" onClick={() => setEditing(role)}>{t('settings.webWorkspace.roles.edit')}</Button>
            <Button variant="ghost" type="button" disabled={deleteRole.isPending} onClick={() => void remove(role)}>{t('settings.webWorkspace.roles.delete')}</Button>
          </span>
        </SettingsRow>)}
      </div>
    </SettingsCard>
    <ProjectAccessCard workspaceId={workspace.id} projectScoped={roles.data?.project_permissions} projects={projects.data} />
    {editing && roles.data ? <RoleDialog
      workspaceId={workspace.id}
      role={editing === 'new' ? undefined : editing}
      grantable={roles.data.grantable_permissions}
      projectScoped={roles.data.project_permissions}
      projects={projects.data ?? []}
      onClose={() => setEditing(undefined)}
    /> : null}
  </>
}

function ProjectAccessCard({ workspaceId, projectScoped, projects }: { workspaceId: string; projectScoped?: Permission[]; projects?: ProjectRecord[] }) {
  const { t } = useTranslation()
  const grants = useProjectGrants(workspaceId)
  const revoke = useRevokeProjectGrant(workspaceId)
  const [editing, setEditing] = useState<MemberProjectGrant | 'new'>()

  async function requestRevoke(grant: MemberProjectGrant) {
    if (!await confirmAction({ title: t('settings.webWorkspace.roles.revokeTitle', { user: grant.display_name, project: grant.project_name }), description: t('settings.webWorkspace.roles.revokeDescription'), confirmLabel: t('settings.webWorkspace.roles.revoke'), danger: true })) return
    revoke.mutate({ projectId: grant.project_id, userId: grant.user_id }, { onError: (error) => toast.error(failure(error, t('settings.webWorkspace.roles.revokeFailed'))) })
  }

  const ready = Boolean(projectScoped && projects && grants.data)

  return <>
    <SettingsCard
      title={t('settings.webWorkspace.roles.projectAccessTitle')}
      description={t('settings.webWorkspace.roles.projectAccessDescription')}
      actions={<Button type="button" disabled={!ready} onClick={() => setEditing('new')}>{t('settings.webWorkspace.roles.addAccess')}</Button>}
      flush
    >
      <div className="flex flex-col divide-y">
        {grants.isPending ? <SettingsRow><LoadingText>{t('settings.webWorkspace.roles.loadingProjectAccess')}</LoadingText></SettingsRow> : null}
        {grants.isError ? <SettingsRow role="alert">{failure(grants.error, t('settings.webWorkspace.roles.projectAccessLoadFailed'))} <Button variant="ghost" onClick={() => void grants.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
        {grants.data?.length === 0 ? <SettingsRow className="text-muted-foreground">{t('settings.webWorkspace.roles.projectAccessEmpty')}</SettingsRow> : null}
        {grants.data?.map((grant) => <SettingsRow key={`${grant.project_id}:${grant.user_id}`} data-project-access-row className="flex-nowrap">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">{grant.display_name}<span className="truncate text-xs font-normal text-muted-foreground">{grant.project_name}</span></span>
            <span className="flex flex-wrap gap-1">{grant.permissions.map((permission) => <Badge key={permission} variant="secondary">{permissionLabel(permission)}</Badge>)}</span>
          </div>
          <span className="flex shrink-0 gap-1">
            <Button variant="ghost" type="button" disabled={!ready} onClick={() => setEditing(grant)}>{t('settings.webWorkspace.roles.edit')}</Button>
            <Button variant="ghost" type="button" disabled={revoke.isPending} onClick={() => void requestRevoke(grant)}>{t('settings.webWorkspace.roles.revoke')}</Button>
          </span>
        </SettingsRow>)}
      </div>
    </SettingsCard>
    {editing && projectScoped && projects && grants.data ? <ProjectGrantDialog
      workspaceId={workspaceId}
      grant={editing === 'new' ? undefined : editing}
      grants={grants.data}
      projectScoped={projectScoped}
      projects={projects}
      onClose={() => setEditing(undefined)}
    /> : null}
  </>
}

/** Adds or edits one member's direct permissions in one project; editing fixes the member and the project. */
function ProjectGrantDialog({ workspaceId, grant, grants, projectScoped, projects, onClose }: {
  workspaceId: string
  grant?: MemberProjectGrant
  grants: MemberProjectGrant[]
  projectScoped: Permission[]
  projects: ProjectRecord[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const members = useMembers(workspaceId)
  const save = useSetProjectGrant(workspaceId)
  const [userId, setUserId] = useState(grant?.user_id ?? '')
  const [projectId, setProjectId] = useState(grant?.project_id ?? '')
  const [permissions, setPermissions] = useState<Permission[]>(grant?.permissions ?? [])
  const [error, setError] = useState<string>()
  // only ordinary members hold direct grants: owners and admins already have every permission
  const memberOptions = (members.data ?? []).filter((member) => member.role === 'Member').map((member) => ({ value: member.id, label: member.name }))
  const projectOptions = projects.map((project) => ({ value: project.id, label: project.name }))

  // saving replaces the stored grant, so a pair that already has one starts from it
  function select(nextUserId: string, nextProjectId: string) {
    setUserId(nextUserId)
    setProjectId(nextProjectId)
    setPermissions(grants.find((other) => other.user_id === nextUserId && other.project_id === nextProjectId)?.permissions ?? [])
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(undefined)
    try {
      await save.mutateAsync({ project_id: projectId, user_id: userId, permissions: projectScoped.filter((permission) => permissions.includes(permission)) })
      onClose()
    } catch (caught) {
      setError(failure(caught, t('settings.webWorkspace.roles.accessSaveFailed')))
    }
  }

  return <Modal title={grant ? t('settings.webWorkspace.roles.editAccessTitle', { user: grant.display_name, project: grant.project_name }) : t('settings.webWorkspace.roles.addProjectAccess')} onClose={onClose} dismissible={!save.isPending} className="sm:max-w-lg">
    <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
      {grant ? null : <>
        <Field>
          <FieldLabel>{t('settings.webWorkspace.roles.memberLabel')} <RequiredMark /> <InfoTip text={t('settings.webWorkspace.roles.memberTip')} /></FieldLabel>
          <Select items={memberOptions} value={userId || null} onValueChange={(value) => select(value as string, projectId)}>
            <SelectTrigger aria-label={t('settings.webWorkspace.roles.memberLabel')}><SelectValue placeholder={members.isPending ? t('settings.webWorkspace.roles.loadingMembers') : t('settings.webWorkspace.roles.chooseMember')} /></SelectTrigger>
            <SelectContent>{memberOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel>{t('settings.webWorkspace.roles.projectLabel')} <RequiredMark /></FieldLabel>
          <Select items={projectOptions} value={projectId || null} onValueChange={(value) => select(userId, value as string)}>
            <SelectTrigger aria-label={t('settings.webWorkspace.roles.projectLabel')}><SelectValue placeholder={t('settings.webWorkspace.roles.chooseProject')} /></SelectTrigger>
            <SelectContent>{projectOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
      </>}
      <div role="group" aria-labelledby="grant-permissions" className="grid gap-3">
        <span className="flex items-center gap-1.5"><span id="grant-permissions" className="text-sm font-medium">{t('settings.webWorkspace.roles.permissions')}</span><InfoTip text={t('settings.webWorkspace.roles.projectPermissionTip')} /></span>
        {projectScoped.map((permission) => <Label key={permission} className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={permissions.includes(permission)}
            onCheckedChange={(checked) => setPermissions(checked ? [...permissions, permission] : permissions.filter((other) => other !== permission))}
          />
          {permissionLabel(permission)}
        </Label>)}
      </div>
      {error ? <p className="m-0 text-destructive" role="alert">{error}</p> : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={save.isPending} />}>{t('common.cancel')}</DialogClose>
        <Button type="submit" disabled={save.isPending || !userId || !projectId || permissions.length === 0}>{t('common.save')}</Button>
      </DialogFooter>
    </form>
  </Modal>
}

function RoleDialog({ workspaceId, role, grantable, projectScoped, projects, onClose }: {
  workspaceId: string
  role?: WorkspaceRoleRecord
  grantable: Permission[]
  projectScoped: Permission[]
  projects: ProjectRecord[]
  onClose: () => void
}) {
  const { t } = useTranslation()
  const createRole = useCreateWorkspaceRole(workspaceId)
  const updateRole = useUpdateWorkspaceRole(workspaceId)
  const [name, setName] = useState(role?.name ?? '')
  const [permissions, setPermissions] = useState<Permission[]>(role?.permissions ?? [])
  const [grants, setGrants] = useState<GrantRow[]>(() => role?.project_grants.map((grant) => grantRow(grant.project_id, grant.permissions)) ?? [])
  const [error, setError] = useState<string>()
  const pending = createRole.isPending || updateRole.isPending

  async function submit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    // keep the server's display order, whatever order the boxes were ticked in
    const ordered = grantable.filter((permission) => permissions.includes(permission))
    // a workspace-wide permission already holds in every project, so a project row only keeps what it adds
    const projectGrants: RoleProjectGrant[] = grants
      .map((grant) => ({ project_id: grant.projectId, permissions: projectScoped.filter((permission) => grant.permissions.includes(permission) && !ordered.includes(permission)) }))
      .filter((grant) => grant.permissions.length > 0)
    setError(undefined)
    try {
      if (role) await updateRole.mutateAsync({ roleId: role.id, body: { expected_version: role.version, name: trimmed, permissions: ordered, project_grants: projectGrants } })
      else await createRole.mutateAsync({ name: trimmed, permissions: ordered, project_grants: projectGrants })
      onClose()
    } catch (caught) {
      setError(failure(caught, role ? t('settings.webWorkspace.roles.saveFailed') : t('settings.webWorkspace.roles.createFailed')))
    }
  }

  return <Modal title={role ? t('settings.webWorkspace.roles.editRoleTitle', { name: role.name }) : t('settings.webWorkspace.roles.addRole')} onClose={onClose} dismissible={!pending} className="sm:max-w-lg">
    <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
      <Field>
        <FieldLabel htmlFor="role-name">{t('settings.webWorkspace.roles.nameLabel')} <RequiredMark /></FieldLabel>
        <Input id="role-name" value={name} required maxLength={40} onChange={(event) => setName(event.target.value)} placeholder={t('settings.webWorkspace.roles.namePlaceholder')} />
      </Field>
      <div role="group" aria-labelledby="role-permissions" className="grid gap-3">
        <span className="flex items-center gap-1.5"><span id="role-permissions" className="text-sm font-medium">{t('settings.webWorkspace.roles.permissions')}</span><InfoTip text={t('settings.webWorkspace.roles.permissionTip')} /></span>
        {grantable.map((permission) => <Label key={permission} className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={permissions.includes(permission)}
            onCheckedChange={(checked) => setPermissions(checked ? [...permissions, permission] : permissions.filter((other) => other !== permission))}
          />
          {permissionLabel(permission)}
        </Label>)}
      </div>
      {projectScoped.length > 0 ? <ProjectGrants grants={grants} onChange={setGrants} projectScoped={projectScoped} workspaceWide={permissions} projects={projects} /> : null}
      {error ? <p className="m-0 text-destructive" role="alert">{error}</p> : null}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>{t('common.cancel')}</DialogClose>
        <Button type="submit" disabled={pending || !name.trim()}>{role ? t('common.save') : t('settings.webWorkspace.roles.addRole')}</Button>
      </DialogFooter>
    </form>
  </Modal>
}

function ProjectGrants({ grants, onChange, projectScoped, workspaceWide, projects }: {
  grants: GrantRow[]
  onChange: (grants: GrantRow[]) => void
  projectScoped: Permission[]
  workspaceWide: Permission[]
  projects: ProjectRecord[]
}) {
  const { t } = useTranslation()
  const unused = projects.filter((project) => !grants.some((grant) => grant.projectId === project.id))
  const firstUnusedId = unused[0]?.id
  const update = (rowId: number, change: Partial<GrantRow>) => onChange(grants.map((grant) => grant.rowId === rowId ? { ...grant, ...change } : grant))

  return <div role="group" aria-labelledby="role-project-permissions" className="grid gap-3">
    <span className="flex items-center gap-1.5">
      <span id="role-project-permissions" className="text-sm font-medium">{t('settings.webWorkspace.roles.projectPermissions')}</span>
      <InfoTip text={t('settings.webWorkspace.roles.projectPermissionsTip')} />
    </span>
    {grants.map((grant) => {
      // a row offers its own project and the ones no other row uses
      const options = projects
        .filter((project) => project.id === grant.projectId || unused.includes(project))
        .map((project) => ({ value: project.id, label: project.name }))
      const projectName = options.find((option) => option.value === grant.projectId)?.label ?? t('settings.webWorkspace.roles.unknownProject')
      return <div key={grant.rowId} role="group" aria-label={projectName} data-project-grant-row className="grid gap-2 rounded-md border p-3">
        <div className="flex items-center gap-2">
          <Select items={options} value={grant.projectId} onValueChange={(value) => update(grant.rowId, { projectId: value as string })}>
            <SelectTrigger aria-label={t('settings.webWorkspace.roles.projectLabel')} className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="ghost" onClick={() => onChange(grants.filter((other) => other.rowId !== grant.rowId))}>{t('settings.webWorkspace.roles.remove')}</Button>
        </div>
        {projectScoped.map((permission) => {
          const everywhere = workspaceWide.includes(permission)
          return <Label key={permission} className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={everywhere || grant.permissions.includes(permission)}
              disabled={everywhere}
              onCheckedChange={(checked) => update(grant.rowId, { permissions: checked ? [...grant.permissions, permission] : grant.permissions.filter((other) => other !== permission) })}
            />
            {permissionLabel(permission)}
          </Label>
        })}
      </div>
    })}
    <Button type="button" variant="outline" className="justify-self-start" disabled={firstUnusedId === undefined} onClick={() => firstUnusedId !== undefined && onChange([...grants, grantRow(firstUnusedId)])}>{t('settings.webWorkspace.roles.addProject')}</Button>
  </div>
}
