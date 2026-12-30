import { useEffect, useState } from 'react'
import { Share, View } from 'react-native'
import { TextInput } from '../../../../ui/scaled'

import { ActionSheet, ConfirmDialog, type ConfirmRequest, Dialog, type SheetAction } from '../../../../components/settings/Dialog'
import { AdminShell, Badge, type BadgeTone, InitialAvatar, Note, RowText, SettingsCard, SettingsRow, SmallOutlineButton } from '../../../../components/settings/Shell'
import { type AdminAction, adminActionBlocked, adminActions, adminBadges, type AdminUser } from '../../../../data/admin-api'
import { useAuthOptions } from '../../../../hooks/account'
import { useAdminUserSummary, useAdminUserWrites, useAdminUsers } from '../../../../hooks/admin'
import { useTranslation } from '../../../../i18n'
import { useOrbit } from '../../../../orbit-context'
import { errorMessage } from '../../../../session-context'
import { useTheme } from '../../../../theme'
import { Button, Input, Text } from '../../../../ui'

const BADGE_TONE: Record<string, BadgeTone> = { Root: 'primary', Admin: 'secondary', '2FA': 'outline', Suspended: 'destructive', Deleted: 'secondary' }

/** A row of labelled numbers; `–` until the value loads (the web's `StatGrid`). */
function StatRow({ stats }: { stats: { label: string; value: number | undefined }[] }) {
  return (
    <View className="flex-row">
      {stats.map((stat, index) => (
        <View key={stat.label} className={`flex-1 gap-1 px-4 py-3 border-border ${index === 0 ? '' : 'border-l'}`}>
          <Text className="text-[12px] leading-[16px] text-muted-foreground">{stat.label}</Text>
          <Text className="font-noto-semibold text-[20px] leading-[28px] text-foreground" style={{ fontVariant: ['tabular-nums'] }}>{stat.value ?? '–'}</Text>
        </View>
      ))}
    </View>
  )
}

/** The web's Admin → Users: the Overview and Active users counts, then the accounts a search on the server finds, with the Manage menu. */
export default function AdminUsersScreen() {
  const { t } = useTranslation()
  const { user: viewer, setUser } = useOrbit()
  const { colors } = useTheme()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  // the web waits 250 ms after the last keystroke before it searches
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])
  const users = useAdminUsers(search)
  const summary = useAdminUserSummary()
  const stats = [
    { label: t('admin.mobile.users.statUsers'), value: summary.data?.users },
    ...(summary.data?.trials ? [
      { label: t('admin.mobile.users.statTrialsOngoing'), value: summary.data.trials.ongoing },
      { label: t('admin.mobile.users.statTrialsExpired'), value: summary.data.trials.expired },
    ] : []),
  ]
  const active = [
    { label: t('admin.mobile.users.statDaily'), value: summary.data?.active.daily },
    { label: t('admin.mobile.users.statWeekly'), value: summary.data?.active.weekly },
    { label: t('admin.mobile.users.statMonthly'), value: summary.data?.active.monthly },
  ]
  const writes = useAdminUserWrites()
  const options = useAuthOptions().data
  const cloud = options?.billing_enabled === true
  const [managing, setManaging] = useState<AdminUser | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [link, setLink] = useState<{ user: AdminUser; url: string; expiresAt: string } | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [emailUser, setEmailUser] = useState<AdminUser | null>(null)
  const [newEmail, setNewEmail] = useState('')
  const list = users.data?.pages.flatMap((page) => page.items) ?? []
  const failed = [writes.suspend, writes.setAdmin, writes.resetTwoFactor, writes.recoveryLink].find((write) => write.isError)?.error

  const run = (user: AdminUser, action: AdminAction) => {
    switch (action) {
      case 'change-email':
        writes.changeEmail.reset()
        setNewEmail('')
        return setEmailUser(user)
      case 'make-admin':
        return setConfirm({
          title: t('admin.mobile.users.makeAdminTitle', { name: user.display_name }),
          description: t('admin.mobile.users.makeAdminDesc'),
          confirmLabel: t('admin.mobile.users.makeAdmin'),
          onConfirm: () => writes.setAdmin.mutate({ userId: user.id, isAdmin: true }, { onSuccess: () => setDone(t('admin.mobile.users.madeAdmin', { name: user.display_name })) }),
        })
      case 'remove-admin':
        return writes.setAdmin.mutate({ userId: user.id, isAdmin: false }, { onSuccess: () => setDone(t('admin.mobile.users.removedAdmin', { name: user.display_name })) })
      case 'recovery-link':
        return writes.recoveryLink.mutate(user.id, {
          onSuccess: (created) => {
            if (created.url) setLink({ user, url: created.url, expiresAt: created.expires_at })
            else setDone(t('admin.mobile.users.resetEmailSent', { email: created.sent_to ?? user.email }))
          },
        })
      case 'reset-two-factor':
        return setConfirm({
          title: t('admin.mobile.users.resetTwoFactorTitle', { name: user.display_name }),
          description: t('admin.mobile.users.resetTwoFactorDesc', { emailNote: cloud ? t('admin.mobile.users.resetTwoFactorEmailNote') : '' }),
          confirmLabel: t('admin.mobile.users.resetTwoFactor'),
          danger: true,
          onConfirm: () => writes.resetTwoFactor.mutate(user.id, { onSuccess: () => setDone(t('admin.mobile.users.twoFactorReset', { name: user.display_name })) }),
        })
      case 'suspend':
        return setConfirm({
          title: t('admin.mobile.users.suspendTitle', { name: user.display_name }),
          description: t('admin.mobile.users.suspendDesc'),
          confirmLabel: t('admin.mobile.users.suspendAccount'),
          danger: true,
          onConfirm: () => writes.suspend.mutate({ userId: user.id, suspended: true }, { onSuccess: () => setDone(t('admin.mobile.users.suspended', { name: user.display_name })) }),
        })
      case 'reinstate':
        return writes.suspend.mutate({ userId: user.id, suspended: false }, { onSuccess: () => setDone(t('admin.mobile.users.reinstated', { name: user.display_name })) })
    }
  }
  const saveEmail = (user: AdminUser) => {
    const email = newEmail.trim()
    writes.changeEmail.mutate({ userId: user.id, email }, {
      onSuccess: () => {
        if (user.id === viewer.id) setUser({ ...viewer, email })
        setEmailUser(null)
        setDone(t('admin.mobile.users.emailChanged', { name: user.display_name, email }))
      },
    })
  }
  const LABELS: Record<AdminAction, string> = {
    'change-email': t('admin.mobile.users.changeEmail'),
    'make-admin': t('admin.mobile.users.makeAdmin'),
    'remove-admin': t('admin.mobile.users.removeAdmin'),
    'recovery-link': cloud ? t('admin.mobile.users.sendPasswordResetEmail') : t('admin.mobile.users.createRecoveryLink'),
    'reset-two-factor': t('admin.mobile.users.resetTwoFactor'),
    suspend: t('admin.mobile.users.suspendAccount'),
    reinstate: t('admin.mobile.users.reinstateAccount'),
  }
  const sheet: SheetAction[] = managing
    ? adminActions(managing, viewer).map((action) => ({
        label: LABELS[action],
        destructive: action === 'suspend' || action === 'reset-two-factor',
        disabled: adminActionBlocked(action, options) !== null,
        detail: adminActionBlocked(action, options) ?? undefined,
        onPress: () => {
          setDone(null)
          run(managing, action)
        },
      }))
    : []

  return (
    <AdminShell onRefresh={() => Promise.all([summary.refetch(), users.refetch()])}>
      <SettingsCard title={t('admin.mobile.users.overview')} description={t('admin.mobile.users.overviewDesc')} flush>
        <StatRow stats={stats} />
      </SettingsCard>
      <SettingsCard title={t('admin.mobile.users.activeUsers')} description={t('admin.mobile.users.activeUsersDesc')} flush>
        <StatRow stats={active} />
      </SettingsCard>
      <SettingsCard
        title={t('admin.mobile.users.title')}
        actions={
          // the web's `h-8 w-40` search field in the title strip
          <View className="h-8 w-40 flex-row items-center gap-1.5 px-2.5 rounded-lg border border-input dark:bg-input/30">
            <TextInput
              accessibilityLabel={t('admin.mobile.users.searchA11y')}
              placeholder={t('admin.mobile.users.searchPlaceholder')}
              placeholderTextColor={colors.mutedForeground}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              className="font-noto text-[16px] leading-[1.45] flex-1 min-w-0 py-0 text-foreground"
            />
          </View>
        }
        flush
      >
        {!search ? <View className="px-4 py-3"><Note>{t('admin.mobile.users.searchPrompt')}</Note></View> : null}
        {search && users.isPending ? <View className="px-4 py-3"><Note>{t('admin.mobile.users.searching')}</Note></View> : null}
        {users.isError ? (
          <View className="px-4 py-3 flex-row items-center gap-2">
            <Note error>{t('admin.mobile.users.loadFailed')}</Note>
            <Button label={t('admin.mobile.users.retry')} variant="ghost" onPress={() => void users.refetch()} />
          </View>
        ) : null}
        {search && users.data && list.length === 0 ? <View className="px-4 py-3"><Note>{t('admin.mobile.users.noSearchMatch', { search })}</Note></View> : null}
        {search ? list.map((user, index) => (
          <SettingsRow key={user.id} first={index === 0}>
            <InitialAvatar name={user.display_name || user.email} size={32} />
            <RowText
              title={user.display_name}
              // a deleted account's email is a placeholder that frees the address; the web hides the workspace count and last activity below 900px
              subtitle={user.deleted ? t('admin.mobile.users.anonymized') : user.email}
              badges={adminBadges(user).map((badge) => <Badge key={badge} label={badge} tone={BADGE_TONE[badge]} />)}
            />
            <View className="w-24 flex-row justify-end">
              {adminActions(user, viewer).length > 0 ? <SmallOutlineButton label={t('admin.mobile.users.manage')} accessibilityLabel={t('admin.mobile.users.manageA11y', { name: user.display_name })} onPress={() => setManaging(user)} /> : null}
            </View>
          </SettingsRow>
        )) : null}
        {search && users.hasNextPage ? (
          <View className="p-2 items-center border-t border-border">
            <Button label={users.isFetchingNextPage ? t('admin.mobile.users.loadingMore') : t('admin.mobile.users.loadMore')} variant="ghost" disabled={users.isFetchingNextPage} onPress={() => void users.fetchNextPage()} />
          </View>
        ) : null}
        {failed ? <View className="p-4 border-t border-border"><Note error>{errorMessage(failed)}</Note></View> : null}
        {done && !failed ? <View className="p-4 border-t border-border"><Note>{done}</Note></View> : null}
      </SettingsCard>

      <ActionSheet visible={managing !== null} title={managing?.display_name} actions={sheet} onClose={() => setManaging(null)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <Dialog
        visible={link !== null}
        title={t('admin.mobile.users.recoveryLinkTitle', { name: link?.user.display_name ?? '' })}
        description={link ? t('admin.mobile.users.recoveryLinkDesc', { email: link.user.email, time: new Date(link.expiresAt).toLocaleTimeString() }) : undefined}
        onClose={() => setLink(null)}
        footer={
          <>
            <Button label={t('admin.mobile.users.shareLink')} icon="send" variant="outline" onPress={() => link && void Share.share({ message: link.url })} />
            <Button label={t('admin.mobile.users.done')} onPress={() => setLink(null)} />
          </>
        }
      >
        <Input label={t('admin.mobile.users.recoveryLink')} value={link?.url ?? ''} editable={false} selectTextOnFocus />
      </Dialog>
      <Dialog
        visible={emailUser !== null}
        title={t('admin.mobile.users.changeEmailTitle', { name: emailUser?.display_name ?? '' })}
        description={cloud ? t('admin.mobile.users.changeEmailDescCloud') : t('admin.mobile.users.changeEmailDesc')}
        onClose={() => setEmailUser(null)}
        footer={
          <>
            <Button label={t('admin.mobile.users.cancel')} variant="ghost" disabled={writes.changeEmail.isPending} onPress={() => setEmailUser(null)} />
            <Button
              label={writes.changeEmail.isPending ? t('admin.mobile.users.saving') : t('admin.mobile.users.changeEmail')}
              disabled={writes.changeEmail.isPending || !newEmail.trim()}
              onPress={() => emailUser && saveEmail(emailUser)}
            />
          </>
        }
      >
        <Input
          label={t('admin.mobile.users.newEmail')}
          value={newEmail}
          onChangeText={setNewEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          description={t('admin.mobile.users.nowEmail', { email: emailUser?.email ?? '' })}
          error={writes.changeEmail.isError ? errorMessage(writes.changeEmail.error) : undefined}
        />
      </Dialog>
    </AdminShell>
  )
}
