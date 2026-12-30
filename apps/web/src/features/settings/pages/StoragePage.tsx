import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { SettingsCard } from '@/components/common/SettingsCard'
import { InfoTip } from '@/components/common/InfoTip'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FieldGrid, SettingsRow } from '@/features/settings/components/SettingsParts'
import { formatBytes } from '@/lib/formatBytes'
import { cacheUsage, clearLocalCache, MEDIA_LIMITS_MB, useMediaLimit } from '@/lib/localCache'
import { useTranslation } from '@/lib/i18n'

const USAGE_KEY = ['local-cache-usage'] as const

/** Account view: what Orbit keeps on this device, how much it may keep, and the button that removes it. */
export function StoragePage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const limitOptions = MEDIA_LIMITS_MB.map((megabytes) => ({ value: String(megabytes), label: megabytes >= 1000 ? t('settings.webCore.storage.gb', { value: megabytes / 1000 }) : t('settings.webCore.storage.mb', { value: megabytes }) }))
  const [limit, setLimit] = useMediaLimit()
  const usage = useQuery({ queryKey: USAGE_KEY, queryFn: cacheUsage, staleTime: 0, gcTime: 0 })
  const clear = useMutation({
    mutationFn: clearLocalCache,
    onSuccess: () => toast.success(t('settings.webCore.storage.cleared')),
    onError: () => toast.error(t('settings.webCore.storage.clearFailed')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: USAGE_KEY }),
  })

  return (
    <SettingsCard
      title={t('settings.webCore.storage.title')}
      description={t('settings.webCore.storage.description')}
      actions={
        <Button type="button" variant="outline" disabled={clear.isPending} onClick={() => clear.mutate()}>
          {t('settings.webCore.storage.clear')}
        </Button>
      }
      flush
    >
      <div className="flex flex-col divide-y">
        <SettingsRow className="justify-between">
          <span className="text-[0.8125rem] font-medium text-foreground">{t('settings.webCore.storage.messages')}</span>
          <span className="text-xs text-muted-foreground tabular-nums">{usage.data ? (usage.data.entries === 1 ? t('settings.webCore.storage.listOne', { count: usage.data.entries, size: formatBytes(usage.data.entryBytes) }) : t('settings.webCore.storage.listMany', { count: usage.data.entries, size: formatBytes(usage.data.entryBytes) })) : '…'}</span>
        </SettingsRow>
        <SettingsRow className="justify-between">
          <span className="text-[0.8125rem] font-medium text-foreground">{t('settings.webCore.storage.images')}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {usage.data ? (usage.data.mediaFiles === 1 ? t('settings.webCore.storage.mediaOne', { count: usage.data.mediaFiles, used: formatBytes(usage.data.mediaBytes), limit: formatBytes(limit * 1_000_000) }) : t('settings.webCore.storage.mediaMany', { count: usage.data.mediaFiles, used: formatBytes(usage.data.mediaBytes), limit: formatBytes(limit * 1_000_000) })) : '…'}
          </span>
        </SettingsRow>
        <div className="p-4">
          <FieldGrid>
            <Field>
              <FieldLabel htmlFor="media-limit" className="items-center gap-1.5">{t('settings.webCore.storage.space')} <InfoTip text={t('settings.webCore.storage.spaceTip')} /></FieldLabel>
              <Select
                items={limitOptions}
                value={String(limit)}
                onValueChange={(value) => {
                  setLimit(Number(value))
                  void queryClient.invalidateQueries({ queryKey: USAGE_KEY })
                }}
              >
                <SelectTrigger id="media-limit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {limitOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </FieldGrid>
        </div>
      </div>
    </SettingsCard>
  )
}
