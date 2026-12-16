import { PrinterIcon, QrCodeIcon } from 'phosphor-react-native'
import { StyleSheet } from 'react-native'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { usePrintFloorCode } from '@/hooks/farm/usePrintFloorCode'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Zone } from '@/types'
import { t } from '@/utils/i18n.utils'

interface FloorCodeSectionProps {
  zone: Zone
  houseName: string
  editor: SectionEditor
  // Không mở được hộp in: màn hiện câu báo
  onError: (message: string) => void
}

// Mục "Mã QR tầng" ở tab Khu vực của Cài đặt nhà, cho chủ trại (như "In mã QR tầng" ở trang khu vực của web): in nhãn 60 × 32 mm
// chỉ chứa mã khu vực để dán ở tầng; quét nhãn khi thiết lập hay dời bộ điều khiển để chọn đúng tầng (FARM-FR-011). Mục này không
// sửa tại chỗ nên chỉ cần id mở / thu riêng
export function FloorCodeSection({ zone, houseName, editor, onError }: FloorCodeSectionProps) {
  const palette = usePalette()
  const printer = usePrintFloorCode()
  const id = `floor-code:${zone._id}`

  const print = async () => {
    const isOpened = await printer.print(zone, houseName)
    if (!isOpened) onError(t('Không mở được hộp in. Hãy thử lại'))
  }

  return (
    <SettingsSection
      icon={QrCodeIcon}
      title={t('Mã QR tầng')}
      subtitle={t('Dán ở tầng để quét khi thiết lập bộ điều khiển')}
      scopeLabel={zone.name}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
    >
      <Text variant="small" color={palette.textSecondary}>
        {t(
          'Nhãn chỉ chứa mã của khu vực này, không cho quyền gì. Khi thiết lập hay dời bộ điều khiển, quét nhãn để chọn đúng tầng.',
        )}
      </Text>
      <Button
        variant="outline"
        size="sm"
        label={t('In mã QR tầng')}
        trailingIcon={PrinterIcon}
        onPress={print}
        loading={printer.isPrinting}
        style={styles.button}
      />
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start' },
})
