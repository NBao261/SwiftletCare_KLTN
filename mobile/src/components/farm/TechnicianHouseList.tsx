import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CpuIcon, MagnifyingGlassIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { RetryLine } from '@/components/common/RetryLine'
import { TechnicianHouseCard } from '@/components/farm/TechnicianHouseCard'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { TextField } from '@/components/ui/text-field'
import { Radius, Spacing } from '@/constants/theme'
import { useTechnicianHouseRows } from '@/hooks/farm/useTechnicianHouseRows'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { t } from '@/utils/i18n.utils'
import { findCurrentAndNextShift } from '@/utils/roster.utils'
import {
  countHousesByHealth,
  HOUSE_SEARCH_FROM,
  selectTechnicianHouses,
  type TechnicianHouseFilter,
} from '@/utils/technicianHouse.utils'

const CARD_SKELETON_HEIGHT = 112
const SKELETON_CARDS = 3
// Ca trực đổi theo phút: cập nhật "đang trong ca" mỗi phút
const CLOCK_INTERVAL_MS = 60 * 1000

/** Tab "Nhà yến" của kỹ thuật viên — các nhà được giao (AUTH-FR-013, 014; như trang Nhà được giao của web): mỗi nhà một thẻ cùng
 * mẫu thẻ nhà của chuyên gia — trạng thái kết nối, việc ở nhà (cảnh báo, mất kết nối, phiếu đang mở), farm và ca của tôi; nhà cần xử lý
 * lên đầu. Lọc Tất cả · Cần xử lý · Bình thường · Chưa có thiết bị, nhiều nhà thì có ô tìm; tiêu đề và hàng lọc ghim, chỉ danh sách
 * cuộn. Màn riêng của kỹ thuật viên, không dùng chung với danh sách farm của chủ trại */
export function TechnicianHouseList() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const data = useTechnicianHouseRows()
  const [filter, setFilter] = useState<TechnicianHouseFilter>('all')
  const [search, setSearch] = useState('')
  const [isRefreshing, setRefreshing] = useState(false)
  const hasSearch = data.rows.length > HOUSE_SEARCH_FROM
  // Ô tìm ẩn thì bỏ từ khoá cũ để danh sách không bị lọc ngầm
  const visibleRows = selectTechnicianHouses(data.rows, filter, hasSearch ? search : '')
  const counts = countHousesByHealth(data.rows)
  const currentShiftHouseId = findCurrentAndNextShift(data.houses, now).current?.house._id
  // Số cảnh báo, thiết bị chưa có thì không đếm nhóm (tránh số sai), thẻ hiện "_"
  const isDetailReady = !data.isDetailLoading && !data.isDetailError

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const withCount = (label: string, count: number) => (isDetailReady ? `${t(label)} (${count})` : t(label))

  const renderBody = () => {
    if (data.isLoading || data.isDetailLoading) {
      return Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <Skeleton key={index} width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (data.isError) {
      return <EmptyState message={t('Không tải được nhà yến')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    // Danh sách trống là chưa được giao nhà, không phải farm chưa có nhà (AUTH-FR-013)
    if (data.rows.length === 0) return <EmptyState message={t('Bạn chưa được giao nhà nào')} />
    if (visibleRows.length === 0) return <EmptyState message={t('Không có nhà nào khớp bộ lọc')} />
    return visibleRows.map(row => (
      <TechnicianHouseCard
        key={row.house._id}
        row={row}
        isOnShift={row.house._id === currentShiftHouseId}
        isDetailMissing={!isDetailReady}
        onOpenHouse={() => router.push({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: row.house._id } })}
      />
    ))
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        isTinted
        title={t('Nhà yến')}
        right={
          <View style={styles.headerActions}>
            {/* Mọi thiết bị của các nhà được giao, tab Cần xử lý mở sẵn khi có việc (G-36) */}
            <IconButton icon={CpuIcon} label={t('Thiết bị')} onPress={() => router.push('/devices')} />
            <BellButton />
          </View>
        }
      />
      {/* Tiêu đề, chip lọc và ô tìm đứng yên khi cuộn (user, 04/12/2026): chỉ danh sách thẻ nhà cuộn */}
      {(data.rows.length > 0 || hasSearch) && (
        <View style={styles.filters}>
          {data.rows.length > 0 && (
            <ChoiceChips
              isFullBleed
              options={[
                { id: 'all', label: withCount('Tất cả', counts.all) },
                { id: 'attention', label: withCount('Cần xử lý', counts.attention) },
                { id: 'normal', label: withCount('Bình thường', counts.normal) },
                { id: 'empty', label: withCount('Chưa có thiết bị', counts.empty) },
              ]}
              selectedId={filter}
              onSelect={setFilter}
              accessibilityLabel={t('Lọc nhà theo tình trạng')}
            />
          )}
          {hasSearch && (
            <TextField
              label={t('Tìm nhà hoặc trang trại')}
              icon={MagnifyingGlassIcon}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
              autoCorrect={false}
            />
          )}
        </View>
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {data.isDetailError && !data.isError && (
          <RetryLine
            message={t('Không tải được cảnh báo hoặc thiết bị của nhà')}
            onRetry={handleRefresh}
            isRetrying={isRefreshing}
          />
        )}
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  // Hàng lọc ghim dưới tiêu đề: cùng lề ngang với danh sách để chip tràn mép (isFullBleed) đúng như trước
  filters: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, gap: Spacing.md },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
