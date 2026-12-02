import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretDownIcon, CaretUpIcon, LightbulbIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { CustomReportSheet } from '@/components/analytics/CustomReportSheet'
import { HouseReportDetail } from '@/components/analytics/HouseReportDetail'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { RetryLine } from '@/components/common/RetryLine'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHealthReports } from '@/hooks/analytics/useHealthReports'
import { useHouseHealthReport } from '@/hooks/analytics/useHouseHealthReport'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { Farm, House, HouseHealthReportKind, HouseHealthReportSummary } from '@/types'
import { farmHasExpert } from '@/utils/farm.utils'
import { REPORT_KINDS, canEditConclusion, formatReportPeriod, getReportKindLabel } from '@/utils/healthReport.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const ROW_SKELETON_HEIGHT = 64
const SKELETON_ROWS = 3
const DETAIL_SKELETON_HEIGHT = 160
// Mở tab không kèm báo cáo cụ thể thì xem báo cáo tuần
const DEFAULT_KIND: HouseHealthReportKind = 'WEEKLY'

interface ReportTabProps {
  // Farm của nhà: biết farm có chuyên gia (nhắc viết kết luận, BR-22) và mở khuyến nghị theo farm
  farm: Farm | null
  house: House | null
  // Mở từ thông báo một báo cáo: chọn đúng loại kỳ và mở sẵn báo cáo đó
  reportId?: string
}

// Phần mở rộng của một báo cáo: tải chi tiết khi mở
function ExpandedReport({
  reportId,
  hasExpert,
  userId,
  canWrite,
  canRemindExpert,
}: {
  reportId: string
  hasExpert: boolean
  userId: string | null
  // Người dùng là chuyên gia (viết kết luận)
  canWrite: boolean
  canRemindExpert: boolean
}) {
  const palette = usePalette()
  const reportQuery = useHouseHealthReport(reportId)
  const report = reportQuery.data

  if (reportQuery.isLoading) return <Skeleton width="100%" height={DETAIL_SKELETON_HEIGHT} color={palette.surfaceStrong} />
  if (reportQuery.isError || !report) {
    return <RetryLine message={t('Không tải được báo cáo')} onRetry={() => reportQuery.refetch()} isRetrying={reportQuery.isFetching} />
  }
  // Kết luận của chuyên gia khác thì chỉ xem
  return (
    <HouseReportDetail
      // Đổi báo cáo thì ô kết luận bắt đầu lại từ bản đã lưu
      key={report._id}
      report={report}
      hasExpert={hasExpert}
      canEditConclusion={canWrite && canEditConclusion(report.expert_conclusion, userId)}
      canRemindExpert={canRemindExpert}
    />
  )
}

// Tab Báo cáo (EXPERT-FR-005/006): báo cáo theo nhà ngày / tuần / tháng / theo yêu cầu, mở rộng tại chỗ, kết luận của chuyên gia.
// Chỉ xem trên mobile — tải PDF, CSV ở web. Dùng ở Phân tích › Báo cáo sức khoẻ và tab Báo cáo của trang Sức khoẻ và báo cáo
export function ReportTab({ farm, house, reportId }: ReportTabProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const houseId = house?._id ?? ''
  // Mở từ thông báo báo cáo (reportId) thì chọn đúng loại kỳ của báo cáo đó
  const openedReport = useHouseHealthReport(reportId ?? null)
  const [pickedKind, setPickedKind] = useState<HouseHealthReportKind | null>(null)
  const kind = pickedKind ?? openedReport.data?.kind ?? DEFAULT_KIND
  const reportsQuery = useHealthReports(houseId, kind, !reportId || !openedReport.isLoading)
  const [expandedId, setExpandedId] = useState<string | null>(reportId ?? null)
  const [isCustomOpen, setCustomOpen] = useState(false)
  const reports = reportsQuery.data?.pages.flatMap(page => page.data) ?? []
  const canWrite = canPerform(user, 'writeConclusion')
  const hasExpert = farm ? farmHasExpert(farm) : false
  // Chủ trại trên farm có chuyên gia nhắc chuyên gia viết kết luận còn thiếu (BR-22 nhóm C)
  const canRemindExpert = canPerform(user, 'remindExpert', { farmHasExpert: hasExpert })
  // Khuyến nghị và hiệu quả đo được của chúng (MF-08) xem theo farm, cùng farm đang xem ở Phân tích
  const canViewRecommendations = canPerform(user, 'viewRecommendations')

  if (!house) return null

  const renderReport = (report: HouseHealthReportSummary, index: number) => {
    const isExpanded = expandedId === report._id
    const CaretIcon = isExpanded ? CaretUpIcon : CaretDownIcon
    const period = formatReportPeriod(report)

    return (
      <View key={report._id} style={index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.border }}>
        <Pressable
          onPress={() => setExpandedId(isExpanded ? null : report._id)}
          style={styles.reportHeader}
          accessibilityRole="button"
          accessibilityState={{ expanded: isExpanded }}
          accessibilityLabel={t('Báo cáo {period}', { period })}
        >
          <Text variant="body" weight="semiBold" style={styles.flex}>
            {period}
          </Text>
          {report.has_conclusion && (
            <View style={[styles.badge, { backgroundColor: palette.houseHealthy }]}>
              <Text variant="small" weight="semiBold" color={palette.onInverse}>
                {t('Có kết luận')}
              </Text>
            </View>
          )}
          <CaretIcon size={16} color={palette.textSecondary} weight="bold" />
        </Pressable>
        {isExpanded && (
          <ExpandedReport
            reportId={report._id}
            hasExpert={hasExpert}
            userId={user?._id ?? null}
            canWrite={canWrite}
            canRemindExpert={canRemindExpert}
          />
        )}
      </View>
    )
  }

  const renderList = () => {
    if (reportsQuery.isLoading || openedReport.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} width="100%" height={ROW_SKELETON_HEIGHT} color={palette.surfaceStrong} delayMs={index * 75} />
      ))
    }
    if (reportsQuery.isError) {
      return (
        <RetryLine message={t('Không tải được báo cáo')} onRetry={() => reportsQuery.refetch()} isRetrying={reportsQuery.isFetching} />
      )
    }
    if (reports.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {kind === 'CUSTOM' ? t('Chưa có báo cáo theo yêu cầu. Bấm "Tạo báo cáo" để tạo.') : t('Nhà chưa có báo cáo loại này')}
        </Text>
      )
    }
    return <View>{reports.map(renderReport)}</View>
  }

  return (
    <View style={styles.tab}>
      <ChoiceChips
        isFullBleed
        options={REPORT_KINDS.map(item => ({ id: item, label: getReportKindLabel(item) }))}
        selectedId={kind}
        onSelect={setPickedKind}
        accessibilityLabel={t('Chọn loại báo cáo')}
      />
      <Card>
        <View style={styles.titleRow}>
          <Text variant="body" weight="semiBold" style={styles.flex}>
            {t('Báo cáo sức khỏe · {house}', { house: house.name })}
          </Text>
          <Button label={t('Tạo báo cáo')} variant="link" onPress={() => setCustomOpen(true)} />
        </View>
        {renderList()}
        {reportsQuery.hasNextPage && (
          <Button
            label={t('Xem thêm')}
            variant="link"
            loading={reportsQuery.isFetchingNextPage}
            onPress={() => reportsQuery.fetchNextPage()}
          />
        )}
      </Card>
      <Text variant="small" color={palette.textSecondary}>
        {t('Tải PDF, CSV trên bản web.')}
      </Text>
      {canViewRecommendations && farm && (
        <Button
          label={t('Khuyến nghị')}
          variant="secondary"
          trailingIcon={LightbulbIcon}
          onPress={() => router.push({ pathname: '/recommendations', params: { farmId: farm._id } })}
        />
      )}

      <CustomReportSheet
        visible={isCustomOpen}
        houseId={house._id}
        onClose={() => setCustomOpen(false)}
        onCreated={report => {
          setCustomOpen(false)
          setPickedKind('CUSTOM')
          setExpandedId(report._id)
        }}
      />

    </View>
  )
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  reportHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.md },
  badge: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
})
