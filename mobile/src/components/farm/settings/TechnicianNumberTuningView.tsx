import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Icon } from 'phosphor-react-native'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable, type SettingsTableColumn, type SettingsTableRow } from '@/components/farm/settings/SettingsTable'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatRuleRange, formatStoredNumber, type NumberRule } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

// Công tắc đi kèm các hệ số (bộ lọc đầu vào của bộ điều khiển fuzzy): kỹ thuật viên chỉ thấy Bật / Tắt
interface TechnicianTuningToggle {
  label: string
  caption?: string
  value: boolean | undefined
}

interface TechnicianNumberTuningViewProps<K extends string> {
  // Khoá duy nhất của mục trong trang, ví dụ "fuzzy:<zoneId>": giữ mở / thu gọn qua editor của trang
  id: string
  icon: Icon
  title: string
  subtitle: string
  scopeLabel: string
  footerNote?: string
  keys: readonly K[]
  rules: Record<K, NumberRule>
  values: Partial<Record<K, number>> | undefined
  getLabel: (key: K) => { label: string; unit: string }
  // Giá trị gốc của từng tham số: hiện "Mặc định: …" dưới tên để so sánh
  defaults?: Partial<Record<K, number>>
  toggle?: TechnicianTuningToggle
  editor: SectionEditor
  extra?: ReactNode
}

function getColumns(): SettingsTableColumn[] {
  return [
    { label: t('Tham số'), flex: 2 },
    { label: t('Giá trị'), align: 'right', flex: 1.2 },
    { label: t('Khoảng'), align: 'right' },
  ]
}

// Tên kèm đơn vị: "Chu kỳ điều khiển (giây)"
function getRowLabel(label: string, unit: string): string {
  return unit.trim() ? `${label} (${unit.trim()})` : label
}

// Dòng nhỏ "Mặc định: …" dưới tên tham số
function DefaultValueCaption({ defaultValue }: { defaultValue: number | undefined }) {
  const palette = usePalette()
  if (defaultValue === undefined) return null
  return (
    <Text variant="small" color={palette.textSecondary}>
      {t('Mặc định: {value}', { value: formatStoredNumber(defaultValue) })}
    </Text>
  )
}

// Bản riêng của kỹ thuật viên, chỉ xem, dựng lại phần xem của NumberTuningSection (04/12/2026, review PR: mỗi role một màn riêng):
// bảng Tham số · Giá trị · Khoảng và công tắc dạng Bật / Tắt; không có nút Sửa, ô khôi phục hay phần nhập — kỹ thuật viên chỉ đọc
// hệ số, tham số phát hiện, mức giảm (Report 3 §2.4)
export function TechnicianNumberTuningView<K extends string>(props: TechnicianNumberTuningViewProps<K>) {
  const { id, icon, title, subtitle, scopeLabel, footerNote, keys, rules, values, getLabel, defaults, toggle, editor, extra } =
    props
  const palette = usePalette()

  const rows: SettingsTableRow[] = keys.map(key => {
    const { label, unit } = getLabel(key)
    const rowLabel = getRowLabel(label, unit)
    const value = values?.[key]
    const valueText = value === undefined ? '_' : formatStoredNumber(value)
    return {
      id: key,
      cells: [
        { text: rowLabel, accessory: <DefaultValueCaption defaultValue={defaults?.[key]} /> },
        { text: valueText },
        { text: formatRuleRange(rules[key]), isMuted: true },
      ],
      accessibilityLabel: `${rowLabel}: ${valueText}`,
    }
  })

  return (
    <SettingsSection
      icon={icon}
      title={title}
      subtitle={subtitle}
      scopeLabel={scopeLabel}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
      isEditing={false}
      footerNote={footerNote}
    >
      <SettingsTable columns={getColumns()} rows={rows} />
      {toggle && (
        <View style={styles.toggleRow}>
          <View style={styles.flex}>
            <Text variant="body" color={palette.textSecondary}>
              {toggle.label}
            </Text>
            {toggle.caption ? (
              <Text variant="small" color={palette.textSecondary}>
                {toggle.caption}
              </Text>
            ) : null}
          </View>
          <Text variant="body" weight="semiBold">
            {toggle.value === undefined ? '_' : toggle.value ? t('Bật') : t('Tắt')}
          </Text>
        </View>
      )}
      {extra}
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingHorizontal: Spacing.md },
  flex: { flex: 1 },
})
