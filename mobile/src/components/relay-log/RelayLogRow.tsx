import { StyleSheet, View } from 'react-native'
import { RelayIcon } from '@/components/common/RelayIcon'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RelayChange } from '@/types'
import { formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getRelayLabel } from '@/utils/label.utils'
import { getRelayCauseLabel, getRelayChangeDetails, isForcedCause } from '@/utils/relayLog.utils'

interface RelayLogRowProps {
  change: RelayChange
  hasDivider: boolean
}

// Một lần đổi relay trong nhật ký: giờ, relay BẬT / TẮT, nguyên nhân (cam khi hệ thống ép: an toàn, khoá phun), dòng phụ là số đo
// lúc đổi tự động hoặc người chỉnh tay và hạn
export function RelayLogRow({ change, hasDivider }: RelayLogRowProps) {
  const palette = usePalette()
  const details = getRelayChangeDetails(change, formatVietnamTime)
  const isForced = isForcedCause(change.cause)

  return (
    <View
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessible
    >
      <Text variant="small" weight="semiBold" style={styles.time}>
        {formatVietnamTime(change.at)}
      </Text>
      <RelayIcon relay={change.relay} color={palette.text} />
      <View style={styles.texts}>
        <Text variant="body" weight="semiBold">
          {`${getRelayLabel(change.relay)} ${change.state ? t('BẬT') : t('TẮT')}`}
        </Text>
        <Text variant="small" color={isForced ? palette.alert : palette.textSecondary} weight={isForced ? 'semiBold' : 'regular'}>
          {change.device_id ? `${getRelayCauseLabel(change.cause)} · ${change.device_id}` : getRelayCauseLabel(change.cause)}
        </Text>
        {details && (
          <Text variant="small" color={palette.textSecondary}>
            {details}
          </Text>
        )}
      </View>
    </View>
  )
}

const TIME_WIDTH = 44

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.sm },
  time: { width: TIME_WIDTH },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
