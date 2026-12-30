import { ArrowDown, ArrowUp, Setting4 } from 'reicon-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { InfoTip } from '@/components/common/InfoTip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useTranslation } from '@/lib/i18n'
import { DEFAULT_HOME_LAYOUT, homeSectionLabel, moveSection, startPageLabel, type HomeLayout, type HomeSection, type HomeSectionId, type StartPage } from '../homeLayout'

/** Sets the page Orbit opens on (for the user, or for this device only), shows, hides and orders the Home sections,
 *  and sets one or two columns. Each change saves at once. */
export function CustomizeHomeDialog({ layout, loaded, failed, onRetry, sections, listed, onChange, startChoices, start, deviceStart, onDeviceStartChange }: {
  layout: HomeLayout
  /** The user's layout came from the server. Until then only this device's start page can change. */
  loaded: boolean
  /** The layout did not load. */
  failed: boolean
  onRetry: () => void
  /** Every section in display order (resolveSections). */
  sections: HomeSection[]
  /** The sections this page can show; the others keep their place but are not listed. */
  listed: (id: string) => id is HomeSectionId
  onChange: (layout: HomeLayout) => void
  /** The start pages this build can open. */
  startChoices: readonly StartPage[]
  /** The page Orbit opens on here (startPageOf). */
  start: StartPage
  /** This device's own start page; `null` follows the user's. */
  deviceStart: string | null
  onDeviceStartChange: (page: string | null) => void
}) {
  const { t } = useTranslation()
  const deviceOnly = deviceStart !== null
  const setStart = (page: StartPage) => (deviceOnly ? onDeviceStartChange(page) : onChange({ ...layout, start_page: page }))
  const startItems = startChoices.map((page) => ({ value: page, label: startPageLabel(page) }))
  const rows = sections.filter((section): section is HomeSection & { id: HomeSectionId } => listed(section.id))
  const setSections = (next: HomeSection[]) => onChange({ ...layout, sections: next })
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" aria-label={t('tasks.home.customize.open')} />}>
        <Setting4 />
        <span className="max-[599px]:hidden">{t('tasks.home.customize.button')}</span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('tasks.home.customize.title')}</DialogTitle>
        </DialogHeader>
        {loaded ? null : (
          <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-muted-foreground">
            {failed ? t('tasks.home.customize.loadFailed') : t('tasks.home.customize.loading')}
            {failed ? <Button variant="outline" size="sm" onClick={onRetry}>{t('tasks.home.customize.retry')}</Button> : null}
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium">
            {t('tasks.home.customize.openOrbitOn')} <InfoTip text={t('tasks.home.customize.openOrbitOnTip')} />
          </span>
          <Select items={startItems} value={start} disabled={!deviceOnly && !loaded} onValueChange={(value) => setStart(value as StartPage)}>
            <SelectTrigger size="sm" aria-label={t('tasks.home.customize.openOrbitOn')} className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {startItems.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium">
            {t('tasks.home.customize.onlyThisDevice')} <InfoTip text={t('tasks.home.customize.onlyThisDeviceTip')} />
          </span>
          <Switch
            aria-label={t('tasks.home.customize.onlyThisDevice')}
            checked={deviceOnly}
            // turning it off saves the user's start page
            disabled={deviceOnly && !loaded}
            onCheckedChange={(checked) => {
              if (checked) onDeviceStartChange(start)
              else {
                // the device's page becomes the user's page on every device
                onDeviceStartChange(null)
                onChange({ ...layout, start_page: start })
              }
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[0.8125rem] font-medium">
            {t('tasks.home.customize.columns')} <InfoTip text={t('tasks.home.customize.columnsTip')} />
          </span>
          <ToggleGroup
            aria-label={t('tasks.home.customize.columns')}
            variant="outline"
            size="sm"
            spacing={0}
            value={[String(layout.columns)]}
            disabled={!loaded}
            onValueChange={(value: string[]) => {
              // pressing the active choice again empties the group: keep the columns
              if (value[0]) onChange({ ...layout, columns: Number(value[0]) })
            }}
          >
            <ToggleGroupItem value="1">{t('tasks.home.customize.one')}</ToggleGroupItem>
            <ToggleGroupItem value="2">{t('tasks.home.customize.two')}</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <ul aria-label={t('tasks.home.customize.sections')} className="flex flex-col rounded-lg shadow-[0_0_0_1px_var(--border)]">
          {rows.map((section, index) => (
            <li key={section.id} className="flex min-h-10 items-center gap-2.5 border-b px-3 py-1 last:border-b-0">
              <Switch
                aria-label={t('tasks.home.customize.showSection', { label: homeSectionLabel(section.id) })}
                checked={!section.hidden}
                disabled={!loaded}
                onCheckedChange={(checked) => setSections(sections.map((item) => (item.id === section.id ? { ...item, hidden: !checked } : item)))}
              />
              <span className="flex-1 truncate text-[0.8125rem]">{homeSectionLabel(section.id)}</span>
              <Button variant="ghost" size="icon-sm" aria-label={t('tasks.home.customize.moveUp', { label: homeSectionLabel(section.id) })} disabled={!loaded || index === 0} onClick={() => setSections(moveSection(sections, section.id, -1, listed))}>
                <ArrowUp />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={t('tasks.home.customize.moveDown', { label: homeSectionLabel(section.id) })} disabled={!loaded || index === rows.length - 1} onClick={() => setSections(moveSection(sections, section.id, 1, listed))}>
                <ArrowDown />
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter showCloseButton>
          <Button variant="ghost" disabled={!loaded} onClick={() => { onDeviceStartChange(null); onChange(DEFAULT_HOME_LAYOUT) }}>
            {t('tasks.home.customize.reset')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
