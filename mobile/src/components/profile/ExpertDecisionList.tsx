import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { GavelIcon, PencilSimpleIcon } from 'phosphor-react-native'
import { ActivityDetailSheet } from '@/components/profile/ActivityDetailSheet'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useExpertActivityList } from '@/hooks/expert-activity/useExpertActivityList'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import type { ExpertActivityEntry } from '@/types'
import {
  type ActivityDetail,
  buildDecisionDetail,
  getDecisionActorText,
  getDecisionLines,
  getDetailPreview,
  getExpertActionLabel,
} from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getPlaceText } from '@/utils/expertDecision.utils'
import { t } from '@/utils/i18n.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'

const LIST_SKELETON_HEIGHT = 160

interface ExpertDecisionListProps {
  farmId: string
  enabled: boolean
  // Quyết định mà thông báo đang xem nói tới (ref.id của thông báo expert_decision): dòng đó ghi "Thông báo này"
  highlightedId?: string
  // Chỉ một loại quyết định (lọc "Loại" ở màn Hoạt động chuyên gia, "Tất cả hành động" ở màn Quyết định chuyên gia); không truyền là
  // mọi loại
  actionType?: string
  // Chỉ quyết định ở một nhà (lọc Nhà ở màn Quyết định chuyên gia của chủ trại); không truyền là mọi nhà
  houseId?: string
}

// Lịch sử quyết định của chuyên gia trên farm (EXPERT-FR-009, GET /expert-activity — gồm cả quyết định chủ trại làm thay khi
// farm chưa có chuyên gia, BR-22), mới nhất trước, tải thêm theo trang; chữ như trang Lịch sử quyết định của web. Dùng ở màn Hoạt động
// chuyên gia, màn Quyết định chuyên gia của chủ trại và dưới chi tiết thông báo
export function ExpertDecisionList({ farmId, enabled, highlightedId, actionType, houseId }: ExpertDecisionListProps) {
  const directory = useZoneDirectory()
  const decisionsQuery = useExpertActivityList(farmId, enabled, actionType, houseId)
  // Hiện đủ mọi quyết định, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp, cả màn cuộn
  useLoadAllPages(decisionsQuery, enabled)
  // Quyết định đang mở trong bảng chi tiết; null là bảng đóng
  const [openedDetail, setOpenedDetail] = useState<ActivityDetail | null>(null)

  // Danh sách gọn: giờ đứng đầu dòng phụ để không bị tên nhà dài đẩy mất, chi tiết chỉ vài dòng đầu; bấm để xem đủ
  const renderDecision = (entry: ExpertActivityEntry, index: number, total: number) => {
    // Nơi áp dụng như cột Vị trí của web: "Nhà · Zone" hoặc chỉ nhà; không tra được tên thì bỏ dòng
    const scopeText = getPlaceText({ zoneId: entry.zone_id, houseId: entry.house_id }, directory) ?? ''
    return (
      <ProfileRow
        key={entry._id}
        icon={entry.action === 'ALERT_VERDICT_SET' ? GavelIcon : PencilSimpleIcon}
        label={getExpertActionLabel(entry.action)}
        value={entry._id === highlightedId ? t('Thông báo này') : undefined}
        caption={[`${formatDateTime(entry.created_at)} · ${getDecisionActorText(entry)}`, scopeText].filter(Boolean).join('\n')}
        details={getDetailPreview(getDecisionLines(entry))}
        onPress={() => setOpenedDetail(buildDecisionDetail(entry, scopeText))}
        hasDivider={index < total - 1}
      />
    )
  }

  if (decisionsQuery.isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
  if (decisionsQuery.isError) {
    return (
      <EmptyState
        message={t('Không tải được lịch sử quyết định')}
        actionLabel={t('Thử lại')}
        onAction={() => decisionsQuery.refetch()}
      />
    )
  }
  const entries = flattenUniquePages(decisionsQuery.data?.pages)
  if (entries.length === 0) {
    return (
      <EmptyState
        message={actionType || houseId ? t('Không có bản ghi nào khớp bộ lọc.') : t('Chưa có bản ghi hoạt động nào.')}
      />
    )
  }
  return (
    <>
      <Card style={styles.listCard}>{entries.map((entry, index) => renderDecision(entry, index, entries.length))}</Card>
      {openedDetail && <ActivityDetailSheet detail={openedDetail} onClose={() => setOpenedDetail(null)} />}
    </>
  )
}

const styles = StyleSheet.create({
  listCard: { paddingVertical: Spacing.xs },
})
