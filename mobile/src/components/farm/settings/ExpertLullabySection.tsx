import { StyleSheet, View } from 'react-native'
import { SpeakerHighIcon } from 'phosphor-react-native'
import { SettingsMetaGrid } from '@/components/farm/settings/SettingsMetaGrid'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable, type SettingsTableRow } from '@/components/farm/settings/SettingsTable'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useAudioTracks } from '@/hooks/device/useAudioTracks'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import type { SensorNode } from '@/types'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'
import { formatSpeakerWindows, getSdFileName, MAX_SPEAKER_VOLUME } from '@/utils/speakerSchedule.utils'

const BYTES_PER_MEGABYTE = 1024 * 1024
const TRACK_SKELETON_HEIGHT = 56

interface ExpertLullabySectionProps {
  controller: SensorNode
  // Tên Zone: nhãn phạm vi góc phải của mục
  zoneName: string
  // Zone có từ 2 bộ điều khiển thì dòng phụ ghi mã bộ điều khiển
  showDeviceId: boolean
  editor: SectionEditor
}

// Danh mục bài loa ru của controller (ENV-FR-013c), chỉ xem: bài mặc định, đã chép thẻ SD chưa. Đặt bài mặc định, phát thử, đánh dấu
// thẻ SD, xoá là việc của chủ trại
function TrackList({ controller }: { controller: SensorNode }) {
  const palette = usePalette()
  const tracksQuery = useAudioTracks(controller._id, true)
  const tracks = tracksQuery.data ?? []
  const currentTrack = controller.audio?.current_track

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
      <Text variant="small" color={palette.textSecondary}>
        {t(
          'Tải bài mới lên và nghe bản gốc làm trên web. Chép file đúng tên 000N.mp3 vào thẻ SD rồi đánh dấu "Đã chép vào thẻ SD".',
        )}
      </Text>
    </>
  )
}

// Bản riêng của chuyên gia, chỉ xem, chép từ ExpertLullabySection (05/12/2026, ROLE_REVIEW X6; Report 3 §2.4: chuyên gia "read"):
// mục "Loa ru" của một bộ điều khiển — lịch phát, khung giờ, âm lượng, bài mặc định và danh mục bài (ENV-FR-013b/c). Chủ trại sửa ở
// màn của mình
export function ExpertLullabySection({ controller, zoneName, showDeviceId, editor }: ExpertLullabySectionProps) {
  const palette = usePalette()
  const id = `lullaby:${controller._id}`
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
      isEditing={false}
    >
      <SettingsMetaGrid
        items={[
          { label: t('Phát theo lịch'), value: isEnabled ? t('Bật') : t('Tắt') },
          { label: t('Khung giờ'), value: savedWindows.length > 0 ? formatSpeakerWindows(savedWindows) : '_' },
          { label: t('Âm lượng'), value: volume === undefined ? '_' : `${volume}/${MAX_SPEAKER_VOLUME}` },
          { label: t('Bài mặc định'), value: currentTrack === undefined ? '_' : getSdFileName(currentTrack) },
        ]}
      />
      <View style={[styles.divider, { backgroundColor: palette.divider }]} />
      <TrackList controller={controller} />
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overline: { textTransform: 'uppercase', letterSpacing: 1 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  divider: { height: BorderWidth.hairline * 2 },
})
