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
import { useExpertActivityOfFarms } from '@/hooks/expert-activity/useExpertActivityOfFarms'
import { useFarms } from '@/hooks/farm/useFarms'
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
import { t } from '@/utils/i18n.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'

const LIST_SKELETON_HEIGHT = 160

interface ExpertDecisionListProps {
  farmId: string
  enabled: boolean
  // Quyết định mà thông báo đang xem nói tới (ref.id của thông báo expert_decision): dòng đó ghi "Thông báo này"
  highlightedId?: string
  // Chỉ một loại quyết định (lọc "Loại" ở màn Hoạt động chuyên gia); không truyền là mọi loại
  actionType?: string
  // Chỉ vài quyết định mới nhất (khối Hoạt động chuyên gia ở Trang chủ chủ trại): không tự tải hết các trang
  maxRows?: number
  // Chỉ một nhà (lọc Nhà ở màn Hoạt động chuyên gia của chủ trại); không truyền là mọi nhà
  houseId?: string
  // Nhiều farm cùng lúc (màn Hoạt động chuyên gia của chủ trại, mặc định "Tất cả trang trại"): thay farmId, tải đủ mọi trang của từng farm
  farmIds?: string[]
  // Ghi tên trang trại trước nhà › khu vực (đang xem nhiều farm)
  showsFarmName?: boolean
}

// Lịch sử quyết định của chuyên gia trên farm (EXPERT-FR-009, GET /expert-activity — gồm cả quyết định chủ trại làm thay khi
// farm chưa có chuyên gia, BR-22), mới nhất trước, tải thêm theo trang. Dùng ở màn Hoạt động chuyên gia và dưới chi tiết thông báo
export function ExpertDecisionList({
  farmId,
  enabled,
  highlightedId,
  actionType,
  maxRows,
  houseId,
  farmIds,
  showsFarmName = false,
}: ExpertDecisionListProps) {
  const directory = useZoneDirectory()
  const isMultiFarm = farmIds !== undefined
  const decisionsQuery = useExpertActivityList(farmId, enabled && !isMultiFarm, actionType, houseId)
  const farmsDecisions = useExpertActivityOfFarms(farmIds ?? [], enabled && isMultiFarm, actionType, houseId)
  const farmNameById = new Map((useFarms().data?.data ?? []).map(farm => [farm._id, farm.name]))
  // Hiện đủ mọi quyết định, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp, cả màn cuộn — trừ khi chỉ cần
  // vài dòng mới nhất (maxRows)
  useLoadAllPages(decisionsQuery, enabled && !isMultiFarm && maxRows === undefined)
  // Quyết định đang mở trong bảng chi tiết; null là bảng đóng
  const [openedDetail, setOpenedDetail] = useState<ActivityDetail | null>(null)

  // Nơi áp dụng: nhà › khu vực, tra tên từ danh sách đã tải; không có thì bỏ
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const house = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    const farmName = showsFarmName && house ? farmNameById.get(house.farm_id) : undefined
    return [farmName, house?.name, zone?.name].filter(Boolean).join(' › ')
  }

  // Danh sách gọn: giờ đứng đầu dòng phụ để không bị tên nhà dài đẩy mất, chi tiết chỉ vài dòng đầu; bấm để xem đủ
  const renderDecision = (entry: ExpertActivityEntry, index: number, total: number) => {
    const scopeText = getScopeText(entry.zone_id, entry.house_id)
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

  const activeQuery = isMultiFarm ? farmsDecisions : decisionsQuery
  if (activeQuery.isLoading) return <Skeleton width="100%" height={LIST_SKELETON_HEIGHT} radius={Radius.lg} />
  if (activeQuery.isError) {
    return (
      <EmptyState
        message={t('Không tải được hoạt động chuyên gia')}
        actionLabel={t('Thử lại')}
        onAction={() => void activeQuery.refetch()}
      />
    )
  }
  const allEntries = isMultiFarm ? farmsDecisions.entries : flattenUniquePages(decisionsQuery.data?.pages)
  const entries = maxRows === undefined ? allEntries : allEntries.slice(0, maxRows)
  if (entries.length === 0) return <EmptyState message={t('Chưa có quyết định nào của chuyên gia')} />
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
