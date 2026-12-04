import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { FilterChip } from '@/components/common/FilterChip'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useExpertActivityList } from '@/hooks/expert-activity/useExpertActivityList'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Farm } from '@/types'
import { EXPERT_ACTION_TYPES, getExpertActionLabel } from '@/utils/account.utils'
import { t } from '@/utils/i18n.utils'

// Dòng "Tất cả hành động" của bảng chọn loại; không trùng mã hành động nào
const ALL_ACTIONS = '__all__'

interface DecisionHistoryPanelProps {
  farms: Farm[]
  farm: Farm
  onSelectFarm: (farmId: string) => void
}

// Phần "Lịch sử quyết định" của màn Quyết định chuyên gia, như trang cùng tên của web (EXPERT-FR-009): hàng lọc Trang trại · Nhà (có
// Tất cả nhà), số bản ghi, lọc một loại hành động, rồi các quyết định của chuyên gia, gồm cả quyết định chủ trại làm thay khi trang
// trại chưa có chuyên gia (BR-22). Chạm một dòng xem đủ chi tiết
export function DecisionHistoryPanel({ farms, farm, onSelectFarm }: DecisionHistoryPanelProps) {
  const palette = usePalette()
  const houses = useOrderedHouses(farm._id).houses
  // null là tất cả nhà; chỉ lọc ở màn này, không đổi nhà nhớ chung với tab Trang trại
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  // null là tất cả hành động
  const [actionType, setActionType] = useState<string | null>(null)
  const [isTypeSheetOpen, setTypeSheetOpen] = useState(false)
  // Cùng khoá với danh sách bên dưới nên không tải thêm: chỉ đọc tổng số bản ghi của trang đầu
  const total = useExpertActivityList(farm._id, true, actionType ?? undefined, house?._id).data?.pages[0]?.meta?.total

  return (
    <>
      <FarmHouseFilterBar
        farms={farms}
        farm={farm}
        onSelectFarm={farmId => {
          setPickedHouseId(null)
          onSelectFarm(farmId)
        }}
        houses={houses}
        house={house}
        onSelectHouse={setPickedHouseId}
        allHouses={{ label: t('Tất cả nhà'), onSelect: () => setPickedHouseId(null) }}
      />
      <Card style={styles.filterCard}>
        {total !== undefined && (
          <Text variant="small" color={palette.textSecondary}>
            {t('{n} bản ghi', { n: total })}
          </Text>
        )}
        <View style={styles.filterRow}>
          <FilterChip
            label={actionType ? getExpertActionLabel(actionType) : t('Tất cả hành động')}
            onPress={() => setTypeSheetOpen(true)}
            placement="card"
            accessibilityLabel={t('Lọc theo loại hành động')}
          />
          {actionType && <Button label={t('Xoá lọc')} variant="link" onPress={() => setActionType(null)} />}
        </View>
      </Card>
      <ExpertDecisionList farmId={farm._id} enabled actionType={actionType ?? undefined} houseId={house?._id} />
      <OptionSheet
        visible={isTypeSheetOpen}
        title={t('Loại hành động')}
        options={[
          { id: ALL_ACTIONS, label: t('Tất cả hành động') },
          ...EXPERT_ACTION_TYPES.map(type => ({ id: type, label: getExpertActionLabel(type) })),
        ]}
        selectedId={actionType ?? ALL_ACTIONS}
        onSelect={id => {
          setTypeSheetOpen(false)
          setActionType(id === ALL_ACTIONS ? null : id)
        }}
        onClose={() => setTypeSheetOpen(false)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  filterCard: { gap: Spacing.sm },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
})
