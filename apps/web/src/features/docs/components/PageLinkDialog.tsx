// Port of the docs reference's PageLinkDialog: search + pick an existing page.
// Built on the shadcn Command (cmdk): it owns the highlight, arrow-key navigation and Enter.
// Filtering stays ours (`shouldFilter={false}`) so the substring match is unchanged.
import { useMemo, useState } from 'react'
import { DocumentText as FileText, Grid } from 'reicon-react'
import type { PageSummary } from '@orbit/api/generated/types.gen'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Emoji } from '@/components/common/Emoji'
import { Modal } from '@/components/common/Modal'
import { useTranslation } from '@/lib/i18n'
import { ancestorsOf, pageTitle } from '@/features/docs/pageTree'

const TEXT_KEYS = {
  page: { title: 'docs.components.linkDialog.pageTitle', placeholder: 'docs.components.linkDialog.pagePlaceholder', empty: 'docs.components.linkDialog.noPages' },
  database: { title: 'docs.components.linkDialog.databaseTitle', placeholder: 'docs.components.linkDialog.databasePlaceholder', empty: 'docs.components.linkDialog.noDatabases' },
}

export function PageLinkDialog({
  pages,
  excludeId,
  kind = 'page',
  onPick,
  onClose,
}: {
  pages: PageSummary[]
  /** The current page: linking to itself makes no sense (the docs reference excludeId). */
  excludeId: string
  /** What the dialog picks: any page, or a database (the caller passes only databases). */
  kind?: keyof typeof TEXT_KEYS
  onPick: (page: PageSummary) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const text = { page: { title: t(TEXT_KEYS.page.title), placeholder: t(TEXT_KEYS.page.placeholder), empty: t(TEXT_KEYS.page.empty) }, database: { title: t(TEXT_KEYS.database.title), placeholder: t(TEXT_KEYS.database.placeholder), empty: t(TEXT_KEYS.database.empty) } }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return pages
      .filter((page) => page.id !== excludeId)
      .filter((page) => !q || pageTitle(page).toLowerCase().includes(q))
  }, [pages, excludeId, query])

  return (
    <Modal title={text[kind].title} onClose={onClose}>
      <Command shouldFilter={false} label={text[kind].title} className="gap-2 bg-transparent p-0">
        <CommandInput autoFocus placeholder={text[kind].placeholder} value={query} onValueChange={setQuery} />
        <CommandList className="max-h-[320px]">
          <CommandEmpty className="px-3 py-7 text-[0.8125rem] text-muted-foreground/70">{text[kind].empty}</CommandEmpty>
          {results.map((page) => {
            const parent = ancestorsOf(pages, page.id).at(-1)
            return (
              <CommandItem
                key={page.id}
                value={page.id}
                className="gap-[9px] rounded-[7px] px-2.5 py-2 text-foreground"
                onSelect={() => onPick(page)}
              >
                {page.icon ? <Emoji value={page.icon} /> : page.kind === 'database' ? <Grid className="size-4" /> : <FileText className="size-4" />}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{pageTitle(page)}</span>
                  {parent ? <span className="truncate text-[0.6875rem] text-muted-foreground/70">{pageTitle(parent)}</span> : null}
                </span>
              </CommandItem>
            )
          })}
        </CommandList>
      </Command>
    </Modal>
  )
}
