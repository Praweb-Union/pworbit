import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useTranslation } from '@/lib/i18n'

export interface ConflictDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onReload: () => void
  onOverwrite: () => void
  pending?: boolean
}

export function ConflictDialog({ open, onOpenChange, onReload, onOverwrite, pending = false }: ConflictDialogProps) {
  const { t } = useTranslation()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('tasks.views.conflict.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('tasks.views.conflict.description')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={onReload}>{t('tasks.views.conflict.reload')}</Button>
          <Button type="button" variant="destructive" disabled={pending} onClick={onOverwrite}>{t('tasks.views.conflict.overwrite')}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
