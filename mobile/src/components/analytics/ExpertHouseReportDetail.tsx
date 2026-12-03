import { useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import {
  BirdIcon,
  CalendarDotsIcon,
  CalendarXIcon,
  CloudRainIcon,
  DropIcon,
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
import type { HouseHealthReport } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import {
  REPORT_NO_VALUE,
  REPORT_STATUSES,
  countIncompleteDays,
  formatReportDate,
  formatReportPercent,
  getMissingReportDates,
  getReportDayRows,
  getWeatherFacts,
  getZoneFacts,
  getZoneHeader,
  type ReportFact,
  type ReportDayRow,
} from '@/utils/healthReportFacts.utils'
import { t } from '@/utils/i18n.utils'

// Một dòng đếm "6 Dự báo sắp vượt ngưỡng" tách thành số và chữ phía sau; dòng khác (phần trăm, "12 / 4") thì null
function splitCountedLine(line: string): { count: string; text: string } | null {
  // Sau số là chữ (không phải số, dấu cách hay "/"): "12 / 4", "92,5 %" không tách
  const match = /^(\d+) ([^\d\s/].*)$/.exec(line)
  return match ? { count: match[1], text: match[2] } : null
}

// Cùng thứ tự getWeatherFacts: nhiệt độ, độ ẩm trung bình, lượng mưa, số ngày mưa (như web)
const WEATHER_ICONS: Icon[] = [ThermometerSimpleIcon, DropIcon, CloudRainIcon, CalendarDotsIcon]
// Số trong ô thu nhỏ tối đa còn 75% khi dài (nhiệt độ, lượng mưa trên máy hẹp)
const FIGURE_MIN_FONT_SCALE = 0.75
// Bảng theo Zone: cột chỉ số và mỗi cột Zone rộng cố định, nhiều Zone thì cuộn ngang
const ZONE_LABEL_COLUMN_WIDTH = 168
const ZONE_VALUE_COLUMN_WIDTH = 140

interface HouseReportDetailProps {
  report: HouseHealthReport
  // Farm có chuyên gia thì luôn có mục kết luận (kể cả khi chưa viết)
  hasExpert: boolean
  // Chuyên gia viết / sửa kết luận ngay trong thẻ (EXPERT-FR-006); false thì chỉ xem
  canEditConclusion?: boolean
  // Farm Owner trên farm có chuyên gia nhắc chuyên gia viết kết luận khi chưa có (BR-22 nhóm C)
  canRemindExpert?: boolean
}

// Nội dung trang Chi tiết báo cáo, cùng thứ tự và trường với trang báo cáo của web (HealthReportView, user 02/12/2026) và cùng số liệu
// với file PDF (healthReportFacts.utils): trạng thái các ngày (4 trạng thái kèm số), đàn chim, thời tiết (+ nguồn), câu chỉ báo; kết luận
// của chuyên gia; các ngày (hệ thống, tính lúc, tỷ lệ về tổ, lý do, đánh giá tại nhà yến); bảng theo Zone (chỉ số × Zone, cuộn ngang)
export function ExpertHouseReportDetail({
  report,
  hasExpert,
  canEditConclusion = false,
  canRemindExpert = false,
}: HouseReportDetailProps) {
  const palette = usePalette()
  const conclusion = report.expert_conclusion
  const incompleteDays = countIncompleteDays(report)
  const weatherFacts = getWeatherFacts(report)
  const dayRows = getReportDayRows(report)
  // Ngày trong kỳ chưa có trạng thái vẫn có một dòng, để danh sách đủ mọi ngày của kỳ, cũ trước
  const missingDates = getMissingReportDates(report)
  const dayItems = [...dayRows.map(row => ({ date: row.date, row })), ...missingDates.map(date => ({ date, row: null }))].sort(
    (left, right) => left.date.localeCompare(right.date),
  )
  const zones = report.zone_sections ?? []
  const zoneFacts = zones.map(getZoneFacts)
  // Sửa kết luận đã có: bấm "Sửa kết luận" mới mở ô; chưa có kết luận thì ô viết hiện sẵn
  const [isEditing, setEditing] = useState(false)
  const showsEditor = canEditConclusion && (isEditing || !conclusion)

  // Một phần của trang: thẻ trắng có tiêu đề
  const renderSection = (title: string, children: ReactNode) => (
    <Card style={styles.section}>
      <Text variant="body" weight="semiBold" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </Card>
  )

  // Ô số kiểu web (Figures): icon + nhãn nhỏ, số đậm; 2 ô mỗi hàng
  const renderFigures = (facts: ReportFact[], icons: Icon[]) => (
    <View style={styles.figures}>
      {facts.map((fact, index) => {
        const FactIcon = icons[index]
        return (
          <View key={fact.label} style={[styles.figure, { backgroundColor: palette.surfaceStrong }]}>
            <View style={styles.figureLabel}>
              {FactIcon && <FactIcon size={14} color={palette.textSecondary} weight="bold" />}
              <Text variant="small" color={palette.textSecondary} style={styles.shrink} numberOfLines={2}>
                {fact.label}
              </Text>
            </View>
            <Text
              variant="heading"
              weight="semiBold"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={FIGURE_MIN_FONT_SCALE}
            >
              {fact.value}
            </Text>
          </View>
        )
      })}
    </View>
  )

  // Một ngày chưa có trạng thái: chỉ ngày và một dòng ghi chưa đánh giá, không bấm được (không có ngày để mở)
  const renderMissingDay = (date: string, index: number) => (
    <View
      key={date}
      style={[styles.day, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
      accessible
      accessibilityLabel={`${formatReportDate(date)}, ${t('Hệ thống chưa đánh giá ngày này')}`}
    >
      <Text variant="body" weight="bold">
        {formatReportDate(date)}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {t('Hệ thống chưa đánh giá ngày này')}
      </Text>
    </View>
  )

  // Một ngày: ngày, "Hệ thống" + trạng thái, giờ cập nhật trạng thái, tỷ lệ về tổ, lý do, các lượt đánh giá; chạm mở chi tiết ngày
  const renderDay = (row: ReportDayRow, index: number) => (
    <Pressable
      key={row.dayId}
      onPress={() => router.push({ pathname: '/health/[dayId]', params: { dayId: row.dayId } })}
      style={[styles.day, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={formatReportDate(row.date)}
      accessibilityHint={t('Mở chi tiết ngày')}
    >
      <Text variant="body" weight="bold">
        {formatReportDate(row.date)}
      </Text>
      <View style={styles.inlineRow}>
        <Text variant="body" weight="semiBold">
          {t('Hệ thống')}
        </Text>
        <HealthStatusBadge status={row.status} />
      </View>
      {row.computedAt && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Trạng thái cập nhật lúc {time}', { time: formatDateTime(row.computedAt) })}
        </Text>
      )}
      <Text variant="small" weight="semiBold">
        {`${t('Tỷ lệ về tổ')} ${row.returnRate}`}
      </Text>
      <View style={styles.dayBlock}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Lý do')}
        </Text>
        {row.reasons.length > 0 ? (
          row.reasons.map((reason, reasonIndex) => (
            <View key={reasonIndex} style={styles.bullet}>
              <Text variant="small">•</Text>
              <Text variant="small" style={styles.shrink}>
                {reason}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {REPORT_NO_VALUE}
          </Text>
        )}
      </View>
      <View style={styles.dayBlock}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Đánh giá tại nhà yến')}
        </Text>
        {row.ratingItems.length > 0 ? (
          row.ratingItems.map((item, itemIndex) => (
            <View key={itemIndex} style={styles.rating}>
              <View style={styles.inlineRow}>
                <Text variant="small" weight="semiBold" numberOfLines={1} style={styles.shrink}>
                  {item.name}
                </Text>
                {item.rating ? (
                  <HealthStatusBadge status={item.rating} />
                ) : (
                  <Text variant="small" color={palette.textSecondary}>
                    {t('Bỏ qua')}
                  </Text>
                )}
              </View>
              <Text variant="small" color={palette.textSecondary}>
                {`${item.role} · ${formatDateTime(item.at)}`}
              </Text>
              {item.note && <Text variant="small">{item.note}</Text>}
            </View>
          ))
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {REPORT_NO_VALUE}
          </Text>
        )}
      </View>
    </Pressable>
  )

  return (
    <View style={styles.detail}>
      {renderSection(
        t('Trạng thái các ngày'),
        // 4 trạng thái kèm số như web; số 0 chữ xám để số khác 0 nổi lên
        <View style={styles.statusRow}>
          {REPORT_STATUSES.map(status => {
            const count = report.status_counts?.[status] ?? 0
            return (
              <View key={status} style={styles.statusItem}>
                <HealthStatusBadge status={status} />
                <Text
                  variant="body"
                  weight={count > 0 ? 'bold' : 'regular'}
                  color={count > 0 ? palette.text : palette.textSecondary}
                >
                  {count}
                </Text>
              </View>
            )
          })}
        </View>,
      )}

      {renderSection(
        t('Đàn chim'),
        <>
          {renderFigures(
            [
              { label: t('Tỷ lệ về tổ trung bình'), value: formatReportPercent(report.house_metrics?.avg_return_rate) },
              { label: t('Ngày thiếu phiên đếm'), value: String(incompleteDays) },
            ],
            [BirdIcon, CalendarXIcon],
          )}
          {incompleteDays > 0 && (
            <Text variant="small" color={palette.textSecondary}>
              {t('{count} ngày thiếu phiên đếm, không tính vào trung bình', { count: incompleteDays })}
            </Text>
          )}
        </>,
      )}

      {renderSection(
        t('Thời tiết'),
        weatherFacts ? (
          <>
            {renderFigures(weatherFacts, WEATHER_ICONS)}
            <Text variant="small" color={palette.textSecondary}>
              {t('Dữ liệu thời tiết: Open-Meteo.com')}
            </Text>
          </>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('Không có dữ liệu thời tiết')}
          </Text>
        ),
      )}

      <Text variant="small" color={palette.textSecondary} style={styles.disclaimer}>
        {t('Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.')}
      </Text>

      {/* Kết luận đứng trước các ngày như web; farm chưa có chuyên gia và chưa có kết luận thì không có mục này */}
      {(hasExpert || conclusion) &&
        renderSection(
          t('Kết luận của chuyên gia'),
          <>
            {showsEditor ? (
              <ConclusionEditor
                reportId={report._id}
                initialText={conclusion?.text ?? ''}
                onCancel={conclusion ? () => setEditing(false) : undefined}
                onSaved={() => setEditing(false)}
              />
            ) : conclusion ? (
              <>
                <Text variant="body">{conclusion.text}</Text>
                <Text variant="small" color={palette.textSecondary}>
                  {conclusion.edited_at
                    ? `${conclusion.by.full_name} · ${formatDateTime(conclusion.at)} · ${t('đã sửa {time}', { time: formatDateTime(conclusion.edited_at) })}`
                    : `${conclusion.by.full_name} · ${formatDateTime(conclusion.at)}`}
                </Text>
              </>
            ) : (
              <>
                <Text variant="small" color={palette.textSecondary}>
                  {t('Chưa có kết luận')}
                </Text>
                {canRemindExpert && (
                  <RemindExpertButton kind="health_report" id={report._id} remindedAt={report.expert_reminded_at} />
                )}
              </>
            )}
            {canEditConclusion && conclusion && !isEditing && (
              <Button label={t('Sửa kết luận')} variant="link" onPress={() => setEditing(true)} />
            )}
          </>,
        )}

      {renderSection(
        t('Các ngày'),
        <>
          {/* Vì sao các ngày cùng giờ cập nhật, và vì sao có ngày chưa có trạng thái (assessAllHouses ở backend) */}
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Mỗi tối, sau phiên đếm chiều, hệ thống tính trạng thái hôm nay và tính lại 7 ngày trước để nhận số liệu đến trễ, nên các ngày gần đây có cùng giờ cập nhật.',
            )}
          </Text>
          {missingDates.length > 0 && (
            <Text variant="small" color={palette.textSecondary}>
              {t(
                'Có {count} ngày chưa có trạng thái: hệ thống chỉ đánh giá từ buổi tối đầu tiên chạy cho nhà này, không tính bù những ngày trước đó.',
                { count: missingDates.length },
              )}
            </Text>
          )}
          <View>
            {dayItems.map((item, index) => (item.row ? renderDay(item.row, index) : renderMissingDay(item.date, index)))}
          </View>
        </>,
      )}

      {renderSection(
        t('Theo Zone'),
        zones.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Nhà yến chưa có Zone')}
          </Text>
        ) : (
          // Hàng = chỉ số, cột = Zone "Tầng 1 (288 mẫu)" như web; nhiều Zone thì cuộn ngang trong thẻ
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              <View style={[styles.zoneRow, styles.zoneRowDivider, { borderBottomColor: palette.border }]}>
                <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.zoneLabelCell}>
                  {t('Chỉ số')}
                </Text>
                {zones.map(section => (
                  <Text key={section.zone_id} variant="small" weight="semiBold" style={styles.zoneValueCell}>
                    {getZoneHeader(section)}
                  </Text>
                ))}
              </View>
              {zoneFacts[0].map((fact, row) => (
                <View
                  key={fact.label}
                  style={[
                    styles.zoneRow,
                    row < zoneFacts[0].length - 1 && [styles.zoneRowDivider, { borderBottomColor: palette.divider }],
                  ]}
                >
                  <Text variant="small" color={palette.textSecondary} style={styles.zoneLabelCell}>
                    {fact.label}
                  </Text>
                  {zoneFacts.map((zone, column) => (
                    <View key={zones[column].zone_id} style={[styles.zoneValueCell, styles.zoneValueLines]}>
                      {/* Mỗi loại một dòng, cách nhau rõ; "6 Dự báo sắp vượt ngưỡng": số đậm, chữ sau mỏng (user, 03/12/2026) */}
                      {zone[row].value.split('\n').map(line => {
                        const counted = splitCountedLine(line)
                        if (!counted) {
                          return (
                            <Text
                              key={line}
                              variant="small"
                              weight="semiBold"
                              color={line === REPORT_NO_VALUE ? palette.textSecondary : palette.text}
                            >
                              {line}
                            </Text>
                          )
                        }
                        return (
                          <Text key={line} variant="small">
                            <Text variant="small" weight="bold">
                              {counted.count}
                            </Text>
                            {` ${counted.text}`}
                          </Text>
                        )
                      })}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        ),
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  detail: { gap: Spacing.lg },
  section: { gap: Spacing.md },
  shrink: { flexShrink: 1 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.lg, rowGap: Spacing.sm },
  statusItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // 2 ô số mỗi hàng
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  figure: { flexBasis: '45%', flexGrow: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  figureLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  disclaimer: { fontStyle: 'italic', paddingHorizontal: Spacing.xs },
  day: { gap: Spacing.xs, paddingVertical: Spacing.md },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dayBlock: { gap: Spacing.xs, marginTop: Spacing.xs },
  bullet: { flexDirection: 'row', gap: Spacing.xs, paddingLeft: Spacing.xs },
  rating: { gap: Spacing.xs },
  zoneRow: { flexDirection: 'row', paddingVertical: Spacing.sm },
  zoneRowDivider: { borderBottomWidth: BorderWidth.hairline },
  zoneLabelCell: { width: ZONE_LABEL_COLUMN_WIDTH, paddingRight: Spacing.md },
  zoneValueCell: { width: ZONE_VALUE_COLUMN_WIDTH, paddingHorizontal: Spacing.sm },
  zoneValueLines: { gap: Spacing.sm },
})
