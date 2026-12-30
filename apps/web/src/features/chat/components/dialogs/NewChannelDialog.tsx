import { useId, useState } from 'react'
import { Hashtag, Lock } from 'reicon-react'
import { InfoTip } from '@/components/common/InfoTip'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useChatContext } from '@/features/chat/api/chatContext'
import { useCreateChannel } from '@/features/chat/api/mutations'
import { useCategories } from '@/features/chat/api/queries'
import { ChatError } from '@/features/chat/api/types'
import { useChatNavigation } from '@/features/chat/useChatNavigation'
import { useMembers } from '@/features/workspaces/api'
import { CHANNEL_NAME_MAX, channelNameFinal, channelNameInput, chatErrorMessage, pickablePeople } from './channelLib'
import { MemberPicker } from './MemberPicker'
import { useTranslation } from '@/lib/i18n'

const NO_CATEGORY = 'none'

interface NewChannelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The category the dialog was opened from. */
  defaultCategoryId?: string | null
  /** A name to start with (Browse channels passes the text that matched nothing). */
  defaultName?: string
}

/** Creates a public or private channel, then opens it. The form is mounted only while the dialog is open, so it starts empty each time. */
export function NewChannelDialog({ open, onOpenChange, defaultCategoryId, defaultName }: NewChannelDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('chat.dialogs.newChannel.title')}</DialogTitle>
          <DialogDescription>{t('chat.dialogs.newChannel.description')}</DialogDescription>
        </DialogHeader>
        <NewChannelForm defaultCategoryId={defaultCategoryId ?? null} defaultName={defaultName ?? ''} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function NewChannelForm({ defaultCategoryId, defaultName, onDone }: { defaultCategoryId: string | null; defaultName: string; onDone: () => void }) {
  const { t } = useTranslation()
  const { workspaceId, currentUserId } = useChatContext()
  const categories = useCategories().data ?? []
  const members = useMembers(workspaceId).data ?? []
  const createChannel = useCreateChannel()
  const { openConversation } = useChatNavigation()
  const [name, setName] = useState(() => channelNameInput(defaultName))
  const [topic, setTopic] = useState('')
  const [category, setCategory] = useState(defaultCategoryId ?? NO_CATEGORY)
  const [kind, setKind] = useState<'public' | 'private'>('public')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const nameId = useId()
  const topicId = useId()
  const categoryId = useId()

  const finalName = channelNameFinal(name)
  const nameTaken = createChannel.error instanceof ChatError && createChannel.error.code === 'conflict'
  const categoryOptions = [{ value: NO_CATEGORY, label: t('chat.dialogs.common.noCategory') }, ...categories.map((item) => ({ value: item.id, label: item.name }))]
  // the categories can still load when the dialog opens, and the default one can be gone
  const categoryValue = categoryOptions.some((option) => option.value === category) ? category : NO_CATEGORY

  const submit = async () => {
    if (!finalName || createChannel.isPending) return
    try {
      const channel = await createChannel.mutateAsync({
        name: finalName,
        topic: topic.trim(),
        categoryId: categoryValue === NO_CATEGORY ? null : categoryValue,
        kind,
        memberIds: kind === 'private' ? memberIds : [],
      })
      onDone()
      openConversation(channel.id)
    } catch {
      // The form stays; the error shows under the name or above the buttons.
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Field data-invalid={nameTaken || undefined}>
        <FieldLabel htmlFor={nameId}>
          {t('chat.dialogs.newChannel.nameLabel')} <InfoTip text={t('chat.dialogs.newChannel.nameTip')} />
        </FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <Hashtag aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            id={nameId}
            autoFocus
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={CHANNEL_NAME_MAX}
            placeholder={t('chat.dialogs.newChannel.namePlaceholder')}
            value={name}
            aria-invalid={nameTaken || undefined}
            onChange={(event) => {
              setName(channelNameInput(event.target.value))
              if (createChannel.isError) createChannel.reset()
            }}
          />
        </InputGroup>
        {nameTaken ? <FieldError>{t('chat.dialogs.newChannel.nameTaken')}</FieldError> : null}
      </Field>

      <Field>
        <FieldLabel htmlFor={topicId}>{t('chat.dialogs.newChannel.topicLabel')}</FieldLabel>
        <Input id={topicId} value={topic} maxLength={250} placeholder={t('chat.dialogs.newChannel.topicPlaceholder')} onChange={(event) => setTopic(event.target.value)} />
      </Field>

      <Field>
        <FieldLabel htmlFor={categoryId}>{t('chat.dialogs.newChannel.categoryLabel')}</FieldLabel>
        <Select items={categoryOptions} value={categoryValue} onValueChange={(value) => setCategory(value as string)}>
          <SelectTrigger id={categoryId}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {categoryOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      <FieldSet className="gap-0">
        <FieldLegend variant="label">{t('chat.dialogs.newChannel.visibility')}</FieldLegend>
        <ToggleGroup
          variant="outline"
          orientation="vertical"
          className="w-full"
          value={[kind]}
          onValueChange={(value) => {
            // a press on the chosen one must not leave the channel without a kind
            const next = value.at(-1)
            if (next === 'public' || next === 'private') setKind(next)
          }}
        >
          <ToggleGroupItem value="public" className="h-auto flex-col items-start gap-0.5 py-2 whitespace-normal">
            <span className="flex items-center gap-1.5">
              <Hashtag aria-hidden />
              {t('chat.dialogs.newChannel.public')}
            </span>
            <span className="text-xs font-normal text-muted-foreground">{t('chat.dialogs.newChannel.publicDesc')}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="private" className="h-auto flex-col items-start gap-0.5 py-2 whitespace-normal">
            <span className="flex items-center gap-1.5">
              <Lock aria-hidden />
              {t('chat.dialogs.newChannel.private')}
            </span>
            <span className="text-xs font-normal text-muted-foreground">{t('chat.dialogs.newChannel.privateDesc')}</span>
          </ToggleGroupItem>
        </ToggleGroup>
      </FieldSet>

      {kind === 'private' ? (
        <Field>
          <FieldLabel>
            {t('chat.dialogs.newChannel.addPeopleLabel')} <InfoTip text={t('chat.dialogs.newChannel.addPeopleTip')} />
          </FieldLabel>
          <MemberPicker label={t('chat.dialogs.newChannel.addPeopleLabel')} people={pickablePeople(members, currentUserId)} selectedIds={memberIds} onChange={setMemberIds} />
        </Field>
      ) : null}

      {createChannel.isError && !nameTaken ? (
        <p role="alert" className="text-sm text-destructive">
          {chatErrorMessage(createChannel.error, t('chat.dialogs.newChannel.createFailed'), { not_found: t('chat.dialogs.newChannel.categoryNotFound') })}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>{t('chat.dialogs.common.cancel')}</DialogClose>
        <Button type="submit" disabled={!finalName || createChannel.isPending}>
          {createChannel.isPending ? t('chat.dialogs.newChannel.creating') : t('chat.dialogs.newChannel.createChannel')}
        </Button>
      </DialogFooter>
    </form>
  )
}
