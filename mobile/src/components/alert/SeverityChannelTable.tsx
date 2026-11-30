import { useRef, useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { FormMessage } from '@/components/ui/form-message'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useUpdateNotificationPreferences } from '@/hooks/auth/useUpdateNotificationPreferences'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { ChannelChoice } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import {
  buildBySeverityPayload,
  getGeneralChannels,
  getLevelChannels,
  urgentHasOutsideChannel,
} from '@/utils/notificationChannel.utils'
import { getSeverityLevelLabel, SEVERITY_LEVELS, type SeverityLevel } from '@/utils/severity.utils'
import { t } from '@/utils/i18n.utils'

const CHANNELS: { key: keyof ChannelChoice; label: string }[] = [
  { key: 'push', label: 'Push' },
  { key: 'telegram', label: 'Telegram' },
]
const CHANNEL_CELL_WIDTH = 72

// Khoá một ô của bảng: mức + kênh
const cellKey = (level: SeverityLevel, channel: keyof ChannelChoice) => `${level}:${channel}`

// Bảng kênh ngoài app theo mức cảnh báo (ALERT-FR-005): mỗi mức Khẩn cấp · Cao · Trung bình · Thấp bật/tắt Push và Telegram, lưu ngay
// (by_severity, cùng web). Mức Khẩn cấp phải còn ít nhất một kênh ngoài app; Telegram chỉ bật được khi đã liên kết bot.
// Tắt kênh thì cảnh báo vẫn có trong tab Cảnh báo. Mỗi công tắc độc lập: bấm là đổi ngay, không khoá hay làm mờ công tắc nào,
// lưu ở nền; lưu lỗi thì chỉ công tắc đó trả về như cũ
export function SeverityChannelTable() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const updatePreferences = useUpdateNotificationPreferences()
  const preferences = user?.notification_preferences
  const savedLevels = getLevelChannels(preferences)
  const isTelegramLinked = Boolean(user?.telegram_linked)
  // Giá trị đang chờ lưu của từng ô (đổi ngay trên màn); lưu xong hoặc lỗi thì bỏ, màn đọc lại giá trị đã lưu
  const [pendingValues, setPendingValues] = useState<Record<string, boolean>>({})
  const [saveError, setSaveError] = useState<unknown>(null)
  // Số lần bấm của từng ô: bấm lại khi lần trước chưa lưu xong thì chỉ lần bấm cuối mới bỏ giá trị chờ, công tắc không giật về
  const requestCountByCell = useRef<Record<string, number>>({})
  const levels = Object.fromEntries(
    SEVERITY_LEVELS.map(level => [
      level,
      {
        push: pendingValues[cellKey(level, 'push')] ?? savedLevels[level].push,
        telegram: pendingValues[cellKey(level, 'telegram')] ?? savedLevels[level].telegram,
      },
    ]),
  ) as typeof savedLevels

  const clearPending = (key: string, request: number) => {
    if (requestCountByCell.current[key] !== request) return
    setPendingValues(current => {
      const { [key]: _removed, ...rest } = current
      return rest
    })
  }

  const toggle = async (level: SeverityLevel, channel: keyof ChannelChoice, value: boolean) => {
    // Dựng từ giá trị đang hiện (gồm các ô khác còn chờ lưu) để lần lưu này không ghi đè thay đổi vừa bấm ở ô khác
    const next = { ...levels, [level]: { ...levels[level], [channel]: value } }
    if (level === 'P1' && !urgentHasOutsideChannel(next.P1, isTelegramLinked)) {
      NativeAlert.alert(
        t('Không tắt được'),
        t('Cảnh báo khẩn cấp phải còn ít nhất một kênh ngoài app (Push hoặc Telegram đã liên kết).'),
      )
      return
    }
    const key = cellKey(level, channel)
    setSaveError(null)
    const request = (requestCountByCell.current[key] ?? 0) + 1
    requestCountByCell.current[key] = request
    setPendingValues(current => ({ ...current, [key]: value }))
    // mutateAsync: mỗi lần bấm có kết quả riêng (callback của mutate chỉ chạy cho lần gọi cuối)
    try {
      await updatePreferences.mutateAsync({ by_severity: buildBySeverityPayload(next, getGeneralChannels(preferences)) })
    } catch (error) {
      setSaveError(error)
    } finally {
      clearPending(key, request)
    }
  }

  return (
    <View style={styles.wrapper}>
      <View style={[styles.table, { borderColor: palette.border }]}>
        <View style={[styles.row, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" weight="semiBold" style={styles.levelCell}>
            {t('Mức cảnh báo')}
          </Text>
          {CHANNELS.map(channel => (
            <Text key={channel.key} variant="small" weight="semiBold" center style={styles.channelCell}>
              {t(channel.label)}
            </Text>
          ))}
        </View>
        {SEVERITY_LEVELS.map((level, index) => (
          <View
            key={level}
            style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
          >
            <Text variant="body" style={styles.levelCell}>
              {getSeverityLevelLabel(level)}
            </Text>
            {CHANNELS.map(channel => (
              <View key={channel.key} style={styles.channelCell}>
                <Switch
                  value={levels[level][channel.key] && (channel.key !== 'telegram' || isTelegramLinked)}
                  onValueChange={value => toggle(level, channel.key, value)}
                  disabled={channel.key === 'telegram' && !isTelegramLinked}
                  accessibilityLabel={`${getSeverityLevelLabel(level)}, ${t(channel.label)}`}
                />
              </View>
            ))}
          </View>
        ))}
      </View>
      <FormMessage message={saveError ? getSettingsErrorMessage(saveError) : null} />
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: Spacing.sm },
  table: { borderWidth: BorderWidth.hairline, borderRadius: Radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  levelCell: { flex: 1, paddingRight: Spacing.sm },
  channelCell: { width: CHANNEL_CELL_WIDTH, alignItems: 'center' },
})
