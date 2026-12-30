import { View } from 'react-native'

import { ACCOUNT_NAV, Note, SettingsCard, SettingsRow, SettingsShell } from '../../../components/settings/Shell'
import { relativeTime } from '../../../data/format'
import { useBlocks, useSetBlocked } from '../../../hooks/chat'
import { Avatar, Button, Text } from '../../../ui'
import { useTranslation } from '../../../i18n'

/** The people you blocked in chat, in every workspace, each with Unblock. */
export default function BlockedPeopleScreen() {
  const { t } = useTranslation()
  const blocks = useBlocks()
  const setBlocked = useSetBlocked()
  const list = blocks.data ?? []

  return (
    <SettingsShell title={t('profile.mobile.common.accountSettings')} nav={ACCOUNT_NAV} onRefresh={() => blocks.refetch()}>
      <SettingsCard title={t('profile.mobile.blockedPeople.title')} description={t('profile.mobile.blockedPeople.desc')} flush>
        {blocks.isPending ? <View className="p-4"><Note loading>{t('profile.mobile.blockedPeople.loading')}</Note></View> : null}
        {blocks.isError ? <View className="p-4"><Note error>{t('profile.mobile.blockedPeople.loadError')}</Note></View> : null}
        {blocks.isSuccess && list.length === 0 ? <View className="p-4"><Note>{t('profile.mobile.blockedPeople.empty')}</Note></View> : null}
        {list.map((block, index) => (
          <SettingsRow key={block.user_id} first={index === 0}>
            <Avatar id={block.user_id} name={block.display_name} url={block.avatar_url ?? null} size={32} />
            <View className="flex-1 min-w-0 gap-0.5">
              <Text numberOfLines={1} className="font-noto-medium text-[13px] leading-[19.5px] text-foreground">{block.display_name}</Text>
              <Text className="text-[12px] leading-[16px] text-muted-foreground/70">{t('profile.mobile.blockedPeople.blocked', { time: relativeTime(block.created_at) })}</Text>
            </View>
            <Button label={t('profile.mobile.blockedPeople.unblock')} variant="outline" size="sm" onPress={() => void setBlocked({ id: block.user_id, name: block.display_name }, false)} />
          </SettingsRow>
        ))}
      </SettingsCard>
    </SettingsShell>
  )
}
