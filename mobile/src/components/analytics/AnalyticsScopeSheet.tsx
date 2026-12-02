import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Danh sách nhà cao cố định khoảng 4 nhà, farm nhiều nhà hơn thì cuộn
const HOUSE_ROWS = 4
const ZONE_SKELETON_HEIGHT = 36

interface AnalyticsScopeSheetProps {
  scope: AnalyticsScope
  visible: boolean
  onClose: () => void
  // So sánh nhà: chỉ chọn trang trại (so sánh mọi nhà của farm), không chọn nhà và Zone — như web khoá ô nhà ở tab này
  isFarmOnly?: boolean
}

// Bộ chọn phạm vi như khung lọc Farm › Nhà › Zone của web, gọn trong một sheet: chip trang trại (thuộc từ 2 farm),
// danh sách nhà của farm đó, chip Zone của nhà đang chọn. Chạm nhà đổi ngay và giữ sheet để chọn Zone; chạm Zone thì đóng.
// Ở So sánh nhà chỉ là danh sách trang trại: chạm một farm thì so sánh mọi nhà của farm đó
export function AnalyticsScopeSheet({ scope, visible, onClose, isFarmOnly = false }: AnalyticsScopeSheetProps) {
  const palette = usePalette()
  const currentFarmId = scope.farm?._id ?? null
  // Farm đang liệt kê nhà: chưa chạm chip farm thì là farm của nhà đang xem; đóng sheet thì quên lựa chọn
  const [pickedFarmId, setPickedFarmId] = useState<string | null>(null)
  const farmId = pickedFarmId ?? currentFarmId
  const close = () => {
    setPickedFarmId(null)
    onClose()
  }

  // Farm có nhà mới làm chip (farm chưa có nhà thì không có gì để chọn)
  const farmIdsWithHouses = new Set(scope.houseChoices.map(choice => choice.house.farm_id))
  const farms = scope.farms.filter(item => farmIdsWithHouses.has(item._id))
  const houseChoices = scope.houseChoices.filter(choice => choice.house.farm_id === farmId)
  const isCurrentFarm = farmId === currentFarmId

  if (isFarmOnly) {
    return (
      <OptionSheet
        visible={visible}
        title={t('Chọn trang trại để so sánh')}
        options={scope.farms.map(item => ({
          id: item._id,
          label: item.name,
          caption: t('{count} nhà yến', {
            count: scope.houseChoices.filter(choice => choice.house.farm_id === item._id).length,
          }),
        }))}
        selectedId={currentFarmId ?? undefined}
        onSelect={nextFarmId => {
          scope.selectFarm(nextFarmId)
          close()
        }}
        onClose={close}
      />
    )
  }

  return (
    <OptionSheet
      visible={visible}
      title={t('Chọn phạm vi phân tích')}
      visibleRows={HOUSE_ROWS}
      header={
        <View style={styles.block}>
          {farms.length > 1 && (
            <>
              <Text variant="small" color={palette.textSecondary}>
                {t('Trang trại')}
              </Text>
              <ChoiceChips
                options={farms.map(item => ({ id: item._id, label: item.name }))}
                selectedId={farmId}
                onSelect={setPickedFarmId}
                placement="card"
                accessibilityLabel={t('Chọn trang trại')}
              />
            </>
          )}
          <Text variant="small" color={palette.textSecondary}>
            {t('Nhà yến')}
          </Text>
        </View>
      }
      options={houseChoices.map(choice => ({
        id: choice.house._id,
        label: choice.house.name,
        // Nhà ghim lên đầu như tab Trang trại, ghi "Đã ghim"
        caption: choice.isPinned ? t('Đã ghim') : undefined,
      }))}
      selectedId={scope.house?._id}
      onSelect={scope.selectHouse}
      onClose={close}
      footer={
        <View style={styles.block}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Zone')}
          </Text>
          {!isCurrentFarm ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Chọn một nhà ở trên để thấy các Zone của nhà đó.')}
            </Text>
          ) : scope.isZonesLoading ? (
            <Skeleton width="60%" height={ZONE_SKELETON_HEIGHT} radius={Radius.full} />
          ) : scope.zones.length === 0 ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Nhà chưa có khu vực')}
            </Text>
          ) : (
            <ChoiceChips
              options={scope.zones.map(zone => ({ id: zone._id, label: zone.name }))}
              selectedId={scope.focusZone?._id ?? null}
              onSelect={zoneId => {
                scope.selectZone(zoneId)
                close()
              }}
              placement="card"
              accessibilityLabel={t('Chọn Zone')}
            />
          )}
          <Button label={t('Xong')} variant="secondary" size="md" onPress={close} />
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm, paddingTop: Spacing.sm },
})
