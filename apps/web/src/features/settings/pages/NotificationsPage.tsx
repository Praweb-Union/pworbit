import { toast } from 'sonner'
import { Monitor, Mobile as Smartphone } from 'reicon-react'
import type { NotificationPrefs } from '@orbit/api/generated/types.gen'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { AWAY_MINUTES, useAwayMinutes } from '@/features/realtime/idle'
import { needsHomeScreen, pushSupported } from '@/features/realtime/push'
import {
  useDisablePush,
  useEnablePush,
  useNotificationPreferences,
  usePushDevices,
  useRemovePushDevice,
  useSaveNotificationPreferences,
  useSendTestPush,
  useThisDeviceEndpoint,
} from '@/features/settings/api/notifications'
import { FieldGrid, RowIcon, SettingsRow } from '@/features/settings/components/SettingsParts'
import { shortDate } from '@/lib/format'
import { MIN_VOLUME, playSound, SOUND_SETS, type SoundSet, useSoundSettings } from '@/lib/sounds'
import { LoadingText } from '@/components/ui/spinner'
import { useIsGuest } from '@/features/workspaces/permissions'
import { i18n, useTranslation } from '@/lib/i18n'

/** `chat`: also shown to a guest, who has only chat. */
const PREFERENCES: { field: keyof NotificationPrefs; label: string; chat?: true }[] = [
  { field: 'direct_messages', label: i18n.t('settings.webIntegrations.notifications.prefs.directMessages'), chat: true },
  { field: 'chat_mentions', label: i18n.t('settings.webIntegrations.notifications.prefs.chatMentions'), chat: true },
  { field: 'thread_replies', label: i18n.t('settings.webIntegrations.notifications.prefs.threadReplies'), chat: true },
  { field: 'channel_messages', label: i18n.t('settings.webIntegrations.notifications.prefs.channelMessages'), chat: true },
  { field: 'task_assigned', label: i18n.t('settings.webIntegrations.notifications.prefs.taskAssigned') },
  { field: 'mentions', label: i18n.t('settings.webIntegrations.notifications.prefs.mentions') },
  { field: 'github', label: i18n.t('settings.webIntegrations.notifications.prefs.github') },
]

/** Whether this browser gets notifications, with the button that changes it. */
function ThisDevice() {
  const { t } = useTranslation()
  const devices = usePushDevices()
  const endpoint = useThisDeviceEndpoint()
  const enable = useEnablePush()
  const disable = useDisablePush()
  const test = useSendTestPush()

  if (needsHomeScreen(navigator.userAgent, (navigator as { standalone?: boolean }).standalone, navigator.maxTouchPoints)) {
    return <p className="text-sm text-muted-foreground">{t('settings.webIntegrations.notifications.thisDevice.homeScreen')}</p>
  }
  if (!pushSupported()) return <p className="text-sm text-muted-foreground">{t('settings.webIntegrations.notifications.thisDevice.unsupported')}</p>
  if (Notification.permission === 'denied') {
    return (
      <p className="text-sm text-muted-foreground">
        {t('settings.webIntegrations.notifications.thisDevice.blocked')}
      </p>
    )
  }
  if (endpoint.isPending || devices.isPending) return <p className="text-sm text-muted-foreground" role="status">{t('settings.webIntegrations.notifications.thisDevice.checking')}</p>

  // On only when the server knows this browser too: a device removed elsewhere is off here.
  const on = endpoint.data != null && (devices.data ?? []).some((device) => device.endpoint === endpoint.data)
  const busy = enable.isPending || disable.isPending

  const turnOn = () =>
    enable.mutate(undefined, {
      onSuccess: (result) => {
        if (result === 'dismissed') toast(t('settings.webIntegrations.notifications.thisDevice.dismissed'))
      },
      onError: () => toast.error(t('settings.webIntegrations.notifications.thisDevice.enableError')),
    })
  const turnOff = () => disable.mutate(undefined, { onError: () => toast.error(t('settings.webIntegrations.notifications.thisDevice.disableError')) })
  const sendTest = () =>
    test.mutate(undefined, {
      onSuccess: (sent) => toast(sent === 1 ? t('settings.webIntegrations.notifications.thisDevice.testSentOne', { count: sent }) : t('settings.webIntegrations.notifications.thisDevice.testSentMany', { count: sent })),
      onError: () => toast.error(t('settings.webIntegrations.notifications.thisDevice.testError')),
    })

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">{on ? t('settings.webIntegrations.notifications.thisDevice.on') : t('settings.webIntegrations.notifications.thisDevice.off')}</p>
      <div className="flex flex-wrap items-center gap-2">
        {on ? (
          <>
            <Button type="button" variant="outline" disabled={test.isPending} onClick={sendTest}>{t('settings.webIntegrations.notifications.thisDevice.sendTest')}</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={turnOff}>{t('settings.webIntegrations.notifications.thisDevice.turnOff')}</Button>
          </>
        ) : (
          <Button type="button" disabled={busy} onClick={turnOn}>{t('settings.webIntegrations.notifications.thisDevice.turnOn')}</Button>
        )}
      </div>
    </div>
  )
}

function Devices() {
  const { t } = useTranslation()
  const devices = usePushDevices()
  const endpoint = useThisDeviceEndpoint()
  const remove = useRemovePushDevice()
  const list = devices.data ?? []

  return (
    <div className="flex flex-col divide-y">
      {devices.isPending ? <SettingsRow><LoadingText>{t('settings.webIntegrations.notifications.devices.loading')}</LoadingText></SettingsRow> : null}
      {devices.isError ? <SettingsRow role="alert">{t('settings.webIntegrations.notifications.devices.loadError')} <Button variant="ghost" onClick={() => void devices.refetch()}>{t('common.retry')}</Button></SettingsRow> : null}
      {devices.isSuccess && list.length === 0 ? <SettingsRow className="text-sm text-muted-foreground">{t('settings.webIntegrations.notifications.devices.empty')}</SettingsRow> : null}
      {list.map((device) => (
        <SettingsRow key={device.id} className="flex-nowrap">
          <RowIcon>{/Android|iOS|iPadOS/.test(device.label) ? <Smartphone /> : <Monitor />}</RowIcon>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2 text-[0.8125rem] font-medium text-foreground">
              <span className="truncate">{device.label}</span>
              {device.endpoint === endpoint.data ? <Badge>{t('settings.webIntegrations.notifications.devices.thisDevice')}</Badge> : null}
            </span>
            <span className="text-xs text-muted-foreground/70">{t('settings.webIntegrations.notifications.devices.added', { date: shortDate(device.created_at) })}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => remove.mutate(device, { onError: () => toast.error(t('settings.webIntegrations.notifications.devices.removeError', { name: device.label })) })}
          >
            {t('settings.webIntegrations.notifications.devices.remove')}
          </Button>
        </SettingsRow>
      ))}
    </div>
  )
}

function Preferences() {
  const { t } = useTranslation()
  const preferences = useNotificationPreferences()
  const save = useSaveNotificationPreferences()
  const current = preferences.data
  const guest = useIsGuest()

  if (preferences.isPending) return <p className="text-sm text-muted-foreground"><LoadingText>{t('settings.webIntegrations.notifications.preferences.loading')}</LoadingText></p>
  if (!current) return <p className="text-sm text-muted-foreground" role="alert">{t('settings.webIntegrations.notifications.preferences.loadError')} <Button variant="ghost" onClick={() => void preferences.refetch()}>{t('common.retry')}</Button></p>

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col divide-y divide-border">
        {PREFERENCES.filter((preference) => !guest || preference.chat).map(({ field, label }) => (
          <div key={field} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
            <span className="text-sm font-medium text-foreground">{label}</span>
            <Switch
              aria-label={label}
              checked={current[field] ?? true}
              onCheckedChange={(checked: boolean) =>
                save.mutate({ ...current, [field]: checked }, { onError: () => toast.error(t('settings.webIntegrations.notifications.preferences.saveError')) })
              }
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t('settings.webIntegrations.notifications.preferences.note')}</p>
    </div>
  )
}

const AWAY_OPTIONS = AWAY_MINUTES.map((minutes) => ({ value: String(minutes), label: minutes === 1 ? i18n.t('settings.webIntegrations.notifications.otherDevices.minuteOne', { count: minutes }) : i18n.t('settings.webIntegrations.notifications.otherDevices.minuteMany', { count: minutes }) }))

function OtherDevices() {
  const { t } = useTranslation()
  const [minutes, setMinutes] = useAwayMinutes()
  return (
    <FieldGrid>
      <Field>
        <FieldLabel htmlFor="away-minutes" className="items-center gap-1.5">{t('settings.webIntegrations.notifications.otherDevices.notifyFor')} <InfoTip text={t('settings.webIntegrations.notifications.otherDevices.tip')} /></FieldLabel>
        <Select items={AWAY_OPTIONS} value={String(minutes)} onValueChange={(value) => setMinutes(Number(value))}>
          <SelectTrigger id="away-minutes">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AWAY_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
    </FieldGrid>
  )
}

function Sounds() {
  const { t } = useTranslation()
  const [settings, setSettings] = useSoundSettings()
  // A preview plays with the sound switch off too: the user is choosing what it would sound like.
  const preview = (kind: 'message' | 'mention') => playSound(kind, { ...settings, enabled: true })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-foreground">{t('settings.webIntegrations.notifications.sounds.play')}</span>
        <Switch aria-label={t('settings.webIntegrations.notifications.sounds.play')} checked={settings.enabled} onCheckedChange={(enabled: boolean) => setSettings({ enabled })} />
      </div>
      <FieldGrid>
        <Field>
          <FieldLabel htmlFor="sound-set">{t('settings.webIntegrations.notifications.sounds.sound')}</FieldLabel>
          <Select items={SOUND_SETS} value={settings.set} onValueChange={(value) => setSettings({ set: value as SoundSet })}>
            <SelectTrigger id="sound-set">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOUND_SETS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor="sound-volume">{t('settings.webIntegrations.notifications.sounds.volume')}</FieldLabel>
          <input
            id="sound-volume"
            type="range"
            className="h-8 w-full accent-primary"
            min={MIN_VOLUME}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(event) => setSettings({ volume: Number(event.target.value) })}
          />
        </Field>
      </FieldGrid>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">{t('settings.webIntegrations.notifications.sounds.preview')}</span>
        <Button type="button" variant="outline" onClick={() => preview('message')}>{t('settings.webIntegrations.notifications.sounds.message')}</Button>
        <Button type="button" variant="outline" onClick={() => preview('mention')}>{t('settings.webIntegrations.notifications.sounds.mention')}</Button>
      </div>
    </div>
  )
}

/** Account view: where and about what Orbit notifies the user. */
export function NotificationsPage() {
  const { t } = useTranslation()
  return (
    <>
      <SettingsCard title={t('settings.webIntegrations.notifications.cards.thisDeviceTitle')} description={t('settings.webIntegrations.notifications.cards.thisDeviceDescription')}>
        <ThisDevice />
      </SettingsCard>
      <SettingsCard title={t('settings.webIntegrations.notifications.cards.devicesTitle')} flush>
        <Devices />
      </SettingsCard>
      <SettingsCard title={t('settings.webIntegrations.notifications.cards.otherDevicesTitle')} description={t('settings.webIntegrations.notifications.cards.otherDevicesDescription')}>
        <OtherDevices />
      </SettingsCard>
      <SettingsCard title={t('settings.webIntegrations.notifications.cards.prefsTitle')} description={t('settings.webIntegrations.notifications.cards.prefsDescription')}>
        <Preferences />
      </SettingsCard>
      <SettingsCard title={t('settings.webIntegrations.notifications.cards.soundsTitle')} description={t('settings.webIntegrations.notifications.cards.soundsDescription')}>
        <Sounds />
      </SettingsCard>
    </>
  )
}
