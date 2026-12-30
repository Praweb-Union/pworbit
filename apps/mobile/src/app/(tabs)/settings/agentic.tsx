import { AgenticScreen } from '../../../components/settings/Agentic'
import { ACCOUNT_NAV } from '../../../components/settings/Shell'
import { useTranslation } from '../../../i18n'

export default function AccountAgenticScreen() {
  const { t } = useTranslation()
  return <AgenticScreen title={t('profile.mobile.common.accountSettings')} nav={ACCOUNT_NAV} />
}
