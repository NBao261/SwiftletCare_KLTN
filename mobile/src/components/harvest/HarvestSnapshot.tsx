import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { PhotoThumbnails } from '@/components/common/PhotoThumbnails'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { getRunSnapshot, hasEnvironmentSnapshot, type HarvestRun } from '@/utils/harvest.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

interface HarvestSnapshotProps {
  run: HarvestRun
  // Tên người ghi lần thu (không tra được thì "_"); bỏ trống thì ẩn dòng, vì chỉ chủ trại có danh sách thành viên farm
  creatorName?: string
}

// Số kèm đơn vị, thiếu số thì "_"
function formatReading(value: number | null | undefined, unit: string, decimals: number): string {
  return value === null || value === undefined ? '_' : `${formatDecimal(value, decimals)}${unit}`
}

// Người ghi và số liệu hệ thống gắn lúc ghi lần thu, như chi tiết đợt thu của web: môi trường trung bình 7 ngày trước thu
// (HARVEST-FR-002), đàn chim 30 ngày (HARVEST-FR-003); lần thu cũ có link ảnh sản phẩm thì hiện thêm ảnh
export function HarvestSnapshot({ run, creatorName }: HarvestSnapshotProps) {
  const palette = usePalette()
  const { environment, flock } = getRunSnapshot(run)
  const returnRate = flock?.avg_return_rate_30d
  const population = flock?.estimated_population
  const hasFlock = typeof returnRate === 'number' || typeof population === 'number'

  const renderTitle = (title: string) => (
    <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.overline}>
      {title}
    </Text>
  )

  return (
    <View style={styles.snapshot}>
      {creatorName !== undefined && <StatRow label={t('Người ghi')} value={creatorName} />}
      <View style={styles.group}>
        {renderTitle(t('Môi trường trung bình 7 ngày trước thu hoạch'))}
        {hasEnvironmentSnapshot(environment) ? (
          <>
            <StatRow label={t('Nhiệt độ')} value={formatReading(environment?.avg_temperature, '°C', 1)} />
            <StatRow label={t('Độ ẩm')} value={formatReading(environment?.avg_humidity, '%', 1)} />
            <StatRow label={t('Ánh sáng')} value={formatReading(environment?.avg_light_lux, ' lux', 1)} />
            <StatRow label="NH3" value={formatReading(environment?.avg_nh3_ppm, ' ppm', 1)} />
            <StatRow label="CO2" value={formatReading(environment?.avg_co2_ppm, ' ppm', 0)} />
          </>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa đủ dữ liệu môi trường lịch sử')}
          </Text>
        )}
      </View>
      <View style={styles.group}>
        {renderTitle(t('Đàn chim trung bình 30 ngày'))}
        {hasFlock ? (
          <>
            <StatRow label={t('Tỷ lệ chim về')} value={formatReading(returnRate, '%', 1)} />
            <StatRow label={t('Số lượng ước tính')} value={formatReading(population, '', 0)} />
          </>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có dữ liệu đếm chim')}
          </Text>
        )}
      </View>
      {run.product_images.length > 0 && (
        <View style={styles.group}>
          {renderTitle(t('Ảnh sản phẩm'))}
          <PhotoThumbnails photoUrls={run.product_images} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  snapshot: { gap: Spacing.lg },
  group: { gap: Spacing.sm },
  overline: { textTransform: 'uppercase', letterSpacing: 1 },
})
