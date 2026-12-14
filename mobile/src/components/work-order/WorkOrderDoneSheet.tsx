import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { PhotoCaptureField } from '@/components/common/PhotoCaptureField'
import { VisitOutcomeFields } from '@/components/work-order/VisitOutcomeFields'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { useCompleteWorkOrder } from '@/hooks/work-order/useCompleteWorkOrder'
import { usePalette } from '@/hooks/theme/usePalette'
import type { LocalPhoto, SiteCause, VisitOutcome, WorkOrder } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { getSiteCauseLabel } from '@/utils/label.utils'
import {
  getRemainingPhotoSlots,
  getSavedEvidencePhotoCount,
  hasRecoveryCheck,
  isEvidencePhotoMissing,
  isCauseAlertType,
  RECOVERY_VERIFY_MINUTES,
  SITE_CAUSES,
  WORK_ORDER_MAX_PHOTOS,
  getWorkOrderTitle,
} from '@/utils/workOrder.utils'
import { t } from '@/utils/i18n.utils'
import {
  EMPTY_OUTCOME_FORM,
  getFalseAlertGroup,
  getOutcomeLabel,
  getOutcomeOptions,
  toCompleteInput,
  validateOutcome,
  type OutcomeForm,
} from '@/utils/visitOutcome.utils'

const NOTE_INPUT_HEIGHT = 96
// Việc đã làm dài tối đa (api-spec work_note)
const NOTE_MAX_LENGTH = 2000

interface WorkOrderDoneSheetProps {
  // null: sheet đóng
  workOrder: WorkOrder | null
  onClose: () => void
  onDone: (message: string) => void
}

// Báo đã làm xong một Work Order (OPS-FR-002, ALERT-FR-018): nguyên nhân tìm thấy tại chỗ (bắt buộc với cảnh báo thiết bị), việc
// đã làm, ảnh (5 ảnh cho cả Work Order, tính cả ảnh của lần báo xong trước khi bị mở lại). Gửi xong Work Order sang "đang kiểm
// dữ liệu" (BR-41) rồi chờ chủ trại duyệt; Work Order vừa đổi trạng thái (409) thì báo và tải lại
export function WorkOrderDoneSheet({ workOrder, onClose, onDone }: WorkOrderDoneSheetProps) {
  const palette = usePalette()
  const complete = useCompleteWorkOrder(workOrder?._id ?? '')
  // Đang lưu thì không cho đóng sheet: sheet chỉ mount khi mở, đóng sớm thì React Query bỏ callback của mutate() và mất câu báo
  // kết quả (dữ liệu vẫn được hook làm mới)
  const closeUnlessSaving = () => {
    if (!complete.isPending) onClose()
  }
  const [cause, setCause] = useState<SiteCause | null>(null)
  const [workNote, setWorkNote] = useState('')
  const [photos, setPhotos] = useState<LocalPhoto[]>([])
  // Kết cục lần tới nhà của phiếu sửa chữa (OPS-FR-010): chọn sẵn Đã xử lý xong; phiếu phòng ngừa, lắp đặt không chọn
  const outcomeOptions = workOrder ? getOutcomeOptions(workOrder) : []
  const [chosenOutcome, setChosenOutcome] = useState<VisitOutcome>('FIXED')
  const outcome = outcomeOptions.includes(chosenOutcome) ? chosenOutcome : null
  const [outcomeForm, setOutcomeForm] = useState<OutcomeForm>(EMPTY_OUTCOME_FORM)
  const falseAlertGroup = getFalseAlertGroup(workOrder?.alert_type)
  // Bấm Gửi một lần mới hiện câu còn thiếu, khỏi báo lỗi khi người dùng chưa kịp nhập
  const [hasTriedSave, setTriedSave] = useState(false)
  const isCauseRequired = isCauseAlertType(workOrder?.alert_type)
  const keptPhotoCount = workOrder?.photo_urls?.length ?? 0
  const remainingPhotos = workOrder ? getRemainingPhotoSlots(workOrder) : WORK_ORDER_MAX_PHOTOS
  // Work Order vừa tải lại có thêm ảnh thì ảnh đã chụp có thể vượt chỗ còn lại: bỏ bớt ảnh mới gửi được, khỏi để backend trả 400
  const extraPhotos = photos.length - remainingPhotos
  // Phiếu bảo trì, lắp đặt phải có ít nhất 1 ảnh bằng chứng như web (OPS-FR-008, FARM-FR-019; backend trả 422 nếu thiếu)
  const isEvidenceRequired = workOrder?.kind === 'PREVENTIVE' || workOrder?.kind === 'INSTALLATION'
  const savedEvidenceCount = workOrder ? getSavedEvidencePhotoCount(workOrder) : 0
  const missingMessage = outcome
    ? validateOutcome({
        outcome,
        form: outcomeForm,
        group: falseAlertGroup,
        isCauseRequired,
        cause,
        photoCount: photos.length,
      })
    : workOrder && isEvidencePhotoMissing(workOrder, photos.length)
      ? t('Cần ít nhất một ảnh bằng chứng trước khi báo xong')
      : null
  // Nguyên nhân chỉ hỏi khi đã sửa: Đã xử lý xong, hoặc thiết bị hỏng đã thay tại chỗ
  const asksCause = outcome === 'FIXED' || (outcome === 'DEVICE_DAMAGED' && outcomeForm.replacedOnSite === true)
  // Chưa xử lý được chỉ gửi những gì đã thử, không có việc đã làm hay ảnh
  const asksWorkNote = outcome !== 'NOT_RESOLVED'
  // Loại cảnh báo chưa có dữ liệu để kiểm (BR-41) vẫn qua VERIFYING một nhịp rồi chuyển thẳng chủ trại kiểm tại chỗ
  const isRecoveryChecked = workOrder ? hasRecoveryCheck(workOrder) : false
  // Work Order phòng ngừa (G-22): kiểm bằng checklist đủ, không có nguyên nhân sự cố; duyệt là một lần ghi bảo trì
  const isPreventive = workOrder?.kind === 'PREVENTIVE'
  // Phiếu lắp đặt (FARM-FR-019): không có nguyên nhân sự cố; hệ thống kiểm thiết bị vào vận hành rồi chủ trại duyệt
  const isInstallation = workOrder?.kind === 'INSTALLATION'

  const save = () => {
    setTriedSave(true)
    if (!workOrder || missingMessage || extraPhotos > 0) return
    complete.mutate(toCompleteInput(outcome, outcomeForm, { cause, workNote, photos: asksWorkNote ? photos : [] }), {
      onSuccess: response =>
        onDone(
          outcome === 'NOT_RESOLVED'
            ? t('Đã ghi lần thử. Phiếu vẫn đang làm, chủ trại được báo')
            : response.data.data.status === 'WAITING_PARTS'
              ? t('Đã báo thiết bị hỏng. Quản trị viên được báo để cấp thiết bị thay')
              : outcome === 'FALSE_ALERT'
                ? t('Đã báo động giả, đề xuất sửa tham số chờ duyệt')
                : response.data.data.status !== 'VERIFYING'
                  ? t('Đã báo xong, chờ chủ trại duyệt')
                  : isRecoveryChecked
                    ? t('Đã báo xong, hệ thống đang kiểm dữ liệu phục hồi')
                    : t('Đã báo xong, chờ chủ trại kiểm tại chỗ rồi duyệt'),
        ),
      // Hook đã tải lại Work Order khi gặp 409; ở đây chỉ báo và đóng sheet
      onError: error => {
        if (readApiError(error).status === 409) onDone(t('Phiếu công việc đã đổi trạng thái, đã tải lại'))
      },
    })
  }

  const errorMessage =
    complete.error && readApiError(complete.error).status !== 409
      ? getSettingsErrorMessage(complete.error, {
          // 400: ảnh sai kiểu, quá 5 MB, hoặc vượt số ảnh cho phép (ảnh đã gửi vừa thay đổi; hook đã tải lại số ảnh)
          400: t('Ảnh phải là JPEG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh và tối đa {max} ảnh tính cả ảnh đã gửi trước', {
            max: WORK_ORDER_MAX_PHOTOS,
          }),
          403: t('Chỉ kỹ thuật viên được giao nhà này hoặc chủ trại mới báo xong được'),
          // 422 của phiếu phòng ngừa: còn mục checklist chưa ghi (OPS-FR-007), ví dụ vừa có người sửa checklist
          422:
            isPreventive || isInstallation
              ? t('Cần ghi kết quả mọi mục checklist trước khi báo xong')
              : outcome === 'FIXED'
                ? t('Cảnh báo thiết bị cần ghi nguyên nhân tìm thấy tại chỗ')
                : t('Thiếu thông tin của kết cục đã chọn, hoặc phiếu không gắn thiết bị nên không xin máy thay được'),
        })
      : null
  // Nút Gửi tắt vì ảnh vừa chụp vượt chỗ còn lại thì nói rõ cần bỏ bao nhiêu ảnh
  const photoOverflowMessage =
    extraPhotos > 0
      ? t('Bỏ bớt {k} ảnh vừa chụp để gửi được, chỉ còn chỗ cho {m} ảnh', { k: extraPhotos, m: remainingPhotos })
      : null

  // Câu cuối sheet: gửi xong phiếu đi đâu, theo loại phiếu và kết cục
  const getFooterText = () => {
    if (isPreventive) {
      return t(
        'Gửi xong, phiếu công việc chuyển chủ trại duyệt. Chủ trại duyệt là một lần ghi bảo trì: bộ đếm về 0 và hạn kế tiếp được tính.',
      )
    }
    if (isInstallation) {
      return t('Gửi xong, hệ thống kiểm thiết bị online, chạy cấu hình của Zone và gửi đủ số đo, rồi chuyển chủ trại duyệt.')
    }
    if (outcome === 'FALSE_ALERT') {
      return t(
        'Gửi xong, phiếu chuyển chủ trại duyệt; đề xuất sửa tham số chờ chuyên gia quyết định, chưa tham số nào đổi.',
      )
    }
    if (outcome === 'DEVICE_DAMAGED' && outcomeForm.replacedOnSite === false) {
      return t('Gửi xong, phiếu chuyển Chờ thiết bị thay và Quản trị viên được báo để cấp máy.')
    }
    if (!workOrder?.alert_id) return t('Gửi xong, phiếu công việc chuyển chủ trại duyệt.')
    if (isRecoveryChecked) {
      return t(
        'Gửi xong, hệ thống kiểm dữ liệu giữ phục hồi trong {min} phút rồi chuyển chủ trại duyệt; sự cố quay lại thì phiếu công việc về "Đang làm".',
        { min: RECOVERY_VERIFY_MINUTES },
      )
    }
    return t('Gửi xong, loại sự cố này chưa có dữ liệu để hệ thống kiểm nên chuyển thẳng chủ trại kiểm tại chỗ rồi duyệt.')
  }

  return (
    <BottomSheet visible={workOrder !== null} onClose={closeUnlessSaving}>
      <View style={styles.header}>
        <Text variant="heading">{t('Báo đã làm xong')}</Text>
        <Text variant="small" color={palette.textSecondary} numberOfLines={2}>
          {workOrder ? getWorkOrderTitle(workOrder) : ''}
        </Text>
      </View>
      <View style={styles.body}>
        {outcome && (
          <View style={styles.field}>
            <Text variant="small" weight="semiBold" color={palette.textSecondary}>
              {t('Kết cục của lần tới nhà')}
            </Text>
            <ChoiceChips
              options={outcomeOptions.map(item => ({ id: item, label: getOutcomeLabel(item) }))}
              selectedId={outcome}
              onSelect={setChosenOutcome}
              placement="card"
              accessibilityLabel={t('Kết cục của lần tới nhà')}
            />
            <VisitOutcomeFields outcome={outcome} group={falseAlertGroup} form={outcomeForm} onChange={setOutcomeForm} />
          </View>
        )}
        {!isPreventive && !isInstallation && asksCause && (
          <View style={styles.field}>
            <Text variant="small" weight="semiBold" color={palette.textSecondary}>
              {isCauseRequired ? t('Nguyên nhân tìm thấy tại chỗ (bắt buộc)') : t('Nguyên nhân tìm thấy tại chỗ (nếu có)')}
            </Text>
            <ChoiceChips
              options={SITE_CAUSES.map(item => ({ id: item, label: getSiteCauseLabel(item) }))}
              selectedId={cause}
              onSelect={id => setCause(current => (current === id && !isCauseRequired ? null : id))}
              placement="card"
              accessibilityLabel={t('Nguyên nhân tìm thấy tại chỗ')}
            />
          </View>
        )}
        {asksWorkNote && (
          <>
            <TextInput
              value={workNote}
              onChangeText={setWorkNote}
              multiline
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t('Việc đã làm (không bắt buộc)')}
              placeholderTextColor={palette.textSecondary}
              accessibilityLabel={t('Việc đã làm')}
              textAlignVertical="top"
              style={[styles.input, { backgroundColor: palette.surfaceStrong, borderColor: palette.border, color: palette.text }]}
            />
            {keptPhotoCount > 0 && (
              <Text variant="small" color={palette.textSecondary}>
                {remainingPhotos > 0
                  ? t('Đã có {n} ảnh từ lần báo xong trước, chụp thêm được {m} ảnh', { n: keptPhotoCount, m: remainingPhotos })
                  : t('Đã đủ {max} ảnh từ lần báo xong trước, không chụp thêm được', { max: WORK_ORDER_MAX_PHOTOS })}
              </Text>
            )}
            {isEvidenceRequired && (
              <Text variant="small" weight="semiBold" color={palette.textSecondary}>
                {savedEvidenceCount > 0
                  ? t('Ảnh bằng chứng (bắt buộc) · phiếu đã có {n} ảnh, kể cả ảnh mục checklist', { n: savedEvidenceCount })
                  : t('Ảnh bằng chứng (bắt buộc, ít nhất 1 ảnh)')}
              </Text>
            )}
            <PhotoCaptureField photos={photos} onChange={setPhotos} maxPhotos={remainingPhotos} disabled={complete.isPending} />
          </>
        )}
        {outcome !== 'NOT_RESOLVED' && (
          <Text variant="small" color={palette.textSecondary}>
            {getFooterText()}
          </Text>
        )}
      </View>
      <FormMessage message={errorMessage ?? photoOverflowMessage ?? (hasTriedSave ? missingMessage : null)} />
      <Button label={t('Gửi')} onPress={save} loading={complete.isPending} disabled={extraPhotos > 0} />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  body: { gap: Spacing.md },
  field: { gap: Spacing.sm },
  input: {
    ...Typography.body,
    height: NOTE_INPUT_HEIGHT,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
})
