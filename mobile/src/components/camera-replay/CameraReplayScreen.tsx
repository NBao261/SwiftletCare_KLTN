import { useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useIsFocused } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { VideoView } from 'expo-video'
import { PauseIcon, PlayIcon, VideoCameraSlashIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ReplaySegmentList } from '@/components/camera-replay/ReplaySegmentList'
import { ReplayTimeline } from '@/components/camera-replay/ReplayTimeline'
import { PlayerControlButton } from '@/components/home/PlayerControlButton'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useCameraRecordings } from '@/hooks/device/useCameraRecordings'
import { useRemovedRecordedCameras } from '@/hooks/device/useRemovedRecordedCameras'
import { useSessionReplayPlayer } from '@/hooks/device/useSessionReplayPlayer'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecordedSessionName } from '@/types'
import { formatVietnamDayMonthOf, formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getReplayDates, getSortedSegments, hasRecording } from '@/utils/recording.utils'

const ASPECT_RATIO = 9 / 16
const PLAY_BUTTON_SIZE = 56
const SESSIONS: RecordedSessionName[] = ['MORNING_EXIT', 'EVENING_ENTRY']

export interface CameraReplayTarget {
  houseId: string
  cameraId?: string
  // YYYY-MM-DD giờ Việt Nam
  date?: string
  session?: RecordedSessionName
  // Mốc mở sẵn (ISO), ví dụ lúc có cảnh báo: vạch đặt sẵn ở đó, bấm Phát là phát từ mốc này
  at?: string
}

/** Xem lại phiên đếm đã ghi của camera một nhà (VISION-FR-021, BR-36), như tab Xem lại của trang Chim ra vào trên web: chọn cửa,
 * một trong 15 ngày gần nhất và phiên sáng/chiều; video phát lần lượt các đoạn 10 phút, thanh thời gian cho thấy chỗ camera mất
 * hình, chạm thanh hoặc một hàng đoạn để tua. Không tự phát khi mở (tránh tốn dữ liệu di động) — bấm Phát */
export function CameraReplayScreen({
  houseId,
  cameraId,
  date: requestedDate,
  session: requestedSession,
  at,
}: CameraReplayTarget) {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const goBack = useGoBackOrHome()
  const { width: windowWidth } = useWindowDimensions()
  const frameWidth = windowWidth - Spacing.lg * 2

  const { houses } = useAllHouses()
  const houseName = houses.find(house => house._id === houseId)?.name
  const cameraNodesQuery = useCameraNodes()
  // Camera đã gỡ vẫn xem lại được phần đã ghi trong 15 ngày giữ; link từ cảnh báo có thể trỏ tới camera đó
  const removedCamerasQuery = useRemovedRecordedCameras(houseId)
  const installedCameras = (cameraNodesQuery.data?.data ?? []).filter(camera => camera.house_id === houseId)
  const removedCameras = removedCamerasQuery.data ?? []
  const cameras = [...installedCameras, ...removedCameras]
  const isCamerasLoading = cameraNodesQuery.isLoading || removedCamerasQuery.isLoading
  const [pickedCameraId, setPickedCameraId] = useState(cameraId ?? null)
  // Chờ cả hai danh sách: chọn sớm thì mốc của link rơi vào camera khác. Camera của link không thấy vì danh sách đã gỡ lỗi thì
  // không thay bằng camera khác
  const pickedCamera = cameras.find(item => item._id === pickedCameraId)
  const isPickedCameraUnknown = Boolean(pickedCameraId) && !pickedCamera && removedCamerasQuery.isError
  const camera = isCamerasLoading || isPickedCameraUnknown ? null : (pickedCamera ?? cameras[0] ?? null)

  const dates = getReplayDates()
  // Link từ cảnh báo cũ hơn 15 ngày vẫn mở đúng ngày đó; trang báo không còn bản ghi
  const dateOptions = requestedDate && !dates.includes(requestedDate) ? [...dates, requestedDate] : dates
  const [date, setDate] = useState(requestedDate ?? dates[0])
  const [sessionName, setSessionName] = useState<RecordedSessionName>(requestedSession ?? 'MORNING_EXIT')
  const recordingsQuery = useCameraRecordings(camera?._id ?? null, date)
  const session = recordingsQuery.data?.sessions.find(item => item.session === sessionName)
  const replay = useSessionReplayPlayer(session, `${camera?._id}-${date}-${sessionName}`, isFocused)
  // Mốc của link chỉ dùng cho phiên của link, lần đầu
  const [pendingAt, setPendingAt] = useState(at)
  const isLinkSession = camera?._id === (cameraId ?? camera?._id) && date === requestedDate && sessionName === requestedSession
  const startAt = replay.positionMs ?? (pendingAt && isLinkSession ? Date.parse(pendingAt) : null)

  const play = (atMs: number) => {
    setPendingAt(undefined)
    void replay.playFrom(atMs)
  }
  // Thử lại: tải lại để có link ký mới rồi phát tiếp từ chỗ đang xem
  const retry = async () => {
    const { data } = await recordingsQuery.refetch()
    const freshSession = data?.sessions.find(item => item.session === sessionName)
    if (freshSession) void replay.playFrom(startAt ?? Date.parse(freshSession.start), freshSession)
  }

  const isLoading = isCamerasLoading || (Boolean(camera) && recordingsQuery.isLoading)
  const sessionHasRecording = hasRecording(session)

  // Câu giữa khung khi không có video để phát; null là có video hoặc đang chờ bấm Phát
  const getMessage = (): { text: string; description?: string; onRetry?: () => void } | null => {
    if (cameraNodesQuery.isError) return { text: t('Không tải được camera'), onRetry: () => void cameraNodesQuery.refetch() }
    if (isPickedCameraUnknown)
      return { text: t('Không tải được camera đã gỡ'), onRetry: () => void removedCamerasQuery.refetch() }
    if (!isLoading && !camera) return { text: t('Nhà chưa lắp camera') }
    if (recordingsQuery.isError) return { text: t('Không tải được bản ghi'), onRetry: () => void recordingsQuery.refetch() }
    if (!isLoading && !sessionHasRecording) {
      return {
        text: t('Không có bản ghi của phiên này'),
        description: t('Chưa tới giờ đếm, camera tắt, video chưa chuyển lên kho hoặc đã quá 15 ngày.'),
      }
    }
    if (replay.status === 'failed') return { text: t('Không phát được đoạn video'), onRetry: () => void retry() }
    return null
  }
  const message = getMessage()
  const showVideo = !message && replay.status !== 'idle' && replay.status !== 'ended'

  const renderOverlay = () => {
    if (isLoading || replay.status === 'opening') {
      return <ActivityIndicator color={palette.onInverse} accessibilityLabel={t('Đang mở video')} />
    }
    if (message) {
      return (
        <View style={styles.messageBox}>
          <VideoCameraSlashIcon size={24} color={palette.onInverseSecondary} />
          <Text variant="small" color={palette.onInverse} center>
            {message.text}
          </Text>
          {message.description && (
            <Text variant="small" color={palette.onInverseSecondary} center>
              {message.description}
            </Text>
          )}
          {message.onRetry && <Button variant="link" label={t('Thử lại')} color={palette.onInverse} onPress={message.onRetry} />}
        </View>
      )
    }
    if (!session) return null
    if (replay.status === 'idle' || replay.status === 'ended') {
      return (
        <View style={styles.messageBox}>
          {replay.status === 'ended' && (
            <Text variant="small" color={palette.onInverse}>
              {t('Đã xem hết phiên')}
            </Text>
          )}
          <PlayerControlButton
            icon={PlayIcon}
            label={startAt ? t('Phát từ {time}', { time: formatVietnamTime(new Date(startAt).toISOString()) }) : t('Phát')}
            onPress={() => play(replay.status === 'ended' || !startAt ? Date.parse(session.start) : startAt)}
            size={PLAY_BUTTON_SIZE}
          />
          {startAt && replay.status === 'idle' && (
            <Text variant="small" color={palette.onInverse}>
              {t('Phát từ {time}', { time: formatVietnamTime(new Date(startAt).toISOString()) })}
            </Text>
          )}
        </View>
      )
    }
    if (replay.status === 'playing' || replay.status === 'paused') {
      return (
        <PlayerControlButton
          icon={replay.status === 'playing' ? PauseIcon : PlayIcon}
          label={replay.status === 'playing' ? t('Tạm dừng') : t('Phát')}
          onPress={replay.togglePause}
          size={PLAY_BUTTON_SIZE}
        />
      )
    }
    return null
  }

  // Tên phiên trên tab, giờ của phiên là dòng phụ nhỏ bên dưới (user, 09/12/2026)
  const getSessionTab = (name: RecordedSessionName) => {
    const item = recordingsQuery.data?.sessions.find(entry => entry.session === name)
    return {
      id: name,
      label: name === 'MORNING_EXIT' ? t('Phiên sáng') : t('Phiên chiều'),
      caption: item ? `${formatVietnamTime(item.start)}–${formatVietnamTime(item.end)}` : undefined,
    }
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Xem lại phiên đếm')} onBack={goBack} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}>
        {houseName && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Video phiên đếm đã ghi của {house}, giữ 15 ngày', { house: houseName })}
          </Text>
        )}
        {removedCamerasQuery.isError && !isPickedCameraUnknown && (
          <View style={styles.notice}>
            <Text variant="small" color={palette.textSecondary} style={styles.flex}>
              {t('Không tải được camera đã gỡ, nên chưa xem lại được bản ghi của chúng.')}
            </Text>
            <Button variant="link" label={t('Thử lại')} onPress={() => void removedCamerasQuery.refetch()} />
          </View>
        )}
        {(cameras.length > 1 || removedCameras.length > 0) && (
          <ChoiceChips
            options={cameras.map((item, index) => ({
              id: item._id,
              label: item.decommissioned_at
                ? t('{device} (đã gỡ)', { device: item.device_id })
                : t('Cửa {number}', { number: index + 1 }),
            }))}
            selectedId={camera?._id ?? null}
            onSelect={setPickedCameraId}
            accessibilityLabel={t('Chọn camera')}
          />
        )}
        <ChoiceChips
          isFullBleed
          options={dateOptions.map((value, index) => ({
            id: value,
            label: index === 0 ? t('Hôm nay') : formatVietnamDayMonthOf(`${value}T12:00:00+07:00`),
          }))}
          selectedId={date}
          onSelect={setDate}
          accessibilityLabel={t('Chọn ngày')}
        />
        <UnderlineTabs<RecordedSessionName>
          options={SESSIONS.map(getSessionTab)}
          selectedId={sessionName}
          onSelect={setSessionName}
          accessibilityLabel={t('Chọn phiên đếm')}
        />

        <View style={[styles.frame, { width: frameWidth, height: frameWidth * ASPECT_RATIO, backgroundColor: palette.inverse }]}>
          {showVideo && (
            <VideoView
              player={replay.player}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              nativeControls={false}
              pointerEvents="none"
            />
          )}
          <View style={styles.center} pointerEvents="box-none">
            {renderOverlay()}
          </View>
        </View>

        {isLoading ? (
          <Skeleton width="100%" height={40} radius={Radius.md} />
        ) : (
          session &&
          sessionHasRecording && (
            <>
              <ReplayTimeline session={session} positionMs={startAt} onSeek={play} />
              <ReplaySegmentList
                segments={getSortedSegments(session)}
                playingStart={replay.playing?.start ?? null}
                onPlay={segment => play(Date.parse(segment.start))}
              />
            </>
          )
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  frame: { borderRadius: Radius.lg, overflow: 'hidden' },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBox: { alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  notice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
})
