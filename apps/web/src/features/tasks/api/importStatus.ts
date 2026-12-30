import type { AsanaImportStatus, LinearImportStatus, TrelloImportStatus } from '@orbit/api/generated/types.gen'
import { i18n } from '@/lib/i18n'

/** The states every task import (Asana, Linear, Trello) goes through. */
export type TaskImportStatus = AsanaImportStatus | LinearImportStatus | TrelloImportStatus

/** How often an import that is still working is polled. */
export const IMPORT_POLL_MS = 2000

/** A job is working on it: poll. */
export function isActiveImport(status: TaskImportStatus | undefined): boolean {
  return status === 'scanning' || status === 'queued' || status === 'importing'
}

/** Nothing will change any more. */
export function isFinalImport(status: TaskImportStatus | undefined): boolean {
  return status === 'completed' || status === 'failed' || status === 'cancelled' || status === 'expired'
}

export const IMPORT_STATUS_LABELS: Record<TaskImportStatus, string> = {
  get scanning() { return i18n.t('tasks.api.importStatus.scanning') },
  get ready() { return i18n.t('tasks.api.importStatus.ready') },
  get queued() { return i18n.t('tasks.api.importStatus.queued') },
  get importing() { return i18n.t('tasks.api.importStatus.importing') },
  get completed() { return i18n.t('tasks.api.importStatus.completed') },
  get failed() { return i18n.t('tasks.api.importStatus.failed') },
  get cancelled() { return i18n.t('tasks.api.importStatus.cancelled') },
  get expired() { return i18n.t('tasks.api.importStatus.expired') },
}

/** The label of an import status in the current interface language. */
export function importStatusLabel(status: TaskImportStatus): string {
  return i18n.t(`tasks.api.importStatus.${status}`)
}

/** The badge variant of an import status. */
export function importStatusVariant(status: TaskImportStatus): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (status === 'failed') return 'destructive'
  if (status === 'completed') return 'secondary'
  if (isActiveImport(status) || status === 'ready') return 'default'
  return 'outline'
}
