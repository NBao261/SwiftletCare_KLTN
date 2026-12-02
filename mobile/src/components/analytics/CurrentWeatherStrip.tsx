import { StyleSheet, View } from 'react-native'
import {
  CloudFogIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudMoonIcon,
  CloudRainIcon,
  CloudSlashIcon,
  CloudSunIcon,
  type Icon,
  MoonIcon,
  SunIcon,
} from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useCurrentWeather } from '@/hooks/farm/useCurrentWeather'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatVietnamTime } from '@/utils/date.utils'
import { describeWeather, getWeatherDetails, type WeatherIconName } from '@/utils/weather.utils'
import { t } from '@/utils/i18n.utils'

const ICON_SIZE = 28
const SKELETON_HEIGHT = 72
const WEATHER_ICON: Record<WeatherIconName, Icon> = {
  sun: SunIcon,
  moon: MoonIcon,
  'partly-cloudy': CloudSunIcon,
  cloud: CloudIcon,
  fog: CloudFogIcon,
  rain: CloudRainIcon,
  storm: CloudLightningIcon,
  unknown: CloudMoonIcon,
}

interface CurrentWeatherStripProps {
  houseId: string
}

// Trời ngoài nhà yến lúc này (như dải thời tiết ở trang Phân tích của web); chỉ để xem, không điều khiển thiết bị.
// Lỗi mạng thì ẩn để không chặn biểu đồ; farm chưa có toạ độ thì nói rõ
export function CurrentWeatherStrip({ houseId }: CurrentWeatherStripProps) {
  const palette = usePalette()
  const query = useCurrentWeather(houseId)

  if (query.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
  if (query.isError || !query.data) return null

  const weather = query.data.weather
  if (!weather) {
    if (query.data.reason !== 'NO_COORDINATES') return null
    return (
      <Card style={styles.row}>
        <CloudSlashIcon size={ICON_SIZE} color={palette.textSecondary} />
        <Text variant="small" color={palette.textSecondary} style={styles.flex}>
          {t('Trang trại chưa có toạ độ nên chưa biết trời đang nắng hay mưa.')}
        </Text>
      </Card>
    )
  }

  const { label, icon } = describeWeather(weather)
  const WeatherIcon = WEATHER_ICON[icon]
  const details = getWeatherDetails(weather)

  return (
    <Card style={styles.row}>
      <WeatherIcon size={ICON_SIZE} color={palette.text} weight="duotone" />
      <View style={styles.flex} accessible>
        <Text variant="body" weight="semiBold">
          {t('Ngoài nhà yến: {condition}', { condition: t(label) })}
        </Text>
        {details.length > 0 && (
          <Text variant="small" color={palette.textSecondary}>
            {details.join(' · ')}
          </Text>
        )}
        {/* Giấy phép CC BY 4.0 của Open-Meteo bắt ghi nguồn ở mọi màn hiện thời tiết */}
        <Text variant="small" color={palette.textSecondary}>
          {t('Cập nhật {time} · Open-Meteo', { time: formatVietnamTime(weather.observed_at) })}
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1, gap: Spacing.xs },
})
