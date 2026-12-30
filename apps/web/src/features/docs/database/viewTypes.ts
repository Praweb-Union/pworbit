import { Calendar, Chart, ClipboardText, Gallery, Grid, Kanban, List, RowHorizontal } from 'reicon-react'
import type { DatabaseView } from '@orbit/database/types'
import { i18n } from '@/lib/i18n'

type ViewType = DatabaseView['type']

/** The "Add a new view" grid, in Notion's order. Entries without a `type` are not built yet. */
export const VIEW_KINDS: readonly { label: string; icon: typeof Grid; type: ViewType | null }[] = [
  { get label() { return i18n.t('docs.db.viewTypes.table') }, icon: Grid, type: 'table' },
  { get label() { return i18n.t('docs.db.viewTypes.board') }, icon: Kanban, type: 'board' },
  { get label() { return i18n.t('docs.db.viewTypes.list') }, icon: List, type: 'list' },
  { get label() { return i18n.t('docs.db.viewTypes.gallery') }, icon: Gallery, type: 'gallery' },
  { get label() { return i18n.t('docs.db.viewTypes.calendar') }, icon: Calendar, type: 'calendar' },
  { get label() { return i18n.t('docs.db.viewTypes.timeline') }, icon: RowHorizontal, type: 'timeline' },
  { get label() { return i18n.t('docs.db.viewTypes.chart') }, icon: Chart, type: null },
  { get label() { return i18n.t('docs.db.viewTypes.form') }, icon: ClipboardText, type: 'form' },
]

export function viewIcon(type: ViewType): typeof Grid {
  return VIEW_KINDS.find((kind) => kind.type === type)?.icon ?? Grid
}

/** `base`, or `base 2`, `base 3`, … when a view already has the name. */
export function uniqueViewName(base: string, views: readonly DatabaseView[]): string {
  const names = new Set(views.map((view) => view.name))
  if (!names.has(base)) return base
  let n = 2
  while (names.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}
