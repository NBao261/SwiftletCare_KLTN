import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CalendarBlankIcon, CalendarDotsIcon, MoonIcon, SunHorizonIcon } from 'phosphor-react-native'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SegmentedTabs } from '@/components/common/SegmentedTabs'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCountingSchedule } from '@/hooks/farm/useCountingSchedule'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import type {
  CountingAppliedDay,
  CountingDayWindows,
  CountingSchedule,
  CountingScheduleHistoryEntry,
  CountingScheduleView,
  House,
} from '@/types'
import {
  countDays,
  formatDateRange,
  formatDayWindowsInline,
  formatMonthDayRange,
  formatTimeWindow,
  getScheduleHistoryRows,
  isSameDayWindows,
  MAX_SCHEDULE_PROFILES,
  MAX_TEMPORARY_WINDOWS,
  type ScheduleHistoryState,
} from '@/utils/countingSchedule.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getCountingWindowSourceLabel, getRoleLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 72
const ICON_SIZE = 14
// Lịch sử dài: hiện sẵn vài lần sửa mới nhất, bấm "Xem tất cả" để hiện hết
const HISTORY_PREVIEW_COUNT = 3

// Hai danh sách của lịch, đổi bằng tab như web
type ListTab = 'profiles' | 'temporary'

// Tên trạng thái một lần sửa, cùng web
const HISTORY_STATE_LABELS: Record<ScheduleHistoryState, string> = {
  LATEST: 'Mới nhất',
  APPLIED: 'Đã áp',
  SUPERSEDED: 'Không được áp',
}

interface TechnicianCountingScheduleSectionProps {
  house: House
  editor: SectionEditor
}

// Khung đang áp cho ngày không thuộc hồ sơ hay khung tạm: khung riêng của nhà trong bản nháp, không có thì khung hệ thống
function getEffectiveDefault(schedule: CountingSchedule, view: CountingScheduleView): CountingDayWindows {
  if (schedule.default_windows) return schedule.default_windows
  return view.system_default_windows ?? view.default_windows
}

// Hai khung của một ngày kèm biểu tượng như web: mặt trời mọc cho phiên sáng, trăng cho phiên chiều
function DayWindowsLine({ windows }: { windows: CountingDayWindows }) {
  const palette = usePalette()
  return (
    <View style={styles.windowsLine}>
      <View style={styles.windowItem}>
        <SunHorizonIcon size={ICON_SIZE} color={palette.textSecondary} weight="bold" />
        <Text variant="small">{formatTimeWindow(windows.morning)}</Text>
      </View>
      <View style={styles.windowItem}>
        <MoonIcon size={ICON_SIZE} color={palette.textSecondary} weight="bold" />
        <Text variant="small">{formatTimeWindow(windows.evening)}</Text>
      </View>
    </View>
  )
}

// Khung đang áp hôm nay, và ngày mai khi lịch đã lưu đổi khung, kèm nguồn của khung, như web
function AppliedDays({ view }: { view: CountingScheduleView }) {
  const palette = usePalette()
  const days: { title: string; day: CountingAppliedDay }[] = [
    { title: t('Hôm nay {date}', { date: formatDateRange(view.today.date, view.today.date) }), day: view.today },
  ]
  if (view.tomorrow && !isSameDayWindows(view.today, view.tomorrow)) {
    days.push({
      title: t('Từ mai {date}', { date: formatDateRange(view.tomorrow.date, view.tomorrow.date) }),
      day: view.tomorrow,
    })
  }

  return (
    <View style={styles.stack}>
      {days.map(({ title, day }) => (
        <View key={day.date} style={[styles.appliedDay, { backgroundColor: palette.surfaceStrong }]}>
          <View style={styles.appliedHeader}>
            <CalendarDotsIcon size={ICON_SIZE} color={palette.text} weight="bold" />
            <Text variant="small" weight="semiBold" style={styles.flex}>
              {title}
            </Text>
            <View style={[styles.sourcePill, { backgroundColor: palette.surface }]}>
              <Text variant="small" weight="semiBold" color={palette.textSecondary}>
                {getCountingWindowSourceLabel(day.source)}
              </Text>
            </View>
          </View>
          <DayWindowsLine windows={day} />
        </View>
      ))}
    </View>
  )
}

// Khung mặc định của nhà, hai tab hồ sơ theo mùa / khung tạm; chỉ xem nên các dòng không bấm được
function ScheduleLists({
  schedule,
  view,
  listTab,
  onChangeTab,
}: {
  schedule: CountingSchedule
  view: CountingScheduleView
  listTab: ListTab
  onChangeTab: (tab: ListTab) => void
}) {
  const palette = usePalette()
  const isProfiles = listTab === 'profiles'

  return (
    <>
      <View style={styles.stack}>
        <Text variant="body" weight="semiBold">
          {t('Khung mặc định của nhà')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {schedule.default_windows
            ? t('Nhà này dùng khung riêng thay khung hệ thống.')
            : t('Đang dùng khung hệ thống. Sửa khung để đặt khung riêng cho nhà này.')}{' '}
          {t('Áp cho những ngày không thuộc hồ sơ theo mùa hay khung tạm.')}
        </Text>
        <SettingsList isEmpty={false} emptyText="">
          <SettingsListRow
            title={schedule.default_windows ? t('Khung riêng của nhà') : t('Khung hệ thống')}
            caption={formatDayWindowsInline(getEffectiveDefault(schedule, view))}
            hasDivider={false}
          />
        </SettingsList>
      </View>

      <SegmentedTabs
        options={[
          { id: 'profiles', label: t('Hồ sơ theo mùa ({n})', { n: schedule.profiles.length }) },
          { id: 'temporary', label: t('Khung tạm ({n})', { n: schedule.temporary.length }) },
        ]}
        selectedId={listTab}
        onSelect={onChangeTab}
        accessibilityLabel={t('Hồ sơ theo mùa và khung tạm')}
      />
      <View style={styles.stack}>
        <Text variant="small" weight="semiBold">
          {isProfiles
            ? t('Đang có {n} trong tối đa {max} hồ sơ', { n: schedule.profiles.length, max: MAX_SCHEDULE_PROFILES })
            : t('Đang có {n} trong tối đa {max} khung', { n: schedule.temporary.length, max: MAX_TEMPORARY_WINDOWS })}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {isProfiles
            ? t(
                'Mỗi hồ sơ một khoảng ngày trong năm, lặp lại hằng năm (VD từ 1/9 đến 14/1 là vắt qua năm mới), không chồng nhau.',
              )
            : t('Khung cho những ngày cụ thể (VD đợt mưa bão), thắng hồ sơ theo mùa, không chồng nhau.')}
        </Text>
        {isProfiles ? (
          <SettingsList isEmpty={schedule.profiles.length === 0} emptyText={t('Chưa có hồ sơ theo mùa.')}>
            {schedule.profiles.map((profile, index) => (
              <SettingsListRow
                key={`profile-${index}`}
                title={profile.name || formatMonthDayRange(profile.from, profile.to)}
                trailing={formatMonthDayRange(profile.from, profile.to)}
                isTrailingMuted
                caption={formatDayWindowsInline(profile)}
                hasDivider={index > 0}
              />
            ))}
          </SettingsList>
        ) : (
          <SettingsList isEmpty={schedule.temporary.length === 0} emptyText={t('Chưa có khung tạm.')}>
            {schedule.temporary.map((window, index) => (
              <SettingsListRow
                key={`temporary-${index}`}
                title={formatDateRange(window.from, window.to)}
                trailing={t('{days} ngày', { days: countDays(window.from, window.to) })}
                isTrailingMuted
                caption={formatDayWindowsInline(window)}
                hasDivider={index > 0}
              />
            ))}
          </SettingsList>
        )}
      </View>
    </>
  )
}

// Một lần sửa lịch, như dòng bảng Lịch sử của web: ngày áp và trạng thái; người sửa, lúc sửa; khung mặc định, hồ sơ, khung tạm lúc đó
function HistoryItem({
  entry,
  state,
  hasDivider,
}: {
  entry: CountingScheduleHistoryEntry
  state: ScheduleHistoryState
  hasDivider: boolean
}) {
  const palette = usePalette()
  const { schedule } = entry
  const isSuperseded = state === 'SUPERSEDED'

  return (
    <View style={[styles.historyItem, hasDivider && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}>
      <View style={styles.appliedHeader}>
        <Text
          variant="small"
          weight="semiBold"
          color={isSuperseded ? palette.textSecondary : palette.text}
          style={[styles.flex, isSuperseded && styles.strike]}
        >
          {t('Áp từ {date}', { date: formatDateRange(entry.effective_from, entry.effective_from) })}
        </Text>
        <View style={[styles.sourcePill, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t(HISTORY_STATE_LABELS[state])}
          </Text>
        </View>
      </View>
      <Text variant="small" color={palette.textSecondary}>
        {`${entry.changed_by_role ? getRoleLabel(entry.changed_by_role) : '_'} · ${formatDateTime(entry.changed_at)}`}
      </Text>
      {isSuperseded && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Bị lần sửa sau trong cùng ngày thay trước khi áp')}
        </Text>
      )}
      <Text variant="small">
        {`${t('Khung mặc định')}: ${schedule.default_windows ? formatDayWindowsInline(schedule.default_windows) : t('Khung hệ thống')}`}
      </Text>
      <Text variant="small">
        {`${t('Hồ sơ theo mùa')}: ${
          schedule.profiles.length === 0
            ? '_'
            : schedule.profiles.map(profile => `${profile.name} (${formatMonthDayRange(profile.from, profile.to)})`).join(', ')
        }`}
      </Text>
      <Text variant="small">
        {`${t('Khung tạm')}: ${
          schedule.temporary.length === 0
            ? '_'
            : schedule.temporary.map(window => formatDateRange(window.from, window.to)).join(', ')
        }`}
      </Text>
    </View>
  )
}

// Lịch sử các lần sửa, mới nhất trước, như thẻ Lịch sử của web
function ScheduleHistory({ history }: { history: CountingScheduleHistoryEntry[] }) {
  const palette = usePalette()
  const [isShowingAll, setShowingAll] = useState(false)
  const rows = getScheduleHistoryRows(history)
  const shownRows = isShowingAll ? rows : rows.slice(0, HISTORY_PREVIEW_COUNT)

  return (
    <View style={[styles.stack, styles.historyBlock, { borderTopColor: palette.divider }]}>
      <Text variant="body" weight="semiBold">
        {t('Lịch sử')}
      </Text>
      {rows.length === 0 ? (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có lần sửa nào; nhà đang dùng khung mặc định.')}
        </Text>
      ) : (
        shownRows.map((row, index) => (
          <HistoryItem key={row.entry.changed_at} entry={row.entry} state={row.state} hasDivider={index > 0} />
        ))
      )}
      {rows.length > HISTORY_PREVIEW_COUNT && (
        <Button
          label={isShowingAll ? t('Thu gọn') : t('Xem tất cả ({count})', { count: rows.length })}
          variant="link"
          onPress={() => setShowingAll(current => !current)}
          style={styles.inlineButton}
        />
      )}
    </View>
  )
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay CountingScheduleSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Lịch đếm
// chim" của nhà (VISION-FR-019, BR-13) — khung đang áp hôm nay (và từ mai khi khác) kèm nguồn; khung mặc định của nhà; hai tab hồ sơ
// theo mùa / khung tạm; lịch sử các lần sửa. Chuyên gia và chủ trại sửa ở màn của họ; kỹ thuật viên chỉ xem
export function TechnicianCountingScheduleSection({ house, editor }: TechnicianCountingScheduleSectionProps) {
  const palette = usePalette()
  const scheduleQuery = useCountingSchedule(house._id)
  const id = getSettingsSectionId('counting-schedule')
  const [listTab, setListTab] = useState<ListTab>('profiles')

  if (scheduleQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
  if (scheduleQuery.isError || !scheduleQuery.data) {
    return (
      <EmptyState
        message={t('Không tải được lịch đếm chim')}
        actionLabel={t('Thử lại')}
        onAction={() => scheduleQuery.refetch()}
      />
    )
  }
  const view = scheduleQuery.data

  return (
    <SettingsSection
      icon={CalendarBlankIcon}
      title={t('Lịch đếm chim')}
      subtitle={t('Khung giờ hai phiên đếm sáng và chiều. Lịch sửa hôm nay áp từ ngày mai.')}
      scopeLabel={t('Nhà')}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
      isEditing={false}
    >
      <AppliedDays view={view} />
      <ScheduleLists schedule={view.schedule} view={view} listTab={listTab} onChangeTab={setListTab} />
      <Text variant="small" color={palette.textSecondary}>
        {t('Bạn chỉ xem mục này')}
      </Text>
      <ScheduleHistory history={view.history ?? []} />
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.sm },
  flex: { flex: 1 },
  appliedDay: { gap: Spacing.xs, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  appliedHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  sourcePill: { borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  windowsLine: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.lg, rowGap: Spacing.xs },
  windowItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  inlineButton: { alignSelf: 'flex-start' },
  historyBlock: { borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.md },
  historyItem: { gap: Spacing.xs, paddingTop: Spacing.sm },
  strike: { textDecorationLine: 'line-through' },
})
