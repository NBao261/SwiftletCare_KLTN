import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon, XIcon } from 'phosphor-react-native'
import { OptionSheet, type SheetOption } from '@/components/farm/OptionSheet'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Mỗi ô cao tối thiểu 48: một dòng tên, đủ vùng chạm 44 (MOBILE_GUIDE 3.7)
const FIELD_MIN_HEIGHT = 48

export interface ScopeFilterField {
  key: string
  // Tên ô cho trình đọc màn hình, ví dụ "Trang trại đang xem" — không hiện trên ô (user, 05/12/2026: bỏ dòng chữ nhỏ)
  label: string
  // Tên đang chọn, đậm ở dưới
  value: string
  // Tiêu đề bảng chọn
  sheetTitle: string
  options: SheetOption[]
  selectedId?: string
  onSelect: (id: string) => void
  // Ô không bấm được (chưa có gì để chọn): không có ▾
  disabled?: boolean
}

// Một ô của hàng lọc: tên đang chọn đậm và ▾ bên phải; nhãn ô chỉ đọc cho trình đọc màn hình
function ScopeField({ field, onPress }: { field: ScopeFilterField; onPress?: () => void }) {
  const palette = usePalette()

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={styles.field}
      accessibilityRole="button"
      accessibilityState={{ disabled: !onPress }}
      accessibilityLabel={
        onPress ? t('{label}: {value}, bấm để đổi', { label: field.label, value: field.value }) : `${field.label}: ${field.value}`
      }
    >
      <Text
        variant="body"
        weight="semiBold"
        numberOfLines={1}
        color={onPress ? palette.text : palette.textSecondary}
        style={styles.fieldTexts}
      >
        {field.value}
      </Text>
      {onPress && <CaretDownIcon size={14} color={palette.text} weight="bold" />}
    </Pressable>
  )
}

interface ScopeFilterBarProps {
  fields: ScopeFilterField[]
  // Có truyền thì cuối hàng có nút ✕ xoá lọc (tab Cảnh báo của kỹ thuật viên); không truyền thì không có nút
  onClear?: () => void
}

// Hàng lọc phạm vi dùng chung (như bộ lọc phạm vi của web): một khung trắng chia đều các ô bằng vạch mảnh, mỗi ô mở một bảng chọn.
// Hai ô Trang trại · Nhà ở Sức khoẻ và báo cáo, Thu hoạch, Phiếu công việc…; ba ô Trang trại · Nhà · Khu vực ở tab Cảnh báo
export function ScopeFilterBar({ fields, onClear }: ScopeFilterBarProps) {
  const palette = usePalette()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const openField = fields.find(field => field.key === openKey)

  return (
    <>
      <View style={[styles.bar, { backgroundColor: palette.surface }]}>
        {fields.map((field, index) => (
          <View key={field.key} style={styles.cell}>
            {index > 0 && <View style={[styles.divider, { backgroundColor: palette.divider }]} />}
            <ScopeField field={field} onPress={field.disabled ? undefined : () => setOpenKey(field.key)} />
          </View>
        ))}
        {onClear && (
          <View style={styles.clearCell}>
            <View style={[styles.divider, { backgroundColor: palette.divider }]} />
            <Pressable onPress={onClear} style={styles.clear} accessibilityRole="button" accessibilityLabel={t('Xoá lọc')}>
              <XIcon size={16} color={palette.text} weight="bold" />
            </Pressable>
          </View>
        )}
      </View>
      <OptionSheet
        visible={openField !== undefined}
        title={openField?.sheetTitle ?? ''}
        options={openField?.options ?? []}
        selectedId={openField?.selectedId}
        onSelect={id => {
          setOpenKey(null)
          openField?.onSelect(id)
        }}
        onClose={() => setOpenKey(null)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'stretch', borderRadius: Radius.lg, overflow: 'hidden' },
  cell: { flex: 1, flexDirection: 'row', minWidth: 0 },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: FIELD_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fieldTexts: { flex: 1, minWidth: 0 },
  divider: { width: BorderWidth.hairline, marginVertical: Spacing.md },
  clearCell: { flexDirection: 'row' },
  // Vùng chạm 48 × 48, đủ 44 (MOBILE_GUIDE 3.7)
  clear: { width: 48, minHeight: FIELD_MIN_HEIGHT, alignItems: 'center', justifyContent: 'center' },
})
