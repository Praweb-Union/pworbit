import type { ApiTokenRecord, ApiTokenScope } from '@orbit/api/generated/types.gen'
import * as Clipboard from 'expo-clipboard'
import { type ReactNode, useState } from 'react'
import { Pressable, View } from 'react-native'

import { McpCards, ConnectedApps } from '../../../components/settings/Agentic'
import { ConfirmDialog, type ConfirmRequest, Dialog } from '../../../components/settings/Dialog'
import { Checkbox, CheckRow, ProjectPicker } from '../../../components/settings/ProjectPicker'
import { Badge, FieldLabel, RowIcon, Select, SettingsCard, SettingsRow, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { Toggles } from '../../../components/settings/Toggles'
import { relativeTime, shortDate } from '../../../data/format'
import { type AccessLevel, accessLevel, EXPIRATION_OPTIONS, type ExpirationValue, isExpired, levelEnabled, type ScopeResource, TOKEN_KINDS, type TokenKind, tokenResources, tokenSummary, withAccessLevel } from '../../../data/workspace-settings-api'
import { useOAuthConnections } from '../../../hooks/account'
import { useApiTokens, useApiTokenWrites } from '../../../hooks/workspace-settings'
import { useOrbit } from '../../../orbit-context'
import { useProjects } from '../../../queries'
import { Button, Input, LabelTip, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** Workspace settings → API & MCP: the MCP address, client setup, this workspace's API tokens and the connected apps. */
export default function ApiMcpScreen() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const canManage = workspace.permissions.includes('api_tokens.manage')
  const canCreate = canManage || workspace.permissions.includes('workspace.export_personal')
  const tokens = useApiTokens(canCreate)
  const connections = useOAuthConnections()
  return (
    <SettingsShell title={t('settings.mobileWorkspace.settingsTitle')} nav={WORKSPACE_NAV} onRefresh={() => Promise.all([connections.refetch(), ...(canCreate ? [tokens.refetch()] : [])])}>
      <McpCards tokens={t('settings.mobileWorkspace.api.mcpTokensNote')} />
      {canCreate ? (
        <ApiTokens canManage={canManage} />
      ) : (
        <SettingsCard title={t('settings.mobileWorkspace.api.tokensTitle')}>
          <Text className="text-[14px] leading-[20px] text-muted-foreground">{t('settings.mobileWorkspace.api.tokensOnlyManagers')}</Text>
        </SettingsCard>
      )}
      <ConnectedApps />
    </SettingsShell>
  )
}

/** Personal and service account tokens: Create token opens the form in a dialog, the new secret shows once above the list. */
function ApiTokens({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation()
  const tokens = useApiTokens(true)
  const projectsQuery = useProjects()
  const projects = projectsQuery.data ?? []
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const { revoke } = useApiTokenWrites()
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [creating, setCreating] = useState(false)
  const [issuedToken, setIssuedToken] = useState<string>()
  const [copied, setCopied] = useState(false)
  const status = tokens.isPending
    ? t('settings.mobileWorkspace.api.loadingTokens')
    : tokens.isError
      ? t('settings.mobileWorkspace.api.tokensLoadFailed')
      : tokens.data.length === 0
        ? t('settings.mobileWorkspace.api.noActiveTokens')
        : null
  return (
    <SettingsCard
      title={t('settings.mobileWorkspace.api.tokensTitle')}
      description={canManage ? t('settings.mobileWorkspace.api.tokensDescriptionManage') : t('settings.mobileWorkspace.api.tokensDescriptionExport')}
      actions={<Button label={t('settings.mobileWorkspace.api.createToken')} onPress={() => setCreating(true)} />}
      flush
    >
      {issuedToken ? (
        <View accessibilityLiveRegion="polite" className="m-4 gap-2.5 rounded-lg border border-primary bg-primary/10 p-3">
          <Text className="font-noto-semibold text-[12px] leading-[16px]">{t('settings.mobileWorkspace.api.copyNow')}</Text>
          <View className="flex-row items-center gap-2">
            <Text selectable className="min-w-0 flex-1 font-mono text-[12px] leading-[16px]">
              {issuedToken}
            </Text>
            <Button
              label={copied ? t('settings.mobileWorkspace.api.copied') : t('settings.mobileWorkspace.api.copy')}
              icon="copy"
              variant="outline"
              onPress={() => void Clipboard.setStringAsync(issuedToken).then((done) => setCopied(done), () => setCopied(false))}
            />
          </View>
        </View>
      ) : null}
      <View className={issuedToken ? 'border-t border-border' : ''}>
        {status ? (
          <SettingsRow first>
            <Text className={`text-[14px] leading-[20px] ${tokens.isError ? 'text-destructive' : 'text-foreground'}`}>{status}</Text>
          </SettingsRow>
        ) : null}
        {tokens.data?.map((token, index) => (
          <TokenRow
            key={token.id}
            token={token}
            first={index === 0}
            projectNames={projectNames}
            disabled={revoke.isPending}
            onRevoke={() =>
              setConfirm({
                title: t('settings.mobileWorkspace.api.revokeTitle', { name: token.name }),
                description: t('settings.mobileWorkspace.api.revokeDescription'),
                confirmLabel: t('settings.mobileWorkspace.api.revoke'),
                danger: true,
                onConfirm: () => revoke.mutate(token.id),
              })
            }
          />
        ))}
      </View>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      {creating ? (
        <CreateTokenDialog
          canManage={canManage}
          projects={projects}
          projectsLoading={projectsQuery.isPending}
          onClose={() => setCreating(false)}
          onCreated={(token) => {
            setIssuedToken(token)
            setCopied(false)
          }}
        />
      ) : null}
    </SettingsCard>
  )
}

function CreateTokenDialog({ canManage, projects, projectsLoading, onClose, onCreated }: { canManage: boolean; projects: { id: string; name: string }[]; projectsLoading: boolean; onClose: () => void; onCreated: (token: string) => void }) {
  const { t } = useTranslation()
  const { create } = useApiTokenWrites()
  const [name, setName] = useState('')
  const [projectIds, setProjectIds] = useState<string[]>([])
  const [allProjects, setAllProjects] = useState(false)
  const [scopes, setScopes] = useState<ApiTokenScope[]>(['tasks:read'])
  const [chosenKind, setKind] = useState<TokenKind>('access')
  // members may create only a personal export token
  const kind: TokenKind = canManage ? chosenKind : 'workspace:export:personal'
  const access = kind === 'access'
  const kindDescription = TOKEN_KINDS.find((option) => option.value === kind)?.description
  const [serviceAccount, setServiceAccount] = useState(false)
  const [expiration, setExpiration] = useState<ExpirationValue>('never')

  // projects only limit task access, so a token without a task scope needs none
  const taskScope = access && scopes.some((scope) => scope.startsWith('tasks:'))
  const ready = name.trim() !== '' && (!access || (scopes.length > 0 && (!taskScope || allProjects || projectIds.length > 0)))

  // a service account has task access only, so selecting it drops the docs, chat, mail and webhook scopes
  const selectServiceAccount = (checked: boolean) => {
    setServiceAccount(checked)
    if (!checked) return
    const taskScopes = scopes.filter((scope) => scope.startsWith('tasks:'))
    setScopes(taskScopes.length ? taskScopes : ['tasks:read'])
  }

  const submit = () => {
    if (!ready || create.isPending) return
    create.mutate(
      { name: name.trim(), projectIds: taskScope && !allProjects ? projectIds : [], allProjects: taskScope && allProjects, scopes: access ? scopes : [kind], serviceAccount: access && serviceAccount, expiresInDays: expiration === 'never' ? null : Number(expiration) },
      {
        onSuccess: (issued) => {
          onCreated(issued.token)
          onClose()
        },
      },
    )
  }

  const projectPicker = taskScope ? (
    <ProjectPicker
      projects={projects}
      selected={projectIds}
      onChange={setProjectIds}
      all={allProjects}
      onAllChange={setAllProjects}
      empty={projectsLoading ? t('settings.mobileWorkspace.api.loadingProjects') : projects.length ? undefined : t('settings.mobileWorkspace.api.noActiveProjects')}
    />
  ) : null

  const importMode = scopes.includes('tasks:write') ? (
    <CheckRow
      label={t('settings.mobileWorkspace.api.importMode')}
      hint={t('settings.mobileWorkspace.api.importModeHint')}
      checked={scopes.includes('tasks:import')}
      onPress={() => setScopes(scopes.includes('tasks:import') ? scopes.filter((scope) => scope !== 'tasks:import') : [...scopes, 'tasks:import'])}
    />
  ) : null

  return (
    <Dialog
      visible
      title={t('settings.mobileWorkspace.api.createTokenTitle')}
      description={canManage ? t('settings.mobileWorkspace.api.createTokenDescriptionManage') : t('settings.mobileWorkspace.api.createTokenDescriptionExport', { description: kindDescription })}
      onClose={onClose}
      footer={
        <>
          <Button label={t('common.cancel')} variant="outline" onPress={onClose} />
          <Button label={t('settings.mobileWorkspace.api.createToken')} disabled={create.isPending || !ready} onPress={submit} />
        </>
      }
    >
      <View className="gap-4">
        <Input label={t('settings.mobileWorkspace.api.name')} required value={name} maxLength={100} onChangeText={setName} placeholder={access ? t('settings.mobileWorkspace.api.namePlaceholderBot') : t('settings.mobileWorkspace.api.namePlaceholderImport')} autoCorrect={false} returnKeyType="done" onSubmitEditing={submit} />
        <View className="gap-2">
          <FieldLabel>{t('settings.mobileWorkspace.api.expiration')}</FieldLabel>
          <Select label={t('settings.mobileWorkspace.api.expiration')} value={expiration} options={EXPIRATION_OPTIONS} onChange={setExpiration} />
        </View>
        {canManage ? (
          <View className="gap-2">
            {kindDescription ? <LabelTip label={t('settings.mobileWorkspace.api.tokenType')} text={kindDescription} /> : <FieldLabel>{t('settings.mobileWorkspace.api.tokenType')}</FieldLabel>}
            <Select label={t('settings.mobileWorkspace.api.tokenType')} value={kind} options={TOKEN_KINDS} onChange={setKind} />
          </View>
        ) : null}
        {access ? (
          <>
            {/* a choice card: the whole card toggles the checkbox and tints while checked */}
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={t('settings.mobileWorkspace.api.useServiceAccount')}
              accessibilityState={{ checked: serviceAccount }}
              onPress={() => selectServiceAccount(!serviceAccount)}
              className={`flex-row gap-2 rounded-lg border p-2.5 ${serviceAccount ? 'border-primary/20 bg-primary/10' : 'border-border active:bg-muted/50'}`}
            >
              <View className="pt-0.5">
                <Checkbox checked={serviceAccount} />
              </View>
              <View className="flex-1">
                <LabelTip label={t('settings.mobileWorkspace.api.useServiceAccount')} text={t('settings.mobileWorkspace.api.useServiceAccountHelp')} />
              </View>
            </Pressable>
            <AccessPicker resources={tokenResources(serviceAccount)} scopes={scopes} onChange={(next) => setScopes(next.includes('tasks:write') ? next : next.filter((scope) => scope !== 'tasks:import'))} details={{ Tasks: projectPicker || importMode ? <View className="gap-3">{projectPicker}{importMode}</View> : null }} />
            {serviceAccount ? null : (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={t('settings.mobileWorkspace.api.manageWebhooks')}
                accessibilityState={{ checked: scopes.includes('webhooks:manage') }}
                onPress={() => setScopes(scopes.includes('webhooks:manage') ? scopes.filter((scope) => scope !== 'webhooks:manage') : [...scopes, 'webhooks:manage'])}
                className="flex-row items-center gap-2"
              >
                <Checkbox checked={scopes.includes('webhooks:manage')} />
                <View className="flex-1">
                  <LabelTip label={t('settings.mobileWorkspace.api.manageWebhooks')} text={t('settings.mobileWorkspace.api.manageWebhooksHelp')} />
                </View>
              </Pressable>
            )}
          </>
        ) : null}
        {create.isError ? <Text className="text-[14px] leading-[20px] text-destructive">{t('settings.mobileWorkspace.api.createFailed')}</Text> : null}
      </View>
    </Dialog>
  )
}

function TokenRow({ token, first, projectNames, disabled, onRevoke }: { token: ApiTokenRecord; first: boolean; projectNames: ReadonlyMap<string, string>; disabled: boolean; onRevoke: () => void }) {
  const { t } = useTranslation()
  const expired = isExpired(token.expires_at)
  const expiry = token.expires_at
    ? t(expired ? 'settings.mobileWorkspace.api.expiredOn' : 'settings.mobileWorkspace.api.expiresOn', { date: shortDate(token.expires_at) })
    : t('settings.mobileWorkspace.api.neverExpires')
  return (
    <SettingsRow first={first}>
      <RowIcon icon="key" />
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="font-noto-medium text-[13px] text-foreground">{token.name}</Text>
          {expired ? <Badge label={t('settings.mobileWorkspace.api.expired')} tone="destructive" /> : null}
        </View>
        <Text className="text-[12px] text-muted-foreground/70">{tokenSummary(token, projectNames, relativeTime(token.created_at), expiry)}</Text>
        {/* the web's scope badges sit beside the text; a phone row has no room, so they wrap under it */}
        <View className="mt-1 flex-row flex-wrap gap-1">
          {token.scopes.map((scope) => (
            <Badge key={scope} label={scope} tone="secondary" />
          ))}
        </View>
      </View>
      <Button label={t('settings.mobileWorkspace.api.revoke')} variant="ghost" disabled={disabled} onPress={onRevoke} />
    </SettingsRow>
  )
}

/** The web `AccessPicker`: one row per resource with No access / Read / Write; `details` shows under a row, such as the project list of Tasks. */
function AccessPicker({ resources, scopes, onChange, details }: { resources: ScopeResource[]; scopes: ApiTokenScope[]; onChange: (scopes: ApiTokenScope[]) => void; details: Record<string, ReactNode> }) {
  const { t } = useTranslation()
  const levels: { value: AccessLevel; label: string }[] = [
    { value: 'none', label: t('settings.mobileWorkspace.api.levelNone') },
    { value: 'read', label: t('settings.mobileWorkspace.api.levelRead') },
    { value: 'write', label: t('settings.mobileWorkspace.api.levelWrite') },
  ]
  return (
    <View accessibilityLabel={t('settings.mobileWorkspace.api.accessLabel')} className="gap-3">
      {resources.map((resource) => (
        <View key={resource.name} className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1">
              <LabelTip label={resource.name} text={resource.hint} className="font-noto-medium text-[14px] leading-[20px]" />
            </View>
            <Toggles
              filled
              label={resource.name}
              value={accessLevel(resource, scopes)}
              options={levels.map((level) => ({ ...level, disabled: !levelEnabled(resource, level.value) }))}
              onChange={(level) => onChange(withAccessLevel(resource, scopes, level))}
            />
          </View>
          {details[resource.name] ? <View className="border-l border-border pl-4">{details[resource.name]}</View> : null}
        </View>
      ))}
    </View>
  )
}
