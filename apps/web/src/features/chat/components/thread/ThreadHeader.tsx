import { ArrowLeft, Bell, BellOff, Maximize4, Minimize, MoreH, Xmark } from 'reicon-react'
import { toast } from 'sonner'
import { PaneHeader, PaneTitle } from '@/components/common/Pane'
import { Tip } from '@/components/common/Tip'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useSetThreadFollow } from '../../api/mutations'
import { threadPath } from '../../chatRoutes'
import { useChatNavigation } from '../../useChatNavigation'
import { writeClipboard } from '@/lib/clipboard'
import { useTranslation } from '@/lib/i18n'

function FollowButton({ rootId, following }: { rootId: string; following: boolean }) {
  const { t } = useTranslation()
  const { mutate: setFollow, isPending } = useSetThreadFollow()
  const label = following ? t('chat.thread.header.unfollowThread') : t('chat.thread.header.followThread')
  return (
    <Tip label={following ? t('chat.thread.header.followingTip') : t('chat.thread.header.followTip')} side="bottom">
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-pressed={following}
        disabled={isPending}
        onClick={() =>
          setFollow(
            { rootId, following: !following },
            { onError: () => toast.error(following ? t('chat.thread.header.unfollowFailed') : t('chat.thread.header.followFailed')) },
          )
        }
      >
        {following ? <Bell className="size-5 text-primary" /> : <BellOff className="size-5" />}
      </Button>
    </Tip>
  )
}

interface ThreadHeaderProps {
  conversationId: string
  rootId: string
  variant: 'pane' | 'full'
  /** `#channel`, or the names of a DM. */
  conversationTitle: string
  /** The first line of the root message, already cut. */
  rootLine: string
  following: boolean
  /** Shows expand (pane) or collapse (full). */
  canResize: boolean
  /** Runs before expand or collapse navigates, to hand over the scroll position. */
  onResize: () => void
  onClose: () => void
}

/** The 48px header of a thread. Pane: "Thread", expand, follow, close. Full view: breadcrumb, collapse, follow, `…`. */
export function ThreadHeader({
  conversationId,
  rootId,
  variant,
  conversationTitle,
  rootLine,
  following,
  canResize,
  onResize,
  onClose,
}: ThreadHeaderProps) {
  const { t } = useTranslation()
  const { expandThread, collapseThread, openConversation } = useChatNavigation()

  if (variant === 'pane') {
    return (
      <PaneHeader data-slot="thread-header" className="gap-1">
        <PaneTitle render={<h2 />} className="flex-1">
          {t('chat.thread.header.thread')}
        </PaneTitle>
        {canResize ? (
          <Tip label={t('chat.thread.header.openFullViewTip')} side="bottom">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('chat.thread.header.openFullViewAria')}
              onClick={() => {
                onResize()
                expandThread(rootId)
              }}
            >
              <Maximize4 className="size-5" />
            </Button>
          </Tip>
        ) : null}
        <FollowButton rootId={rootId} following={following} />
        <Tip label={t('chat.thread.header.closeThread')} side="bottom">
          <Button variant="ghost" size="icon" aria-label={t('chat.thread.header.closeThread')} onClick={onClose}>
            <Xmark className="size-5" />
          </Button>
        </Tip>
      </PaneHeader>
    )
  }

  return (
    <PaneHeader data-slot="thread-header" className="gap-1">
      <Button variant="ghost" size="icon" className="min-[900px]:hidden" aria-label={t('chat.thread.header.back')} onClick={onClose}>
        <ArrowLeft className="size-5" />
      </Button>
      <Breadcrumb className="min-w-0 flex-1">
        <BreadcrumbList className="flex-nowrap text-[0.8125rem]">
          <BreadcrumbItem className="shrink-0">
            {/* The channel crumb opens the channel at the root message. */}
            <BreadcrumbLink
              render={<button type="button" onClick={() => openConversation(conversationId, rootId)} />}
              className="rounded-sm font-semibold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {conversationTitle}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator className="shrink-0" />
          <BreadcrumbItem className="min-w-0">
            <BreadcrumbPage className="truncate">
              <span className="font-semibold">{t('chat.thread.header.thread')}</span>
              {rootLine ? <span className="text-muted-foreground">{t('chat.thread.header.rootQuote', { line: rootLine })}</span> : null}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      {canResize ? (
        <Tip label={t('chat.thread.header.showInPaneTip')} side="bottom">
          <Button
            variant="ghost"
            size="icon"
            className="max-[899px]:hidden"
            aria-label={t('chat.thread.header.showInPaneAria')}
            onClick={() => {
              onResize()
              collapseThread(rootId)
            }}
          >
            <Minimize className="size-5" />
          </Button>
        </Tip>
      ) : null}
      <FollowButton rootId={rootId} following={following} />
      <DropdownMenu>
        <Tip label={t('chat.thread.header.threadActions')} side="bottom">
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={t('chat.thread.header.threadActions')} />}>
            <MoreH className="size-5" />
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="end" className="w-auto min-w-44">
          <DropdownMenuItem
            onClick={() => {
              writeClipboard(`${window.location.origin}${threadPath(conversationId, rootId)}`).then(
                () => toast.success(t('chat.thread.header.linkCopied')),
                () => toast.error(t('chat.thread.header.copyFailed')),
              )
            }}
          >
            {t('chat.thread.header.copyLink')}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openConversation(conversationId, rootId)}>
            {t('chat.thread.header.showInConversation', { title: conversationTitle })}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onClose}>{t('chat.thread.header.closeThread')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </PaneHeader>
  )
}
