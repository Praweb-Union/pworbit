import { en } from '@blocknote/core/locales'
import { i18n } from '@/lib/i18n'

/** Placeholders of Orbit's comment fields (BlockNote reads them from the page editor's dictionary). */
export const COMMENT_PLACEHOLDERS = {
  get new_comment() {
    return i18n.t('docs.comments.placeholderNew')
  },
  get comment_reply() {
    return i18n.t('docs.comments.placeholderReply')
  },
  get edit_comment() {
    return i18n.t('docs.comments.placeholderEdit')
  },
}

/** The dictionary of a comment editor that shows `placeholder` while empty. */
export function commentEditorDictionary(placeholder: string) {
  return { ...en, placeholders: { ...en.placeholders, emptyDocument: placeholder } }
}
