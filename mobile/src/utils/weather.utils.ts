import type { CurrentWeather } from '@/types'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

export type WeatherIconName = 'sun' | 'moon' | 'partly-cloudy' | 'cloud' | 'fog' | 'rain' | 'storm' | 'unknown'

// Câu người nuôi đọc là hiểu, cùng chữ với web: quang ban ngày là "Đang nắng", ban đêm là "Trời quang"
export function describeWeather(weather: Pick<CurrentWeather, 'condition' | 'is_day'>): {
  label: string
  icon: WeatherIconName
} {
  switch (weather.condition) {
    case 'CLEAR':
      return weather.is_day ? { label: 'Đang nắng', icon: 'sun' } : { label: 'Trời quang', icon: 'moon' }
    case 'PARTLY_CLOUDY':
      return { label: 'Có mây', icon: 'partly-cloudy' }
    case 'CLOUDY':
      return { label: 'Nhiều mây', icon: 'cloud' }
    case 'FOG':
      return { label: 'Có sương mù', icon: 'fog' }
    case 'DRIZZLE':
      return { label: 'Đang mưa phùn', icon: 'rain' }
    case 'RAIN':
      return { label: 'Đang mưa', icon: 'rain' }
    case 'THUNDERSTORM':
      return { label: 'Đang mưa dông', icon: 'storm' }
    default:
      return { label: 'Chưa rõ tình trạng trời', icon: 'unknown' }
  }
}

// "Mưa 0,7 mm" chỉ khi đang mưa và có lượng mưa
export function getRainfallText(weather: Pick<CurrentWeather, 'is_raining' | 'precipitation_mm'>): string | null {
  return weather.is_raining && weather.precipitation_mm !== null && weather.precipitation_mm > 0
    ? t('Mưa {value} mm', { value: formatDecimal(weather.precipitation_mm, 1) })
    : null
}

// Nhiệt độ, độ ẩm ngoài trời và lượng mưa trên một dòng; thiếu số nào thì bỏ số đó
export function getWeatherDetails(weather: CurrentWeather): string[] {
  const rainfall = getRainfallText(weather)
  return [
    weather.temperature_c !== null ? `${formatDecimal(weather.temperature_c, 1)} °C` : null,
    weather.humidity_pct !== null
      ? t('Độ ẩm ngoài trời {value} %', { value: formatDecimal(weather.humidity_pct, 0) })
      : null,
    rainfall,
  ].filter((part): part is string => part !== null)
}
