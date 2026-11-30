import { useRef, useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { SeverityChannelTable } from '@/components/alert/SeverityChannelTable'
import { SettingsInput } from '@/components/farm/settings/SettingsInput'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormMessage } from '@/components/ui/form-message'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useTelegramLink } from '@/hooks/auth/useTelegramLink'
import { useUpdateNotificationPreferences } from '@/hooks/auth/useUpdateNotificationPreferences'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { NotificationPreferences } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { applyGeneralPush, buildBySeverityPayload, getGeneralChannels, getLevelChannels } from '@/utils/notificationChannel.utils'
import { canPerform } from '@/utils/permission.utils'
import { formatTimeInput, getTimeInputError } from '@/utils/timeInput.utils'
import { isValidClockTime } from '@/utils/validation.utils'
import { t } from '@/utils/i18n.utils'

type GeneralChannel = 'push' | 'telegram'

// Một dòng công tắc kênh
function ChannelRow({
  label,
  caption,
  value,
  onChange,
  hasDivider = false,
}: {
  label: string
  caption: string
  value: boolean
  onChange: (next: boolean) => void
  hasDivider?: boolean
}) {
  const palette = usePalette()
  return (
    <View style={[styles.row, hasDivider && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider, paddingTop: Spacing.md }]}>
      <View style={styles.flex}>
        <Text variant="body" weight="semiBold">
          {label}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {caption}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  )
}

// Kênh chung Push, Telegram (ALERT-FR-005): mỗi công tắc độc lập, đổi ngay rồi lưu ở nền như bảng theo mức cảnh báo; lỗi thì
// công tắc đó trả về như cũ
function GeneralChannelsSection() {
  const user = useAuthStore(state => state.user)
  const updatePreferences = useUpdateNotificationPreferences()
  const preferences = user?.notification_preferences
  const [pendingValues, setPendingValues] = useState<Partial<Record<GeneralChannel, boolean>>>({})
  const [saveError, setSaveError] = useState<unknown>(null)
  // Bấm lại khi lần trước chưa lưu xong thì chỉ lần bấm cuối mới bỏ giá trị chờ, công tắc không giật về
  const requestCountByChannel = useRef<Partial<Record<GeneralChannel, number>>>({})

  const save = async (channel: GeneralChannel, next: boolean, payload: Partial<NotificationPreferences>) => {
    const request = (requestCountByChannel.current[channel] ?? 0) + 1
    requestCountByChannel.current[channel] = request
    setSaveError(null)
    setPendingValues(current => ({ ...current, [channel]: next }))
    try {
      await updatePreferences.mutateAsync(payload)
    } catch (error) {
      setSaveError(error)
    } finally {
      if (requestCountByChannel.current[channel] === request) {
        setPendingValues(current => ({ ...current, [channel]: undefined }))
      }
    }
  }

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Kênh nhận cảnh báo')}
      </Text>
      <ChannelRow
        label={t('Thông báo đẩy')}
        caption={t('Cảnh báo gửi tới điện thoại')}
        value={pendingValues.push ?? preferences?.push ?? false}
        // Đổi push chung thì mọi mức theo cùng giá trị, không để ghi đè cũ giữ lại
        onChange={next =>
          save('push', next, {
            push: next,
            by_severity: buildBySeverityPayload(applyGeneralPush(getLevelChannels(preferences), next), {
              ...getGeneralChannels(preferences),
              push: next,
            }),
          })
        }
      />
      <ChannelRow
        label={t('Telegram')}
        caption={user?.telegram_linked ? t('Đã liên kết bot') : t('Cần liên kết bot để nhận')}
        value={pendingValues.telegram ?? preferences?.telegram ?? false}
        onChange={next => save('telegram', next, { telegram: next })}
        hasDivider
      />
      <FormMessage message={saveError ? getSettingsErrorMessage(saveError) : null} />
    </Card>
  )
}

// Giờ yên lặng (ALERT-FR-006): trong khoảng này chỉ cảnh báo nghiêm trọng được gửi ra ngoài ứng dụng
function QuietHoursSection() {
  const palette = usePalette()
  const preferences = useAuthStore(state => state.user?.notification_preferences)
  const updatePreferences = useUpdateNotificationPreferences()
  const [quietStart, setQuietStart] = useState(preferences?.quiet_hours.start ?? '')
  const [quietEnd, setQuietEnd] = useState(preferences?.quiet_hours.end ?? '')
  const isQuietValid = isValidClockTime(quietStart) && isValidClockTime(quietEnd)
  const isQuietChanged =
    quietStart.trim() !== preferences?.quiet_hours.start || quietEnd.trim() !== preferences?.quiet_hours.end
  // Báo ngay khi giờ, phút đã gõ chắc chắn sai (25:00, 07:70); giờ yên lặng được vắt qua nửa đêm (22:00–06:00)
  const startError = getTimeInputError(quietStart)
  const endError = getTimeInputError(quietEnd)

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Giờ yên lặng')}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {t('Trong khoảng này chỉ cảnh báo nghiêm trọng được gửi; mọi cảnh báo vẫn có trong danh sách.')}
      </Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <SettingsInput
            value={quietStart}
            onChangeText={value => setQuietStart(formatTimeInput(value))}
            label={t('Bắt đầu')}
            placeholder="22:00"
            align="left"
            keyboardType="number-pad"
            maxLength={5}
            hasError={startError !== null}
          />
        </View>
        <Text variant="body">–</Text>
        <View style={styles.flex}>
          <SettingsInput
            value={quietEnd}
            onChangeText={value => setQuietEnd(formatTimeInput(value))}
            label={t('Kết thúc')}
            placeholder="06:00"
            align="left"
            keyboardType="number-pad"
            maxLength={5}
            hasError={endError !== null}
          />
        </View>
        <Button
          label={t('Lưu')}
          size="md"
          onPress={() => updatePreferences.mutate({ quiet_hours: { start: quietStart.trim(), end: quietEnd.trim() } })}
          disabled={!isQuietValid || !isQuietChanged}
          loading={updatePreferences.isPending}
        />
      </View>
      <FormMessage
        message={startError ?? endError ?? (updatePreferences.error ? getSettingsErrorMessage(updatePreferences.error) : null)}
      />
    </Card>
  )
}

// Liên kết bot Telegram (ALERT-FR-013)
function TelegramLinkSection() {
  const palette = usePalette()
  const isLinked = useAuthStore(state => state.user?.telegram_linked)
  const { link, unlink } = useTelegramLink()

  const confirmUnlink = () =>
    NativeAlert.alert(t('Huỷ liên kết Telegram?'), t('Bạn sẽ không nhận cảnh báo qua Telegram nữa.'), [
      { text: t('Huỷ'), style: 'cancel' },
      { text: t('Huỷ liên kết'), style: 'destructive', onPress: () => unlink.mutate() },
    ])

  const telegramError = link.error ?? unlink.error
  const telegramMessage = telegramError
    ? getSettingsErrorMessage(telegramError, { 503: t('Bot Telegram chưa được cấu hình trên máy chủ') })
    : null

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Liên kết Telegram')}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {isLinked === undefined
          ? t('Chưa rõ trạng thái')
          : isLinked
            ? t('Đã liên kết')
            : t('Chưa liên kết. Bấm Liên kết, Telegram mở bot, bấm Start để hoàn tất (mã dùng một lần trong 10 phút).')}
      </Text>
      <View style={styles.row}>
        <Button label={t('Liên kết')} size="md" onPress={() => link.mutate()} loading={link.isPending} />
        {isLinked && <Button label={t('Huỷ liên kết')} variant="link" onPress={confirmUnlink} loading={unlink.isPending} />}
      </View>
      {link.isSuccess && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Đã mở Telegram. Trạng thái liên kết cập nhật ở lần đăng nhập sau.')}
        </Text>
      )}
      <FormMessage message={telegramMessage} />
    </Card>
  )
}

// Nội dung trang Cài đặt thông báo (đặc tả §7): kênh Push, Telegram chung, giờ yên lặng của chủ trại (ALERT-FR-006), liên kết bot
// Telegram (ALERT-FR-013) và kênh theo mức cảnh báo (ALERT-FR-005, by_severity như web)
export function NotificationSettingsContent() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  // Giờ yên lặng chỉ chủ trại đặt (ALERT-FR-006, backend 403 với role khác); kỹ thuật viên chỉ chọn kênh
  const canEditQuietHours = canPerform(user, 'editQuietHours')

  return (
    <>
      <GeneralChannelsSection />
      {canEditQuietHours && <QuietHoursSection />}
      <TelegramLinkSection />
      <Card style={styles.card}>
        <Text variant="body" weight="semiBold">
          {t('Kênh theo mức cảnh báo')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Tắt một kênh thì mức cảnh báo đó không gửi qua kênh ấy; cảnh báo vẫn hiện trong tab Cảnh báo. Giờ yên lặng vẫn áp dụng.')}
        </Text>
        <SeverityChannelTable />
      </Card>
    </>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
})
