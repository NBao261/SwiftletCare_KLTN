import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { usePalette } from '@/hooks/theme/usePalette'
import { useCreateWorkOrder } from '@/hooks/work-order/useCreateWorkOrder'
import type { WorkOrder } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'

// Tiêu đề tối đa 200, mô tả tối đa 2000 ký tự (Report 3 §4.5)
const TITLE_MAX_LENGTH = 200
const DESCRIPTION_MAX_LENGTH = 2000

// Mở từ một cảnh báo: gắn cảnh báo và điền sẵn tiêu đề theo loại cảnh báo
export interface WorkOrderCreatePrefill {
  alertId?: string
  title?: string
}

interface WorkOrderCreateSheetProps {
  visible: boolean
  // Nhà của phiếu, không đổi trong sheet: nhà đang lọc ở danh sách, hoặc nhà của cảnh báo
  houseId: string
  prefill: WorkOrderCreatePrefill
  onCreated: (workOrder: WorkOrder) => void
  onClose: () => void
}

// Chủ trại mở phiếu công việc sửa chữa bằng tay (OPS-FR-001) cho một nhà đã chọn trước: tiêu đề, mô tả. Như web, phải lọc tới một nhà
// mới tạo được phiếu. Backend giao cho kỹ thuật viên đang trực của nhà, nhà chưa có kỹ thuật viên thì chủ trại tự xử lý. Mở từ cảnh
// báo thì gắn cảnh báo
export function WorkOrderCreateSheet({ visible, houseId, prefill, onCreated, onClose }: WorkOrderCreateSheetProps) {
  const palette = usePalette()
  const housesQuery = useAllHouses()
  const farmsQuery = useFarms()
  const createWorkOrder = useCreateWorkOrder()
  const [title, setTitle] = useState(prefill.title ?? '')
  const [description, setDescription] = useState('')
  const house = housesQuery.houses.find(item => item._id === houseId)
  const farms = farmsQuery.data?.data ?? []
  // Thuộc từ 2 farm thì ghi kèm tên farm để không nhầm nhà trùng tên
  const farmName = farms.length > 1 && house ? farms.find(farm => farm._id === house.farm_id)?.name : undefined
  const houseName = house ? (farmName ? `${farmName} · ${house.name}` : house.name) : housesQuery.isLoading ? t('Đang tải') : '_'
  const canSubmit = title.trim() !== ''

  const closeUnlessBusy = () => {
    if (!createWorkOrder.isPending) onClose()
  }

  const submit = () => {
    if (!canSubmit) return
    createWorkOrder.mutate(
      { houseId, title: title.trim(), description: description.trim(), alertId: prefill.alertId },
      { onSuccess: onCreated },
    )
  }

  const error = createWorkOrder.error
    ? getSettingsErrorMessage(createWorkOrder.error, { 409: t('Cảnh báo này đã có phiếu công việc đang mở') })
    : null

  return (
    <BottomSheet visible={visible} onClose={closeUnlessBusy}>
      <Text variant="heading">{t('Mở phiếu công việc')}</Text>
      <Text variant="small" color={palette.textSecondary}>
        {t('Phiếu giao cho kỹ thuật viên đang trực của nhà; nhà chưa có kỹ thuật viên thì chủ trại tự xử lý.')}
      </Text>
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Nhà yến')}
        </Text>
        <Text variant="body" weight="semiBold">
          {houseName}
        </Text>
      </View>
      <TextField
        isOnSurface
        label={t('Tiêu đề')}
        showsTitle
        value={title}
        onChangeText={setTitle}
        maxLength={TITLE_MAX_LENGTH}
        editable={!createWorkOrder.isPending}
      />
      <TextField
        isOnSurface
        label={t('Mô tả việc cần làm (không bắt buộc)')}
        showsTitle
        value={description}
        onChangeText={setDescription}
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        editable={!createWorkOrder.isPending}
      />
      <FormMessage message={error} />
      <Button
        label={t('Mở phiếu')}
        onPress={submit}
        disabled={!canSubmit}
        loading={createWorkOrder.isPending}
      />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.sm },
})
