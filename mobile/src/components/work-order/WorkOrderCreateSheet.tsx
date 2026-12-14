import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon, CaretUpIcon, CheckIcon } from 'phosphor-react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { usePalette } from '@/hooks/theme/usePalette'
import { useCreateWorkOrder } from '@/hooks/work-order/useCreateWorkOrder'
import type { WorkOrder } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'
import {
  getRepairJobChoice,
  getRepairJobTitle,
  REPAIR_JOB_CAUSES,
  REPAIR_JOB_TITLES,
  type RepairJobChoice,
} from '@/utils/workOrder.utils'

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

// Dòng của danh sách việc cần làm: các việc hay gặp rồi "Việc khác" (tự nhập), như dropdown của web
const JOB_OPTIONS: { id: Exclude<RepairJobChoice, ''>; label: string }[] = [
  ...REPAIR_JOB_CAUSES.map(cause => ({ id: cause, label: REPAIR_JOB_TITLES[cause] })),
  { id: 'OTHER', label: 'Việc khác' },
]

// Chủ trại mở phiếu công việc sửa chữa bằng tay (OPS-FR-001) cho một nhà đã chọn trước: chọn việc cần làm từ danh sách như web
// ("Việc khác" thì tự nhập), mô tả. Như web, phải lọc tới một nhà mới tạo được phiếu. Backend giao cho kỹ thuật viên đang trực của
// nhà, nhà chưa có kỹ thuật viên thì chủ trại tự xử lý. Mở từ cảnh báo thì gắn cảnh báo
export function WorkOrderCreateSheet({ visible, houseId, prefill, onCreated, onClose }: WorkOrderCreateSheetProps) {
  const palette = usePalette()
  const housesQuery = useAllHouses()
  const farmsQuery = useFarms()
  const createWorkOrder = useCreateWorkOrder()
  // Mở từ cảnh báo: tiêu đề điền sẵn trùng danh sách thì chọn việc đó, khác thì vào "Việc khác"
  const [job, setJob] = useState<RepairJobChoice>(() => getRepairJobChoice(prefill.title).choice)
  const [otherTitle, setOtherTitle] = useState(() => getRepairJobChoice(prefill.title).otherTitle)
  const [isJobListOpen, setJobListOpen] = useState(false)
  const title = getRepairJobTitle(job, otherTitle)
  const jobLabel = JOB_OPTIONS.find(option => option.id === job)?.label
  const [description, setDescription] = useState('')
  const house = housesQuery.houses.find(item => item._id === houseId)
  const farms = farmsQuery.data?.data ?? []
  // Thuộc từ 2 farm thì ghi kèm tên farm để không nhầm nhà trùng tên
  const farmName = farms.length > 1 && house ? farms.find(farm => farm._id === house.farm_id)?.name : undefined
  const houseName = house ? (farmName ? `${farmName} · ${house.name}` : house.name) : housesQuery.isLoading ? t('Đang tải') : '_'
  const canSubmit = title !== ''

  const closeUnlessBusy = () => {
    if (!createWorkOrder.isPending) onClose()
  }

  const pickJob = (choice: Exclude<RepairJobChoice, ''>) => {
    setJob(choice)
    setJobListOpen(false)
  }

  const submit = () => {
    if (!canSubmit) return
    createWorkOrder.mutate(
      { houseId, title, description: description.trim(), alertId: prefill.alertId },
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
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Việc cần làm')}
        </Text>
        {/* Ô chọn mở danh sách ngay dưới, cùng kiểu ô "Thêm mục" của kế hoạch lắp đặt: không chồng thêm một bảng lên bảng này */}
        <View style={[styles.picker, { borderColor: palette.border }]}>
          <Pressable
            style={styles.pickerRow}
            onPress={() => setJobListOpen(isOpen => !isOpen)}
            disabled={createWorkOrder.isPending}
            accessibilityRole="button"
            accessibilityState={{ expanded: isJobListOpen }}
            accessibilityLabel={t('Việc cần làm: {job}', { job: jobLabel ? t(jobLabel) : t('Chưa chọn') })}
          >
            <Text variant="body" color={jobLabel ? palette.text : palette.textSecondary} style={styles.flex}>
              {jobLabel ? t(jobLabel) : t('Chọn việc cần làm')}
            </Text>
            {isJobListOpen ? (
              <CaretUpIcon size={16} color={palette.textSecondary} />
            ) : (
              <CaretDownIcon size={16} color={palette.textSecondary} />
            )}
          </Pressable>
          {isJobListOpen &&
            JOB_OPTIONS.map(option => (
              <Pressable
                key={option.id}
                style={[styles.pickerRow, { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
                onPress={() => pickJob(option.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: option.id === job }}
                accessibilityLabel={t(option.label)}
              >
                <Text variant="body" weight={option.id === job ? 'semiBold' : 'regular'} style={styles.flex}>
                  {t(option.label)}
                </Text>
                {option.id === job && <CheckIcon size={16} color={palette.text} weight="bold" />}
              </Pressable>
            ))}
        </View>
      </View>
      {job === 'OTHER' && (
        <TextField
          isOnSurface
          label={t('Việc khác')}
          showsTitle
          value={otherTitle}
          onChangeText={setOtherTitle}
          maxLength={TITLE_MAX_LENGTH}
          editable={!createWorkOrder.isPending}
        />
      )}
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
      <Button label={t('Mở phiếu')} onPress={submit} disabled={!canSubmit} loading={createWorkOrder.isPending} />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.sm },
  flex: { flex: 1 },
  picker: { borderWidth: BorderWidth.strong, borderRadius: Radius.md, overflow: 'hidden' },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
})
