import { useRef, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CalendarDotsIcon, CaretRightIcon, ClockIcon, WarningCircleIcon, WrenchIcon } from 'phosphor-react-native'
import { CALENDAR_DAY_TILE_WIDTH, CalendarDayTile } from '@/components/home/CalendarDayTile'
import { CalendarEventRow } from '@/components/home/CalendarEventRow'
import { HomeSection } from '@/components/home/HomeSection'
import { RetryLine } from '@/components/common/RetryLine'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCountingSchedules } from '@/hooks/farm/useCountingSchedules'
import { useFarms } from '@/hooks/farm/useFarms'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useAllMaintenancePlans } from '@/hooks/maintenance/useAllMaintenancePlans'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CountingDayWindows } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'
import {
  buildExpertCalendar,
  findLateDatesBefore,
  findNextEventDate,
  getWeekdayIndex,
  type CalendarEvent,
} from '@/utils/expertCalendar.utils'
import { t } from '@/utils/i18n.utils'
import { getMaintenanceEquipmentLabel } from '@/utils/label.utils'
import { formatMaintenanceDate } from '@/utils/maintenance.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'

// Thẻ lúc đang tải: chữ tháng + hàng ô ngày + một dòng lịch
const CARD_SKELETON_HEIGHT = 220
const TILE_GAP = Spacing.sm
const TILE_STEP = CALENDAR_DAY_TILE_WIDTH + TILE_GAP

// Thứ theo getUTCDay (0 = Chủ nhật), câu tiếng Việt, dịch bằng t()
const SHORT_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const
const FULL_WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'] as const

// "Thứ Tư 02/12" — năm thêm khi cần
const formatDayName = (date: string, hasYear = false) => {
  const [year, month, day] = date.split('-')
  const weekday = t(FULL_WEEKDAYS[getWeekdayIndex(date)])
  return hasYear ? `${weekday} ${day}/${month}/${year}` : `${weekday} ${day}/${month}`
}

const formatWindows = (windows: CountingDayWindows) =>
  t('Sáng {morning} · Chiều {evening}', {
    morning: `${windows.morning.start}–${windows.morning.end}`,
    evening: `${windows.evening.start}–${windows.evening.end}`,
  })

interface ExpertCalendarProps {
  // Mọi farm chuyên gia thuộc về
  farmIds: string[]
  // Thuộc từ 2 farm: nơi của mỗi lịch ghi kèm tên farm
  showsFarmName: boolean
}

// Lịch ở Trang chủ chuyên gia (user, 02/12/2026, theo ảnh mẫu): hàng ô ngày cuộn ngang từ vài ngày trước (03/12/2026: lùi xem việc
// quá hạn chưa xong, mở sẵn ở hôm nay) tới việc xa nhất backend đã có —
// hạn bảo trì (OPS-FR-005), khung đếm tạm và ngày bắt đầu hồ sơ đếm theo mùa (VISION-FR-019); ngày có lịch có chấm tròn. Dưới hàng ô
// là lịch của ngày đang chọn, chạm một dòng để mở màn của nó; ngày trống thì có lối tắt tới ngày có lịch gần nhất
export function ExpertCalendar({ farmIds, showsFarmName }: ExpertCalendarProps) {
  const palette = usePalette()
  const directory = useZoneDirectory()
  const farmsQuery = useFarms()
  const today = getVietnamDate()
  const scopeHouses = [...directory.houseById.values()].filter(house => farmIds.includes(house.farm_id))
  const houseIds = scopeHouses.map(house => house._id)
  const plansQuery = useAllMaintenancePlans()
  const schedulesQuery = useCountingSchedules(houseIds)
  const plans = (plansQuery.data ?? []).filter(plan => farmIds.includes(plan.farm_id))
  const calendar = buildExpertCalendar(
    plans,
    schedulesQuery.views.filter(view => houseIds.includes(view.house_id)),
    today,
  )
  const [pickedDate, setPickedDate] = useState(today)
  // Đổi phạm vi làm hàng ô ngắn lại thì ngày đã chọn có thể không còn: về hôm nay
  const selectedDate = calendar.days.includes(pickedDate) ? pickedDate : today
  const listRef = useRef<FlatList<string>>(null)
  const selectedEvents = calendar.eventsByDate.get(selectedDate) ?? []
  const nextDate = findNextEventDate(calendar, selectedDate)
  // Ngày đã qua còn bảo trì chưa xong: lối tắt ở lịch hôm nay, tới ngày gần nhất
  const lateDates = selectedDate === today ? findLateDatesBefore(calendar, today) : []
  const latestLateDate = lateDates.at(-1)
  // Hàng ô mở sẵn ở hôm nay, ô hôm qua ló ra bên trái để biết lùi được
  const todayIndex = calendar.days.indexOf(today)

  // Nơi của một lịch: tên nhà, thuộc từ 2 farm thì kèm tên farm
  const getLocationText = (eventHouseId: string) => {
    const house = directory.houseById.get(eventHouseId)
    if (!house) return '_'
    const farmName = farmsQuery.data?.data.find(farm => farm._id === house.farm_id)?.name
    return showsFarmName && farmName ? `${farmName} › ${house.name}` : house.name
  }

  const jumpTo = (date: string) => {
    setPickedDate(date)
    const index = calendar.days.indexOf(date)
    if (index >= 0) listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true })
  }

  const openEvent = (event: CalendarEvent) => {
    if (event.kind === 'maintenance') {
      // Kế hoạch đến hạn nằm ở phần "Đến hạn"; kế hoạch chưa đến hạn chỉ có ở phần "Tất cả"
      router.push({ pathname: '/maintenance', params: event.isLate ? {} : { tab: 'all' } })
      return
    }
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: event.houseId, section: 'counting-schedule', returnTo: RETURN_TO_HOME },
    })
  }

  const renderEvent = (event: CalendarEvent, index: number) => {
    const location = getLocationText(event.houseId)
    const hasDivider = index < selectedEvents.length - 1
    if (event.kind === 'maintenance') {
      const plan = event.plan
      let statusText: string | null = null
      if (event.isLate) {
        statusText =
          plan.state === 'OVERDUE'
            ? plan.due_since
              ? t('Quá hạn từ {date}', { date: formatMaintenanceDate(plan.due_since) })
              : t('Quá hạn')
            : t('Đến hạn')
      }
      return (
        <CalendarEventRow
          key={event.key}
          icon={WrenchIcon}
          title={getMaintenanceEquipmentLabel(plan.equipment)}
          statusText={statusText}
          lines={[location]}
          onPress={() => openEvent(event)}
          hasDivider={hasDivider}
        />
      )
    }
    const isProfile = event.kind === 'counting_profile'
    return (
      <CalendarEventRow
        key={event.key}
        icon={isProfile ? CalendarDotsIcon : ClockIcon}
        title={isProfile ? t('Bắt đầu hồ sơ đếm {name}', { name: event.profileName }) : t('Khung đếm tạm')}
        lines={[formatWindows(event.windows), location]}
        onPress={() => openEvent(event)}
        hasDivider={hasDivider}
      />
    )
  }

  // Lịch của ngày đang chọn, cùng thẻ với hàng ô ngày (dưới đường kẻ mảnh)
  const renderAgenda = () => {
    // Khung báo đỏ (user, 06/12/2026): còn bảo trì quá hạn chưa xong ở ngày đã qua; chạm để nhảy tới ngày gần nhất đó
    const lateDetail = latestLateDate
      ? lateDates.length > 1
        ? t('Gần nhất: {day} · {count} ngày còn việc', { day: formatDayName(latestLateDate), count: lateDates.length })
        : formatDayName(latestLateDate)
      : ''
    const lateShortcut = latestLateDate ? (
      <PressableScale
        onPress={() => jumpTo(latestLateDate)}
        style={[styles.lateBox, { borderColor: palette.severityCritical, backgroundColor: palette.surface }]}
        accessibilityRole="button"
        accessibilityLabel={`${t('Còn việc quá hạn chưa xong')}, ${lateDetail}`}
      >
        <WarningCircleIcon size={24} color={palette.severityCritical} weight="fill" />
        <View style={styles.lateTexts}>
          <Text variant="body" weight="semiBold" color={palette.severityCritical}>
            {t('Còn việc quá hạn chưa xong')}
          </Text>
          <Text variant="small" color={palette.text}>
            {lateDetail}
          </Text>
        </View>
        <CaretRightIcon size={16} color={palette.severityCritical} weight="bold" />
      </PressableScale>
    ) : null
    if (selectedEvents.length > 0) {
      return (
        <View>
          {lateShortcut}
          {selectedEvents.map(renderEvent)}
        </View>
      )
    }
    const [, month, day] = selectedDate.split('-')
    return (
      <View style={styles.empty}>
        <Text variant="body" color={palette.textSecondary}>
          {selectedDate === today ? t('Hôm nay không có lịch') : t('Ngày {date} không có lịch', { date: `${day}/${month}` })}
        </Text>
        {lateShortcut}
        {nextDate && (
          <Button
            label={t('Lịch gần nhất: {day}', { day: formatDayName(nextDate) })}
            variant="link"
            onPress={() => jumpTo(nextDate)}
          />
        )}
      </View>
    )
  }

  const isLoading = plansQuery.isLoading || schedulesQuery.isLoading
  const isError = plansQuery.isError || schedulesQuery.isError
  const [selectedYear, selectedMonth] = selectedDate.split('-')

  // Một khối liền (user, 02/12/2026): tháng, hàng ô ngày và lịch của ngày chọn nằm chung một thẻ trắng, ngăn bằng đường kẻ mảnh
  return (
    <HomeSection title={t('Lịch')} caption={t('Hôm nay, {day}', { day: formatDayName(today, true) })}>
      {isLoading ? (
        <Skeleton width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} />
      ) : (
        <Card style={styles.card}>
          <Text variant="small" weight="semiBold">
            {t('Tháng {month}/{year}', { month: Number(selectedMonth), year: selectedYear })}
          </Text>
          <FlatList
            ref={listRef}
            horizontal
            data={calendar.days}
            keyExtractor={date => date}
            showsHorizontalScrollIndicator={false}
            // Hàng ô chạy sát mép thẻ, ô đầu thẳng lề với chữ tháng
            style={styles.strip}
            contentContainerStyle={styles.stripContent}
            getItemLayout={(_, index) => ({ length: TILE_STEP, offset: TILE_STEP * index, index })}
            initialScrollIndex={Math.max(0, todayIndex - 1)}
            renderItem={({ item: date }) => {
              const eventCount = calendar.eventsByDate.get(date)?.length ?? 0
              return (
                <View style={styles.tileSlot}>
                  <CalendarDayTile
                    date={date}
                    weekdayLabel={t(SHORT_WEEKDAYS[getWeekdayIndex(date)])}
                    isSelected={date === selectedDate}
                    isToday={date === today}
                    hasEvents={eventCount > 0}
                    onSelect={setPickedDate}
                    accessibilityLabel={
                      eventCount > 0
                        ? t('{day}, {count} lịch', { day: formatDayName(date), count: eventCount })
                        : formatDayName(date)
                    }
                  />
                </View>
              )
            }}
          />
          <View style={[styles.divider, { backgroundColor: palette.divider }]} />
          {isError && (
            <RetryLine
              message={t('Không tải được lịch')}
              onRetry={() => {
                void plansQuery.refetch()
                void schedulesQuery.refetch()
              }}
            />
          )}
          {renderAgenda()}
        </Card>
      )}
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  // overflow hidden: hàng ô cuộn bị cắt theo góc bo của thẻ
  card: { gap: Spacing.md, overflow: 'hidden' },
  strip: { marginHorizontal: -Spacing.lg },
  stripContent: { paddingHorizontal: Spacing.lg },
  // Đường kẻ chạy hết bề ngang thẻ
  divider: { height: BorderWidth.hairline, marginHorizontal: -Spacing.lg },
  // Mỗi ô kèm khoảng cách bên phải, để getItemLayout tính đúng vị trí khi nhảy tới một ngày
  tileSlot: { width: TILE_STEP, alignItems: 'flex-start' },
  empty: { gap: Spacing.xs, alignItems: 'flex-start' },
  lateBox: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: BorderWidth.strong,
    borderRadius: Radius.md,
  },
  lateTexts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
