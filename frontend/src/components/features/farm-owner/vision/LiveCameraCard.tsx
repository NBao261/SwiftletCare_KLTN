import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { ArrowsInIcon, ArrowsOutIcon, HourglassIcon, VideoCameraSlashIcon, WifiSlashIcon } from '@phosphor-icons/react'
import SimulatedBadge from '@/components/common/SimulatedBadge'
import StatusDot from '@/components/common/StatusDot'
import { Button, Card, SelectMenu } from '@/components/ui'
import { NO_VALUE, approx } from '@/constants/display'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useHousesBirdCountCurrent, useHousesBirdCountToday, useLiveBirdCount } from '@/hooks/farm-owner/useAnalytics'
import { useHouseCameras } from '@/hooks/farm-owner/useHouseCameras'
import { useWhepStream } from '@/hooks/shared/useWhepStream'
import { cn } from '@/lib/cn'
import type { DeviceStatus } from '@/types'

// Trạng thái camera backend trả về mà vẫn mở luồng xem (DEGRADED đã bỏ theo)
const STREAMABLE_STATUSES = new Set<DeviceStatus>(['ONLINE'])

// Tỉ lệ khung trước khi biết kích thước thật của hình (camera IP thường 16:9)
const DEFAULT_VIDEO_RATIO = 16 / 9

interface LiveCameraCardProps {
  houseId: string
  houseName: string
  // Có thì hiện nút phóng to / thu nhỏ khung camera
  expanded?: boolean
  onToggleExpand?: () => void
  // Nút phụ góc phải đầu khung (VD nút đi tới trang khác)
  action?: ReactNode
  // Trang Chim ra vào đã có thẻ số đếm bên cạnh: tắt để không lặp số trên cùng màn
  showTodayCounts?: boolean
  // Tổng quan: hình và hai số tổng của nhà (chim ra buổi sáng, chim vào buổi chiều); không trạng thái camera, lần kết nối cuối, vòng đếm hay chú thích
  compact?: boolean
}

// Xem trực tiếp camera của 1 nhà, kèm thông số và số đếm hôm nay; vòng đếm không hiện cho người xem
export default function LiveCameraCard({ houseId, houseName, expanded = false, onToggleExpand, action, showTodayCounts = true, compact = false }: LiveCameraCardProps) {
  const { t, num, ago } = useTranslation(dashboardDict)
  const videoRef = useRef<HTMLVideoElement>(null)
  const { data: cameras, isLoading, isError, refetch } = useHouseCameras(houseId)
  const showCounts = showTodayCounts
  const { today } = useHousesBirdCountCurrent(showCounts && houseId ? [houseId] : [])
  // Chim ra, vào cả ngày như số trên hình camera; tỷ lệ chim về vẫn theo phiên sáng, chiều
  const { today: wholeDay } = useHousesBirdCountToday(showCounts && houseId ? [houseId] : [])
  // Số VÀO/RA hiện ở thẻ, không vẽ lên video: cập nhật ngay khi nút AI gửi số mới
  useLiveBirdCount(showCounts ? houseId : undefined)
  const [pickedCameraId, setPickedCameraId] = useState('')
  const camera = cameras?.find(item => item._id === pickedCameraId) ?? cameras?.[0]
  const canStream = camera !== undefined && STREAMABLE_STATUSES.has(camera.status)
  const { status, retry } = useWhepStream(videoRef, canStream ? camera._id : undefined)
  const isPlaying = status === 'playing'
  // Khung theo đúng tỉ lệ hình camera gửi về: không cắt hình, không chèn dải trống
  const videoRatio = useVideoRatio(videoRef)

  // Lớp phủ giữa khung theo trạng thái backend trả về; đang phát thì không phủ
  let overlay: ReactNode = null
  if (isLoading) overlay = <StreamMessage title={t('camera.loading')} />
  else if (isError) overlay = <StreamMessage title={t('camera.loadError')} action={<RetryButton label={t('camera.retry')} onClick={() => void refetch()} />} />
  else if (!camera) overlay = <StreamMessage icon={<VideoCameraSlashIcon size={28} />} title={t('camera.noCamera')} description={t('camera.noCameraDesc')} />
  else if (camera.status === 'PENDING') overlay = <StreamMessage icon={<HourglassIcon size={28} />} title={t('camera.pending')} description={t('camera.pendingDesc')} />
  else if (camera.status === 'OFFLINE') overlay = <StreamMessage icon={<WifiSlashIcon size={28} />} title={t('camera.offline')} description={t('camera.offlineDesc')} />
  // ERROR đã bỏ theo: OFFLINE bao phủ mọi trường hợp mất kết nối
  else if (status === 'failed') overlay = <StreamMessage title={t('camera.failed')} description={t('camera.failedDesc')} action={<RetryButton label={t('camera.retry')} onClick={retry} />} />
  else if (!isPlaying) overlay = <StreamMessage title={t('camera.connecting')} />

  const expandLabel = expanded ? t('camera.collapse') : t('camera.expand')
  // Số đếm hôm nay: nhà chưa có tin đếm (updated_at null) thì "_", không hiện 0
  const hasToday = today?.updatedAt != null

  // Thông số camera + đếm hôm nay; mọi giá trị từ GET /devices/camera-nodes và /analytics/bird-count/current
  // Tổng quan chỉ cần hai số tổng của cả nhà: ra buổi sáng, vào buổi chiều. Trạng thái camera đã có ở lớp phủ trên hình
  const exitAndEntry: Array<{ label: string; value: ReactNode }> = showCounts ? [
    { label: t('camera.paramExit'), value: wholeDay.hasData ? approx(num(wholeDay.exit)) : NO_VALUE },
    { label: t('camera.paramEntry'), value: wholeDay.hasData ? approx(num(wholeDay.entry)) : NO_VALUE },
  ] : []
  const params: Array<{ label: string; value: ReactNode }> = compact ? exitAndEntry : [
    { label: t('camera.paramStatus'), value: camera ? <StatusDot status={camera.status} /> : NO_VALUE },
    { label: t('camera.paramHeartbeat'), value: camera ? ago(camera.last_heartbeat) : NO_VALUE },
    ...exitAndEntry,
    ...(showCounts ? [{ label: t('camera.paramReturn'), value: hasToday && today.returnRate !== null ? `${num(today.returnRate, 1)}%` : NO_VALUE }] : []),
  ]

  return (
    <Card size="lg" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {/* Chấm xanh khi đang phát, xám khi chưa có hình */}
            <span className={cn('h-2 w-2 shrink-0 rounded-full', isPlaying ? 'bg-accent-600' : 'bg-warmGray/40')} />
            <h2 className="text-h2 text-charcoal">{t('camera.title')}</h2>
            <SimulatedBadge simulated={camera?.simulated} />
          </div>
          <p className="mt-1 text-sm text-warmGray">{t('camera.subtitle', { house: houseName })}</p>
        </div>
        <div className="flex items-center gap-2">
          {(cameras?.length ?? 0) > 1 && (
            <SelectMenu
              ariaLabel={t('camera.pick')}
              value={camera?._id ?? ''}
              options={(cameras ?? []).map(item => ({ value: item._id, label: item.device_id }))}
              onChange={setPickedCameraId}
              highlightFiltered={false}
              className="h-9 w-40 justify-between"
            />
          )}
          {action}
        </div>
      </div>

      {/* Phóng to: cao tối đa 70% màn hình, bề ngang thu theo đúng tỉ lệ để hình vẫn kín khung */}
      <div
        className={cn('relative mx-auto w-full overflow-hidden rounded-2xl bg-graphite', expanded && 'max-h-[70vh]')}
        style={{ aspectRatio: videoRatio, maxWidth: expanded ? `calc(70vh * ${videoRatio})` : undefined }}
      >
        <video ref={videoRef} autoPlay muted playsInline className={cn('absolute inset-0 h-full w-full object-contain', !isPlaying && 'invisible')} />
        {overlay && <div className="absolute inset-0 flex items-center justify-center p-6">{overlay}</div>}

        {/* Camera in giờ ở góc trên trái và tên ở góc dưới trái: nhãn Trực tiếp nằm góc trên phải để không che */}
        <span className={cn('pointer-events-none absolute right-2 top-2 inline-flex h-8 items-center gap-1.5 rounded-full bg-charcoal/60 px-3 text-small font-medium text-white backdrop-blur-sm', !isPlaying && 'invisible')}>
          <span className="h-1.5 w-1.5 rounded-full bg-accent-600" />
          {t('camera.live')}
        </span>
        {onToggleExpand && (
          <button
            type="button"
            onClick={onToggleExpand}
            title={expandLabel}
            aria-label={expandLabel}
            className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-charcoal/60 text-white backdrop-blur-sm hover:bg-charcoal/75"
          >
            {expanded ? <ArrowsInIcon size={16} /> : <ArrowsOutIcon size={16} />}
          </button>
        )}
      </div>

      {params.length > 0 && (
        <dl className={cn('grid grid-cols-2 gap-x-4 gap-y-2.5', !compact && 'sm:grid-cols-4')}>
          {params.map(param => (
            <div key={param.label} className="min-w-0">
              <dt className="truncate text-xs text-warmGray">{param.label}</dt>
              <dd className={cn('truncate text-sm font-semibold', param.value === NO_VALUE ? 'text-warmGray' : 'text-charcoal')}>{param.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {isPlaying && !compact && <p className="text-xs text-warmGray">{t('camera.boxesHint')}</p>}
    </Card>
  )
}

// Tỉ lệ rộng/cao của hình đang phát; đổi khi camera đổi độ phân giải giữa chừng
function useVideoRatio(videoRef: RefObject<HTMLVideoElement>): number {
  const [ratio, setRatio] = useState(DEFAULT_VIDEO_RATIO)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const update = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) setRatio(video.videoWidth / video.videoHeight)
    }
    update()
    video.addEventListener('loadedmetadata', update)
    video.addEventListener('resize', update)
    return () => {
      video.removeEventListener('loadedmetadata', update)
      video.removeEventListener('resize', update)
    }
  }, [videoRef])
  return ratio
}

// Thông báo trạng thái giữa khung video tối
export function StreamMessage({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex max-w-sm flex-col items-center gap-2 text-center text-white/80">
      {icon}
      <p className="text-sm font-semibold text-white">{title}</p>
      {description && <p className="text-xs text-white/60">{description}</p>}
      {action}
    </div>
  )
}

export function RetryButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button size="sm" variant="secondary" className="mt-1" onClick={onClick}>
      {label}
    </Button>
  )
}
