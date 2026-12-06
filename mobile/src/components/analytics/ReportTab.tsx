import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, PlusIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { CustomReportSheet } from '@/components/analytics/CustomReportSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { RetryLine } from '@/components/common/RetryLine'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHealthReports } from '@/hooks/analytics/useHealthReports'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Farm, House, HouseHealthReportKind, HouseHealthReportSummary } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { REPORT_KINDS, formatReportPeriod, getReportKindTitle } from '@/utils/healthReport.utils'
import { t } from '@/utils/i18n.utils'

const ROW_SKELETON_HEIGHT = 72
const SKELETON_ROWS = 3

// Lọc loại kỳ ('all' = mọi loại) và kết luận ('all' = mọi báo cáo), như hai ô chọn của web
type KindFilter = HouseHealthReportKind | 'all'
type ConclusionFilter = 'all' | 'none' | 'has'

const KIND_FILTER_LABELS: Record<KindFilter, string> = {
  all: 'Tất cả loại',
  DAILY: 'Ngày',
  WEEKLY: 'Tuần',
  MONTHLY: 'Tháng',
  CUSTOM: 'Theo yêu cầu',
}
const CONCLUSION_FILTER_LABELS: Record<ConclusionFilter, string> = {
  all: 'Mọi kết luận',
  none: 'Chưa có kết luận',
  has: 'Đã có kết luận',
}

interface ReportTabProps {
  farm: Farm | null
  // null: xem báo cáo của mọi nhà trong farm (tạo báo cáo theo yêu cầu cần chọn một nhà)
  house: House | null
}

interface ReportRowProps {
  report: HouseHealthReportSummary
  hasDivider: boolean
}

// Một báo cáo, như dòng bảng của web: kỳ, nhà, loại, lúc tạo, kết luận; chạm mở màn chi tiết
function ReportRow({ report, hasDivider }: ReportRowProps) {
  const palette = usePalette()
  const period = formatReportPeriod(report)

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/health/report/[reportId]', params: { reportId: report._id } })}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={[
        period,
        report.house_name,
        getReportKindTitle(report.kind),
        report.has_conclusion ? t('Đã có kết luận') : t('Chưa có kết luận'),
      ].join(', ')}
      accessibilityHint={t('Xem chi tiết báo cáo')}
    >
      <View style={styles.texts}>
        <View style={styles.rowHeader}>
          <Text variant="body" weight="semiBold" numberOfLines={1} style={styles.flex}>
            {period}
          </Text>
          {report.has_conclusion ? (
            // Có kết luận là trạng thái tĩnh của báo cáo, không phải nhà ổn: nhãn nền Ink, chữ trắng
            <View style={[styles.badge, { backgroundColor: palette.inverse }]}>
              <Text variant="small" weight="semiBold" color={palette.onInverse}>
                {t('Có kết luận')}
              </Text>
            </View>
          ) : (
            <Text variant="small" color={palette.textSecondary}>
              {t('Chưa có kết luận')}
            </Text>
          )}
        </View>
        <Text variant="small" numberOfLines={1}>
          {`${report.house_name} · ${getReportKindTitle(report.kind)}`}
        </Text>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {t('Tạo lúc {time}', { time: formatDateTime(report.generated_at) })}
        </Text>
      </View>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Pressable>
  )
}

// Tab Báo cáo (EXPERT-FR-005/006), như mục Báo cáo của web: lọc loại kỳ và kết luận, danh sách báo cáo của nhà đang chọn hoặc mọi nhà
// của farm, tạo báo cáo theo yêu cầu (cần chọn một nhà); chạm một báo cáo mở màn chi tiết. Tải PDF, CSV ở web. Dùng ở tab Báo cáo
// của Sức khoẻ và báo cáo và Phân tích › Báo cáo sức khoẻ
export function ReportTab({ farm, house }: ReportTabProps) {
  const palette = usePalette()
  const [kind, setKind] = useState<KindFilter>('all')
  const [conclusion, setConclusion] = useState<ConclusionFilter>('all')
  const [isCustomOpen, setCustomOpen] = useState(false)
  const scope = house ? { houseId: house._id } : { farmId: farm?._id }
  const reportsQuery = useHealthReports(
    scope,
    { kind: kind === 'all' ? undefined : kind, hasConclusion: conclusion === 'all' ? undefined : conclusion === 'has' },
    true,
  )
  const reports = reportsQuery.data?.pages.flatMap(page => page.data) ?? []

  if (!house && !farm) return null

  const renderList = () => {
    if (reportsQuery.isLoading) {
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
    if (reportsQuery.isError) {
      return (
        <RetryLine message={t('Không tải được báo cáo')} onRetry={() => reportsQuery.refetch()} isRetrying={reportsQuery.isFetching} />
      )
    }
    if (reports.length === 0) {
      return (
        <View style={styles.empty}>
          <Text variant="body" weight="semiBold">
            {t('Chưa có báo cáo nào')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {kind === 'CUSTOM'
              ? t('Chưa có báo cáo theo yêu cầu. Bấm "Tạo báo cáo" để tạo.')
              : t('Báo cáo ngày có sau khi hệ thống tính trạng thái mỗi tối.')}
          </Text>
        </View>
      )
    }
    return reports.map((report, index) => <ReportRow key={report._id} report={report} hasDivider={index < reports.length - 1} />)
  }

  return (
    <View style={styles.tab}>
      <Card>
        <View style={styles.titleRow}>
          <Text variant="body" weight="semiBold" style={styles.flex}>
            {t('Báo cáo sức khoẻ')}
          </Text>
          {house && <Button label={t('Tạo báo cáo')} variant="outline" size="sm" trailingIcon={PlusIcon} onPress={() => setCustomOpen(true)} />}
        </View>
        <Text variant="small" color={palette.textSecondary}>
          {house
            ? t('Hệ thống tự tạo: ngày (mỗi tối), tuần (sáng thứ Hai), tháng (sáng ngày 1). Bạn tạo thêm được, tối đa 31 ngày.')
            : t('Chọn một nhà yến để tạo báo cáo')}
        </Text>
        <ChoiceChips
          placement="card"
          options={(['all', ...REPORT_KINDS] as const).map(id => ({ id, label: t(KIND_FILTER_LABELS[id]) }))}
          selectedId={kind}
          onSelect={setKind}
          accessibilityLabel={t('Lọc loại báo cáo')}
        />
        <ChoiceChips
          placement="card"
          options={(['all', 'none', 'has'] as const).map(id => ({ id, label: t(CONCLUSION_FILTER_LABELS[id]) }))}
          selectedId={conclusion}
          onSelect={setConclusion}
          accessibilityLabel={t('Lọc theo kết luận')}
        />
        <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderList()}</View>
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
        {t('Mở một báo cáo để chia sẻ CSV hoặc xem trước PDF.')}
      </Text>

      {house && (
        <CustomReportSheet
          visible={isCustomOpen}
          houseId={house._id}
          onClose={() => setCustomOpen(false)}
          onCreated={report => {
            setCustomOpen(false)
            router.push({ pathname: '/health/report/[reportId]', params: { reportId: report._id } })
          }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  list: { borderTopWidth: BorderWidth.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  badge: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  empty: { gap: Spacing.xs, paddingVertical: Spacing.lg },
})
