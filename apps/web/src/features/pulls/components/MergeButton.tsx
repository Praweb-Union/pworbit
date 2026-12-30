import { useState } from 'react'
import { ChevronDown } from 'reicon-react'
import { toast } from 'sonner'
import type { GithubPullDetail } from '@orbit/api/generated/types.gen'
import { mergeDisabledReason, mergeMethodKey, pickMergeMethod, squashDefaults, type MergeMethod, type PullRef } from '@orbit/api/github'
import { ApiProblem } from '@orbit/api/problem'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { githubMessage, useDeleteBranch, useMerge, useRefreshPull } from '@/features/pulls/api'
import { useTranslation } from '@/lib/i18n'

const LABEL: Record<MergeMethod, string> = { merge: 'tasks.pulls.createMergeCommit', squash: 'tasks.pulls.squashAndMerge', rebase: 'tasks.pulls.rebaseAndMerge' }
const BUTTON: Record<MergeMethod, string> = { merge: 'tasks.pulls.merge', squash: 'tasks.pulls.squashAndMerge', rebase: 'tasks.pulls.rebaseAndMerge' }
const CONFIRM: Record<MergeMethod, string> = { merge: 'tasks.pulls.confirmCreateMergeCommit', squash: 'tasks.pulls.confirmSquashAndMerge', rebase: 'tasks.pulls.confirmRebaseAndMerge' }

function stored(ref: PullRef): string | null {
  try { return localStorage.getItem(mergeMethodKey(ref)) } catch { return null }
}

/** Merge, as a split button: the main action is the method the member used last in this repository. */
export function MergeButton({ workspaceId, pullRef, pull }: { workspaceId: string; pullRef: PullRef; pull: GithubPullDetail }) {
  const { t } = useTranslation()
  const [method, setMethod] = useState<MergeMethod | null>(() => pickMergeMethod(pull.merge, stored(pullRef)))
  const [confirming, setConfirming] = useState(false)
  const [commit, setCommit] = useState(() => squashDefaults(pull))
  const merge = useMerge(workspaceId, pullRef)
  const deleteBranch = useDeleteBranch(workspaceId, pullRef)
  const refreshPull = useRefreshPull(workspaceId, pullRef)
  const refresh = () => { merge.reset(); setConfirming(false); refreshPull() }
  if (pull.state !== 'open' && pull.state !== 'draft') return null
  const reason = mergeDisabledReason(pull)
  const headChanged = merge.error instanceof ApiProblem && merge.error.code === 'pull_head_changed'
  const choose = (next: MergeMethod) => {
    setMethod(next)
    try { localStorage.setItem(mergeMethodKey(pullRef), next) } catch { /* the choice lasts this page */ }
  }
  const run = (chosen: MergeMethod) => {
    const message = chosen === 'rebase' ? {} : { commit_title: commit.title, commit_message: commit.message }
    merge.mutate({ method: chosen, ...message, expected_head_sha: pull.head_sha }, {
      onSuccess: () => {
        setConfirming(false)
        toast.success(t('tasks.pulls.merged'), {
          action: { label: t('tasks.pulls.deleteBranch'), onClick: () => deleteBranch.mutate(undefined, {
            onSuccess: () => toast(t('tasks.pulls.deletedBranch', { branch: pull.head_ref })),
            onError: (error) => toast.error(githubMessage(error, t('tasks.pulls.deleteBranchFailed'))),
          }) },
        })
      },
    })
  }
  const start = () => {
    if (!method) return
    // rebase merges at once; merge and squash let the member edit the commit first
    if (method === 'rebase') run(method)
    else { setCommit(method === 'squash' ? squashDefaults(pull) : { title: t('tasks.pulls.mergeCommitTitle', { number: pull.number, branch: pull.head_ref }), message: pull.title }); setConfirming(true) }
  }
  const others = pull.merge.methods.filter((item): item is MergeMethod => item !== method && (item === 'merge' || item === 'squash' || item === 'rebase'))
  return <div className="flex flex-col items-end gap-1">
    <div className="flex">
      <Button size="sm" className={others.length > 0 ? 'rounded-r-none' : undefined} disabled={reason !== null || method === null || merge.isPending} onClick={start}>{method ? t(BUTTON[method]) : t('tasks.pulls.merge')}</Button>
      {others.length > 0 ? <DropdownMenu>
        <DropdownMenuTrigger render={<Button size="sm" className="rounded-l-none border-l border-primary-foreground/20 px-1.5" aria-label={t('tasks.pulls.moreMergeMethods')} disabled={reason !== null || merge.isPending} />}>
          <ChevronDown className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {others.map((item) => <DropdownMenuItem key={item} onClick={() => choose(item)}>{t(LABEL[item])}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu> : null}
    </div>
    {reason ? <p className="max-w-64 text-right text-xs text-muted-foreground">{reason}</p> : null}
    {merge.isError && !confirming ? <p role="alert" className="max-w-64 text-right text-xs text-destructive">{headChanged ? t('tasks.pulls.newCommitsRefreshBeforeMerge') : githubMessage(merge.error, t('tasks.pulls.mergeFailed'))}</p> : null}
    {headChanged && !confirming ? <Button size="xs" variant="outline" onClick={refresh}>{t('tasks.pulls.refresh')}</Button> : null}
    <Dialog open={confirming} onOpenChange={setConfirming}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{method ? t(LABEL[method]) : t('tasks.pulls.merge')}</DialogTitle>
          <DialogDescription>{t('tasks.pulls.mergeInto', { head: pull.head_ref, base: pull.base_ref })}</DialogDescription>
        </DialogHeader>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">{t('tasks.pulls.commitTitle')}
          <Input value={commit.title} onChange={(event) => setCommit({ ...commit, title: event.target.value })} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">{t('tasks.pulls.commitMessage')}
          <Textarea value={commit.message} onChange={(event) => setCommit({ ...commit, message: event.target.value })} className="min-h-28" />
        </label>
        {merge.isError ? <p role="alert" className="text-xs text-destructive">{headChanged ? t('tasks.pulls.newCommitsRefreshBeforeMerge') : githubMessage(merge.error, t('tasks.pulls.mergeFailed'))}</p> : null}
        <DialogFooter>
          {headChanged ? <Button variant="outline" className="mr-auto" onClick={refresh}>{t('tasks.pulls.refresh')}</Button> : null}
          <Button variant="outline" onClick={() => setConfirming(false)}>{t('tasks.pulls.cancel')}</Button>
          <Button aria-label={t(method ? CONFIRM[method] : 'tasks.pulls.confirmMerge')} disabled={!commit.title.trim() || merge.isPending} onClick={() => method && run(method)}>{method ? t(BUTTON[method]) : t('tasks.pulls.merge')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
