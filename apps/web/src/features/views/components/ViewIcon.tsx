import {
  Book,
  Bookmark,
  Box,
  Briefcase,
  Bug,
  Chart,
  Code,
  Cup,
  Flag,
  Flash,
  Folder,
  Heart,
  Hierarchy,
  Lamp,
  Layer,
  Rocket,
  Star,
  Tag,
  Target,
  Timer,
  type IconComponent,
} from 'reicon-react'
import { cn } from 'cn'
import { i18n } from '@/lib/i18n'

/** Stored in `saved_views.icon` by key; unknown or null keys render the Layer glyph. */
export const VIEW_ICONS: Record<string, { icon: IconComponent; label: string }> = {
  layer: { icon: Layer, get label() { return i18n.t('tasks.views.icon.layer') } },
  star: { icon: Star, get label() { return i18n.t('tasks.views.icon.star') } },
  flag: { icon: Flag, get label() { return i18n.t('tasks.views.icon.flag') } },
  bug: { icon: Bug, get label() { return i18n.t('tasks.views.icon.bug') } },
  rocket: { icon: Rocket, get label() { return i18n.t('tasks.views.icon.rocket') } },
  target: { icon: Target, get label() { return i18n.t('tasks.views.icon.target') } },
  flash: { icon: Flash, get label() { return i18n.t('tasks.views.icon.flash') } },
  heart: { icon: Heart, get label() { return i18n.t('tasks.views.icon.heart') } },
  bookmark: { icon: Bookmark, get label() { return i18n.t('tasks.views.icon.bookmark') } },
  box: { icon: Box, get label() { return i18n.t('tasks.views.icon.box') } },
  code: { icon: Code, get label() { return i18n.t('tasks.views.icon.code') } },
  folder: { icon: Folder, get label() { return i18n.t('tasks.views.icon.folder') } },
  tag: { icon: Tag, get label() { return i18n.t('tasks.views.icon.tag') } },
  timer: { icon: Timer, get label() { return i18n.t('tasks.views.icon.timer') } },
  chart: { icon: Chart, get label() { return i18n.t('tasks.views.icon.chart') } },
  lamp: { icon: Lamp, get label() { return i18n.t('tasks.views.icon.lamp') } },
  cup: { icon: Cup, get label() { return i18n.t('tasks.views.icon.cup') } },
  briefcase: { icon: Briefcase, get label() { return i18n.t('tasks.views.icon.briefcase') } },
  book: { icon: Book, get label() { return i18n.t('tasks.views.icon.book') } },
  hierarchy: { icon: Hierarchy, get label() { return i18n.t('tasks.views.icon.hierarchy') } },
}
export const VIEW_ICON_NAMES = Object.keys(VIEW_ICONS)

/** Pink (the app's primary) first; the rest match the status palette's calmer hues. */
export const VIEW_COLORS: Array<{ value: string; name: string }> = [
  { value: '#e0457b', get name() { return i18n.t('tasks.views.color.pink') } },
  { value: '#eb5757', get name() { return i18n.t('tasks.views.color.red') } },
  { value: '#f2994a', get name() { return i18n.t('tasks.views.color.orange') } },
  { value: '#f2c94c', get name() { return i18n.t('tasks.views.color.yellow') } },
  { value: '#4cb782', get name() { return i18n.t('tasks.views.color.green') } },
  { value: '#26b5ce', get name() { return i18n.t('tasks.views.color.teal') } },
  { value: '#5e6ad2', get name() { return i18n.t('tasks.views.color.blue') } },
  { value: '#8b8f98', get name() { return i18n.t('tasks.views.color.gray') } },
]

export function ViewIcon({ icon, color, className }: { icon: string | null | undefined; color: string | null | undefined; className?: string }) {
  const Icon = (icon ? VIEW_ICONS[icon]?.icon : undefined) ?? Layer
  return <Icon aria-hidden="true" className={cn('size-4 shrink-0', !color && 'text-muted-foreground', className)} style={color ? { color } : undefined} />
}
