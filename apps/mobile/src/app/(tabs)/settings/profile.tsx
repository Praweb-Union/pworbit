import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { Dialog } from '../../../components/settings/Dialog'
import { ACCOUNT_NAV, Note, SettingsCard, SettingsShell } from '../../../components/settings/Shell'
import { passwordProblem, requestEmailChange } from '../../../data/account-api'
import * as api from '../../../data/orbit'
import { phoneValid, profileChanges, profileFormOf, type ProfileForm } from '../../../data/profile'
import { signInMethods, withReauthentication } from '../../../data/sign-in-provider'
import { pickImage, useAuthOptions, useChangePassword, useConnectedAccounts, useConfirmIdentity, useSetProfilePicture } from '../../../hooks/account'
import { DeleteAccountDialog } from '../../../components/settings/DeleteAccountDialog'
import { WorkspaceProfileCard } from '../../../components/settings/WorkspaceProfileCard'
import { useOrbit } from '../../../orbit-context'
import { errorMessage } from '../../../session-context'
import { Avatar, Button, Input, Text, LabelTip } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** The server refuses a bigger picture. */
const MAX_PICTURE_BYTES = 512 * 1024
const BIO_LIMIT = 500
/** The bio counter shows from this many characters before the limit. */
const BIO_COUNTER_FROM = 100

/** The web's Profile page: the picture, the details other members see, the email, the password and deleting the account. */
export default function ProfileScreen() {
  const { t } = useTranslation()
  const { client, user, setUser, workspace } = useOrbit()
  const saved = profileFormOf(user)
  const [form, setForm] = useState<ProfileForm>(saved)
  const set = (part: Partial<ProfileForm>) => setForm((current) => ({ ...current, ...part }))
  const changes = profileChanges(user, form)
  const phoneInvalid = form.phone.trim() !== '' && !phoneValid(form.phone.trim())
  const bioLeft = BIO_LIMIT - form.bio.length

  const save = useMutation({
    mutationFn: (body: api.UpdateMeBody) => api.updateProfile(client, body),
    onSuccess: (updated) => {
      setUser(updated)
      setForm(profileFormOf(updated))
    },
  })

  return (
    <SettingsShell title={t('profile.mobile.common.accountSettings')} nav={ACCOUNT_NAV}>
      <SettingsCard title={t('profile.mobile.profile.profileDetails')}>
        <PictureField />
        <View className="mt-4 gap-4">
          <Input label={t('profile.mobile.profile.name')} required value={form.name} onChangeText={(name) => set({ name })} autoComplete="name" />
          <EmailField />
          <Input label={t('profile.mobile.profile.title')} value={form.title} onChangeText={(title) => set({ title })} placeholder={t('profile.mobile.profile.titlePlaceholder')} maxLength={100} />
          <Input label={t('profile.mobile.profile.pronouns')} value={form.pronouns} onChangeText={(pronouns) => set({ pronouns })} placeholder={t('profile.mobile.profile.pronounsPlaceholder')} maxLength={40} />
          <Input
            label={t('profile.mobile.profile.phoneNumber')}
            help={t('profile.mobile.profile.phoneHelp')}
            value={form.phone}
            onChangeText={(phone) => set({ phone })}
            placeholder={t('profile.mobile.profile.phonePlaceholder')}
            keyboardType="phone-pad"
            autoComplete="tel"
            error={phoneInvalid ? t('profile.mobile.profile.phoneInvalid') : undefined}
          />
          <Input label={t('profile.mobile.profile.timeZone')} value={form.timezone} onChangeText={(timezone) => set({ timezone })} placeholder={t('profile.mobile.profile.timeZonePlaceholder')} autoCapitalize="none" autoCorrect={false} />
          <View className="gap-1">
            <Input label={t('profile.mobile.profile.bio')} value={form.bio} onChangeText={(bio) => set({ bio })} multiline maxLength={BIO_LIMIT} />
            {bioLeft <= BIO_COUNTER_FROM ? <Text className="text-[12px] text-right text-muted-foreground">{t('profile.mobile.profile.bioCounter', { count: form.bio.length, limit: BIO_LIMIT })}</Text> : null}
          </View>
        </View>
        {save.isError ? <View className="mt-3"><Note error>{errorMessage(save.error)}</Note></View> : null}
        {changes ? (
          <View className="mt-4 flex-row gap-2 justify-end">
            <Button label={t('profile.mobile.profile.discard')} variant="outline" onPress={() => setForm(saved)} />
            <Button label={t('profile.mobile.common.save')} loading={save.isPending} disabled={phoneInvalid} onPress={() => save.mutate(changes)} />
          </View>
        ) : null}
      </SettingsCard>

      <WorkspaceProfileCard key={workspace.id} />
      <PasswordCard />
      <DeleteAccountCard />
    </SettingsShell>
  )
}

function PictureField() {
  const { t } = useTranslation()
  const { user } = useOrbit()
  const setPicture = useSetProfilePicture()
  const [pickError, setPickError] = useState<string | null>(null)
  const choose = () => {
    setPickError(null)
    setPicture.reset()
    pickImage({ square: true, maxBytes: MAX_PICTURE_BYTES }).then(
      (file) => file && setPicture.mutate(file),
      (error: unknown) => setPickError(errorMessage(error)),
    )
  }
  const error = pickError ?? (setPicture.isError ? errorMessage(setPicture.error) : null)
  return (
    // the web's row wraps at phone width: the picture above the button and its hint
    <View className="items-start gap-4">
      <Avatar id={user.id} name={user.display_name} size={64} />
      <View className="min-w-0 gap-2">
        <LabelTip label={t('profile.mobile.profile.profilePicture')} text={t('profile.mobile.profile.profilePictureHelp')} />
        <View className="flex-row gap-2">
          <Button label={setPicture.isPending ? t('profile.mobile.common.saving') : user.avatar_url ? t('profile.mobile.profile.changePicture') : t('profile.mobile.profile.uploadPicture')} variant="outline" disabled={setPicture.isPending} onPress={choose} />
          {user.avatar_url ? <Button label={t('profile.mobile.common.remove')} variant="ghost" disabled={setPicture.isPending} onPress={() => setPicture.mutate(null)} /> : null}
        </View>
        {error ? <Text className="text-[12px] leading-[16px] text-destructive">{error}</Text> : null}
      </View>
    </View>
  )
}

function PasswordCard() {
  const { t } = useTranslation()
  const change = useChangePassword()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const submit = () => {
    const found = passwordProblem(current, next, confirm)
    setProblem(found)
    setDone(false)
    if (found) return
    change.mutate(
      { current, next },
      {
        onSuccess: () => {
          setCurrent('')
          setNext('')
          setConfirm('')
          setDone(true)
        },
      },
    )
  }
  const alert = problem ?? (change.isError ? errorMessage(change.error) : null)
  return (
    <SettingsCard title={t('profile.mobile.profile.password')} description={t('profile.mobile.profile.passwordDesc')} actions={<Button label={change.isPending ? t('profile.mobile.profile.changing') : t('profile.mobile.profile.changePassword')} variant="outline" disabled={change.isPending} onPress={submit} />}>
      <View className="gap-4">
        <Input label={t('profile.mobile.common.currentPassword')} required value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" autoCapitalize="none" />
        <Input label={t('profile.mobile.profile.newPassword')} required value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" autoCapitalize="none" />
        <Input label={t('profile.mobile.profile.confirmNewPassword')} required value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" autoCapitalize="none" returnKeyType="done" onSubmitEditing={submit} />
        {alert ? <Note error>{alert}</Note> : done ? <Note>{t('profile.mobile.profile.passwordChanged')}</Note> : null}
      </View>
    </SettingsCard>
  )
}

/** The email, read-only, with Change when the server can email the confirmation link. */
function EmailField() {
  const { t } = useTranslation()
  const { user } = useOrbit()
  const options = useAuthOptions()
  const [changing, setChanging] = useState(false)
  const emailEnabled = options.data?.email_enabled === true
  return (
    <View className="gap-2">
      <Input
        label={t('profile.mobile.profile.email')}
        value={user.email}
        editable={false}
        description={options.data && !emailEnabled ? t('profile.mobile.profile.emailCannotChange') : undefined}
        accessory={emailEnabled ? <Button label={t('profile.mobile.common.change')} variant="outline" onPress={() => setChanging(true)} /> : undefined}
      />
      <SignInMethods />
      {changing ? <EmailChangeDialog onClose={() => setChanging(false)} /> : null}
    </View>
  )
}

/** How the account signs in; opens Security, where the methods change. */
function SignInMethods() {
  const { t } = useTranslation()
  const { user } = useOrbit()
  const connected = useConnectedAccounts()
  const options = useAuthOptions()
  const methods = signInMethods(user.has_password, connected.data ?? [], options.data?.oidc_name)
  if (methods.length === 0) return null
  return (
    <Text className="text-[14px] leading-[21px] text-muted-foreground">
      {t('profile.mobile.profile.signInMethods', { methods: methods.join(' · ') })}{' '}
      <Text accessibilityRole="link" onPress={() => router.push('/settings/security')} className="font-noto-medium text-[14px] leading-[21px] text-foreground underline">
        {t('profile.mobile.common.manage')}
      </Text>
    </Text>
  )
}

/**
 * The web's email change dialog. The link goes to the new address and opens Orbit on the web; the email changes only
 * then, so the dialog ends on "Check your inbox". An account without a password confirms with its provider when asked.
 */
function EmailChangeDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { client, user } = useOrbit()
  const confirmIdentity = useConfirmIdentity()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ready = email.trim() !== '' && (!user.has_password || password !== '')

  const submit = () => {
    if (!ready || busy) return
    const next = email.trim()
    setBusy(true)
    setError(null)
    const send = () => requestEmailChange(client, next, user.has_password ? password : undefined)
    ;(user.has_password ? send() : withReauthentication(send, confirmIdentity))
      .then((sent) => {
        // `null`: the person cancelled the provider confirmation
        if (sent !== null) setSentTo(next)
      })
      .catch((reason: unknown) => setError(errorMessage(reason)))
      .finally(() => setBusy(false))
  }

  if (sentTo) {
    return (
      <Dialog
        visible
        title={t('profile.mobile.profile.checkInbox')}
        description={t('profile.mobile.profile.checkInboxDesc', { sentTo, email: user.email })}
        onClose={onClose}
        footer={<Button label={t('profile.mobile.common.done')} onPress={onClose} />}
      />
    )
  }
  return (
    <Dialog
      visible
      title={t('profile.mobile.profile.changeEmailTitle')}
      description={t('profile.mobile.profile.changeEmailDesc')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('profile.mobile.common.cancel')} variant="outline" onPress={onClose} />
          <Button label={busy ? t('profile.mobile.profile.sending') : t('profile.mobile.profile.sendLink')} disabled={!ready || busy} onPress={submit} />
        </>
      }
    >
      <Input label={t('profile.mobile.profile.newEmail')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" autoFocus description={t('profile.mobile.profile.currentEmailNow', { email: user.email })} returnKeyType={user.has_password ? 'next' : 'done'} onSubmitEditing={submit} />
      {user.has_password ? <Input label={t('profile.mobile.common.currentPassword')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" autoCapitalize="none" returnKeyType="done" onSubmitEditing={submit} /> : null}
      {error ? <Note error>{error}</Note> : null}
    </Dialog>
  )
}

/** The web's Delete account card. The root account cannot be deleted, so it only says so. */
function DeleteAccountCard() {
  const { t } = useTranslation()
  const { user } = useOrbit()
  const [open, setOpen] = useState(false)
  if (user.root) return <SettingsCard title={t('profile.mobile.profile.deleteAccount')} danger><Note>{t('profile.mobile.profile.rootCannotDelete')}</Note></SettingsCard>
  return (
    <SettingsCard title={t('profile.mobile.profile.deleteAccount')} description={t('profile.mobile.profile.deleteAccountDesc')} danger>
      <View className="items-start">
        <Button label={t('profile.mobile.profile.deleteAccount')} variant="destructive" onPress={() => setOpen(true)} />
      </View>
      {open ? <DeleteAccountDialog onClose={() => setOpen(false)} /> : null}
    </SettingsCard>
  )
}

