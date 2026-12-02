import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CaretDownIcon, CaretUpIcon } from 'phosphor-react-native'
import { ReportTab } from '@/components/analytics/ReportTab'
import { WeeklyHealthCard } from '@/components/analytics/WeeklyHealthCard'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { t } from '@/utils/i18n.utils'

interface ReportsSectionProps {
  scope: AnalyticsScope
}

// Mục "Báo cáo sức khoẻ": thẻ báo cáo tuần mới nhất như web ở trên; danh sách mọi báo cáo (ngày, tuần, tháng, theo yêu cầu,
// viết kết luận) gập sẵn bên dưới để màn không dài, mở sẵn khi đi tới từ thông báo một báo cáo cụ thể
export function ReportsSection({ scope }: ReportsSectionProps) {
  const [isListOpen, setListOpen] = useState(Boolean(scope.reportId))
  const house = scope.house
  const zone = scope.focusZone
  if (!house) return null

  return (
    <View style={styles.stack}>
      {zone ? (
        <WeeklyHealthCard houseId={house._id} zoneId={zone._id} />
      ) : (
        <EmptyState message={t('Nhà chưa có khu vực')} />
      )}
      <Button
        label={isListOpen ? t('Ẩn danh sách báo cáo') : t('Xem mọi báo cáo (ngày, tuần, tháng)')}
        variant="secondary"
        size="md"
        trailingIcon={isListOpen ? CaretUpIcon : CaretDownIcon}
        onPress={() => setListOpen(current => !current)}
      />
      {/* key theo báo cáo được mở để loại kỳ và báo cáo mở đặt lại khi mở báo cáo khác */}
      {isListOpen && <ReportTab key={scope.reportId ?? 'reports'} farm={scope.farm} house={house} reportId={scope.reportId} />}
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.md },
})
