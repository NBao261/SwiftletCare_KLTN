import { StyleSheet } from 'react-native'
import type { Icon } from 'phosphor-react-native'
import { CappedList } from '@/components/common/CappedList'
import { ActivityFilterRow } from '@/components/profile/ActivityFilterRow'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { t } from '@/utils/i18n.utils'

const LIST_SKELETON_HEIGHT = 160

// Một dòng của danh sách: thay đổi tham số hoặc gợi ý hệ số
export interface ActivityStatusRow {
  id: string
  icon: Icon
  label: string
  value: string
  caption: string
  details: string[]
  onPress: () => void
}

interface ActivityStatusPanelProps {
  statusLabel: string
  onOpenStatus: () => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  emptyText: string
  rows: ActivityStatusRow[]
}

// Tab Tham số / Hệ số của màn Hoạt động chuyên gia: hàng lọc trạng thái, rồi đang tải, lỗi, trống hoặc danh sách. Hiện đủ; nhiều dòng
// thì khung cố định cuộn bên trong, không có nút "Xem thêm" (user, 02/12/2026)
export function ActivityStatusPanel(props: ActivityStatusPanelProps) {
  const { statusLabel, onOpenStatus, isLoading, isError, onRetry, emptyText, rows } = props
  const hasCount = !isLoading && !isError

  const renderBody = () => {
    if (isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
    if (isError) {
      return <EmptyState message={t('Không tải được hoạt động chuyên gia')} actionLabel={t('Thử lại')} onAction={onRetry} />
    }
    if (rows.length === 0) return <EmptyState message={emptyText} />
    return (
      <Card style={styles.listCard}>
        <CappedList
          cardPaddingVertical={Spacing.xs}
          emptyText=""
          rows={rows.map((row, index) => (
            <ProfileRow
              key={row.id}
              icon={row.icon}
              label={row.label}
              value={row.value}
              caption={row.caption}
              details={row.details}
              onPress={row.onPress}
              hasDivider={index < rows.length - 1}
            />
          ))}
        />
      </Card>
    )
  }

  return (
    <>
      <ActivityFilterRow
        countText={hasCount ? t('{count} mục', { count: rows.length }) : ''}
        filterLabel={statusLabel}
        onOpenFilter={onOpenStatus}
      />
      {renderBody()}
    </>
  )
}

const styles = StyleSheet.create({
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  listCard: { paddingVertical: Spacing.xs, overflow: 'hidden' },
})
