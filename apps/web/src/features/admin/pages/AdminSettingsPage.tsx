import { toast } from 'sonner'
import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiProblem } from '@orbit/api/problem'
import { InfoTip } from '@/components/common/InfoTip'
import { SettingsCard } from '@/components/common/SettingsCard'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useInstanceSettings, useSetCustomPagePolicy, useSetRegistration } from '@/features/admin/api'
import type { CustomPageMode, CustomPagePolicy } from '@orbit/api/generated/types.gen'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { SetByEnvironment } from '@/features/admin/components/SetByEnvironment'
import { SettingsRow } from '@/features/settings/components/SettingsParts'
import { LoadingText } from '@/components/ui/spinner'
import { useTranslation } from '@/lib/i18n'

function problemText(error: unknown, fallback: string) {
  return error instanceof ApiProblem ? error.detail : fallback
}

/** Instance settings: who can create an account, and which sites workspaces may show as custom pages. */
export function AdminSettingsPage() {
  const { t } = useTranslation()
  const settings = useInstanceSettings()
  if (settings.isPending) return <SettingsCard title={t('admin.web.settings.title')}><p><LoadingText>{t('admin.web.settings.loading')}</LoadingText></p></SettingsCard>
  if (settings.isError) return <SettingsCard title={t('admin.web.settings.title')}><p role="alert">{t('admin.web.settings.loadError')} <Button variant="ghost" onClick={() => void settings.refetch()}>{t('admin.web.settings.retry')}</Button></p></SettingsCard>
  return <>
    <RegistrationCard open={settings.data.registration_open} ready={settings.data.registration_ready} locked={settings.data.environment.registration_open} />
    <CustomPagesCard policy={settings.data.custom_pages} locked={settings.data.environment.frame_origins} />
  </>
}

function CustomPagesCard({ policy, locked }: { policy: CustomPagePolicy; locked: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const setPolicy = useSetCustomPagePolicy()
  const modes: { value: CustomPageMode; label: string; help: string }[] = [
    { value: 'any', label: t('admin.web.settings.modes.any.label'), help: t('admin.web.settings.modes.any.help') },
    { value: 'listed', label: t('admin.web.settings.modes.listed.label'), help: t('admin.web.settings.modes.listed.help') },
    { value: 'off', label: t('admin.web.settings.modes.off.label'), help: t('admin.web.settings.modes.off.help') },
  ]
  const saved = policy.origins.join('\n')
  const [mode, setMode] = useState(policy.mode)
  const [text, setText] = useState(saved)
  const entries = text.split(/[\s,]+/).filter(Boolean)
  const changed = mode !== policy.mode || entries.join('\n') !== saved
  const busy = locked || setPolicy.isPending

  function submit(event: FormEvent) {
    event.preventDefault()
    setPolicy.mutate({ mode, origins: entries }, {
      onSuccess: (settings) => {
        if (settings) {
          setMode(settings.custom_pages.mode)
          setText(settings.custom_pages.origins.join('\n'))
        }
        // the custom page lists carry the policy too
        void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes('custom-pages') })
        toast(t('admin.web.settings.saved'))
      },
      onError: (error) => toast.error(problemText(error, t('admin.web.settings.saveError'))),
    })
  }

  return (
    <SettingsCard title={t('admin.web.settings.customPages.title')} description={t('admin.web.settings.customPages.description')}>
      <form className="grid gap-3" onSubmit={submit}>
        <RadioGroup aria-label={t('admin.web.settings.customPages.whichSites')} value={mode} disabled={busy} onValueChange={(value) => setMode(value as CustomPageMode)}>
          {modes.map((item) => (
            <div key={item.value} className="flex items-center gap-2">
              <Label className="flex items-center gap-2 font-normal"><RadioGroupItem value={item.value} /> {item.label}</Label>
              <InfoTip text={item.help} />
            </div>
          ))}
        </RadioGroup>
        {mode === 'listed' ? (
          <Textarea
            aria-label={t('admin.web.settings.customPages.allowedOrigins')}
            value={text}
            rows={Math.min(8, Math.max(3, entries.length + 1))}
            disabled={busy}
            placeholder={'https://grafana.example.com\nhttps://deploys.example.com'}
            className="font-mono text-xs"
            onChange={(event) => setText(event.target.value)}
          />
        ) : null}
        {locked ? <SetByEnvironment variable="ORBIT_FRAME_ORIGINS" /> : (
          <div className="flex items-center gap-3">
            <span className="flex-1 text-xs text-muted-foreground">{mode === 'listed' ? t('admin.web.settings.customPages.originsHelp') : null}</span>
            <Button type="submit" disabled={!changed || setPolicy.isPending}>{t('admin.web.settings.save')}</Button>
          </div>
        )}
      </form>
    </SettingsCard>
  )
}

function RegistrationCard({ open, ready, locked }: { open: boolean; ready: boolean; locked: boolean }) {
  const { t } = useTranslation()
  const setRegistration = useSetRegistration()
  return (
    <SettingsCard title={t('admin.web.settings.registration.title')} description={t('admin.web.settings.registration.description')} flush>
      <SettingsRow className="flex-nowrap">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[0.8125rem]">
          {ready
            ? <span className="inline-flex items-center gap-1.5 font-medium text-foreground">{t('admin.web.settings.registration.openLabel')} <InfoTip text={t('admin.web.settings.registration.openTip')} /></span>
            : <span className="font-medium text-foreground">{t('admin.web.settings.registration.openLabel')}</span>}
          {ready ? null : <span className="text-xs text-muted-foreground">{t('admin.web.settings.registration.notReady')}</span>}
          {locked ? <SetByEnvironment variable="ORBIT_OPEN_REGISTRATION" /> : null}
        </div>
        <Switch
          aria-label={t('admin.web.settings.registration.openLabel')}
          checked={open}
          disabled={locked || (!ready && !open) || setRegistration.isPending}
          onCheckedChange={(checked: boolean) => setRegistration.mutate(checked, {
            onSuccess: () => toast(checked ? t('admin.web.settings.registration.opened') : t('admin.web.settings.registration.closed')),
            onError: (error) => toast.error(problemText(error, t('admin.web.settings.registration.changeError'))),
          })}
        />
      </SettingsRow>
    </SettingsCard>
  )
}
