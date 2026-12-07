import { router } from 'expo-router'
import { BasketIcon } from 'phosphor-react-native'
import { HomeLinkRow } from '@/components/home/HomeLinkRow'
import { useFarmHouseScope } from '@/hooks/farm/useFarmHouseScope'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { getVietnamDate } from '@/utils/date.utils'
import { summarizeHarvestOverview } from '@/utils/harvest.utils'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'

// Như dải số của màn Thu hoạch: số kg hiện 2 chữ số lẻ
const KILOGRAM_DIGITS = 2

// Dòng "Thu hoạch" của khung Theo dõi ở Trang chủ (SF-06): sản lượng năm nay (lần thu đã xác nhận) của nhà đang chọn ở hàng lọc Trang trại · Nhà (nhớ
// chung với tab Trang trại); chạm mở màn /harvests — dải số, các lần thu, chu kỳ thu, biểu đồ, đổi trang trại / nhà ở đó
export function HarvestRow() {
  const scope = useFarmHouseScope()
  const house = scope.house
  // Cùng query với màn Thu hoạch nên mở màn là có số ngay
  const zonesQuery = useHouseZones(house?._id ?? '')
  const harvestsQuery = useFarmHarvests(house?.farm_id ?? '')

  const getSummary = (): string => {
    if (!house) return t('Các lần thu, chu kỳ thu và sản lượng của nhà yến')
    if (!zonesQuery.data || !harvestsQuery.data) return house.name
    const zoneIds = zonesQuery.data.map(zone => zone._id)
    const { year } = summarizeHarvestOverview(harvestsQuery.data.data, zoneIds, getVietnamDate())
    return year.runs > 0
      ? t('{house} · năm {year}: {kg} kg, {runs} đợt thu', {
          house: house.name,
          year: year.year,
          kg: formatDecimal(year.kilograms, KILOGRAM_DIGITS),
          runs: year.runs,
        })
      : t('{house} · năm {year} chưa có đợt thu nào', { house: house.name, year: year.year })
  }

  return (
    <HomeLinkRow
      icon={BasketIcon}
      title={t('Thu hoạch')}
      summary={getSummary()}
      onPress={() => router.push('/harvests')}
      accessibilityHint={t('Mở màn thu hoạch')}
    />
  )
}
