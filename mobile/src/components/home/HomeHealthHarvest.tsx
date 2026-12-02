import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { HarvestTab } from '@/components/analytics/HarvestTab'
import { SegmentedTabs } from '@/components/common/SegmentedTabs'
import { HarvestOverviewStrip } from '@/components/harvest/HarvestOverviewStrip'
import { HarvestRunsPanel } from '@/components/harvest/HarvestRunsPanel'
import { HealthReportsPanel } from '@/components/health/HealthReportsPanel'
import { RetryLine } from '@/components/common/RetryLine'
import { HomeScopeBar } from '@/components/home/HomeScopeBar'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Spacing } from '@/constants/theme'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useHomeScope } from '@/hooks/farm/useHomeScope'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

const SKELETON_HEIGHT = 160

type HomeTab = 'health' | 'harvest'

interface HomeHealthHarvestProps {
  // Ghi, sửa lần thu xong: Trang chủ hiện toast
  onHarvestDone: (message: string) => void
}

interface HarvestContentProps {
  house: House
  onDone: (message: string) => void
}

// Tab Thu hoạch như trang Thu hoạch của web: dải số (đợt gần nhất, quý, năm), các lần thu và chu kỳ thu (ghi, sửa, xác nhận), biểu
// đồ sản lượng theo tháng / quý / năm và tỷ lệ từng loại tổ — đều cho cả nhà đang chọn
function HarvestContent({ house, onDone }: HarvestContentProps) {
  const zonesQuery = useHouseZones(house._id)
  const zoneIds = (zonesQuery.data ?? []).map(zone => zone._id)

  if (zonesQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
  // Thiếu danh sách Zone thì sản lượng sẽ ra 0 kg: báo lỗi và cho tải lại, như HarvestRunsPanel
  if (zonesQuery.isError) {
    return (
      <Card>
        <RetryLine
          message={t('Không tải được danh sách khu vực')}
          onRetry={() => zonesQuery.refetch()}
          isRetrying={zonesQuery.isFetching}
        />
      </Card>
    )
  }
  return (
    <>
      <HarvestOverviewStrip farmId={house.farm_id} zoneIds={zoneIds} />
      <HarvestRunsPanel house={house} onDone={onDone} />
      <HarvestTab farmId={house.farm_id} house={house} zoneIds={zoneIds} today={getVietnamDate()} showRunsLink={false} />
    </>
  )
}

// Khối chính của Trang chủ cho chủ trại và kỹ thuật viên: hàng lọc Trang trại ▾ · Nhà ▾, rồi hai tab "Sức khoẻ và báo cáo" (như trang
// cùng tên của web) và "Thu hoạch" (như trang Thu hoạch của web), mỗi lúc xem một tab
export function HomeHealthHarvest({ onHarvestDone }: HomeHealthHarvestProps) {
  const user = useAuthStore(state => state.user)
  const scope = useHomeScope()
  const [tab, setTab] = useState<HomeTab>('health')
  const farm = scope.farm
  const house = scope.house

  if (scope.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
  if (scope.isError) return <EmptyState message={t('Không tải được')} />
  if (!farm) {
    const canCreateFarm = canPerform(user, 'createFarm')
    return (
      <EmptyState
        message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn') : t('Bạn chưa có trang trại nào')}
        actionLabel={canCreateFarm ? t('Tạo trang trại') : undefined}
        onAction={canCreateFarm ? () => router.push('/(tabs)/farms/farm-create') : undefined}
      />
    )
  }

  const renderTab = () => {
    if (!house) {
      return (
        <EmptyState
          message={canPerform(user, 'limitedToAssignedHouses') ? t('Bạn chưa được giao nhà nào') : t('Farm chưa có nhà yến')}
        />
      )
    }
    // key = nhà: đổi nhà thì tab con, bộ lọc và sheet của tab về mặc định
    return tab === 'health' ? (
      <HealthReportsPanel key={house._id} house={house} farm={farm} />
    ) : (
      <HarvestContent key={house._id} house={house} onDone={onHarvestDone} />
    )
  }

  return (
    <View style={styles.stack}>
      <HomeScopeBar
        farms={scope.farms}
        farm={farm}
        onSelectFarm={scope.selectFarm}
        houses={scope.houses}
        house={house}
        onSelectHouse={scope.selectHouse}
      />
      <SegmentedTabs
        options={[
          { id: 'health', label: t('Sức khoẻ và báo cáo') },
          { id: 'harvest', label: t('Thu hoạch') },
        ]}
        selectedId={tab}
        onSelect={setTab}
        accessibilityLabel={t('Chọn sức khoẻ và báo cáo hoặc thu hoạch')}
      />
      {renderTab()}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.md },
})
