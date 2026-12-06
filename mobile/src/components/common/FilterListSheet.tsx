import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretLeftIcon, CaretRightIcon, CheckIcon } from 'phosphor-react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

export interface FilterListOption {
  id: string
  label: string
  // Dòng nhỏ dưới tên (ví dụ tên trang trại của nhà khi xem mọi trang trại)
  caption?: string
  // Số bên phải dòng, trước ✓ (ví dụ số cảnh báo của loại đó); không truyền thì không hiện
  value?: string
}

export interface FilterListField {
  key: string
  title: string
  // Giá trị đang chọn, ghi bên phải dòng tiêu chí
  value: string
  // Đang lọc (không phải "Tất cả"): giá trị chữ Ink, không thì xám
  isActive: boolean
  options: FilterListOption[]
  selectedId: string
  onSelect: (id: string) => void
}

interface FilterListSheetProps {
  visible: boolean
  onClose: () => void
  fields: FilterListField[]
  // Có bộ lọc đang bật thì cuối bảng có nút "Xoá lọc"
  hasFilter: boolean
  onClear: () => void
  // Phần thêm dưới danh sách tiêu chí (ví dụ tỷ lệ xác nhận đúng của chuyên gia)
  footer?: ReactNode
}

/** Bảng lọc hai bước trong cùng một bảng, không chồng bảng (user, 05/12/2026 — màn Cảnh báo của cả ba vai trò): bước đầu mỗi tiêu chí
 * một dòng, giá trị đang chọn bên phải (xuống dòng khi dài); chạm một dòng mở danh sách lựa chọn của nó (chữ hiện đủ, ✓ ở lựa chọn đang
 * chọn), chọn xong về bước đầu. Cuối bảng "Xoá lọc" (khi đang lọc) và "Xong" */
export function FilterListSheet({ visible, onClose, fields, hasFilter, onClear, footer }: FilterListSheetProps) {
  const palette = usePalette()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const openField = fields.find(field => field.key === openKey)

  const close = () => {
    setOpenKey(null)
    onClose()
  }
  const dividerStyle = { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }

  if (openField) {
    return (
      <BottomSheet visible={visible} onClose={close}>
        <Pressable
          style={styles.backRow}
          onPress={() => setOpenKey(null)}
          hitSlop={Spacing.sm}
          accessibilityRole="button"
          accessibilityLabel={t('Quay lại bộ lọc')}
        >
          <CaretLeftIcon size={20} color={palette.text} weight="bold" />
          <Text variant="heading" style={styles.flex}>
            {openField.title}
          </Text>
        </Pressable>
        <View>
          {openField.options.map((option, index) => {
            const isSelected = option.id === openField.selectedId
            return (
              <Pressable
                key={option.id}
                style={[styles.row, index > 0 && dividerStyle]}
                onPress={() => {
                  openField.onSelect(option.id)
                  setOpenKey(null)
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={[option.label, option.value, option.caption].filter(Boolean).join(', ')}
              >
                <View style={styles.flex}>
                  <Text variant="body" weight={isSelected ? 'semiBold' : 'regular'}>
                    {option.label}
                  </Text>
                  {option.caption && (
                    <Text variant="small" color={palette.textSecondary}>
                      {option.caption}
                    </Text>
                  )}
                </View>
                {option.value !== undefined && (
                  <Text variant="body" weight="semiBold" color={palette.textSecondary}>
                    {option.value}
                  </Text>
                )}
                {isSelected && <CheckIcon size={20} color={palette.text} weight="bold" />}
              </Pressable>
            )
          })}
        </View>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet visible={visible} onClose={close}>
      <Text variant="heading">{t('Bộ lọc')}</Text>
      <View>
        {fields.map((field, index) => (
          <Pressable
            key={field.key}
            style={[styles.row, index > 0 && dividerStyle]}
            onPress={() => setOpenKey(field.key)}
            accessibilityRole="button"
            accessibilityLabel={t('{label}: {value}, bấm để đổi', { label: field.title, value: field.value })}
          >
            <Text variant="body" style={styles.fieldTitle}>
              {field.title}
            </Text>
            <Text
              variant="body"
              weight="semiBold"
              color={field.isActive ? palette.text : palette.textSecondary}
              style={styles.fieldValue}
            >
              {field.value}
            </Text>
            <CaretRightIcon size={16} color={palette.textSecondary} />
          </Pressable>
        ))}
      </View>
      {footer}
      <View style={styles.actions}>
        {hasFilter && <Button label={t('Xoá lọc')} variant="outline" onPress={onClear} style={styles.flex} />}
        <Button label={t('Xong')} onPress={close} style={styles.flex} />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  // Dòng cao tối thiểu 52, đủ vùng chạm 44 (MOBILE_GUIDE 3.7)
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 52, paddingVertical: Spacing.sm },
  fieldTitle: { flexShrink: 0 },
  // Giá trị đang chọn bên phải, xuống dòng khi dài thay vì cắt "…"
  fieldValue: { flex: 1, textAlign: 'right' },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
