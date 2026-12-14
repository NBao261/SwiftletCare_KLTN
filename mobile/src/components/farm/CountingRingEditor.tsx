import { useMemo, useRef, useState } from 'react'
import { Alert as NativeAlert, Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native'
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, G, Polygon, Text as SvgText } from 'react-native-svg'
import { useEvent } from 'expo'
import { VideoView, type VideoPlayer } from 'expo-video'
import { CaretRightIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ChangeHistorySheet } from '@/components/common/ChangeHistorySheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useUpdateCountingRing } from '@/hooks/device/useUpdateCountingRing'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CameraNode, CountingRing } from '@/types'
import {
  areRingsComplete,
  buildRingHistoryEntries,
  createRingPair,
  dragRingPoint,
  findLinkedVertices,
  findNearestVertex,
  findRingAt,
  getCountingRingErrorMessage,
  getPairPartner,
  getRingCenter,
  getVideoAspectRatio,
  isRingListChanged,
  moveRingVertices,
  pickFreePairCenter,
  removeRingFrame,
  canAddRingFrame,
  ringsOfCamera,
  type RingPoint,
  type RingVertexRef,
  toRingPoint,
  toSvgPoints,
} from '@/utils/countingRing.utils'
import { formatTimeAgo } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Góc kéo được: chấm to dễ bắt bằng ngón tay, vùng bắt rộng hơn chấm
const HANDLE_RADIUS = 10
const ACTIVE_HANDLE_RADIUS = 13
const TOUCH_RADIUS = 32
const ACTIVE_STROKE_WIDTH = 3
const OTHER_STROKE_WIDTH = 2
const LABEL_FONT_SIZE = 14
const DEFAULT_RING_DASH = '6 4'

interface CountingRingEditorProps {
  // Camera đang vẽ; null thì màn đóng. Mỗi lần mở, khung camera truyền key mới để bản nháp lấy lại vòng đang lưu
  camera: CameraNode | null
  // Cùng player với khung camera ở Màn B, để không phải kết nối lại
  player: VideoPlayer
  // Câu báo khi chưa có hình (camera mất kết nối, không mở được luồng…); vẫn chỉnh được vòng đang lưu
  videoMessage: string | null
  // Được vẽ, chỉnh, lưu vòng (BR-22, Report 3 4.10.0: chỉ chuyên gia); false là chủ trại: chỉ xem, các nút khoá
  canEdit: boolean
  // Mở ở chế độ xem, bấm "Sửa vòng đếm" mới chỉnh được (chuyên gia, user 09/12/2026); false thì chỉnh được ngay
  startsInViewMode: boolean
  onClose: () => void
}

// Trình vẽ vòng đếm trên khung hình live (VISION-FR-018): bấm "Thêm vòng" tạo một khung 6 điểm gồm 2 ô liền nhau (user, 01/12/2026) —
// ô vòng chim ra (chim bay vào vòng là ra khỏi nhà) nét lime, ô vòng chim về nét xanh — lưu lên backend thành 2 vòng như api-spec.
// Kéo từng điểm cho ôm sát miệng lỗ ra vào; hai điểm ở cạnh giữa dùng chung nên kéo thì cả hai ô cùng đổi. Tối đa 2 khung (4 vòng).
// Vòng lẻ vẽ trên web vẫn sửa được, kéo độc lập. Camera chưa có vòng riêng thì mở sẵn một khung; vòng mặc định của camera đếm chim
// hiện nét đứt để tham khảo. Không được chỉnh (canEdit false) thì vẫn xem vòng và lịch sử, không kéo được và các nút khoá;
// startsInViewMode thì cũng khoá như vậy cho tới khi bấm "Sửa vòng đếm"
export function CountingRingEditor({
  camera,
  player,
  videoMessage,
  canEdit,
  startsInViewMode,
  onClose,
}: CountingRingEditorProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { width: windowWidth } = useWindowDimensions()
  const updateRing = useUpdateCountingRing()
  const { videoTrack } = useEvent(player, 'videoTrackChange', { videoTrack: player.videoTrack })
  const frameWidth = windowWidth
  const aspectRatio = getVideoAspectRatio(videoTrack?.size)
  const frameHeight = frameWidth / aspectRatio
  const savedRings = useMemo(() => (camera ? ringsOfCamera(camera) : []), [camera])
  const defaultRings = camera?.default_rings ?? []
  // Đang ở chế độ chỉnh: kéo điểm, thêm, bỏ, lưu được
  const [isEditing, setEditing] = useState(canEdit && !startsInViewMode)
  // Chưa có vòng riêng thì mở sẵn một khung đôi ở giữa khung hình; đang xem thì chỉ hiện vòng đang lưu
  const [rings, setRings] = useState<CountingRing[]>(() =>
    savedRings.length > 0 || !isEditing ? savedRings : createRingPair(pickFreePairCenter([]), aspectRatio),
  )
  const [activeIndex, setActiveIndex] = useState(0)
  // Người dùng đã chạm vào bản nháp chưa: chỉ hỏi "bỏ thay đổi" khi đã chỉnh, không hỏi khi chỉ mở ra xem
  const [isTouched, setTouched] = useState(false)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [isHistoryOpen, setHistoryOpen] = useState(false)
  // Các lần đổi vòng, mới nhất trước (backend ghi cũ trước)
  const ringHistory = useMemo(() => buildRingHistoryEntries(camera?.counting_ring_history ?? []), [camera])
  // Điểm đang kéo (kèm điểm chung của ô cùng khung) và vị trí lúc bắt đầu kéo; ghi ngay trong onBegin để lần cập nhật đầu đã có
  const dragStart = useRef<{ vertices: RingVertexRef[]; origin: RingPoint } | null>(null)
  const isChanged = isRingListChanged(savedRings, rings)
  // Camera chưa có vòng riêng: khung vuông mở sẵn chỉ là gợi ý, người dùng phải chỉnh nó (hoặc thêm vòng) rồi mới lưu được
  const canSave = isChanged && areRingsComplete(rings) && (savedRings.length > 0 || isTouched)
  const activeRing = rings[activeIndex] ?? null
  const ringColor = (ring: CountingRing) => (ring.into_ring_is_exit ? palette.primary : palette.ringEntry)

  // Mọi thay đổi bản nháp đi qua đây: bỏ câu "đã lưu" cũ, ghi là đã chỉnh
  const editRings = (next: CountingRing[], nextActiveIndex = activeIndex) => {
    setSavedMessage(null)
    setTouched(true)
    setRings(next)
    setActiveIndex(nextActiveIndex)
  }

  // Kéo góc: bắt góc gần chỗ chạm nhất trong bán kính chạm; chạm giữa một khung thì chọn khung đó. Callback chạy trên luồng JS
  // (runOnJS) nên đọc thẳng bản nháp hiện tại. Góc đi theo quãng ngón tay đã kéo, nên chạm nhẹ không làm góc nhảy
  const frame = { width: frameWidth, height: frameHeight }
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: event => {
      // Chỉ xem: không bắt góc để kéo, chạm khung vẫn chọn được vòng
      const vertex = isEditing ? findNearestVertex(rings, { x: event.x, y: event.y }, frame, TOUCH_RADIUS, activeIndex) : null
      if (vertex) {
        dragStart.current = {
          vertices: findLinkedVertices(rings, vertex),
          origin: rings[vertex.ringIndex].points[vertex.pointIndex],
        }
        setActiveIndex(vertex.ringIndex)
        return
      }
      const touched = findRingAt(rings, toRingPoint(event.x, event.y, frameWidth, frameHeight))
      if (touched !== -1) setActiveIndex(touched)
    },
    onUpdate: event => {
      const drag = dragStart.current
      if (!drag || (event.translationX === 0 && event.translationY === 0)) return
      const point = dragRingPoint(drag.origin, { x: event.translationX, y: event.translationY }, frame)
      setSavedMessage(null)
      setTouched(true)
      setRings(previous => moveRingVertices(previous, drag.vertices, point))
    },
    onFinalize: () => {
      dragStart.current = null
    },
  })

  // Bấm "Sửa vòng đếm": mở khoá chỉnh; camera chưa có vòng riêng thì dựng sẵn khung gợi ý như khi vào thẳng chế độ chỉnh
  const startEditing = () => {
    setEditing(true)
    if (rings.length === 0) setRings(createRingPair(pickFreePairCenter([]), aspectRatio))
  }

  // Thêm một khung đôi (2 vòng) ở chỗ còn trống; còn chỗ cho 2 vòng nữa mới thêm được
  const canAddFrame = canAddRingFrame(rings)
  const addFrame = () => editRings([...rings, ...createRingPair(pickFreePairCenter(rings), aspectRatio)], rings.length)

  // Bỏ cả khung chứa vòng đang chọn (vòng lẻ thì chỉ vòng đó)
  const removeActiveFrame = () => {
    const result = removeRingFrame(rings, activeIndex)
    editRings(result.rings, result.activeIndex)
  }

  const save = () => {
    if (!camera || !canSave) return
    updateRing.mutate(
      { cameraId: camera._id, rings },
      {
        onSuccess: result =>
          setSavedMessage(
            result.ring_delivered === false
              ? t('Đã lưu vòng đếm. Máy đếm chim sẽ nhận vòng khi kết nối lại')
              : t('Đã lưu vòng đếm, máy đếm chim đã nhận vòng mới'),
          ),
      },
    )
  }

  // Xoá mọi vòng đã vẽ: camera đếm chim dùng lại vòng mặc định của nó
  const confirmUseDefault = () => {
    if (!camera) return
    NativeAlert.alert(
      t('Dùng lại vòng mặc định?'),
      t('Các vòng đã vẽ sẽ bị xoá, camera đếm chim đếm theo vòng mặc định của nó.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Dùng vòng mặc định'),
          style: 'destructive',
          onPress: () =>
            updateRing.mutate(
              { cameraId: camera._id, rings: [] },
              {
                onSuccess: () => {
                  setRings([])
                  setActiveIndex(0)
                  setTouched(false)
                  setSavedMessage(t('Đã xoá các vòng đã vẽ, camera đếm chim dùng lại vòng mặc định'))
                },
              },
            ),
        },
      ],
    )
  }

  // Đã chỉnh mà chưa lưu thì hỏi trước khi bỏ
  const requestClose = () => {
    if (!isTouched || !isChanged || savedMessage) {
      onClose()
      return
    }
    NativeAlert.alert(t('Bỏ vòng đang vẽ?'), t('Các thay đổi chưa được lưu.'), [
      { text: t('Vẽ tiếp'), style: 'cancel' },
      { text: t('Bỏ'), style: 'destructive', onPress: onClose },
    ])
  }

  // Một vòng trên khung: nét theo chiều, vòng đang chọn nét dày và góc to; số thứ tự ở giữa khung
  const renderRing = (ring: CountingRing, index: number) => {
    const isActive = index === activeIndex
    const color = ringColor(ring)
    const [centerX, centerY] = getRingCenter(ring.points)
    return (
      <G key={`ring-${index}`}>
        <Polygon
          points={toSvgPoints(ring.points, frameWidth, frameHeight)}
          fill="none"
          stroke={color}
          strokeWidth={isActive ? ACTIVE_STROKE_WIDTH : OTHER_STROKE_WIDTH}
        />
        {ring.points.map(([x, y], pointIndex) => (
          <Circle
            key={`${index}-${pointIndex}`}
            cx={x * frameWidth}
            cy={y * frameHeight}
            r={isActive ? ACTIVE_HANDLE_RADIUS : HANDLE_RADIUS}
            fill={color}
            stroke={palette.inverse}
            strokeWidth={2}
          />
        ))}
        <SvgText
          x={centerX * frameWidth}
          y={centerY * frameHeight}
          fill={color}
          fontSize={LABEL_FONT_SIZE}
          fontWeight="bold"
          textAnchor="middle"
        >
          {index + 1}
        </SvgText>
      </G>
    )
  }

  const updatedAt = camera?.counting_ring?.updated_at
  const getRingLabel = (ring: CountingRing, index: number) =>
    ring.into_ring_is_exit ? t('Vòng {n} · Chim ra', { n: index + 1 }) : t('Vòng {n} · Chim về', { n: index + 1 })

  return (
    <Modal visible={camera !== null} animationType="slide" statusBarTranslucent onRequestClose={requestClose}>
      {/* Modal là cây giao diện riêng: cử chỉ kéo góc chỉ chạy khi có GestureHandlerRootView trong đó */}
      <GestureHandlerRootView style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={isEditing ? t('Vẽ vòng đếm của camera') : t('Vòng đếm của camera')} onBack={requestClose} />
        {/* Khung hình nằm ngoài vùng cuộn: kéo góc không làm cuộn trang, cuộn xuống phần nút vẫn thấy khung */}
        <View style={{ width: frameWidth, height: frameHeight, backgroundColor: palette.inverse }}>
          {videoMessage ? (
            <View style={styles.center} pointerEvents="none">
              <Text variant="small" color={palette.onInverse} center>
                {videoMessage}
              </Text>
            </View>
          ) : (
            <VideoView
              player={player}
              style={StyleSheet.absoluteFill}
              contentFit="fill"
              nativeControls={false}
              pointerEvents="none"
            />
          )}
          <Svg width={frameWidth} height={frameHeight} style={StyleSheet.absoluteFill} pointerEvents="none">
            {savedRings.length === 0 &&
              defaultRings.map((ring, index) => (
                <Polygon
                  key={`default-${index}`}
                  points={toSvgPoints(ring.points, frameWidth, frameHeight)}
                  fill="none"
                  stroke={palette.onInverseSecondary}
                  strokeWidth={OTHER_STROKE_WIDTH}
                  strokeDasharray={DEFAULT_RING_DASH}
                />
              ))}
            {rings.map(renderRing)}
          </Svg>
          <GestureDetector gesture={pan}>
            <View
              style={StyleSheet.absoluteFill}
              accessible
              accessibilityLabel={
                isEditing
                  ? t('Khung hình camera: kéo các góc của khung để chỉnh vòng đếm')
                  : t('Khung hình camera: chạm một khung để chọn vòng')
              }
            />
          </GestureDetector>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xl }} showsVerticalScrollIndicator={false}>
          <View style={styles.content}>
            <Text variant="small" color={palette.textSecondary}>
              {isEditing
                ? t(
                    'Mỗi camera chỉ một khung gồm 2 ô liền nhau: ô chim ra và ô chim về. Kéo các điểm cho ôm sát miệng lỗ ra vào; hai điểm ở giữa dùng chung cho hai ô.',
                  )
                : t('Mỗi camera chỉ một khung gồm 2 ô liền nhau: ô chim ra và ô chim về.')}
            </Text>
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: palette.primary }]} />
                <Text variant="small" color={palette.textSecondary} style={styles.flex}>
                  {t('Vòng chim ra: chim bay vào vòng là ra khỏi nhà')}
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: palette.ringEntry }]} />
                <Text variant="small" color={palette.textSecondary} style={styles.flex}>
                  {t('Vòng chim về: chim bay vào vòng là về tổ')}
                </Text>
              </View>
              {savedRings.length === 0 && defaultRings.length > 0 && (
                <Text variant="small" color={palette.textSecondary}>
                  {t('Nét đứt là vòng mặc định camera đếm chim đang dùng, chỉ để tham khảo.')}
                </Text>
              )}
            </View>
            <View style={[styles.card, { backgroundColor: palette.surface }]}>
              {rings.length > 0 ? (
                <ChoiceChips
                  options={rings.map((ring, index) => ({ id: String(index), label: getRingLabel(ring, index) }))}
                  selectedId={String(activeIndex)}
                  onSelect={id => setActiveIndex(Number(id))}
                  placement="card"
                  accessibilityLabel={isEditing ? t('Chọn vòng để sửa') : t('Chọn vòng để xem')}
                />
              ) : (
                <Text variant="body" weight="semiBold">
                  {t('Chưa có vòng nào')}
                </Text>
              )}
              {activeRing && (
                <Button
                  label={getPairPartner(rings, activeIndex) === null ? t('Bỏ vòng này') : t('Bỏ khung này')}
                  variant="link"
                  color={palette.alert}
                  trailingIcon={TrashIcon}
                  onPress={removeActiveFrame}
                  disabled={!isEditing}
                  style={styles.start}
                />
              )}
              <Button
                label={t('Thêm vòng')}
                variant="outline"
                size="sm"
                trailingIcon={PlusIcon}
                disabled={!isEditing || !canAddFrame}
                onPress={addFrame}
              />
              {isEditing && !canAddFrame && (
                <Text variant="small" color={palette.textSecondary}>
                  {t('Camera đã có vòng đếm. Bỏ hết vòng để vẽ khung mới.')}
                </Text>
              )}
            </View>
            <Text variant="small" color={palette.textSecondary}>
              {savedRings.length === 0
                ? t('Camera chưa có vòng riêng, máy đếm chim đang dùng vòng mặc định')
                : updatedAt
                  ? t('Camera đang dùng {count} vòng đã vẽ, cập nhật {time}', {
                      count: savedRings.length,
                      time: formatTimeAgo(updatedAt),
                    })
                  : t('Camera đang dùng {count} vòng đã vẽ', { count: savedRings.length })}
            </Text>
            <Text variant="small" color={palette.textSecondary}>
              {t('Đổi vòng thì số đếm trước và sau khi đổi không so sánh được với nhau.')}
            </Text>
            {ringHistory.length > 0 && (
              <Button
                label={t('Lịch sử vòng đếm ({count})', { count: ringHistory.length })}
                variant="link"
                trailingIcon={CaretRightIcon}
                onPress={() => setHistoryOpen(true)}
                style={styles.centerButton}
              />
            )}
            <ChangeHistorySheet
              visible={isHistoryOpen}
              onClose={() => setHistoryOpen(false)}
              title={t('Lịch sử vòng đếm')}
              entries={ringHistory}
              emptyText={t('Chưa đổi vòng đếm lần nào')}
            />
            <FormMessage message={updateRing.error ? getCountingRingErrorMessage(updateRing.error) : null} />
            <FormMessage tone="success" message={savedMessage} />
            {canEdit && !isEditing ? (
              <Button label={t('Sửa vòng đếm')} trailingIcon={PencilSimpleIcon} onPress={startEditing} />
            ) : (
              <Button label={t('Lưu vòng đếm')} onPress={save} disabled={!isEditing || !canSave} loading={updateRing.isPending} />
            )}
            {!canEdit && (
              <Text variant="small" color={palette.textSecondary}>
                {t(
                  'Chỉ chuyên gia được chỉnh vòng đếm. Bạn vẫn xem được các vòng đang dùng và lịch sử thay đổi.',
                )}
              </Text>
            )}
            {savedRings.length > 0 && (
              <Button
                label={t('Dùng lại vòng mặc định')}
                variant="link"
                onPress={confirmUseDefault}
                disabled={!isEditing || updateRing.isPending}
                style={styles.centerButton}
              />
            )}
          </View>
        </ScrollView>
      </GestureHandlerRootView>
    </Modal>
  )
}

const SWATCH_SIZE = 12

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  content: { padding: Spacing.lg, gap: Spacing.md },
  card: { borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  legend: { gap: Spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  swatch: { width: SWATCH_SIZE, height: SWATCH_SIZE, borderRadius: Radius.full },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  centerButton: { alignSelf: 'center' },
})
