import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { AppHeader } from '@/components/layout/AppHeader'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Bộ lọc: đang mở, đã đóng hoặc huỷ
type WorkOrderFilter = 'open' | 'closed'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 72

/** Phiếu công việc của chuyên gia (OPS-FR-001…004), màn riêng theo nghiệp vụ: chuyên gia chỉ xem phiếu của cả farm để theo dõi việc
 * đã tới nhà sau kết luận của mình; không mở, duyệt hay giao phiếu. Chủ trại và kỹ thuật viên dùng màn của route (app/work-orders) */
export function ExpertWorkOrdersScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const [filter, setFilter] = useState<WorkOrderFilter>('open')
  const [isRefreshing, setRefreshing] = useState(false)
  const { houseById } = useZoneDirectory()
  const workOrdersQuery = useWorkOrders({ open: filter === 'closed' ? 'false' : 'true' }, canPerform(user, 'viewWorkOrders'))
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(workOrdersQuery, canPerform(user, 'viewWorkOrders'))
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []

  if (!canPerform(user, 'viewWorkOrders')) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await workOrdersQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const renderList = () => {
    if (workOrdersQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (workOrdersQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được phiếu công việc')}
          actionLabel={t('Thử lại')}
          onAction={() => workOrdersQuery.refetch()}
        />
      )
    }
    if (workOrders.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'closed' ? t('Chưa có phiếu công việc đã đóng') : t('Không có phiếu công việc nào đang mở')}
        </Text>
      )
    }
    return workOrders.map((workOrder, index) => (
      <WorkOrderRow
        key={workOrder._id}
        workOrder={workOrder}
        houseName={houseById.get(workOrder.house_id)?.name ?? '_'}
        hasDivider={index < workOrders.length - 1}
        onPress={() => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id } })}
      />
    ))
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Phiếu công việc')} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        <ChoiceChips
          isFullBleed
          options={[
            { id: 'open', label: t('Đang mở') },
            { id: 'closed', label: t('Đã đóng') },
          ]}
          selectedId={filter}
          onSelect={setFilter}
          accessibilityLabel={t('Lọc phiếu công việc')}
        />
        <Card>{renderList()}</Card>
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Phiếu công việc mở tự động từ cảnh báo thiết bị hoặc khi chuyên gia xác nhận cần tới nhà; chủ trại cũng mở được bằng tay. Làm xong, sự cố có dữ liệu để kiểm thì hệ thống kiểm dữ liệu phục hồi trước, rồi chủ trại duyệt.',
          )}
        </Text>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
