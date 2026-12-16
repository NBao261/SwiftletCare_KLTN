import { useEffect, useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { Card } from '@/components/ui/card'
import { StatRow } from '@/components/analytics/StatRow'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { RetryLine } from '@/components/common/RetryLine'
import { Spacing } from '@/constants/theme'
import { useControlSuggestion } from '@/hooks/analytics/useControlSuggestion'
import { useApplySuggestion } from '@/hooks/farm/useApplySuggestion'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { Farm, SuggestedTuning } from '@/types'
import { getSwitchingPredictionRows } from '@/utils/account.utils'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { farmHasExpert } from '@/utils/farm.utils'
import { getFuzzyTuningLabel } from '@/utils/label.utils'
import { formatPercentValue } from '@/utils/number.utils'
import { canPerform } from '@/utils/permission.utils'
import { getExpertOwnedNote } from '@/utils/settingsSection.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

const SUGGESTED_KEYS: (keyof SuggestedTuning)[] = ['fuzzy_humidity_band', 'fuzzy_temp_band', 'fuzzy_fan_dry_level']
// Chu kỳ điều khiển chỉ có khi gợi ý nhằm giảm đóng cắt (BR-48), thiếu thì không hiện dòng
const WINDOW_KEY: keyof SuggestedTuning = 'fuzzy_window_sec'
const SKELETON_HEIGHT = 72

interface SuggestionCardProps {
  zoneId: string
  zoneName: string
  farm: Farm | null
  // Nằm trong mục hệ số của trang cài đặt: bỏ nền thẻ riêng
  isEmbedded?: boolean
}

// Giá trị hệ số kèm đơn vị; thiếu thì "_"
function formatTuning(key: keyof SuggestedTuning, value: number | undefined): string {
  return value === undefined ? '_' : `${formatStoredNumber(value)}${getFuzzyTuningLabel(key).unit}`
}

// Thẻ gợi ý hệ số (ANALYTICS-FR-010): có gợi ý thì nói tăng thời gian trong ngưỡng bao nhiêu, không thì lý do backend trả.
// "Áp dụng" chỉ cho chuyên gia (EXPERT-FR-011, Report 3 4.10.0) gọi POST …/apply-suggestion: server tự tính lại gợi ý, không gửi số
// đang hiện. Chủ trại chỉ xem gợi ý ở mọi farm, chuyên gia quyết (BR-22: backend đã bỏ route gửi gợi ý của chủ trại)
export function SuggestionCard({ zoneId, zoneName, farm, isEmbedded = false }: SuggestionCardProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const suggestionQuery = useControlSuggestion(zoneId, true)
  const applySuggestion = useApplySuggestion()
  const [isSheetOpen, setSheetOpen] = useState(false)
  // Đóng sheet hoặc đổi khu vực thì bỏ lỗi cũ
  const resetApply = applySuggestion.reset
  useEffect(() => {
    resetApply()
  }, [zoneId, resetApply])
  const closeSheet = () => {
    setSheetOpen(false)
    resetApply()
  }
  const data = suggestionQuery.data
  const suggestion = data?.suggestion ?? null
  const hasExpert = farm ? farmHasExpert(farm) : undefined
  const canApply = canPerform(user, 'applyCoefficientSuggestion', { farmHasExpert: hasExpert })
  // Chủ trại ở farm có chuyên gia: chỉ xem gợi ý, dòng dưới ghi chuyên gia quyết
  const lockedNote = getExpertOwnedNote(user?.role, hasExpert)

  const confirmApply = () => {
    if (!suggestion) return
    NativeAlert.alert(t('Áp dụng gợi ý?'), t('Hệ số mới của {zone} sẽ gửi xuống controller ngay.', { zone: zoneName }), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Áp dụng'),
        onPress: () =>
          applySuggestion.mutate(zoneId, {
            onSuccess: closeSheet,
            // 409: server không còn thấy gợi ý (dữ liệu đã đổi) — tải lại để thẻ hiện lý do mới
            onError: error => {
              if (readApiError(error).status === 409) void suggestionQuery.refetch()
            },
          }),
      },
    ])
  }

  const actionError = applySuggestion.error
  const comparedKeys = suggestion?.[WINDOW_KEY] === undefined ? SUGGESTED_KEYS : [...SUGGESTED_KEYS, WINDOW_KEY]
  const Container = isEmbedded ? View : Card

  const renderBody = () => {
    if (suggestionQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (suggestionQuery.isError || !data) {
      return (
        <RetryLine
          message={t('Không tải được')}
          onRetry={() => suggestionQuery.refetch()}
          isRetrying={suggestionQuery.isFetching}
        />
      )
    }
    if (!suggestion) {
      // Lý do do backend viết (tiếng Việt)
      return (
        <Text variant="small" color={palette.textSecondary}>
          {data.reason ? translateNotificationText(data.reason) : t('Chưa có gợi ý')}
        </Text>
      )
    }
    return (
      <>
        <Text variant="body">
          {data.predicted
            ? t('Có gợi ý giúp thời gian độ ẩm trong ngưỡng từ {now} lên {suggested}', {
                now: formatPercentValue(data.predicted.in_range_now),
                suggested: formatPercentValue(data.predicted.in_range_suggested),
              })
            : t('Có gợi ý hệ số mới')}
        </Text>
        <Button label={t('Xem gợi ý')} size="md" onPress={() => setSheetOpen(true)} />
      </>
    )
  }

  return (
    <Container style={isEmbedded ? styles.embedded : undefined}>
      <Text variant="body" weight="semiBold">
        {t('Gợi ý hệ số')}
      </Text>
      {renderBody()}

      <BottomSheet visible={isSheetOpen} onClose={closeSheet}>
        <Text variant="heading">{t('Gợi ý hệ số · {zone}', { zone: zoneName })}</Text>
        <View style={styles.compare}>
          {comparedKeys.map(key => (
            <StatRow
              key={key}
              label={getFuzzyTuningLabel(key).label}
              value={`${formatTuning(key, data?.current[key])} → ${formatTuning(key, suggestion?.[key])}`}
            />
          ))}
          {data?.predicted && (
            <>
              <StatRow
                label={t('Độ ẩm trong ngưỡng (dự kiến)')}
                value={`${formatPercentValue(data.predicted.in_range_now)} → ${formatPercentValue(data.predicted.in_range_suggested)}`}
              />
              <StatRow
                label={t('Công suất phun sương TB (dự kiến)')}
                value={`${formatPercentValue(data.predicted.misting_now, 0)} → ${formatPercentValue(data.predicted.misting_suggested, 0)}`}
              />
              {getSwitchingPredictionRows(data.predicted).map(row => (
                <StatRow key={row.label} label={row.label} value={row.value} />
              ))}
            </>
          )}
          {data?.model && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Mô hình từ {days} ngày, {samples} mẫu, R² {r2}', {
                days: formatStoredNumber(data.model.days),
                samples: data.model.samples,
                r2: formatStoredNumber(data.model.r2),
              })}
            </Text>
          )}
        </View>
        <FormMessage
          message={
            actionError
              ? getSettingsErrorMessage(actionError, { 409: t('Gợi ý không còn phù hợp với dữ liệu mới, đã tải lại') })
              : null
          }
        />
        {canApply && <Button label={t('Áp dụng')} onPress={confirmApply} loading={applySuggestion.isPending} />}
        {lockedNote && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chuyên gia của farm quyết định có áp gợi ý này hay không')}
          </Text>
        )}
      </BottomSheet>
    </Container>
  )
}

const styles = StyleSheet.create({
  compare: { gap: Spacing.sm },
  embedded: { gap: Spacing.sm },
})
