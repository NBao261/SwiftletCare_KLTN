import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TechnicianOverrideRow } from '@/components/analytics/TechnicianOverrideHistoryCard'
import { AppHeader } from '@/components/layout/AppHeader'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useZoneRelayOverrides } from '@/hooks/analytics/useZoneRelayOverrides'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 64

interface TechnicianOverrideHistoryScreenProps {
  zoneId: string
  // Tên tầng ghi dưới tiêu đề; không có thì bỏ
  zoneName?: string
}

/** Mọi lần điều khiển tay của một tầng (ENV-FR-019) trên một trang có nút ‹, thay cho sheet "Xem tất cả" (user, 04/12/2026): relay,
 * bật/tắt, người bật, bắt đầu – kết thúc, lý do kết thúc, có xác nhận cảnh báo khi bật không. Kéo xuống để tải lại */
export function TechnicianOverrideHistoryScreen({ zoneId, zoneName }: TechnicianOverrideHistoryScreenProps) {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const overridesQuery = useZoneRelayOverrides(zoneId, true)
  const overrides = overridesQuery.overrides
  const [isRefreshing, setRefreshing] = useState(false)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await overridesQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (overridesQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} delayMs={index * 75} />
      ))
    }
    if (overridesQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được lịch sử điều khiển tay')}
          actionLabel={t('Thử lại')}
          onAction={() => overridesQuery.refetch()}
        />
      )
    }
    if (overrides.length === 0) return <EmptyState message={t('Chưa có lần điều khiển tay nào')} />
    return (
      <Card>
        {overrides.map((log, index) => (
          <TechnicianOverrideRow key={log._id} log={log} hasDivider={index > 0} />
        ))}
      </Card>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Lịch sử điều khiển tay')} onBack={goBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {zoneName ? (
          <Text variant="small" color={palette.textSecondary}>
            {overridesQuery.isLoading || overridesQuery.isError
              ? zoneName
              : t('{zone} · {count} lần gần đây', { zone: zoneName, count: overrides.length })}
          </Text>
        ) : null}
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
