import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArrowsClockwiseIcon, WarningIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useRetryControllerOta } from '@/hooks/device/useRetryControllerOta'
import { usePalette } from '@/hooks/theme/usePalette'
import type { SensorNode } from '@/types'
import { getOtaRetryErrorMessage } from '@/utils/apiError.utils'
import { getOtaFailureCause } from '@/utils/device.utils'
import { t } from '@/utils/i18n.utils'

interface TechnicianOtaFailureNoticeProps {
  controller: SensorNode
}

// Cập nhật firmware của controller (FARM-FR-013), như dòng việc ở đầu sheet thiết bị của web (DeviceWorkPanel): đang cập nhật thì
// một dòng xám; bản không lên được thì khối cam với lý do và nút "Cập nhật lại" gửi lại đúng bản đó (POST …/ota/retry). Không có
// cả hai thì không hiện gì
export function TechnicianOtaFailureNotice({ controller }: TechnicianOtaFailureNoticeProps) {
  const palette = usePalette()
  const retryOta = useRetryControllerOta()
  const [result, setResult] = useState<{ tone: 'error' | 'success'; message: string } | null>(null)
  const pending = controller.ota_pending
  const failed = controller.ota_failed

  if (pending) {
    return (
      <View style={[styles.box, { backgroundColor: palette.surfaceStrong }]}>
        <ArrowsClockwiseIcon size={20} color={palette.textSecondary} />
        <Text variant="small" color={palette.textSecondary} style={styles.flex}>
          {t('Đang cập nhật lên firmware {version}. Bộ điều khiển tự khởi động lại khi xong.', { version: pending.version })}
        </Text>
      </View>
    )
  }
  if (!failed) return null

  const handleRetry = () => {
    setResult(null)
    retryOta.mutate(controller._id, {
      onSuccess: () =>
        setResult({ tone: 'success', message: t('Đã gửi lại bản cập nhật firmware {version}.', { version: failed.version }) }),
      onError: error => setResult({ tone: 'error', message: getOtaRetryErrorMessage(error) }),
    })
  }

  return (
    <View style={styles.gap}>
      {/* Bản firmware không lên được là việc chờ người ở nhà làm tiếp nên hiện cam */}
      <View style={[styles.box, { backgroundColor: palette.surfaceStrong }]}>
        <WarningIcon size={20} color={palette.alert} weight="fill" />
        <View style={[styles.flex, styles.gap]}>
          <Text variant="small" weight="semiBold">
            {t('Cập nhật lên firmware {version} không thành công, bộ điều khiển vẫn chạy bản cũ.', { version: failed.version })}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {getOtaFailureCause(failed.reason)}
          </Text>
        </View>
      </View>
      <Button label={t('Cập nhật lại')} variant="outline" size="md" onPress={handleRetry} loading={retryOta.isPending} />
      <FormMessage message={result?.message} tone={result?.tone} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md },
  flex: { flex: 1 },
  gap: { gap: Spacing.sm },
})
