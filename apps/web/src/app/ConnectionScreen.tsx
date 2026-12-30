import { OrbitUnavailable } from '@/components/common/OrbitUnavailable'
import { retryConnection, useConnection } from '@/lib/connection'
import { useTranslation } from '@/lib/i18n'

/**
 * "Orbit is unavailable" over the whole app when the connection is still down after a minute. The app stays mounted
 * below, so nothing is lost when the connection is back and the screen goes away. Orbit keeps trying by itself.
 */
export function ConnectionScreen() {
  const { t } = useTranslation()
  const { phase } = useConnection()
  if (phase !== 'failed') return null
  return <OrbitUnavailable overlay detail={t('ui.connectionFailedDetail')} onRetry={retryConnection} />
}
