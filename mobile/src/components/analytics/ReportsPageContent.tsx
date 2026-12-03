import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CaretRightIcon, FileTextIcon, LightbulbIcon, PlusIcon } from 'phosphor-react-native'
import { CustomReportSheet } from '@/components/analytics/CustomReportSheet'
import { PeriodReportSheet, type PeriodReportKind } from '@/components/analytics/PeriodReportSheet'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { RetryLine } from '@/components/common/RetryLine'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useHealthReports } from '@/hooks/analytics/useHealthReports'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { useReportExportHistory } from '@/hooks/analytics/useReportExportHistory'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useAuthStore } from '@/stores/authStore'
import type { HouseHealthReportSummary } from '@/types'
import { formatDateTime } from '@/utils/date.utils'

import { formatReportPeriod, getReportKindLabel } from '@/utils/healthReport.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Hàng chờ kết luận 3 dòng chữ (loại kỳ 18 + kỳ 22 + lúc tạo 18) cộng lề trên dưới
const ROW_SKELETON_HEIGHT = 82
const SKELETON_ROWS = 3
const LOG_ICON_SIZE = 40
// Popup chọn loại trượt xuống trong 200 ms (BottomSheet) rồi mới mở popup của loại
const SHEET_SWITCH_DELAY_MS = 250

// Trang xem trước báo cáo trước khi xuất PDF (user, 01/12/2026), mở chồng lên trang Báo cáo; ‹ và [Huỷ] về trang Báo cáo
function openReportPreview(reportId: string) {
  router.push({ pathname: '/report-preview/[reportId]', params: { reportId } })
}

interface ReportsPageContentProps {
  scope: AnalyticsScope
}

// Trang chi tiết một báo cáo (user, 02/12/2026): đọc số liệu, viết kết luận, xem trước PDF
function openReportDetail(reportId: string) {
  router.push({ pathname: '/report-detail/[reportId]', params: { reportId } })
}

// Thân trang reports/ (EXPERT-FR-005/006, 013; user 01/12/2026) — khác ReportTab (danh sách mở rộng tại chỗ của Phân tích và trang
// Sức khoẻ): nút "Tạo báo cáo" mở popup chọn loại (Ngày / Tuần / Tháng / Theo yêu cầu),
// mỗi loại một popup riêng rồi mở bản xem trước; bên dưới là nhật ký các báo cáo đã xuất trên máy này, mỗi dòng có "Xem lại". Người
// viết kết luận có thêm tab "Chưa kết luận": báo cáo mọi loại kỳ còn thiếu kết luận, bấm một dòng mở trang chi tiết để đọc và viết
export function ReportsPageContent({ scope }: ReportsPageContentProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const user = useAuthStore(state => state.user)
  const house = scope.house
  const houseId = house?._id ?? ''
  const canWrite = canPerform(user, 'writeConclusion')
  // Tab "Chưa kết luận" của người viết kết luận (số lấy từ việc chờ, cùng số với Trang chủ)
  const [isOnlyPending, setOnlyPending] = useState(false)
  const pendingReportsQuery = useHealthReports({ houseId }, { hasConclusion: false }, canWrite && isOnlyPending)
  // Danh sách chưa kết luận hiện đủ, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp, cả trang cuộn
  useLoadAllPages(pendingReportsQuery, canWrite && isOnlyPending)
  const pendingWork = usePendingWork()
  const [isKindSheetOpen, setKindSheetOpen] = useState(false)
  const [periodKind, setPeriodKind] = useState<PeriodReportKind | null>(null)
  const [isCustomOpen, setCustomOpen] = useState(false)
  // Khuyến nghị và hiệu quả đo được của chúng (MF-08) xem theo farm, cùng farm đang xem ở Phân tích
  const canViewRecommendations = canPerform(user, 'viewRecommendations')
  // Nhật ký xuất của nhà này; lần xuất từ bản cũ chưa có houseId thì so theo tên nhà
  const exportEntries = useReportExportHistory().entries.filter(entry =>
    entry.houseId ? entry.houseId === houseId : entry.houseName === house?.name,
  )

  if (!house) return null
  const pendingReportCount = pendingWork.summarize({ houseId }).totalsByKind.get('report_conclusion') ?? 0
  const pendingReports = pendingReportsQuery.data?.pages.flatMap(page => page.data) ?? []

  // Chọn loại ở popup đầu: đợi popup đó trượt xuống xong mới mở popup của loại (hai Modal mở chồng lúc đang đóng thì iOS bỏ qua)
  const selectKind = (kind: string) => {
    setKindSheetOpen(false)
    setTimeout(() => {
      if (kind === 'CUSTOM') setCustomOpen(true)
      else setPeriodKind(kind as PeriodReportKind)
    }, SHEET_SWITCH_DELAY_MS)
  }

  // Một báo cáo chờ kết luận: loại kỳ (chữ nhỏ in hoa), kỳ, lúc tạo, › — bấm mở trang chi tiết (user, 02/12/2026)
  const renderPendingRow = (report: HouseHealthReportSummary, index: number) => {
    const period = formatReportPeriod(report)
    return (
      <Pressable
        key={report._id}
        onPress={() => openReportDetail(report._id)}
        style={[styles.pendingRow, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
        accessibilityRole="button"
        accessibilityLabel={t('Báo cáo {period}', { period: `${getReportKindLabel(report.kind)} · ${period}` })}
        accessibilityHint={t('Mở chi tiết báo cáo')}
      >
        {/* Loại kỳ là chữ nhỏ in hoa màu xám ngay trên kỳ, không khung (user, 03/12/2026): kỳ và lúc tạo luôn thẳng lề trái dù loại
            kỳ dài hay ngắn */}
        <View style={styles.flex}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary} numberOfLines={1}>
            {getReportKindLabel(report.kind).toUpperCase()}
          </Text>
          <Text variant="body" weight="semiBold" numberOfLines={1}>
            {period}
          </Text>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
            {t('Tạo lúc {time}', { time: formatDateTime(report.generated_at) })}
          </Text>
        </View>
        <CaretRightIcon size={20} color={palette.textSecondary} weight="bold" />
      </Pressable>
    )
  }

  const renderPendingList = () => {
    if (pendingReportsQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton key={index} width="100%" height={ROW_SKELETON_HEIGHT} color={palette.surfaceStrong} delayMs={index * 75} />
      ))
    }
    if (pendingReportsQuery.isError) {
      return (
        <RetryLine
          message={t('Không tải được báo cáo')}
          onRetry={() => pendingReportsQuery.refetch()}
          isRetrying={pendingReportsQuery.isFetching}
        />
      )
    }
    if (pendingReports.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không còn báo cáo nào chờ kết luận')}
        </Text>
      )
    }
    return <View>{pendingReports.map(renderPendingRow)}</View>
  }

  // Nhật ký các báo cáo đã xuất: kỳ, định dạng, lúc xuất, nút "Xem lại" mở bản xem trước
  const renderExportLog = () => (
    <Card>
      <Text variant="body" weight="semiBold">
        {t('Báo cáo đã xuất ({count})', { count: exportEntries.length })}
      </Text>
      {exportEntries.length === 0 ? (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa xuất báo cáo nào trên máy này. Bấm "Tạo báo cáo" để bắt đầu.')}
        </Text>
      ) : (
        <View>
          {exportEntries.map((entry, index) => (
            <View
              key={`${entry.at}-${index}`}
              style={[styles.logRow, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
            >
              <View style={[styles.logIcon, { backgroundColor: palette.surfaceStrong }]}>
                <FileTextIcon size={20} color={palette.text} />
              </View>
              <View style={styles.flex}>
                <Text variant="body" weight="semiBold" numberOfLines={1}>
                  {entry.periodText}
                </Text>
                <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
                  {`${entry.format.toUpperCase()} · ${formatDateTime(entry.at)}`}
                </Text>
              </View>
              <Button label={t('Xem lại')} variant="outline" size="sm" onPress={() => openReportPreview(entry.reportId)} />
            </View>
          ))}
        </View>
      )}
      <Text variant="small" color={palette.textSecondary}>
        {t('Lịch sử này chỉ lưu trên máy này.')}
      </Text>
    </Card>
  )

  return (
    // Tab "Tất cả báo cáo | Chưa kết luận" đứng cố định dưới thanh tiêu đề, ngoài vùng cuộn; chỉ nội dung bên dưới cuộn, ô kết luận tự
    // cuộn lên trên bàn phím
    <View style={styles.page}>
      {canWrite && (
        <View style={[styles.fixedFilters, { backgroundColor: palette.background }]}>
          <UnderlineTabs
            options={[
              { id: 'all', label: t('Tất cả báo cáo') },
              { id: 'pending', label: t('Chưa kết luận'), count: pendingReportCount },
            ]}
            selectedId={isOnlyPending ? 'pending' : 'all'}
            onSelect={id => setOnlyPending(id === 'pending')}
            accessibilityLabel={t('Lọc báo cáo theo kết luận')}
          />
        </View>
      )}
      <KeyboardAwareScrollView
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + Spacing.lg }]}
      >
        <View style={styles.tab}>
          {isOnlyPending ? (
            <Card>{renderPendingList()}</Card>
          ) : (
            <>
              <Button label={t('Tạo báo cáo')} trailingIcon={PlusIcon} onPress={() => setKindSheetOpen(true)} />
              {renderExportLog()}
              {canViewRecommendations && scope.farm && (
                <Button
                  label={t('Khuyến nghị')}
                  variant="secondary"
                  trailingIcon={LightbulbIcon}
                  onPress={() => router.push({ pathname: '/recommendations', params: { farmId: scope.farm?._id } })}
                />
              )}
            </>
          )}
        </View>
      </KeyboardAwareScrollView>

      <OptionSheet
        visible={isKindSheetOpen}
        title={t('Tạo báo cáo')}
        options={[
          { id: 'DAILY', label: getReportKindLabel('DAILY'), caption: t('Báo cáo của một ngày') },
          { id: 'WEEKLY', label: getReportKindLabel('WEEKLY'), caption: t('Từ thứ Hai tới Chủ nhật') },
          { id: 'MONTHLY', label: getReportKindLabel('MONTHLY'), caption: t('Cả một tháng') },
          { id: 'CUSTOM', label: getReportKindLabel('CUSTOM'), caption: t('Tự chọn từ ngày – đến ngày, tối đa 31 ngày') },
        ]}
        onSelect={selectKind}
        onClose={() => setKindSheetOpen(false)}
      />
      {/* key theo loại: mỗi lần mở popup bắt đầu từ ngày mặc định của loại đó */}
      {periodKind && (
        <PeriodReportSheet
          key={periodKind}
          kind={periodKind}
          houseId={house._id}
          onClose={() => setPeriodKind(null)}
          onFound={report => {
            setPeriodKind(null)
            openReportPreview(report._id)
          }}
        />
      )}
      <CustomReportSheet
        visible={isCustomOpen}
        houseId={house._id}
        onClose={() => setCustomOpen(false)}
        onCreated={report => {
          setCustomOpen(false)
          // Chọn ngày xong vào trang xem trước, xem lại cả báo cáo như file PDF trước khi xuất
          openReportPreview(report._id)
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  tab: { gap: Spacing.md },
  scrollContent: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  // Thanh tab cố định dưới thanh tiêu đề
  fixedFilters: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  flex: { flex: 1 },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  // Một dòng nhật ký xuất: ô icon, kỳ và lúc xuất, nút Xem lại
  logRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  logIcon: {
    width: LOG_ICON_SIZE,
    height: LOG_ICON_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
