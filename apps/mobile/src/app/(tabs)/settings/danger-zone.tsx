import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { Dialog } from '../../../components/settings/Dialog'
import { FieldLabel, Note, SettingsCard, SettingsShell, WORKSPACE_NAV } from '../../../components/settings/Shell'
import { billingKey, workspaceBilling } from '../../../data/billing'
import { useAuthOptions, useDeleteWorkspace } from '../../../hooks/account'
import { useOrbit } from '../../../orbit-context'
import { Button, Input, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** The web's Danger zone: the owner deletes the workspace after typing its name. */
export default function DangerZoneScreen() {
  const { t } = useTranslation()
  const { workspace } = useOrbit()
  const canDelete = workspace.permissions.includes('workspace.delete')
  return (
    <SettingsShell title={t('settings.mobileCore.general.title')} nav={WORKSPACE_NAV}>
      {canDelete ? (
        <DeleteWorkspace key={workspace.id} />
      ) : (
        <SettingsCard title={t('settings.mobileCore.dangerZone.title')}>
          <Text className="text-[14px] leading-[21px]">{t('settings.mobileCore.dangerZone.ownerOnly')}</Text>
        </SettingsCard>
      )}
    </SettingsShell>
  )
}

function DeleteWorkspace() {
  const { t } = useTranslation()
  const { client, workspace, workspaces } = useOrbit()
  const deletion = useDeleteWorkspace()
  const cloud = useAuthOptions().data?.billing_enabled === true
  // the server cancels a subscription that has not ended when the workspace is deleted
  const status = useQuery({ queryKey: billingKey(workspace.id), queryFn: () => workspaceBilling(client, workspace.id), enabled: cloud }).data?.status
  const subscribed = status != null && status !== 'canceled' && status !== 'incomplete_expired'
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const close = () => {
    if (!deletion.isPending) setOpen(false)
  }
  const submit = () => {
    if (confirmation !== workspace.name || deletion.isPending) return
    deletion.mutate(undefined, {
      onSuccess: () => {
        setOpen(false)
        // the workspace list drops it and the app opens the next one, as Leave workspace does
        router.replace('/settings')
      },
    })
  }

  return (
    <>
      <SettingsCard title={t('settings.mobileCore.dangerZone.title')} description={t('settings.mobileCore.dangerZone.description')} danger>
        <View className="items-start">
          <Button
            label={t('settings.mobileCore.dangerZone.deleteWorkspace')}
            variant="destructive"
            onPress={() => {
              setConfirmation('')
              deletion.reset()
              setOpen(true)
            }}
          />
        </View>
      </SettingsCard>
      <Dialog
        visible={open}
        title={t('settings.mobileCore.dangerZone.deleteTitle')}
        description={t('settings.mobileCore.dangerZone.deleteDescription', { name: workspace.name })}
        onClose={close}
        footer={
          <>
            <Button label={t('common.cancel')} variant="ghost" disabled={deletion.isPending} onPress={close} />
            <Button label={deletion.isPending ? t('settings.mobileCore.dangerZone.deleting') : t('settings.mobileCore.dangerZone.deleteWorkspace')} variant="destructive" disabled={confirmation !== workspace.name || deletion.isPending} onPress={submit} />
          </>
        }
      >
        {workspaces.length === 1 ? <Note error>{t('settings.mobileCore.dangerZone.lastWorkspace')}</Note> : null}
        {subscribed ? (
          <Note error>
            {t('settings.mobileCore.dangerZone.subscriptionNote')}
          </Note>
        ) : null}
        {/* the web's field: label, then the hint, then the input */}
        <View className="gap-2">
          <FieldLabel>{t('settings.mobileCore.dangerZone.confirmLabel')}</FieldLabel>
          <Text className="text-[14px] leading-[21px] text-muted-foreground">
            {t('settings.mobileCore.dangerZone.confirmHintBefore')}<Text className="font-noto-semibold text-[14px] leading-[21px] text-foreground">{workspace.name}</Text>{t('settings.mobileCore.dangerZone.confirmHintAfter')}
          </Text>
          <Input
            accessibilityLabel={t('settings.mobileCore.dangerZone.confirmLabel')}
            value={confirmation}
            onChangeText={setConfirmation}
            editable={!deletion.isPending}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={submit}
          />
        </View>
        {deletion.isError ? <Note error>{t('settings.mobileCore.dangerZone.deleteFailed')}</Note> : null}
      </Dialog>
    </>
  )
}
