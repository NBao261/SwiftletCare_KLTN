import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import {
  BirdIcon,
  CalendarDotsIcon,
  CalendarXIcon,
  CaretRightIcon,
  CloudRainIcon,
  DropIcon,
  HouseIcon,
  ThermometerSimpleIcon,
  type Icon,
} from 'phosphor-react-native'
import { ConclusionEditor } from '@/components/analytics/ConclusionEditor'
import { RemindExpertButton } from '@/components/common/RemindExpertButton'
import { HealthStatusBadge } from '@/components/health/HealthStatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HouseHealthDay, HouseHealthReport } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { formatHealthDate, formatHealthReason } from '@/utils/healthDay.utils'
import {
  REPORT_STATUSES,
  countIncompleteReportDays,
  formatReportDayReturnRate,
  formatReportGeneratedAt,
  formatReportPeriod,
  getReportKindTitle,
  getZoneReportFacts,
} from '@/utils/healthReport.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

const ICON_SIZE = 14

interface HouseReportDetailProps {
  report: HouseHealthReport
  // Farm có chuyên gia thì luôn có mục kết luận (kể cả khi chưa viết)
  hasExpert: boolean
  // Chuyên gia viết / sửa kết luận ngay trong khung (EXPERT-FR-006); false thì chỉ xem
  canEditConclusion?: boolean
  // Farm Owner trên farm có chuyên gia nhắc chuyên gia viết kết luận khi chưa có (BR-22 nhóm C)
  canRemindExpert?: boolean
}

// Một mục của trang: tiêu đề, nét kẻ mảnh ngăn các mục, như "Part" của web
function Part({ title, children }: { title: string; children: ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.part, { borderTopColor: palette.divider }]}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  )
}

// Ô tóm tắt nền xám nhạt, như "Group" của web
function Group({ title, children }: { title: string; children: ReactNode }) {
  const palette = usePalette()
  return (
    <View style={[styles.group, { backgroundColor: palette.surfaceStrong }]}>
      <Text variant="body" weight="semiBold">
        {title}
      </Text>
      {children}
    </View>
  )
}

// Các số liệu xếp lưới 2 cột: biểu tượng + nhãn nhỏ, số đậm bên dưới
function Figures({ facts }: { facts: { icon: Icon; label: string; value: string }[] }) {
  const palette = usePalette()
  return (
    <View style={styles.figures}>
      {facts.map(fact => {
        const FactIcon = fact.icon
        return (
          <View key={fact.label} style={styles.figure} accessible accessibilityLabel={`${fact.label}: ${fact.value}`}>
            <View style={styles.figureLabel}>
              <FactIcon size={ICON_SIZE} color={palette.textSecondary} weight="bold" />
              <Text variant="small" color={palette.textSecondary} style={styles.flex}>
                {fact.label}
              </Text>
            </View>
            <Text variant="heading" weight="bold">
              {fact.value}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

// Một ngày của kỳ, như dòng bảng "Các ngày" của web nhưng có ngày ở đầu: trạng thái hệ thống, lúc tính, tỷ lệ chim về; lý do; từng
// lượt đánh giá tại nhà yến (tên, mức, vai trò, lúc đánh giá, ghi chú). Chạm mở chi tiết ngày
function ReportDay({ day, report, hasDivider }: { day: HouseHealthDay; report: HouseHealthReport; hasDivider: boolean }) {
  const palette = usePalette()
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: day._id } })}
      style={[styles.day, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityHint={t('Mở chi tiết ngày')}
    >
      <View style={styles.dayHeader}>
        <Text variant="body" weight="semiBold">
          {formatHealthDate(day.date)}
        </Text>
        <HealthStatusBadge status={day.current_status} />
        <View style={styles.flex} />
        <CaretRightIcon size={16} color={palette.textSecondary} />
      </View>
      <Text variant="small" color={palette.textSecondary}>
        {[
          t('Tỷ lệ chim về {value}', { value: formatReportDayReturnRate(report, day.date) }),
          day.computed_at ? t('Tính lúc {time}', { time: formatDateTime(day.computed_at) }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>

      <View style={styles.daySection}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Lý do')}
        </Text>
        {day.current_reasons.length === 0 ? (
          <Text variant="small">_</Text>
        ) : (
          day.current_reasons.map((reason, index) => (
            <Text key={`${reason.code}-${reason.source ?? ''}-${index}`} variant="small">
              {`• ${formatHealthReason(reason)}`}
            </Text>
          ))
        )}
      </View>

      <View style={styles.daySection}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Đánh giá tại nhà yến')}
        </Text>
        {day.ratings.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có ai đánh giá')}
          </Text>
        ) : (
          day.ratings.map(rating => (
            <View key={rating._id} style={styles.rating}>
              <View style={styles.ratingHeader}>
                <Text variant="small" weight="semiBold" numberOfLines={1} style={styles.shrink}>
                  {rating.by.full_name ?? '_'}
                </Text>
                {rating.outcome === 'RATED' && rating.rating ? (
                  <HealthStatusBadge status={rating.rating} />
                ) : (
                  <Text variant="small" color={palette.textSecondary}>
                    {t('Đã bỏ qua')}
                  </Text>
                )}
              </View>
              <Text variant="small" color={palette.textSecondary}>
                {`${getRoleLabel(rating.role)} · ${formatDateTime(rating.at)}`}
              </Text>
              {rating.note ? <Text variant="small">{rating.note}</Text> : null}
            </View>
          ))
        )}
      </View>
    </Pressable>
  )
}

// Chi tiết một báo cáo theo nhà (EXPERT-FR-005/006), như trang chi tiết báo cáo của web: tên nhà, loại · kỳ · lúc tạo; tóm tắt (số
// ngày theo trạng thái, đàn chim, thời tiết); kết luận của chuyên gia; các ngày của kỳ (có ghi ngày); số liệu từng Zone
export function HouseReportDetail({ report, hasExpert, canEditConclusion = false, canRemindExpert = false }: HouseReportDetailProps) {
  const palette = usePalette()
  const metrics = report.house_metrics
  const weather = metrics?.weather ?? null
  const incompleteDays = countIncompleteReportDays(report)
  // Cũ trước như web
  const days = [...(report.days ?? [])].sort((left, right) => left.date.localeCompare(right.date))
  const zones = report.zone_sections ?? []
  const conclusion = report.expert_conclusion
  // Sửa kết luận đã có: bấm "Sửa kết luận" mới mở ô; chưa có kết luận thì ô viết hiện sẵn
  const [isEditing, setEditing] = useState(false)
  const showsEditor = canEditConclusion && (isEditing || !conclusion)

  const renderConclusion = () => {
    if (showsEditor) {
      return (
        <ConclusionEditor
          reportId={report._id}
          initialText={conclusion?.text ?? ''}
          onCancel={conclusion ? () => setEditing(false) : undefined}
          onSaved={() => setEditing(false)}
        />
      )
    }
    if (conclusion) {
      return (
        <>
          <Text variant="body">{conclusion.text}</Text>
          <Text variant="small" color={palette.textSecondary}>
            {`${conclusion.by.full_name} · ${formatDateTime(conclusion.edited_at ?? conclusion.at)}`}
          </Text>
          {canEditConclusion && <Button label={t('Sửa kết luận')} variant="link" onPress={() => setEditing(true)} />}
        </>
      )
    }
    return (
      <>
        <Text variant="small" color={palette.textSecondary}>
          {hasExpert ? t('Chưa có kết luận') : t('Trang trại chưa có chuyên gia nên báo cáo không có kết luận.')}
        </Text>
        {canRemindExpert && <RemindExpertButton kind="health_report" id={report._id} remindedAt={report.expert_reminded_at} />}
      </>
    )
  }

  return (
    <Card style={styles.card}>
      {/* Tên nhà là tiêu đề; dòng dưới là loại báo cáo · kỳ · lúc tạo, như web */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <HouseIcon size={22} color={palette.text} weight="bold" />
          <Text variant="title" weight="semiBold" numberOfLines={2} style={styles.flex}>
            {report.house_name}
          </Text>
        </View>
        <Text variant="body" weight="semiBold" color={palette.textSecondary}>
          {[
            getReportKindTitle(report.kind),
            formatReportPeriod(report),
            t('Tạo lúc {time}', { time: formatReportGeneratedAt(report) }),
          ].join(' · ')}
        </Text>
      </View>

      <Group title={t('Trạng thái các ngày')}>
        <View style={styles.statusCounts}>
          {REPORT_STATUSES.map(status => {
            const count = report.status_counts?.[status] ?? 0
            return (
              <View key={status} style={styles.statusCount}>
                <HealthStatusBadge status={status} />
                {/* Số 0 xám nhạt để số khác 0 nổi lên */}
                <Text
                  variant="body"
                  weight={count > 0 ? 'bold' : 'regular'}
                  color={count > 0 ? palette.text : palette.textSecondary}
                >
                  {formatDecimal(count)}
                </Text>
              </View>
            )
          })}
        </View>
      </Group>

      <Group title={t('Đàn chim')}>
        <Figures
          facts={[
            {
              icon: BirdIcon,
              label: t('Tỷ lệ chim về trung bình'),
              value:
                metrics?.avg_return_rate === null || metrics?.avg_return_rate === undefined
                  ? '_'
                  : formatPercentValue(metrics.avg_return_rate),
            },
            { icon: CalendarXIcon, label: t('Ngày thiếu phiên đếm'), value: formatDecimal(incompleteDays) },
          ]}
        />
        {incompleteDays > 0 && (
          <Text variant="small" color={palette.textSecondary}>
            {t('{n} ngày thiếu phiên đếm, không tính vào trung bình', { n: incompleteDays })}
          </Text>
        )}
      </Group>

      <Group title={t('Thời tiết')}>
        {weather ? (
          <>
            <Figures
              facts={[
                {
                  icon: ThermometerSimpleIcon,
                  label: t('Nhiệt độ'),
                  value:
                    weather.temperature_min === null || weather.temperature_max === null
                      ? '_'
                      : `${formatDecimal(weather.temperature_min, 1)} – ${formatDecimal(weather.temperature_max, 1)} °C`,
                },
                {
                  icon: DropIcon,
                  label: t('Độ ẩm trung bình'),
                  value: weather.humidity_avg === null ? '_' : formatPercentValue(weather.humidity_avg),
                },
                {
                  icon: CloudRainIcon,
                  label: t('Lượng mưa'),
                  value: weather.precipitation_mm === null ? '_' : `${formatDecimal(weather.precipitation_mm, 1)} mm`,
                },
                { icon: CalendarDotsIcon, label: t('Số ngày mưa'), value: formatDecimal(weather.rain_days) },
              ]}
            />
            {/* Giấy phép CC BY 4.0 của Open-Meteo bắt ghi nguồn ở mọi màn hiện thời tiết */}
            <Text variant="small" color={palette.textSecondary}>
              {t('Dữ liệu thời tiết: Open-Meteo')}
            </Text>
          </>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('Không có dữ liệu thời tiết')}
          </Text>
        )}
      </Group>
      <Text variant="small" color={palette.textSecondary}>
        {t('Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.')}
      </Text>

      <Part title={t('Kết luận của chuyên gia')}>{renderConclusion()}</Part>

      <Part title={t('Các ngày')}>
        {days.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có ngày nào trong kỳ được tính trạng thái')}
          </Text>
        ) : (
          <View>
            {days.map((day, index) => (
              <ReportDay key={day._id} day={day} report={report} hasDivider={index < days.length - 1} />
            ))}
          </View>
        )}
      </Part>

      <Part title={t('Theo Zone')}>
        {zones.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Nhà yến chưa có Zone')}
          </Text>
        ) : (
          zones.map(section => (
            <View key={section.zone_id} style={[styles.zone, { backgroundColor: palette.surfaceStrong }]}>
              <Text variant="body" weight="semiBold">
                {section.zone_name}
                <Text variant="small" color={palette.textSecondary}>
                  {` (${t('{n} mẫu', { n: formatDecimal(section.sample_count) })})`}
                </Text>
              </Text>
              {getZoneReportFacts(section).map(fact => (
                <View key={fact.label} style={styles.zoneRow}>
                  <Text variant="small" color={palette.textSecondary} style={styles.flex}>
                    {fact.label}
                  </Text>
                  <Text
                    variant="small"
                    weight="semiBold"
                    color={fact.value === '_' ? palette.textSecondary : palette.text}
                    style={styles.zoneValue}
                  >
                    {fact.value}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </Part>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.lg },
  header: { gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  group: { gap: Spacing.md, borderRadius: Radius.md, padding: Spacing.md },
  statusCounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.lg, rowGap: Spacing.sm },
  statusCount: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md },
  figure: { width: '50%', gap: Spacing.xs, paddingRight: Spacing.sm },
  figureLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  part: { gap: Spacing.md, borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.lg },
  day: { gap: Spacing.sm, paddingVertical: Spacing.md },
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  daySection: { gap: Spacing.xs },
  rating: { gap: Spacing.xs },
  ratingHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  zone: { gap: Spacing.sm, borderRadius: Radius.md, padding: Spacing.md },
  zoneRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  zoneValue: { textAlign: 'right', maxWidth: '55%' },
})
