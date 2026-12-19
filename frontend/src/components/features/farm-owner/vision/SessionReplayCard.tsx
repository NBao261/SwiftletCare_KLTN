import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { CornersInIcon, CornersOutIcon, PauseIcon, PlayIcon, SpeakerHighIcon, SpeakerSlashIcon, VideoCameraSlashIcon } from '@phosphor-icons/react'
import type { RecordedSession, RecordedSessionName } from '@/apis/shared/stream.api'
import { Button, Card, SelectMenu } from '@/components/ui'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useHouseCameras, useRemovedRecordedCameras } from '@/hooks/farm-owner/useHouseCameras'
import { useSessionBirdBuckets } from '@/hooks/shared/useSessionBirdBuckets'
import { useSessionRecordings } from '@/hooks/shared/useSessionRecordings'
import { cn } from '@/lib/cn'
import { approx } from '@/constants/display'
import { formatHourMinute, formatHourMinuteSecond, formatStandardDate } from '@/lib/i18n'
import { RetryButton, StreamMessage } from './LiveCameraCard'
import ReplayTimeline, { type BirdCountState } from './ReplayTimeline'
import { activityBuckets, peaksOf, replayDates, segmentFrom } from './sessionReplay'

export interface ReplayTarget {
  cameraId?: string
  date?: string
  session?: RecordedSessionName
  // Mốc mở sẵn (ISO), VD lúc có cảnh báo
  at?: string
}

interface Playing { start: number; end: number }

// Toàn màn hình: chuột đứng yên ngần này thì ẩn thanh điều khiển, như YouTube
const CONTROLS_IDLE_MS = 3000

// Xem lại phiên đếm đã ghi của camera 1 nhà: thanh thời gian kiểu YouTube, rê chuột hiện giờ và số chim, đoạn đông nhất nổi màu cam
export default function SessionReplayCard({ houseId, houseName, target }: { houseId: string; houseName: string; target?: ReplayTarget }) {
  const { t, num } = useTranslation(dashboardDict)
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const { data: cameras, isLoading: isInServiceLoading } = useHouseCameras(houseId)
  // Camera đã gỡ vẫn xem lại được phần đã ghi trong 15 ngày giữ
  const removed = useRemovedRecordedCameras(houseId)
  const removedCameras = removed.data
  const isCamerasLoading = isInServiceLoading || removed.isLoading
  const choices = useMemo(() => [...(cameras ?? []), ...(removedCameras ?? [])], [cameras, removedCameras])
  const [pickedCameraId, setPickedCameraId] = useState(target?.cameraId ?? '')
  // Chờ cả hai danh sách: link từ cảnh báo có thể trỏ camera đã gỡ, chọn sớm thì mốc mở sẵn rơi vào camera khác
  const camera = isCamerasLoading ? undefined : choices.find(item => item._id === pickedCameraId) ?? choices[0]
  const dates = replayDates()
  // Link từ cảnh báo cũ hơn số ngày giữ vẫn mở đúng ngày đó, trang báo không còn bản ghi
  const dateOptions = target?.date && !dates.includes(target.date) ? [...dates, target.date] : dates
  const [date, setDate] = useState(target?.date ?? dates[0])
  const [sessionName, setSessionName] = useState<RecordedSessionName>(target?.session ?? 'MORNING_EXIT')
  const { data, isLoading, isError, refetch } = useSessionRecordings(camera?._id, date)
  const session = data?.sessions.find(item => item.session === sessionName)
  const { data: buckets, isLoading: isBirdsLoading, isError: isBirdsError } = useSessionBirdBuckets(houseId, session && session.spans.length > 0 ? session : undefined)
  const activity = useMemo(() => (session && buckets ? activityBuckets(session, buckets) : []), [session, buckets])
  const peaks = useMemo(() => peaksOf(activity), [activity])
  let birds: BirdCountState = 'ready'
  if (isBirdsError) birds = 'error'
  else if (isBirdsLoading || !buckets) birds = 'loading'

  const [playing, setPlaying] = useState<Playing | null>(null)
  const [positionMs, setPositionMs] = useState<number | null>(null)
  const [status, setStatus] = useState<'idle' | 'opening' | 'playing' | 'failed' | 'ended'>('idle')
  const [paused, setPaused] = useState(true)
  const [muted, setMuted] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  // Toàn màn hình chuột luôn ở trên khung nên :hover không tắt: chuột đứng yên thì ẩn thanh điều khiển và con trỏ
  const [pointerIdle, setPointerIdle] = useState(false)
  const idleTimer = useRef<ReturnType<typeof setTimeout>>()
  const wakeControls = useCallback(() => {
    setPointerIdle(false)
    clearTimeout(idleTimer.current)
    idleTimer.current = setTimeout(() => setPointerIdle(true), CONTROLS_IDLE_MS)
  }, [])
  // Chrome có lúc bắn mousemove giả khi đổi con trỏ sang ẩn: chỉ đánh thức khi chuột thật sự dời chỗ
  const lastPointer = useRef<{ x: number; y: number } | null>(null)
  const onFramePointerMove = (event: ReactPointerEvent) => {
    const last = lastPointer.current
    lastPointer.current = { x: event.clientX, y: event.clientY }
    if (last && last.x === event.clientX && last.y === event.clientY) return
    wakeControls()
  }
  // Chạm (không phải chuột) lúc thanh đang ẩn chỉ để hiện thanh: cú click sau đó không tua, không tạm dừng
  const swallowClick = useRef(false)

  useEffect(() => {
    const onChange = () => {
      const isOwn = document.fullscreenElement === frameRef.current
      setFullscreen(isOwn)
      if (isOwn) wakeControls()
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      clearTimeout(idleTimer.current)
    }
  }, [wakeControls])
  // Mốc mở sẵn chỉ dùng một lần, khi danh sách bản ghi đã về
  const pendingAt = useRef(target?.at)

  // Đổi camera, ngày hay phiên thì dừng bản đang phát
  useEffect(() => {
    const video = videoRef.current
    // Gỡ src chưa đủ dừng: phải pause rồi load lại thì bản cũ mới tắt hẳn
    video?.pause()
    video?.removeAttribute('src')
    video?.load()
    setPlaying(null)
    setPositionMs(null)
    setStatus('idle')
  }, [camera?._id, date, sessionName])

  // Giây cần tua của đoạn đang mở
  const seekSec = useRef(0)

  // Phát một đoạn từ kho
  const playFrom = async (current: RecordedSession, atMs: number) => {
    const next = segmentFrom(current, atMs)
    const video = videoRef.current
    if (!next || !video) {
      if (!next) {
        video?.pause()
        setStatus('ended')
      }
      return
    }
    setStatus('opening')
    seekSec.current = next.offsetSec
    video.src = next.offsetSec > 0 ? `${next.segment.url}#t=${next.offsetSec}` : next.segment.url
    setPlaying({ start: next.start, end: next.end })
    setPositionMs(next.start + next.offsetSec * 1000)
    try {
      await video.play()
    } catch {
      setStatus('failed')
    }
  }

  // Thử lại phát
  const retryPlay = async () => {
    const { data: fresh } = await refetch()
    const current = fresh?.sessions.find(item => item.session === sessionName)
    if (current) void playFrom(current, positionMs ?? Date.parse(current.start))
  }

  useEffect(() => {
    if (!session || !pendingAt.current) return
    const at = Date.parse(pendingAt.current)
    pendingAt.current = undefined
    if (Number.isFinite(at) && session.spans.length > 0) void playFrom(session, at)
    // Chỉ chạy khi phiên của link vừa tải xong
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session])

  // Chưa phát hoặc đã hết thì phát từ mốc đang chọn (hết phiên thì từ đầu), đang phát thì dừng hoặc tiếp
  const togglePlay = () => {
    const video = videoRef.current
    if (!video || !session) return
    if (status !== 'playing') {
      void playFrom(session, status === 'ended' || positionMs === null ? Date.parse(session.start) : positionMs)
      return
    }
    if (video.paused) void video.play().catch(() => setStatus('failed'))
    else video.pause()
  }

  // Chỉ ẩn khi đang phát; tạm dừng thì thanh điều khiển luôn hiện
  const controlsHidden = fullscreen && pointerIdle && status === 'playing' && !paused

  // Safari iPhone không cho div toàn màn hình, khi đó mở toàn màn hình của chính video
  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => undefined)
      return
    }
    const frame = frameRef.current
    // Trình duyệt từ chối (VD chưa cho phép) thì bỏ qua, nút vẫn như cũ
    if (frame?.requestFullscreen) frame.requestFullscreen().catch(() => undefined)
    else (videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.()
  }

  const windowLabel = (item: RecordedSession) => t(item.session === 'MORNING_EXIT' ? 'replay.morning' : 'replay.evening', {
    from: formatHourMinute(item.start), to: formatHourMinute(item.end),
  })
  const hasRecording = (session?.spans.length ?? 0) > 0

  // Lớp phủ giữa khung theo trạng thái; đang phát thì không phủ
  let overlay: ReactNode = null
  if (isCamerasLoading || isLoading) overlay = <StreamMessage title={t('replay.loading')} />
  else if (!camera) overlay = <StreamMessage icon={<VideoCameraSlashIcon size={24} />} title={t('camera.noCamera')} description={t('camera.noCameraDesc')} />
  else if (isError) overlay = <StreamMessage title={t('replay.loadError')} action={<RetryButton label={t('camera.retry')} onClick={() => void refetch()} />} />
  else if (!hasRecording) overlay = <StreamMessage icon={<VideoCameraSlashIcon size={24} />} title={t('replay.empty')} description={t('replay.emptyDesc')} />
  else if (status === 'failed') overlay = <StreamMessage title={t('replay.failed')} description={t('replay.failedDesc')} action={<RetryButton label={t('camera.retry')} onClick={() => void retryPlay()} />} />
  else if (status === 'opening') overlay = <StreamMessage title={t('replay.opening')} />
  else if (status === 'idle' || status === 'ended') {
    overlay = (
      <div className="flex flex-col items-center gap-2">
        {status === 'ended' && <p className="text-sm text-white/80">{t('replay.ended')}</p>}
        <Button variant="secondary" onClick={() => session && void playFrom(session, Date.parse(session.start))}>
          <PlayIcon size={16} weight="fill" />
          {t('replay.play')}
        </Button>
      </div>
    )
  }

  return (
    <Card size="lg" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-h2 text-charcoal">{t('replay.title')}</h2>
          <p className="mt-1 text-sm text-warmGray">{t('replay.subtitle', { house: houseName })}</p>
          {removed.isError && (
            <p className="mt-1 text-xs text-warmGray">
              {t('replay.removedLoadError')}{' '}
              <button type="button" className="font-semibold text-charcoal underline" onClick={() => void removed.refetch()}>{t('camera.retry')}</button>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(choices.length > 1 || (removedCameras?.length ?? 0) > 0) && (
            <SelectMenu
              ariaLabel={t('camera.pick')}
              value={camera?._id ?? ''}
              options={choices.map(item => ({
                value: item._id,
                label: item.decommissioned_at ? t('replay.removedCamera', { id: item.device_id }) : item.device_id,
              }))}
              onChange={setPickedCameraId}
              highlightFiltered={false}
              className="h-9 w-48 justify-between"
            />
          )}
          <SelectMenu
            ariaLabel={t('replay.pickDate')}
            value={date}
            options={dateOptions.map((value, index) => ({
              value, label: index === 0 ? t('replay.today') : formatStandardDate(`${value}T12:00:00+07:00`),
            }))}
            onChange={setDate}
            highlightFiltered={false}
            className="h-9 w-36 justify-between"
          />
          <SelectMenu
            ariaLabel={t('replay.pickSession')}
            value={sessionName}
            options={(data?.sessions ?? []).map(item => ({ value: item.session, label: windowLabel(item) }))}
            onChange={value => setSessionName(value as RecordedSessionName)}
            highlightFiltered={false}
            className="h-9 w-56 justify-between"
          />
        </div>
      </div>

      <div
        ref={frameRef}
        // Toàn màn hình: di chuột, chạm hay bấm phím thì hiện lại thanh điều khiển
        onPointerMove={fullscreen ? onFramePointerMove : undefined}
        onPointerDownCapture={event => {
          swallowClick.current = controlsHidden && event.pointerType !== 'mouse'
        }}
        onClickCapture={event => {
          if (!swallowClick.current) return
          swallowClick.current = false
          event.stopPropagation()
          event.preventDefault()
        }}
        onPointerDown={fullscreen ? wakeControls : undefined}
        onKeyDown={fullscreen ? wakeControls : undefined}
        className={cn('group/player relative mx-auto flex w-full flex-col overflow-hidden rounded-2xl bg-graphite', controlsHidden && 'cursor-none')}
      >
        <div className={cn('relative w-full', fullscreen ? 'min-h-0 flex-1' : 'aspect-video')}>
          <video
            ref={videoRef}
            muted={muted}
            playsInline
            onClick={status === 'playing' ? togglePlay : undefined}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onPlaying={() => setStatus('playing')}
            // Trình duyệt bỏ qua #t=
            onLoadedMetadata={event => {
              if (event.currentTarget.currentTime < seekSec.current - 1) event.currentTarget.currentTime = seekSec.current
            }}
            onTimeUpdate={event => playing && setPositionMs(playing.start + event.currentTarget.currentTime * 1000)}
            // Hết một đoạn thì sang đoạn kế, bỏ qua chỗ camera mất kết nối
            onEnded={() => session && playing && void playFrom(session, playing.end)}
            onError={() => playing && setStatus('failed')}
            className={cn('absolute inset-0 h-full w-full object-contain', status !== 'playing' && 'invisible', status === 'playing' && !controlsHidden && 'cursor-pointer')}
          />
          {overlay && <div className="absolute inset-0 flex items-center justify-center p-6">{overlay}</div>}
        </div>

        {session && hasRecording && (
          <div
            className={cn(
              // Màn hẹp: nằm dưới video để không che nút "Phát phiên", "Thử lại"; từ sm phủ lên đáy video, nền mờ không nhận bấm
              'flex flex-col gap-1 px-3 pb-2 pt-2 text-white transition-opacity sm:pointer-events-none sm:absolute sm:inset-x-0 sm:bottom-0 sm:bg-gradient-to-t sm:from-black/75 sm:via-black/40 sm:to-transparent sm:pt-10',
              // Đang phát thì ẩn, rê chuột hay bấm phím vào thì hiện; màn cảm ứng luôn hiện
              status === 'playing' && !paused && !fullscreen && 'sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover/player:opacity-100 [@media(hover:none)]:opacity-100',
              // Toàn màn hình: ẩn khi chuột đứng yên (controlsHidden), kể cả màn cảm ứng: chạm là hiện lại
              controlsHidden && 'opacity-0',
            )}
          >
            <div className="pointer-events-auto">
              <ReplayTimeline session={session} activity={activity} birds={birds} positionMs={positionMs} onSeek={atMs => void playFrom(session, atMs)} />
            </div>
            <div className="pointer-events-auto flex items-center gap-1 text-sm">
              <ControlButton label={status === 'playing' && !paused ? t('replay.pause') : t('replay.resume')} onClick={togglePlay} disabled={status === 'opening'}>
                {status === 'playing' && !paused ? <PauseIcon size={20} weight="fill" /> : <PlayIcon size={20} weight="fill" />}
              </ControlButton>
              <ControlButton label={muted ? t('replay.unmute') : t('replay.mute')} onClick={() => setMuted(value => !value)}>
                {muted ? <SpeakerSlashIcon size={20} weight="fill" /> : <SpeakerHighIcon size={20} weight="fill" />}
              </ControlButton>
              <span className="ml-1 tabular-nums">
                {positionMs === null ? formatHourMinute(session.start) : formatHourMinuteSecond(positionMs)}
                <span className="text-white/60"> / {formatHourMinute(session.end)}</span>
              </span>
              <span className="flex-1" />
              <ControlButton label={fullscreen ? t('replay.exitFullscreen') : t('replay.fullscreen')} onClick={toggleFullscreen}>
                {fullscreen ? <CornersInIcon size={20} weight="fill" /> : <CornersOutIcon size={20} weight="fill" />}
              </ControlButton>
            </div>
          </div>
        )}
      </div>

      {session && hasRecording && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-warmGray">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent-400" />{t('replay.peak')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent-700" />{t('replay.birdActivity')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gray-300" />{t('replay.recorded')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gray-100 ring-1 ring-gray-200" />{t('replay.gap')}</span>
            {(cameras?.length ?? 0) > 1 && <span>{t('replay.houseWide', { count: cameras?.length ?? 0 })}</span>}
          </div>
          {birds === 'error' && <p className="text-xs text-warmGray">{t('replay.tipError')}</p>}
          {peaks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-charcoal">{t('replay.peaks')}</span>
              {peaks.map(peak => (
                <button
                  key={peak.startMs}
                  type="button"
                  onClick={() => void playFrom(session, peak.startMs)}
                  className="rounded-full bg-accent-100 px-3 py-1 text-xs font-semibold tabular-nums text-charcoal transition-colors hover:bg-accent-200"
                >
                  {t('replay.peakChip', { time: formatHourMinute(new Date(peak.startMs).toISOString()), count: approx(num(peak.total)) })}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

// Nút tròn nhỏ trên thanh điều khiển của video
function ControlButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
    >
      {children}
    </button>
  )
}
