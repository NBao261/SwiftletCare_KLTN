import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CalendarBlankIcon, CalendarDotsIcon, MoonIcon, PlusIcon, SunHorizonIcon } from 'phosphor-react-native'
import { CountingWindowSheet, type CountingWindowTarget } from '@/components/farm/settings/CountingWindowSheet'
import { SettingsEditActions } from '@/components/farm/settings/SettingsEditActions'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SegmentedTabs } from '@/components/common/SegmentedTabs'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCountingSchedule } from '@/hooks/farm/useCountingSchedule'
import { useExpertReviewNote } from '@/hooks/farm/useExpertReviewNote'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateCountingSchedule } from '@/hooks/farm/useUpdateCountingSchedule'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type {
  CountingAppliedDay,
  CountingDayWindows,
  CountingSchedule,
  CountingScheduleHistoryEntry,
  CountingScheduleView,
  House,
} from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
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
  validateCountingSchedule,
  type ScheduleHistoryState,
} from '@/utils/countingSchedule.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getCountingWindowSourceLabel, getRoleLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getSettingsSectionId, joinFooterNotes, withExpertReviewMessage } from '@/utils/settingsSection.utils'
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

interface CountingScheduleSectionProps {
  house: House
  editor: SectionEditor
  onSaved: (message: string) => void
}

// Khung đang áp cho ngày không thuộc hồ sơ hay khung tạm: khung riêng của nhà trong bản nháp, không có thì khung hệ thống
function getEffectiveDefault(schedule: CountingSchedule, view: CountingScheduleView): CountingDayWindows {
  if (schedule.default_windows) return schedule.default_windows
  return view.system_default_windows ?? view.default_windows
}

// Bản nháp có khác lịch đang lưu không; chưa đặt và đã bỏ khung mặc định riêng (undefined, null) coi là như nhau
function isScheduleChanged(draft: CountingSchedule, saved: CountingSchedule): boolean {
  const normalize = (schedule: CountingSchedule) =>
    JSON.stringify({ ...schedule, default_windows: schedule.default_windows ?? null })
  return normalize(draft) !== normalize(saved)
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
    days.push({ title: t('Từ mai {date}', { date: formatDateRange(view.tomorrow.date, view.tomorrow.date) }), day: view.tomorrow })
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

// Khung mặc định của nhà, hai tab hồ sơ theo mùa / khung tạm; onPress và các nút chỉ có khi đang sửa (hoặc người sửa được ở chế độ
// xem: nút Thêm vào chế độ sửa)
function ScheduleLists({
  schedule,
  view,
  listTab,
  onChangeTab,
  onPressDefault,
  onResetDefault,
  onPressProfile,
  onPressTemporary,
  onAdd,
}: {
  schedule: CountingSchedule
  view: CountingScheduleView
  listTab: ListTab
  onChangeTab: (tab: ListTab) => void
  onPressDefault?: () => void
  onResetDefault?: () => void
  onPressProfile?: (index: number) => void
  onPressTemporary?: (index: number) => void
  onAdd?: (kind: 'profile' | 'temporary') => void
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
            onPress={onPressDefault}
          />
        </SettingsList>
        {onResetDefault && schedule.default_windows && (
          <Button label={t('Dùng khung hệ thống')} variant="outline" size="sm" onPress={onResetDefault} style={styles.inlineButton} />
        )}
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
            ? t('Mỗi hồ sơ một khoảng ngày trong năm, lặp lại hằng năm (VD từ 1/9 đến 14/1 là vắt qua năm mới), không chồng nhau.')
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
                onPress={onPressProfile ? () => onPressProfile(index) : undefined}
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
                onPress={onPressTemporary ? () => onPressTemporary(index) : undefined}
              />
            ))}
          </SettingsList>
        )}
        {onAdd && (
          <Button
            label={isProfiles ? t('Thêm hồ sơ') : t('Thêm khung tạm')}
            variant="outline"
            size="md"
            trailingIcon={PlusIcon}
            onPress={() => onAdd(isProfiles ? 'profile' : 'temporary')}
            disabled={
              isProfiles ? schedule.profiles.length >= MAX_SCHEDULE_PROFILES : schedule.temporary.length >= MAX_TEMPORARY_WINDOWS
            }
          />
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
            : schedule.profiles
                .map(profile => `${profile.name} (${formatMonthDayRange(profile.from, profile.to)})`)
                .join(', ')
        }`}
      </Text>
      <Text variant="small">
        {`${t('Khung tạm')}: ${
          schedule.temporary.length === 0 ? '_' : schedule.temporary.map(window => formatDateRange(window.from, window.to)).join(', ')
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

// Phần đang sửa: bản nháp lịch, chạm một dòng để sửa hoặc xoá, thêm hồ sơ hay khung tạm; Cập nhật kiểm chồng ngày rồi gửi cả lịch
// (backend áp từ ngày mai)
function CountingScheduleEditor({
  house,
  view,
  editor,
  onSaved,
  startWith,
  listTab,
  onChangeTab,
}: CountingScheduleSectionProps & {
  view: CountingScheduleView
  startWith: 'profile' | 'temporary' | null
  listTab: ListTab
  onChangeTab: (tab: ListTab) => void
}) {
  const [schedule, setSchedule] = useState<CountingSchedule>(view.schedule)
  // Bấm "Thêm…" khi đang xem: vào chế độ sửa và mở sẵn sheet thêm
  const [target, setTarget] = useState<{ value: CountingWindowTarget; index: number | null } | null>(() =>
    startWith ? { value: { kind: startWith, initial: null }, index: null } : null,
  )
  const [error, setError] = useState<string | null>(null)
  const updateCountingSchedule = useUpdateCountingSchedule()
  const isChanged = isScheduleChanged(schedule, view.schedule)

  const applySchedule = (next: CountingSchedule) => {
    setSchedule(next)
    editor.setDirty(isScheduleChanged(next, view.schedule))
    setTarget(null)
    setError(null)
  }

  // Thay mục ở vị trí index, không có index thì thêm vào cuối
  const replaceAt = <Item,>(items: Item[], index: number | null, item: Item): Item[] =>
    index === null ? [...items, item] : items.map((current, position) => (position === index ? item : current))

  const submit = () => {
    const scheduleError = validateCountingSchedule(schedule)
    if (scheduleError) {
      setError(scheduleError)
      return
    }
    setError(null)
    updateCountingSchedule.mutate(
      { houseId: house._id, schedule },
      {
        onSuccess: () => {
          editor.finishEditing()
          onSaved(t('Đã lưu lịch đếm, áp từ ngày mai.'))
        },
        onError: saveError => setError(getSettingsErrorMessage(saveError)),
      },
    )
  }

  return (
    <>
      <ScheduleLists
        schedule={schedule}
        view={view}
        listTab={listTab}
        onChangeTab={onChangeTab}
        onPressDefault={() => setTarget({ value: { kind: 'default', initial: getEffectiveDefault(schedule, view) }, index: null })}
        onResetDefault={() => applySchedule({ ...schedule, default_windows: null })}
        onPressProfile={index => setTarget({ value: { kind: 'profile', initial: schedule.profiles[index] }, index })}
        onPressTemporary={index => setTarget({ value: { kind: 'temporary', initial: schedule.temporary[index] }, index })}
        onAdd={kind => setTarget({ value: { kind, initial: null }, index: null })}
      />
      <SettingsEditActions
        onSave={submit}
        onCancel={editor.cancelEditing}
        isSaving={updateCountingSchedule.isPending}
        isSaveDisabled={!isChanged}
        error={error}
      />
      {target && (
        <CountingWindowSheet
          target={target.value}
          defaultWindows={getEffectiveDefault(schedule, view)}
          onSubmitProfile={profile => applySchedule({ ...schedule, profiles: replaceAt(schedule.profiles, target.index, profile) })}
          onSubmitTemporary={window =>
            applySchedule({ ...schedule, temporary: replaceAt(schedule.temporary, target.index, window) })
          }
          onSubmitDefault={windows => applySchedule({ ...schedule, default_windows: windows })}
          onDelete={
            target.value.kind === 'default'
              ? schedule.default_windows
                ? () => applySchedule({ ...schedule, default_windows: null })
                : undefined
              : target.index === null
                ? undefined
                : () =>
                    applySchedule(
                      target.value.kind === 'profile'
                        ? { ...schedule, profiles: schedule.profiles.filter((_, position) => position !== target.index) }
                        : { ...schedule, temporary: schedule.temporary.filter((_, position) => position !== target.index) },
                    )
          }
          onClose={() => setTarget(null)}
        />
      )}
    </>
  )
}

// Mục "Lịch đếm chim" của nhà (VISION-FR-019, BR-13), như trang Lịch đếm chim của web: khung đang áp hôm nay (và từ mai khi khác) kèm
// nguồn; khung mặc định của nhà (khung hệ thống hoặc khung riêng); hai tab hồ sơ theo mùa / khung tạm có số đang có trên tối đa; lịch
// sử các lần sửa. Chuyên gia và chủ trại sửa, farm có chuyên gia thì lịch của chủ trại áp ngay và mở mục duyệt (BR-22 nhóm A); kỹ thuật
// viên chỉ xem
export function CountingScheduleSection({ house, editor, onSaved }: CountingScheduleSectionProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const canEdit = canPerform(user, 'editCountingSchedule')
  const reviewNote = useExpertReviewNote(house.farm_id)
  const showSaved = (message: string) => onSaved(withExpertReviewMessage(message, reviewNote))
  const scheduleQuery = useCountingSchedule(house._id)
  const id = getSettingsSectionId('counting-schedule')
  const isEditing = editor.isEditing(id)
  const [startWith, setStartWith] = useState<'profile' | 'temporary' | null>(null)
  // Tab giữ nguyên khi chuyển giữa xem và sửa
  const [listTab, setListTab] = useState<ListTab>('profiles')

  // Thêm ngay từ chế độ xem: mở chế độ sửa rồi mở sheet thêm
  const startAdding = (kind: 'profile' | 'temporary') => {
    setStartWith(kind)
    editor.startEditing(id)
  }

  if (scheduleQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
  if (scheduleQuery.isError || !scheduleQuery.data) {
    return (
      <EmptyState message={t('Không tải được lịch đếm chim')} actionLabel={t('Thử lại')} onAction={() => scheduleQuery.refetch()} />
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
      onEdit={canEdit ? () => editor.startEditing(id) : undefined}
      isEditing={isEditing}
      footerNote={canEdit ? joinFooterNotes(t('Lịch mới áp từ ngày mai; các phiên hôm nay giữ khung cũ'), reviewNote) : undefined}
    >
      <AppliedDays view={view} />
      {isEditing ? (
        <CountingScheduleEditor
          house={house}
          view={view}
          editor={editor}
          onSaved={showSaved}
          startWith={startWith}
          listTab={listTab}
          onChangeTab={setListTab}
        />
      ) : (
        <>
          <ScheduleLists
            schedule={view.schedule}
            view={view}
            listTab={listTab}
            onChangeTab={setListTab}
            onAdd={canEdit ? startAdding : undefined}
          />
          {!canEdit && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Bạn chỉ xem mục này')}
            </Text>
          )}
        </>
      )}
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
