import type { DatabaseImportResult } from '@orbit/api/generated/types.gen'
import { ApiProblem } from '@orbit/api/problem'
import type { CsvTable } from '@orbit/database/csv'
import { i18n } from '@/lib/i18n'

/** The words for a failed import: a 422 names the row or column it is about. */
export function csvImportErrorMessage(error: unknown, table: CsvTable): string {
  if (error instanceof ApiProblem) {
    if (error.code === 'database_row_limit') return i18n.t('docs.api.csv.rowLimit')
    if (error.code === 'database_property_limit') return i18n.t('docs.api.csv.propertyLimit')
    if (error.code === 'page_locked') return i18n.t('docs.api.csv.locked')
    if (error.status === 413) return i18n.t('docs.api.csv.fileTooLarge')
    if (error.status === 422) {
      const row = /^rows\[(\d+)\]/.exec(error.detail)
      if (row) return i18n.t('docs.api.csv.rowCells', { row: Number(row[1]) + 1 })
      const column = /^columns\[(\d+)\]/.exec(error.detail)
      if (column) return i18n.t('docs.api.csv.columnImport', { name: table.header[Number(column[1])] ?? '' })
      if (error.detail === 'columns') return i18n.t('docs.api.csv.mapColumns')
      return error.detail
    }
  }
  return i18n.t('docs.api.csv.importFailed')
}

/** What an import did, in words ("Imported 12 rows. 3 new options."). */
export function importSummary(result: DatabaseImportResult): string {
  const parts = [i18n.t('docs.api.csv.imported', { count: result.created_rows, formatted: result.created_rows.toLocaleString() })]
  if (result.created_options > 0) parts.push(i18n.t('docs.api.csv.newOptions', { count: result.created_options, formatted: result.created_options.toLocaleString() }))
  if (result.cleared > 0) parts.push(i18n.t('docs.api.csv.leftEmpty', { count: result.cleared, formatted: result.cleared.toLocaleString() }))
  if (result.values_truncated > 0) parts.push(i18n.t('docs.api.csv.cut', { count: result.values_truncated, formatted: result.values_truncated.toLocaleString() }))
  return parts.join(' ')
}
