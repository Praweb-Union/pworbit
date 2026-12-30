import { Pressable, ScrollView, View } from 'react-native'

import { type BlockKind, type EditorCommand, type FormatState, type InlineStyle } from '../../data/page-editor'
import { useTheme } from '../../theme'
import { Icon, type IconName, Text } from '../../ui'
import { useTranslation } from '../../i18n'

const STYLE_BUTTONS: { style: InlineStyle; glyph: string; label: string; className: string }[] = [
  { style: 'bold', glyph: 'B', label: 'mobile.editor.bold', className: 'font-noto-bold' },
  { style: 'italic', glyph: 'I', label: 'mobile.editor.italic', className: 'italic' },
  { style: 'underline', glyph: 'U', label: 'mobile.editor.underline', className: 'underline' },
  { style: 'strike', glyph: 'S', label: 'mobile.editor.strikethrough', className: 'line-through' },
]

const BLOCK_LABEL_KEYS: Record<BlockKind, string> = {
  paragraph: 'docs.editor.turn.text',
  heading1: 'docs.editor.turn.heading1',
  heading2: 'docs.editor.turn.heading2',
  heading3: 'docs.editor.turn.heading3',
  bullet: 'docs.editor.turn.bulletedList',
  numbered: 'docs.editor.turn.numberedList',
  check: 'docs.editor.turn.todoList',
  toggle: 'docs.editor.turn.toggleList',
  quote: 'docs.editor.turn.quote',
  code: 'docs.editor.turn.code',
  callout: 'docs.editor.turn.callout',
}

export function blockKindLabel(kind: BlockKind, t: (key: string) => string): string {
  return t(BLOCK_LABEL_KEYS[kind])
}

/**
 * The page editor's formatting bar, above the keyboard while the editor has focus: the block type, inline styles,
 * lists, indent, an image, undo and redo. Commands go to the editor in its web view.
 */
export function EditorToolbar({ format, onCommand, onBlockMenu, onImage }: { format: FormatState; onCommand: (command: EditorCommand) => void; onBlockMenu: () => void; onImage: () => void }) {
  const { t } = useTranslation()
  const { colors } = useTheme()
  const block = format.block ? blockKindLabel(format.block, t) : t('mobile.editor.block')
  const listToggle = (kind: 'bullet' | 'numbered' | 'check') => onCommand({ type: 'block', kind: format.block === kind ? 'paragraph' : kind })
  return (
    <View className="border-t border-border bg-background">
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerClassName="items-center gap-0.5 px-2 py-1.5">
        <Pressable accessibilityRole="button" accessibilityLabel={t('mobile.editor.blockType', { block })} onPress={onBlockMenu} className="flex-row items-center gap-1 h-9 px-2.5 rounded-md active:bg-muted">
          <Text className="text-[14px] font-noto-medium">{block}</Text>
          <Icon name="chevronDown" size={14} color={colors.mutedForeground} />
        </Pressable>
        <Divider />
        {STYLE_BUTTONS.map((item) => (
          <ToolButton key={item.style} label={t(item.label)} active={format.styles[item.style]} onPress={() => onCommand({ type: 'style', style: item.style })}>
            <Text className={`text-[16px] ${item.className}`}>{item.glyph}</Text>
          </ToolButton>
        ))}
        <ToolButton label={t('docs.editor.turn.code')} active={format.styles.code} onPress={() => onCommand({ type: 'style', style: 'code' })} icon="code" />
        <Divider />
        <ToolButton label={t('docs.editor.turn.bulletedList')} active={format.block === 'bullet'} onPress={() => listToggle('bullet')} icon="list" />
        <ToolButton label={t('docs.editor.turn.numberedList')} active={format.block === 'numbered'} onPress={() => listToggle('numbered')}>
          <Text className="text-[14px] font-noto-medium">1.</Text>
        </ToolButton>
        <ToolButton label={t('docs.editor.turn.todoList')} active={format.block === 'check'} onPress={() => listToggle('check')} icon="checkCircle" />
        <ToolButton label={t('mobile.editor.outdent')} disabled={!format.canOutdent} onPress={() => onCommand({ type: 'outdent' })} icon="chevronLeft" />
        <ToolButton label={t('mobile.editor.indent')} disabled={!format.canIndent} onPress={() => onCommand({ type: 'indent' })} icon="chevronRight" />
        <Divider />
        <ToolButton label={t('mobile.editor.addImage')} onPress={onImage} icon="sticker" />
        <ToolButton label={t('mobile.editor.addDivider')} onPress={() => onCommand({ type: 'divider' })} icon="minus" />
        <ToolButton label={t('mobile.editor.undo')} onPress={() => onCommand({ type: 'undo' })} icon="rotateLeft" />
        <ToolButton label={t('mobile.editor.redo')} onPress={() => onCommand({ type: 'redo' })} icon="rotateLeft" mirrored />
        <ToolButton label={t('mobile.editor.hideKeyboard')} onPress={() => onCommand({ type: 'blur' })} icon="keyboard" />
      </ScrollView>
    </View>
  )
}

function Divider() {
  return <View className="w-px h-5 mx-1 bg-border" />
}

function ToolButton({ label, icon, mirrored, active, disabled, onPress, children }: { label: string; icon?: IconName; mirrored?: boolean; active?: boolean; disabled?: boolean; onPress: () => void; children?: React.ReactNode }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`size-9 items-center justify-center rounded-md active:bg-muted ${active ? 'bg-muted' : ''} ${disabled ? 'opacity-40' : ''}`}
    >
      {icon ? (
        <View style={mirrored ? { transform: [{ scaleX: -1 }] } : undefined}>
          <Icon name={icon} size={18} color={active ? colors.primary : colors.foreground} />
        </View>
      ) : (
        children
      )}
    </Pressable>
  )
}
