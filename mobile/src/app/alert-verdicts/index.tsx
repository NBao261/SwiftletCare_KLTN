import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { VerdictQueueRow } from '@/components/alert/VerdictQueueRow'
import { FilterChip } from '@/components/common/FilterChip'
import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useInferredAlertCount } from '@/hooks/alert/useInferredAlertCount'
import { useInferredAlerts } from '@/hooks/alert/useInferredAlerts'
import { useVerdictStats } from '@/hooks/alert/useVerdictStats'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { AlertSeverity, AlertType } from '@/types'
import { buildVerdictStatsSummary, type InferredAlertFilter } from '@/utils/alertList.utils'
import { getAlertTypeLabel, getSeverityLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const ALL = '__all__'
const ROW_SKELETON_HEIGHT = 88
const SKELETON_ROWS = 3

// Hai tab Tất cả · Chờ duyệt (user, 05/12/2026); Đã xác nhận / Đã bác bỏ chọn ở chip "Kết luận"
type VerdictTab = InferredAlertFilter['verdict']
const MAIN_VERDICT_TABS: readonly VerdictTab[] = ['any', 'pending']
const CONCLUSION_TABS: readonly VerdictTab[] = ['confirmed', 'rejected']
const VERDICT_TAB_LABELS: Record<VerdictTab, string> = {
  // "Chờ duyệt" thay "Chờ kiểm chứng" (user, 05/12/2026)
  pending: 'Chờ duyệt',
  confirmed: 'Đã xác nhận',
  rejected: 'Đã bác bỏ',
  any: 'Tất cả',
}

// 4 loại cảnh báo suy luận, cùng thứ tự với web
const INFERRED_TYPES: readonly AlertType[] = ['NOISE_ANOMALY', 'SENSOR_ANOMALY', 'FORECAST_BREACH', 'LOW_RETURN_RATE']
// Cảnh báo suy luận chỉ ở mức Trung bình và Thấp (BR-15)
const INFERRED_SEVERITIES: readonly AlertSeverity[] = ['MEDIUM', 'LOW']

type OpenSheet = 'type' | 'severity' | 'conclusion' | null

/** Kiểm chứng cảnh báo (MF-04, EXPERT-FR-003), như trang cùng tên của web: hàng lọc Trang trại · Nhà · Khu vực, tab Chờ kiểm chứng (số) ·
 * Đã xác nhận · Đã bác bỏ · Tất cả, lọc loại và mức độ, tỷ lệ xác nhận sự cố thật theo loại, danh sách cảnh báo suy luận. Chạm một cảnh
 * báo mở trang chi tiết có bằng chứng: farm chưa có chuyên gia thì chủ trại kết luận ở đó, có chuyên gia thì chủ trại nhắc chuyên gia một
 * lần (BR-22). Mở từ mục "Kiểm chứng cảnh báo" ở Trang chủ */
export default function AlertVerdictsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewAlertVerdicts')
  // farmId, houseId: lọc sẵn trang trại và nhà (khối "Cảnh báo chờ kiểm chứng" ở màn nhà); chọn trên hàng lọc thì thắng
  const params = useLocalSearchParams<{ farmId?: string; houseId?: string }>()
  const [pickedFarmId, setPickedFarmId] = useState<string | undefined>(params.farmId || undefined)
  const farmQuery = useCurrentFarm(pickedFarmId)
  const farm = farmQuery.farm
  const { rememberFarm } = useRememberFarmChoice()
  const houses = useOrderedHouses(farm?._id ?? '').houses
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(params.houseId || null)
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  const zones = useHouseZones(house?._id ?? '').data ?? []
  const [pickedZoneId, setPickedZoneId] = useState<string | null>(null)
  const zone = zones.find(item => item._id === pickedZoneId) ?? null
  // Mở ở tab đầu "Tất cả" như mọi hàng tab (user, 06/12/2026); tab Chờ duyệt ghi số chờ
  const [tab, setTab] = useState<VerdictTab>('any')
  const [type, setType] = useState<AlertType | null>(null)
  const [severity, setSeverity] = useState<AlertSeverity | null>(null)
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const hasExpert = useFarmHasExpert(farm?._id ?? '')
  const { locate } = useAlertLocations()
  const scope = { farmId: farm?._id, houseId: house?._id, zoneId: zone?._id }
  const listQuery = useInferredAlerts(
    { ...scope, verdict: tab, type: type ?? undefined, severity: severity ?? undefined },
    canView,
  )
  // Số chờ kiểm chứng ghi trên tab, theo đúng phạm vi đang lọc
  const pendingCount = useInferredAlertCount({ ...scope, verdict: 'pending' }, canView).data ?? 0
  const statsSummary = buildVerdictStatsSummary(useVerdictStats(farm?._id).data ?? [], getAlertTypeLabel)
  const alerts = listQuery.data?.pages.flatMap(page => page.data) ?? []
  const isConclusionFiltered = CONCLUSION_TABS.includes(tab)
  const hasFilter = Boolean(type || severity || isConclusionFiltered)

  if (!canView) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderList = () => {
    if (listQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (listQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được danh sách cảnh báo')}
          actionLabel={t('Thử lại')}
          onAction={() => listQuery.refetch()}
        />
      )
    }
    if (alerts.length === 0) {
      return (
        <EmptyState
          message={
            hasFilter
              ? t('Không có cảnh báo khớp bộ lọc')
              : tab === 'pending'
                ? t('Không có cảnh báo suy luận nào chờ kiểm chứng')
                : t('Không có cảnh báo suy luận nào')
          }
          actionLabel={hasFilter ? t('Xoá lọc') : undefined}
          onAction={
            hasFilter
              ? () => {
                  setType(null)
                  setSeverity(null)
                }
              : undefined
          }
        />
      )
    }
    return alerts.map(alert => (
      <VerdictQueueRow
        key={alert._id}
        alert={alert}
        locationText={locate(alert).text}
        onPress={item => router.push({ pathname: '/alert/[alertId]', params: { alertId: item._id } })}
      />
    ))
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa có trang trại nào')} />
    return (
      <>
        <ScopeFilterBar
          fields={[
            {
              key: 'farm',
              label: t('Trang trại'),
              value: farm.name,
              sheetTitle: t('Chọn trang trại'),
              options: farmQuery.farms.map(item => ({ id: item._id, label: item.name })),
              selectedId: farm._id,
              onSelect: farmId => {
                setPickedFarmId(farmId)
                setPickedHouseId(null)
                setPickedZoneId(null)
                rememberFarm(farmId)
              },
              disabled: farmQuery.farms.length < 2,
            },
            {
              key: 'house',
              label: t('Nhà'),
              value: house?.name ?? t('Tất cả nhà'),
              sheetTitle: t('Chọn nhà yến'),
              options: [{ id: ALL, label: t('Tất cả nhà') }, ...houses.map(item => ({ id: item._id, label: item.name }))],
              selectedId: house?._id ?? ALL,
              onSelect: id => {
                setPickedHouseId(id === ALL ? null : id)
                setPickedZoneId(null)
              },
              disabled: houses.length === 0,
            },
            {
              key: 'zone',
              label: t('Khu vực'),
              value: zone?.name ?? t('Tất cả'),
              sheetTitle: t('Chọn khu vực'),
              options: [{ id: ALL, label: t('Tất cả khu vực') }, ...zones.map(item => ({ id: item._id, label: item.name }))],
              selectedId: zone?._id ?? ALL,
              onSelect: id => setPickedZoneId(id === ALL ? null : id),
              disabled: !house || zones.length === 0,
            },
          ]}
        />
        <Card>
          <Text variant="small" color={palette.textSecondary}>
            {hasExpert
              ? t(
                  'Hệ thống suy luận cảnh báo từ số liệu; chuyên gia kết luận là sự cố thật hay báo động giả. Bạn nhắc chuyên gia được một lần mỗi cảnh báo.',
                )
              : t(
                  'Hệ thống suy luận cảnh báo từ số liệu; trang trại chưa có chuyên gia nên bạn kết luận là sự cố thật hay báo động giả.',
                )}
          </Text>
          <UnderlineTabs<VerdictTab>
            options={MAIN_VERDICT_TABS.map(id => ({
              id,
              label: t(VERDICT_TAB_LABELS[id]),
              count: id === 'pending' ? pendingCount : 0,
            }))}
            selectedId={tab}
            onSelect={setTab}
            accessibilityLabel={t('Lọc cảnh báo theo kết luận')}
          />
          <View style={styles.filterRow}>
            <FilterChip
              label={isConclusionFiltered ? t(VERDICT_TAB_LABELS[tab]) : t('Kết luận')}
              onPress={() => setOpenSheet('conclusion')}
              placement="card"
              accessibilityLabel={t('Lọc theo kết luận')}
            />
            <FilterChip
              label={type ? getAlertTypeLabel(type) : t('Loại cảnh báo')}
              onPress={() => setOpenSheet('type')}
              placement="card"
              accessibilityLabel={t('Lọc theo loại cảnh báo')}
            />
            <FilterChip
              label={severity ? getSeverityLabel(severity) : t('Mức độ')}
              onPress={() => setOpenSheet('severity')}
              placement="card"
              accessibilityLabel={t('Lọc theo mức độ cảnh báo')}
            />
            {hasFilter && (
              <Button
                label={t('Xoá lọc')}
                variant="link"
                onPress={() => {
                  setType(null)
                  setSeverity(null)
                  if (isConclusionFiltered) setTab('any')
                }}
              />
            )}
          </View>
          {/* Tỷ lệ chuyên gia xác nhận là sự cố thật theo loại, chỉ hiện khi đã có kết luận */}
          {statsSummary ? (
            <Text variant="small" color={palette.textSecondary}>
              <Text variant="small" weight="semiBold">
                {t('Tỷ lệ xác nhận sự cố thật:')}
              </Text>
              {` ${statsSummary}`}
            </Text>
          ) : null}
        </Card>
        <View style={styles.list}>{renderList()}</View>
        {listQuery.hasNextPage && (
          <Button
            variant="link"
            label={t('Xem thêm')}
            onPress={() => listQuery.fetchNextPage()}
            loading={listQuery.isFetchingNextPage}
            style={styles.more}
          />
        )}
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Kiểm chứng cảnh báo')} onBack={goBack} />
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
        {renderBody()}
      </ScrollView>
      <OptionSheet
        visible={openSheet === 'conclusion'}
        title={t('Kết luận')}
        options={[
          { id: ALL, label: t('Tất cả') },
          ...CONCLUSION_TABS.map(item => ({ id: item, label: t(VERDICT_TAB_LABELS[item]) })),
        ]}
        selectedId={isConclusionFiltered ? tab : ALL}
        onSelect={id => {
          setOpenSheet(null)
          setTab(CONCLUSION_TABS.find(item => item === id) ?? 'any')
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'type'}
        title={t('Loại cảnh báo')}
        options={[
          { id: ALL, label: t('Tất cả loại') },
          ...INFERRED_TYPES.map(item => ({ id: item, label: getAlertTypeLabel(item) })),
        ]}
        selectedId={type ?? ALL}
        onSelect={id => {
          setOpenSheet(null)
          setType(id === ALL ? null : (id as AlertType))
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'severity'}
        title={t('Mức độ')}
        options={[
          { id: ALL, label: t('Mọi mức độ') },
          ...INFERRED_SEVERITIES.map(item => ({ id: item, label: getSeverityLabel(item) })),
        ]}
        selectedId={severity ?? ALL}
        onSelect={id => {
          setOpenSheet(null)
          setSeverity(id === ALL ? null : (id as AlertSeverity))
        }}
        onClose={() => setOpenSheet(null)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  list: { gap: Spacing.sm },
  more: { alignSelf: 'center' },
})
