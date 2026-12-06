import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import {
  TechnicianHealthReportsPanel,
  isTechnicianHealthTab,
  type TechnicianHealthTab,
} from '@/components/health/TechnicianHealthReportsPanel'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatHealthDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { countPendingDaysByHouse, pickNextPendingDay } from '@/utils/technicianRating.utils'

const SKELETON_HEIGHT = 168

/** Sức khoẻ và báo cáo của kỹ thuật viên (MF-06): chọn trong mọi nhà được giao (không theo farm), dòng phụ ghi số ngày chờ chấm;
 * mở màn là nhà còn ngày chờ chấm. Thanh tab gạch chân Trạng thái ngày · Báo cáo nằm ngay dưới tiêu đề, ngoài vùng cuộn (user
 * 05/12/2026), tab Trạng thái ngày đếm ngày chờ chấm của nhà; trong vùng cuộn: nhắc ngày chờ chấm và mở thẳng ngày cũ nhất (BR-31:
 * chấm tại nhà yến trong hạn 7 ngày), rồi nội dung tab (ANALYTICS-FR-012, EXPERT-FR-005). Không có ngày lệch (việc của chuyên
 * gia). Màn riêng của kỹ thuật viên */
export function TechnicianHealthScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ houseId?: string; tab?: string }>()
  const allHouses = useAllHouses()
  const farmsQuery = useFarms()
  const pendingDays = usePendingHealthDays()
  const pendingCountByHouse = countPendingDaysByHouse(pendingDays.data)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const { lastHouseId, rememberHouse } = useRememberFarmChoice()
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  // Tab: chọn trên màn → tham số route → Trạng thái ngày
  const [pickedTab, setPickedTab] = useState<TechnicianHealthTab | null>(null)
  const tab = pickedTab ?? (isTechnicianHealthTab(params.tab) ? params.tab : 'days')
  // Nhà: chọn trên màn → tham số route → nhà đầu tiên còn ngày chờ chấm → nhà chọn lần cuối → nhà đầu tiên
  const house =
    allHouses.houses.find(item => item._id === (pickedHouseId ?? params.houseId)) ??
    allHouses.houses.find(item => pendingCountByHouse.has(item._id)) ??
    allHouses.houses.find(item => item._id === lastHouseId) ??
    allHouses.houses[0] ??
    null
  const farm = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id) ?? null
  const housePendingCount = house ? (pendingCountByHouse.get(house._id) ?? 0) : 0
  // Ngày cũ nhất còn chờ chấm của nhà: hết hạn trước nên chấm trước
  const oldestPendingDay = house ? pickNextPendingDay(pendingDays.data, '', house._id) : null
  // Tên farm trong bảng chọn nhà, chỉ khi được giao nhà ở từ 2 farm
  const farmNameById = new Map((farmsQuery.data?.data ?? []).map(item => [item._id, item.name]))
  const hasOtherFarms = new Set(allHouses.houses.map(item => item.farm_id)).size > 1

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (allHouses.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (allHouses.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (!house) return <EmptyState message={t('Bạn chưa được giao nhà nào')} />
    return (
      <>
        {/* Việc chấm ngày của nhà đang xem: chỉ hiện khi còn ngày chờ */}
        {oldestPendingDay && oldestPendingDay.house_id === house._id && (
          <Card style={styles.pendingCard}>
            <Text variant="body" weight="semiBold" color={palette.alert}>
              {t('Còn {count} ngày chờ bạn đánh giá', { count: housePendingCount })}
            </Text>
            <Text variant="small" color={palette.textSecondary}>
              {t('Chấm theo những gì bạn thấy tại nhà yến. Ngày cũ hết hạn trước.')}
            </Text>
            <Button
              label={t('Đánh giá ngày {date}', { date: formatHealthDate(oldestPendingDay.date) })}
              size="md"
              onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: oldestPendingDay._id } })}
            />
          </Card>
        )}
        {/* key = nhà: đổi nhà thì bộ lọc ngày về mặc định */}
        <TechnicianHealthReportsPanel key={house._id} house={house} farm={farm} tab={tab} />
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={house ? house.name : t('Sức khoẻ và báo cáo')}
            caption={house ? t('Sức khoẻ và báo cáo') : undefined}
            onPress={allHouses.houses.length > 1 ? () => setHouseSheetOpen(true) : undefined}
            accessibilityLabel={t('Chọn nhà yến')}
          />
        }
      />
      {/* Hai tab nằm ngoài vùng cuộn nên luôn thấy — thanh tab gạch chân dùng chung (components/ui/underline-tabs), như màn nhà */}
      {house && (
        <View style={styles.tabBar}>
          <UnderlineTabs
            options={[
              { id: 'days', label: t('Trạng thái ngày'), count: housePendingCount },
              { id: 'reports', label: t('Báo cáo') },
            ]}
            selectedId={tab}
            onSelect={setPickedTab}
            accessibilityLabel={t('Chọn mục sức khoẻ và báo cáo')}
          />
        </View>
      )}
      <ScrollView
        // Đổi tab thì cuộn về đầu tab mới
        key={tab}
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
        {renderBody()}
      </ScrollView>
      <OptionSheet
        visible={isHouseSheetOpen}
        title={t('Chọn nhà yến')}
        options={allHouses.houses.map(item => {
          const count = pendingCountByHouse.get(item._id) ?? 0
          const farmName = hasOtherFarms ? farmNameById.get(item.farm_id) : undefined
          const caption = [farmName, count > 0 ? t('{count} ngày chờ đánh giá', { count }) : undefined]
            .filter(Boolean)
            .join(' · ')
          return { id: item._id, label: item.name, caption: caption || undefined }
        })}
        selectedId={house?._id}
        onSelect={id => {
          setPickedHouseId(id)
          setHouseSheetOpen(false)
          const picked = allHouses.houses.find(item => item._id === id)
          if (picked) rememberHouse(picked)
        }}
        onClose={() => setHouseSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabBar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.md },
  pendingCard: { gap: Spacing.sm },
})
