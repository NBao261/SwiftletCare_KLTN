import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House } from '@/types'
import { t } from '@/utils/i18n.utils'

interface ApplyProfileSheetProps {
  visible: boolean
  profileName: string
  // Nhà của farm có hồ sơ
  houses: House[]
  isApplying: boolean
  error: string | null
  onApply: (houseIds: string[]) => void
  onClose: () => void
}

// Chủ trại áp hồ sơ đã duyệt cho các nhà (EXPERT-FR-015): bật nhà cần áp (một nút "Chọn tất cả" cho nhanh), rồi áp một lần; mọi khu
// vực của các nhà nhận giá trị của hồ sơ và một phiên bản cấu hình mới
export function ApplyProfileSheet({ visible, profileName, houses, isApplying, error, onApply, onClose }: ApplyProfileSheetProps) {
  const palette = usePalette()
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const isAllSelected = houses.length > 0 && selectedIds.size === houses.length

  const toggle = (houseId: string, isOn: boolean) =>
    setSelectedIds(current => {
      const next = new Set(current)
      if (isOn) next.add(houseId)
      else next.delete(houseId)
      return next
    })

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="heading">{t('Áp hồ sơ cho nhà')}</Text>
      <Text variant="small" color={palette.textSecondary}>
        {t('Mọi khu vực của nhà được chọn nhận giá trị của hồ sơ "{name}" và gửi xuống bộ điều khiển.', { name: profileName })}
      </Text>
      <Button
        label={isAllSelected ? t('Bỏ chọn tất cả') : t('Chọn tất cả')}
        variant="link"
        onPress={() => setSelectedIds(isAllSelected ? new Set() : new Set(houses.map(house => house._id)))}
        style={styles.start}
      />
      <View>
        {houses.map((house, index) => (
          <View
            key={house._id}
            style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
          >
            <Text variant="body" style={styles.flex}>
              {house.name}
            </Text>
            <Switch
              value={selectedIds.has(house._id)}
              onValueChange={value => toggle(house._id, value)}
              accessibilityLabel={t('Áp cho {house}', { house: house.name })}
            />
          </View>
        ))}
      </View>
      <FormMessage message={error} />
      <Button
        label={selectedIds.size > 0 ? t('Áp cho {count} nhà', { count: selectedIds.size }) : t('Chọn nhà để áp')}
        onPress={() => onApply([...selectedIds])}
        disabled={selectedIds.size === 0}
        loading={isApplying}
      />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  start: { alignSelf: 'flex-start' },
  flex: { flex: 1 },
})
