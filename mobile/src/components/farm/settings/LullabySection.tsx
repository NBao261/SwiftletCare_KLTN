import { useState } from 'react'
import { Alert as NativeAlert, Pressable, StyleSheet, View } from 'react-native'
import {
  CaretDownIcon,
  CheckCircleIcon,
  MusicNotesIcon,
  PlayIcon,
  SpeakerHighIcon,
  TrashIcon,
  XCircleIcon,
} from 'phosphor-react-native'
import { ActionMenuSheet, type MenuAction } from '@/components/farm/ActionMenuSheet'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { SettingsEditActions } from '@/components/farm/settings/SettingsEditActions'
import { SettingsMetaGrid } from '@/components/farm/settings/SettingsMetaGrid'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable, type SettingsTableRow } from '@/components/farm/settings/SettingsTable'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAudioTracks } from '@/hooks/device/useAudioTracks'
import { useDeleteAudioTrack } from '@/hooks/device/useDeleteAudioTrack'
import { usePlayAudioTrack } from '@/hooks/device/usePlayAudioTrack'
import { useSelectAudioTrack } from '@/hooks/device/useSelectAudioTrack'
import { useSetAudioTrackSynced } from '@/hooks/device/useSetAudioTrackSynced'
import { useStopAudio } from '@/hooks/device/useStopAudio'
import { useUpdateSpeakerSchedule } from '@/hooks/device/useUpdateSpeakerSchedule'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { AudioTrack, SensorNode, SpeakerWindow } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'
import { canPerform } from '@/utils/permission.utils'
import {
  FIRMWARE_DEFAULT_WINDOWS,
  formatSpeakerWindows,
  getSdFileName,
  getSpeakerWindowsError,
  MAX_SPEAKER_VOLUME,
  MAX_SPEAKER_WINDOWS,
  NEW_SPEAKER_WINDOW,
  parseSpeakerVolume,
  SPEAKER_END_HOURS,
  SPEAKER_START_HOURS,
} from '@/utils/speakerSchedule.utils'

const BYTES_PER_MEGABYTE = 1024 * 1024
const TRACK_SKELETON_HEIGHT = 56
// Nút giờ thấp hơn 44 nên nới vùng chạm cho đủ 44 (MOBILE_GUIDE 3.7)
const HOUR_HIT_SLOP = Spacing.xs

interface LullabySectionProps {
  controller: SensorNode
  // Tên Zone: nhãn phạm vi góc phải của mục
  zoneName: string
  // Zone có từ 2 bộ điều khiển thì dòng phụ ghi mã bộ điều khiển
  showDeviceId: boolean
  editor: SectionEditor
  onSaved: (message: string) => void
}

// Ô giờ đang chọn trong bảng giờ: khung nào, giờ bắt đầu hay kết thúc
interface HourTarget {
  index: number
  key: keyof SpeakerWindow
}

// Lịch đang lưu của controller; chưa từng đặt thì lịch mặc định của firmware
function getSavedWindows(controller: SensorNode): SpeakerWindow[] {
  const windows = controller.speaker_schedule?.windows ?? []
  return windows.length > 0 ? windows.map(({ start, end }) => ({ start, end })) : [...FIRMWARE_DEFAULT_WINDOWS]
}

// Phần đang sửa của lịch: bật/tắt, 1–2 khung giờ tròn (chọn trong bảng giờ), âm lượng 0–30 (ENV-FR-013b)
function ScheduleEditor({ controller, editor, onSaved }: Pick<LullabySectionProps, 'controller' | 'editor' | 'onSaved'>) {
  const palette = usePalette()
  const originalEnabled = controller.speaker_schedule?.enabled ?? false
  const originalWindows = getSavedWindows(controller)
  const originalVolume = String(controller.audio?.volume ?? '')
  const [isEnabled, setEnabled] = useState(originalEnabled)
  const [windows, setWindows] = useState<SpeakerWindow[]>(originalWindows)
  const [volumeText, setVolumeText] = useState(originalVolume)
  const [hourTarget, setHourTarget] = useState<HourTarget | null>(null)
  const [error, setError] = useState<string | null>(null)
  const updateSchedule = useUpdateSpeakerSchedule()
  const volume = parseSpeakerVolume(volumeText)
  // Lịch tắt thì không kiểm khung giờ, để vẫn lưu được trạng thái tắt
  const windowsError = isEnabled ? getSpeakerWindowsError(windows) : null
  const volumeError = volume === null ? t('Âm lượng là số nguyên từ 0 đến {max}', { max: MAX_SPEAKER_VOLUME }) : null

  const markDirty = (nextEnabled: boolean, nextWindows: SpeakerWindow[], nextVolume: string) =>
    editor.setDirty(
      nextEnabled !== originalEnabled ||
        nextVolume !== originalVolume ||
        formatSpeakerWindows(nextWindows) !== formatSpeakerWindows(originalWindows),
    )

  const changeEnabled = (next: boolean) => {
    setEnabled(next)
    markDirty(next, windows, volumeText)
  }
  const changeWindows = (next: SpeakerWindow[]) => {
    setWindows(next)
    markDirty(isEnabled, next, volumeText)
  }
  const changeVolume = (text: string) => {
    setVolumeText(text)
    markDirty(isEnabled, windows, text)
  }

  const pickHour = (hour: string) => {
    if (hourTarget) {
      changeWindows(windows.map((window, index) => (index === hourTarget.index ? { ...window, [hourTarget.key]: hour } : window)))
    }
    setHourTarget(null)
  }

  const submit = () => {
    if (volume === null || windowsError) return
    setError(null)
    updateSchedule.mutate(
      { sensorNodeId: controller._id, payload: { enabled: isEnabled, windows, volume } },
      {
        onSuccess: () => {
          editor.finishEditing()
          onSaved(
            controller.status === 'ONLINE'
              ? t('Đã lưu lịch loa ru')
              : t('Đã lưu lịch loa ru, bộ điều khiển sẽ nhận khi kết nối lại'),
          )
        },
        onError: saveError => setError(getSettingsErrorMessage(saveError)),
      },
    )
  }

  const renderHourButton = (index: number, key: keyof SpeakerWindow, label: string) => (
    <Pressable
      onPress={() => setHourTarget({ index, key })}
      disabled={!isEnabled}
      hitSlop={HOUR_HIT_SLOP}
      style={[styles.hourButton, { backgroundColor: palette.surfaceStrong, opacity: isEnabled ? 1 : 0.5 }]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${windows[index][key]}`}
    >
      <Text variant="body" weight="semiBold">
        {windows[index][key]}
      </Text>
      <CaretDownIcon size={14} color={palette.text} weight="bold" />
    </Pressable>
  )

  return (
    <>
      <View style={styles.switchRow}>
        <Text variant="body" weight="semiBold" style={styles.flex}>
          {t('Phát theo lịch')}
        </Text>
        <Switch value={isEnabled} onValueChange={changeEnabled} accessibilityLabel={t('Phát theo lịch')} />
      </View>
      {windows.map((window, index) => (
        <View key={index} style={styles.windowRow}>
          <Text variant="small" color={palette.textSecondary} style={styles.windowLabel}>
            {t('Khung {index}', { index: index + 1 })}
          </Text>
          {renderHourButton(index, 'start', t('Khung {index} · bắt đầu', { index: index + 1 }))}
          <Text variant="body">–</Text>
          {renderHourButton(index, 'end', t('Khung {index} · kết thúc', { index: index + 1 }))}
          {windows.length > 1 && (
            <Button
              label={t('Bỏ')}
              variant="link"
              size="sm"
              disabled={!isEnabled}
              onPress={() => changeWindows(windows.filter((_, position) => position !== index))}
              accessibilityLabel={t('Bỏ khung {index}', { index: index + 1 })}
            />
          )}
        </View>
      ))}
      {windows.length < MAX_SPEAKER_WINDOWS && (
        <Button
          label={t('+ Thêm khung giờ')}
          variant="outline"
          size="sm"
          disabled={!isEnabled}
          onPress={() => changeWindows([...windows, NEW_SPEAKER_WINDOW])}
        />
      )}
      <SettingsMetaGrid
        items={[
          {
            label: t('Âm lượng (0–{max})', { max: MAX_SPEAKER_VOLUME }),
            input: {
              value: volumeText,
              onChangeText: changeVolume,
              label: t('Âm lượng'),
              keyboardType: 'number-pad',
              hasError: volumeError !== null,
              align: 'left',
            },
            error: volumeError,
          },
        ]}
      />
      {windowsError && (
        <Text variant="small" color={palette.alert}>
          {windowsError}
        </Text>
      )}
      <Text variant="small" color={palette.textSecondary}>
        {t('Bộ điều khiển hỗ trợ tối đa 2 khung giờ, theo giờ tròn. Đổi âm lượng lúc loa đang phát sẽ áp dụng từ khung giờ kế tiếp.')}
      </Text>
      <SettingsEditActions
        onSave={submit}
        onCancel={editor.cancelEditing}
        isSaving={updateSchedule.isPending}
        isSaveDisabled={volume === null || windowsError !== null}
        error={error}
      />
      <OptionSheet
        visible={hourTarget !== null}
        title={hourTarget?.key === 'end' ? t('Giờ kết thúc') : t('Giờ bắt đầu')}
        options={(hourTarget?.key === 'end' ? SPEAKER_END_HOURS : SPEAKER_START_HOURS).map(hour => ({ id: hour, label: hour }))}
        selectedId={hourTarget ? windows[hourTarget.index][hourTarget.key] : undefined}
        onSelect={pickHour}
        onClose={() => setHourTarget(null)}
        visibleRows={6}
      />
    </>
  )
}

// Danh mục bài loa ru của controller (ENV-FR-013c): bài mặc định, đã chép thẻ SD chưa. Farm Owner bấm một bài để đặt làm bài mặc
// định, phát thử trên loa, đánh dấu thẻ SD, xoá; kỹ thuật viên chỉ xem. Tải bài lên và nghe bản gốc làm trên web
function TrackList({ controller, onSaved }: Pick<LullabySectionProps, 'controller' | 'onSaved'>) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const canManage = canPerform(user, 'manageLullabyTracks')
  const tracksQuery = useAudioTracks(controller._id, true)
  const tracks = tracksQuery.data ?? []
  const [menuTrack, setMenuTrack] = useState<AudioTrack | null>(null)
  const selectTrack = useSelectAudioTrack()
  const playTrack = usePlayAudioTrack()
  const stopAudio = useStopAudio()
  const setSynced = useSetAudioTrackSynced()
  const deleteTrack = useDeleteAudioTrack()
  const isOnline = controller.status === 'ONLINE'
  const currentTrack = controller.audio?.current_track
  const sensorNodeId = controller._id

  const showError = (title: string) => (error: unknown) => NativeAlert.alert(title, getSettingsErrorMessage(error))

  const confirmDelete = (track: AudioTrack) =>
    NativeAlert.alert(
      t('Xoá "{name}" khỏi danh mục?', { name: track.display_name }),
      t('Chỉ xoá khỏi hệ thống. File trên thẻ SD của bộ điều khiển vẫn còn, cần tự xoá tay nếu muốn.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Xoá'),
          style: 'destructive',
          onPress: () =>
            deleteTrack.mutate(
              { sensorNodeId, trackId: track._id },
              { onSuccess: () => onSaved(t('Đã xoá khỏi danh mục')), onError: showError(t('Xoá thất bại')) },
            ),
        },
      ],
    )

  const menuActions: MenuAction[] = menuTrack
    ? [
        ...(menuTrack.synced_to_sd && menuTrack.track_number !== currentTrack
          ? [
              {
                icon: MusicNotesIcon,
                label: t('Đặt làm bài mặc định'),
                caption: t('Bài phát theo lịch'),
                onPress: () =>
                  selectTrack.mutate(
                    { sensorNodeId, trackId: menuTrack._id },
                    {
                      onSuccess: () => onSaved(t('Đã đặt "{name}" làm bài phát theo lịch', { name: menuTrack.display_name })),
                      onError: showError(t('Chọn bài thất bại')),
                    },
                  ),
              },
            ]
          : []),
        ...(menuTrack.synced_to_sd && isOnline
          ? [
              {
                icon: PlayIcon,
                label: t('Phát thử trên loa'),
                caption: t('Phát thử tự dừng sau 5 phút rồi quay về lịch.'),
                onPress: () =>
                  playTrack.mutate(
                    { sensorNodeId, trackId: menuTrack._id },
                    {
                      onSuccess: () => onSaved(t('Đang phát thử "{name}" trên loa', { name: menuTrack.display_name })),
                      onError: showError(t('Phát thử thất bại')),
                    },
                  ),
              },
            ]
          : []),
        {
          icon: menuTrack.synced_to_sd ? XCircleIcon : CheckCircleIcon,
          label: menuTrack.synced_to_sd ? t('Đánh dấu chưa chép vào thẻ SD') : t('Đánh dấu đã chép vào thẻ SD'),
          caption: t('File {file} trên thẻ SD của bộ điều khiển', { file: getSdFileName(menuTrack.track_number) }),
          onPress: () =>
            setSynced.mutate(
              { sensorNodeId, trackId: menuTrack._id, isSynced: !menuTrack.synced_to_sd },
              { onError: showError(t('Cập nhật thất bại')) },
            ),
        },
        {
          icon: TrashIcon,
          label: t('Xoá'),
          caption: t('Chỉ xoá khỏi danh mục, file trên thẻ SD vẫn còn'),
          onPress: () => confirmDelete(menuTrack),
        },
      ]
    : []

  const rows: SettingsTableRow[] = tracks.map(track => {
    const isCurrent = track.track_number === currentTrack
    const fileText =
      track.file_size_bytes === undefined
        ? getSdFileName(track.track_number)
        : t('{file} · {size} MB', {
            file: getSdFileName(track.track_number),
            size: formatDecimal(track.file_size_bytes / BYTES_PER_MEGABYTE, 1),
          })
    const sdText = track.synced_to_sd ? t('Đã có trên thẻ SD') : t('Chưa chép vào thẻ SD')
    return {
      id: track._id,
      cells: [
        {
          text: track.display_name,
          accessory: (
            <Text variant="small" color={palette.textSecondary}>
              {isCurrent ? `${fileText} · ${t('Bài mặc định')}` : fileText}
            </Text>
          ),
        },
        { text: sdText, isMuted: !track.synced_to_sd },
      ],
      onPress: canManage ? () => setMenuTrack(track) : undefined,
      accessibilityLabel: [track.display_name, fileText, isCurrent ? t('Bài mặc định') : '', sdText].filter(Boolean).join(', '),
    }
  })

  return (
    <>
      <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.overline}>
        {t('Bài loa ru')}
      </Text>
      {tracksQuery.isLoading ? (
        <Skeleton width="100%" height={TRACK_SKELETON_HEIGHT} />
      ) : tracksQuery.isError ? (
        <View style={styles.inlineRow}>
          <Text variant="small" color={palette.alert} style={styles.flex}>
            {t('Không tải được danh sách bài')}
          </Text>
          <Button label={t('Thử lại')} variant="link" size="sm" onPress={() => tracksQuery.refetch()} />
        </View>
      ) : (
        <SettingsTable
          columns={[
            { label: t('Bài'), flex: 2 },
            { label: t('Thẻ SD'), align: 'right', flex: 1.5 },
          ]}
          rows={rows}
          emptyText={t('Chưa có bài nào.')}
        />
      )}
      {canManage && (
        <View style={[styles.stopRow, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" style={styles.flex}>
            {isOnline ? t('Phát thử tự dừng sau 5 phút rồi quay về lịch.') : t('Bộ điều khiển đang mất kết nối. Không phát thử được.')}
          </Text>
          <Button
            label={t('Dừng phát thử')}
            variant="outline"
            size="sm"
            disabled={!isOnline}
            loading={stopAudio.isPending}
            onPress={() =>
              stopAudio.mutate(sensorNodeId, {
                onSuccess: () => onSaved(t('Đã gửi lệnh dừng phát')),
                onError: showError(t('Dừng phát thất bại')),
              })
            }
          />
        </View>
      )}
      <Text variant="small" color={palette.textSecondary}>
        {t('Tải bài mới lên và nghe bản gốc làm trên web. Chép file đúng tên 000N.mp3 vào thẻ SD rồi đánh dấu "Đã chép vào thẻ SD".')}
      </Text>
      <ActionMenuSheet
        visible={menuTrack !== null}
        title={menuTrack?.display_name ?? ''}
        actions={menuActions}
        onClose={() => setMenuTrack(null)}
      />
    </>
  )
}

// Mục "Loa ru" của một bộ điều khiển trong Cài đặt nhà, như lịch và bài loa ru ở trang thiết bị của web: lịch phát, âm lượng, bài
// mặc định (ENV-FR-013b/c). Farm Owner sửa; kỹ thuật viên của nhà được giao chỉ xem
export function LullabySection({ controller, zoneName, showDeviceId, editor, onSaved }: LullabySectionProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const id = `lullaby:${controller._id}`
  const isEditing = editor.isEditing(id)
  const isEnabled = controller.speaker_schedule?.enabled ?? false
  const savedWindows = controller.speaker_schedule?.windows ?? []
  const scheduleText = isEnabled
    ? savedWindows.length > 0
      ? formatSpeakerWindows(savedWindows)
      : t('Lịch mặc định của bộ điều khiển')
    : t('Lịch đang tắt')
  const subtitle = showDeviceId ? `${controller.device_id} · ${scheduleText}` : scheduleText
  const volume = controller.audio?.volume
  const currentTrack = controller.audio?.current_track

  return (
    <SettingsSection
      icon={SpeakerHighIcon}
      title={t('Loa ru')}
      subtitle={subtitle}
      scopeLabel={zoneName}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
      onEdit={canPerform(user, 'editSpeakerSchedule') ? () => editor.startEditing(id) : undefined}
      isEditing={isEditing}
    >
      {isEditing ? (
        <ScheduleEditor controller={controller} editor={editor} onSaved={onSaved} />
      ) : (
        <>
          <SettingsMetaGrid
            items={[
              { label: t('Phát theo lịch'), value: isEnabled ? t('Bật') : t('Tắt') },
              { label: t('Khung giờ'), value: savedWindows.length > 0 ? formatSpeakerWindows(savedWindows) : '_' },
              { label: t('Âm lượng'), value: volume === undefined ? '_' : `${volume}/${MAX_SPEAKER_VOLUME}` },
              { label: t('Bài mặc định'), value: currentTrack === undefined ? '_' : getSdFileName(currentTrack) },
            ]}
          />
          <View style={[styles.divider, { backgroundColor: palette.divider }]} />
          <TrackList controller={controller} onSaved={onSaved} />
        </>
      )}
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  windowRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  windowLabel: { width: 56 },
  hourButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  overline: { textTransform: 'uppercase', letterSpacing: 1 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  divider: { height: BorderWidth.hairline * 2 },
})
