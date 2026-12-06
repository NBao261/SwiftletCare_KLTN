import { useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BellButton } from '@/components/common/BellButton'
import { TechnicianHouseFilterBar } from '@/components/farm/TechnicianHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { TechnicianMaintenanceList } from '@/components/maintenance/TechnicianMaintenanceList'
import { TechnicianWorkOrderList } from '@/components/work-order/TechnicianWorkOrderList'
import { EmptyState } from '@/components/ui/empty-state'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Hai phần của màn: phiếu công việc và bảo trì định kỳ; param tab chọn phần (?tab=maintenance)
export type TechnicianWorkSection = 'orders' | 'maintenance'

interface TechnicianWorkScreenProps {
  // Mở ở stack gốc (route /work-orders, /maintenance từ thông báo, chi tiết phiếu): có nút ‹, không có thanh tab bên dưới
  isStacked?: boolean
  // Phần mở sẵn khi chưa có param tab
  defaultSection?: TechnicianWorkSection
}

/** Công việc của kỹ thuật viên (M-15, OPS-FR-001…008): việc hằng ngày của thợ ở một chỗ — phiếu công việc của nhà được giao
 * (mặc định phiếu giao cho mình) và kế hoạch bảo trì định kỳ (chỉ xem; làm checklist trong phiếu phòng ngừa). Là tab Công việc,
 * và cũng là màn của route /work-orders, /maintenance khi kỹ thuật viên mở. Màn riêng của kỹ thuật viên */
export function TechnicianWorkScreen({ isStacked = false, defaultSection = 'orders' }: TechnicianWorkScreenProps) {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  // houseId: nhà đang lọc (mở từ "Xem tất cả phiếu" của màn nhà, hoặc chọn ở hàng lọc) — dùng chung cho phiếu và bảo trì;
  // planId: mở từ "Xem kế hoạch bảo trì" của chi tiết phiếu — mở sẵn kế hoạch đó
  const params = useLocalSearchParams<{ tab?: string; houseId?: string; planId?: string }>()
  const houseId = params.houseId || undefined
  // Hàm ổn định: danh sách bảo trì gọi nó trong effect khi không tìm thấy kế hoạch, hàm mới mỗi lần render sẽ làm effect chạy lại
  const clearPlanId = useCallback(() => router.setParams({ planId: '' }), [])
  const planId = params.planId || undefined
  const section: TechnicianWorkSection = params.tab === 'maintenance' || params.tab === 'orders' ? params.tab : defaultSection
  const housesQuery = useAllHouses()
  const hasNoHouse = !housesQuery.isLoading && !housesQuery.isError && housesQuery.houses.length === 0
  // Trong tab thì chừa chỗ cho thanh tab nổi; ở stack gốc chỉ chừa vùng an toàn
  const bottomPadding = (isStacked ? insets.bottom : TAB_BAR_OVERLAP) + Spacing.lg

  const renderBody = () => {
    // Chưa được giao nhà thì không có phiếu hay kế hoạch nào để xem (AUTH-FR-013)
    if (hasNoHouse) {
      return (
        <View style={styles.message}>
          <EmptyState message={t('Bạn chưa được giao nhà nào')} />
        </View>
      )
    }
    return section === 'maintenance' ? (
      <TechnicianMaintenanceList bottomPadding={bottomPadding} houseId={houseId} planId={planId} onPlanClosed={clearPlanId} />
    ) : (
      // key = nhà: đổi hoặc bỏ lọc nhà thì bộ lọc của danh sách về mặc định
      <TechnicianWorkOrderList key={houseId ?? 'all-houses'} bottomPadding={bottomPadding} houseId={houseId} />
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader isTinted title={t('Công việc')} onBack={isStacked ? goBack : undefined} right={<BellButton />} />
      {/* Thanh tab gạch chân dùng chung (components/ui/underline-tabs), cùng kiểu màn nhà và màn Sức khoẻ của kỹ thuật viên */}
      <View style={styles.tabs}>
        <UnderlineTabs
          options={[
            { id: 'orders', label: t('Phiếu công việc') },
            { id: 'maintenance', label: t('Bảo trì định kỳ') },
          ]}
          selectedId={section}
          onSelect={id => router.setParams({ tab: id })}
          accessibilityLabel={t('Chọn phiếu công việc hoặc bảo trì định kỳ')}
        />
        {!hasNoHouse && (
          <TechnicianHouseFilterBar
            houseId={houseId ?? null}
            onSelectHouse={nextHouseId => router.setParams({ houseId: nextHouseId ?? '' })}
          />
        )}
      </View>
      {renderBody()}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabs: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing.sm, gap: Spacing.md },
  message: { padding: Spacing.lg },
})
