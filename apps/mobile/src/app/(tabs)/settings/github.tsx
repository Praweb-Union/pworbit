import { useMutation } from '@tanstack/react-query'
import type { GithubWorkspaceSettings } from '@orbit/api/generated/types.gen'
import * as WebBrowser from 'expo-web-browser'
import { type ReactNode, useState } from 'react'
import { Platform, View } from 'react-native'

import { SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { githubAppClient, githubManifest } from '../../../data/workspace-settings-api'
import { useGithubSettings } from '../../../hooks/workspace-settings'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { Button, Input, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** The workspace's GitHub App: register it, then install it on repositories (both on GitHub, in the browser). */
export default function GithubScreen() {
  const { t } = useTranslation()
  const query = useGithubSettings()
  return (
    <SettingsShell title={t('settings.mobileWorkspace.settingsTitle')} nav={WORKSPACE_NAV} onRefresh={() => query.refetch()}>
      {query.isError ? (
        <SettingsCard title={t('settings.mobileWorkspace.github.title')}>
          <Body>{t('settings.mobileWorkspace.github.settingsUnavailable')}</Body>
        </SettingsCard>
      ) : query.data === undefined ? (
        <SettingsCard title={t('settings.mobileWorkspace.github.title')}>
          <Body>{t('settings.mobileWorkspace.github.loadingSettings')}</Body>
        </SettingsCard>
      ) : (
        <Github settings={query.data} refetch={query.refetch} />
      )}
    </SettingsShell>
  )
}

function Github({ settings, refetch }: { settings: GithubWorkspaceSettings; refetch: () => Promise<unknown> }) {
  const { t } = useTranslation()
  const { client, session, workspaceId } = useOrbit()
  const [organization, setOrganization] = useState('')
  // GitHub's manifest flow takes a form POST. The app cannot post one into the system browser, so it opens the web
  // app's GitHub page there; the Expo web build posts the form itself, as the web does.
  const register = useMutation({
    mutationFn: async () => {
      if (Platform.OS !== 'web') {
        await WebBrowser.openBrowserAsync(`${session.server}/settings/github`)
        await refetch()
        return
      }
      const data = await githubManifest(client, workspaceId, organization.trim())
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = data.action
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = 'manifest'
      input.value = JSON.stringify(data.manifest)
      form.append(input)
      document.body.append(form)
      form.submit()
    },
  })
  const install = async (url: string) => {
    await WebBrowser.openBrowserAsync(url)
    await refetch()
  }

  return (
    <SettingsCard title={t('settings.mobileWorkspace.github.title')} description={settings.app_slug ? t('settings.mobileWorkspace.github.descriptionInstalled') : t('settings.mobileWorkspace.github.descriptionNotInstalled')}>
      {!settings.app_slug ? (
        <View className="items-start gap-2">
          {settings.can_manage ? (
            <>
              {Platform.OS === 'web' ? (
                // the web's `Label` (leading-none) above the field, 6px apart
                <View className="self-stretch gap-1.5">
                  <Text className="font-noto-medium text-[14px] leading-[14px]">{t('settings.mobileWorkspace.github.organizationLabel')}</Text>
                  <Input accessibilityLabel={t('settings.mobileWorkspace.github.organizationLabel')} value={organization} onChangeText={setOrganization} placeholder={t('settings.mobileWorkspace.github.organizationPlaceholder')} autoCapitalize="none" autoCorrect={false} />
                </View>
              ) : null}
              {!settings.key_configured ? <Text className="text-[12px] leading-[16px] text-destructive">{t('settings.mobileWorkspace.github.notReady')}</Text> : null}
              <Button label={t('settings.mobileWorkspace.github.registerApp')} disabled={!settings.key_configured || register.isPending} onPress={() => register.mutate()} />
              {register.isError ? <Text className="text-[12px] leading-[16px] text-destructive">{errorMessage(register.error) || t('settings.mobileWorkspace.github.registrationFailed')}</Text> : null}
            </>
          ) : (
            <Body muted>{t('settings.mobileWorkspace.github.askOwnerToRegister')}</Body>
          )}
        </View>
      ) : (
        <View className="items-start gap-3">
          {settings.needs_recreate ? (
            <View className="self-stretch items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2.5">
              <Body>{t('settings.mobileWorkspace.github.oldApp')}</Body>
              {settings.can_manage ? (
                <>
                  <UpgradeGithubApp keyConfigured={settings.key_configured} refetch={refetch} />
                  <Text className="text-[12px] leading-[16px] text-muted-foreground">{t('settings.mobileWorkspace.github.recreateNote')}</Text>
                  <Button label={t('settings.mobileWorkspace.github.recreateApp')} variant="outline" disabled={!settings.key_configured || register.isPending} onPress={() => register.mutate()} />
                </>
              ) : (
                <Body muted>{t('settings.mobileWorkspace.github.askOwnerToUpgrade')}</Body>
              )}
            </View>
          ) : null}
          <Body>{t('settings.mobileWorkspace.github.appLabel', { slug: settings.app_slug })}</Body>
          {settings.can_manage && settings.install_url ? <Button label={t('settings.mobileWorkspace.github.installOrChange')} variant="outline" onPress={() => void install(settings.install_url!)} /> : null}
          <View className="self-stretch">
            <Text className="mb-2 font-noto-medium text-[14px] leading-[20px]">{t('settings.mobileWorkspace.github.installedRepositories')}</Text>
            {settings.repositories.length > 0 ? (
              <View accessibilityLabel={t('settings.mobileWorkspace.github.installedRepositories')} className="gap-2">
                {settings.repositories.map((item) => (
                  <View key={`${item.installation_id}:${item.repository}`} className="rounded-md border border-border px-3 py-2">
                    <Body>{item.repository}</Body>
                  </View>
                ))}
              </View>
            ) : (
              <Body muted>{t('settings.mobileWorkspace.github.noRepositories')}</Body>
            )}
          </View>
        </View>
      )}
    </SettingsCard>
  )
}

/** Adds the OAuth client to an app from before PR review, so its installations and project connections stay. */
function UpgradeGithubApp({ keyConfigured, refetch }: { keyConfigured: boolean; refetch: () => Promise<unknown> }) {
  const { t } = useTranslation()
  const { client, session, workspaceId } = useOrbit()
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const save = useMutation({
    mutationFn: () => githubAppClient(client, workspaceId, { client_id: clientId.trim(), client_secret: clientSecret.trim() }),
    onSuccess: () => refetch(),
  })
  const steps = [
    t('settings.mobileWorkspace.github.stepOpenSettings'),
    t('settings.mobileWorkspace.github.stepCallbackUrl', { url: `${session.server.replace(/\/+$/, '')}/api/v1/integrations/github/user/callback` }),
    t('settings.mobileWorkspace.github.stepPermissions', { permissions: t('settings.mobileWorkspace.github.permissionsList') }),
    t('settings.mobileWorkspace.github.stepEvents', { events: t('settings.mobileWorkspace.github.eventsList') }),
    t('settings.mobileWorkspace.github.stepClientSecret'),
    t('settings.mobileWorkspace.github.stepAcceptPermissions'),
  ]
  return (
    <View className="self-stretch gap-2">
      <View className="gap-1">
        {steps.map((step, index) => (
          <Body key={step}>{`${index + 1}. ${step}`}</Body>
        ))}
      </View>
      <Input label={t('settings.mobileWorkspace.github.clientId')} value={clientId} onChangeText={setClientId} autoCapitalize="none" autoCorrect={false} />
      <Input label={t('settings.mobileWorkspace.github.clientSecret')} value={clientSecret} onChangeText={setClientSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} />
      <View className="items-start">
        <Button label={t('settings.mobileWorkspace.github.upgradeApp')} disabled={!keyConfigured || save.isPending || !clientId.trim() || !clientSecret.trim()} onPress={() => save.mutate()} />
      </View>
      {save.isError ? <Text className="text-[12px] leading-[16px] text-destructive">{errorMessage(save.error) || t('settings.mobileWorkspace.github.upgradeFailed')}</Text> : null}
    </View>
  )
}

/** The web card body's `text-sm`. */
function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return <Text className={`text-[14px] leading-[20px] ${muted ? 'text-muted-foreground' : 'text-foreground'}`}>{children}</Text>
}
