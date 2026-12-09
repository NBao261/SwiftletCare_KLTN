import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CornersOutIcon, PauseIcon, PlayIcon, SpeakerHighIcon, SpeakerSlashIcon, VideoCameraSlashIcon } from '@phosphor-icons/react'
import type { RecordedSession, RecordedSessionName } from '@/apis/shared/stream.api'
import { Button, Card, SelectMenu } from '@/components/ui'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useHouseCameras } from '@/hooks/farm-owner/useHouseCameras'
import { useSessionBirdBuckets } from '@/hooks/shared/useSessionBirdBuckets'
import { useSessionRecordings } from '@/hooks/shared/useSessionRecordings'
import { cn } from '@/lib/cn'
import { formatHourMinute, formatStandardDate } from '@/lib/i18n'
import { RetryButton, StreamMessage } from './LiveCameraCard'
import ReplayTimeline from './ReplayTimeline'
import { activityBuckets, clockSeconds, peaksOf, replayDates, segmentFrom } from './sessionReplay'

export interface ReplayTarget {
  cameraId?: string
  date?: string
  session?: RecordedSessionName
  // Mốc mở sẵn (ISO), VD lúc có cảnh báo
  at?: string
}

interface Playing { start: number; end: number }

// Xem lại phiên đếm đã ghi của camera 1 nhà: thanh thời gian kiểu YouTube, rê chuột hiện giờ và số chim, đoạn đông nhất nổi màu cam
export default function SessionReplayCard({ houseId, houseName, target }: { houseId: string; houseName: string; target?: ReplayTarget }) {
  const { t } = useTranslation(dashboardDict)
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const { data: cameras, isLoading: isCamerasLoading } = useHouseCameras(houseId)
  const [pickedCameraId, setPickedCameraId] = useState(target?.cameraId ?? '')
  const camera = cameras?.find(item => item._id === pickedCameraId) ?? cameras?.[0]
  const dates = replayDates()
  // Link từ cảnh báo cũ hơn số ngày giữ vẫn mở đúng ngày đó, trang báo không còn bản ghi
  const dateOptions = target?.date && !dates.includes(target.date) ? [...dates, target.date] : dates
  const [date, setDate] = useState(target?.date ?? dates[0])
  const [sessionName, setSessionName] = useState<RecordedSessionName>(target?.session ?? 'MORNING_EXIT')
  const { data, isLoading, isError, refetch } = useSessionRecordings(camera?._id, date)
  const session = data?.sessions.find(item => item.session === sessionName)
  const { data: buckets } = useSessionBirdBuckets(houseId, session && session.spans.length > 0 ? session : undefined)
  const activity = useMemo(() => (session && buckets ? activityBuckets(session, buckets) : []), [session, buckets])
  const peaks = peaksOf(activity)

  const [playing, setPlaying] = useState<Playing | null>(null)
  const [positionMs, setPositionMs] = useState<number | null>(null)
  const [status, setStatus] = useState<'idle' | 'opening' | 'playing' | 'failed' | 'ended'>('idle')
  const [paused, setPaused] = useState(true)
  const [muted, setMuted] = useState(true)
  // Mốc mở sẵn chỉ dùng một lần, khi danh sách bản ghi đã về
  const pendingAt = useRef(target?.at)

  // Đổi camera, ngày hay phiên thì dừng bản đang phát
  useEffect(() => {
    videoRef.current?.removeAttribute('src')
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
      if (!next) setStatus('ended')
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

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => setStatus('failed'))
    else video.pause()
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
        </div>
        <div className="flex flex-wrap items-center gap-2">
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

      <div ref={frameRef} className="group/player relative mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-graphite">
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
          className={cn('absolute inset-0 h-full w-full object-contain', status !== 'playing' && 'invisible', status === 'playing' && 'cursor-pointer')}
        />
        {overlay && <div className="absolute inset-0 flex items-center justify-center p-6">{overlay}</div>}

        {session && hasRecording && (
          <div
            className={cn(
              'absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-3 pb-2 pt-10 text-white transition-opacity',
              // Đang phát thì ẩn, rê chuột hay bấm phím vào thì hiện; màn cảm ứng luôn hiện
              status === 'playing' && !paused ? 'opacity-0 focus-within:opacity-100 group-hover/player:opacity-100 [@media(hover:none)]:opacity-100' : 'opacity-100',
            )}
          >
            <ReplayTimeline session={session} activity={activity} positionMs={positionMs} onSeek={atMs => void playFrom(session, atMs)} />
            <div className="flex items-center gap-1 text-sm">
              <ControlButton label={paused ? t('replay.resume') : t('replay.pause')} onClick={togglePlay} disabled={status !== 'playing'}>
                {paused ? <PlayIcon size={20} weight="fill" /> : <PauseIcon size={20} weight="fill" />}
              </ControlButton>
              <ControlButton label={muted ? t('replay.unmute') : t('replay.mute')} onClick={() => setMuted(value => !value)}>
                {muted ? <SpeakerSlashIcon size={20} /> : <SpeakerHighIcon size={20} />}
              </ControlButton>
              <span className="ml-1 tabular-nums">
                {positionMs === null ? formatHourMinute(session.start) : clockSeconds(positionMs)}
                <span className="text-white/60"> / {formatHourMinute(session.end)}</span>
              </span>
              <span className="flex-1" />
              <ControlButton label={t('replay.fullscreen')} onClick={() => void frameRef.current?.requestFullscreen?.()}>
                <CornersOutIcon size={20} />
              </ControlButton>
            </div>
          </div>
        )}
      </div>

      {session && hasRecording && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-warmGray">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-climateOrange" />{t('replay.peak')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent-600" />{t('replay.birdActivity')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gray-300" />{t('replay.recorded')}</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gray-100 ring-1 ring-gray-200" />{t('replay.gap')}</span>
          </div>
          {peaks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-charcoal">{t('replay.peaks')}</span>
              {peaks.map(peak => (
                <button
                  key={peak.startMs}
                  type="button"
                  onClick={() => void playFrom(session, peak.startMs)}
                  className="rounded-full bg-climateOrange/15 px-3 py-1 text-xs font-semibold tabular-nums text-charcoal transition-colors hover:bg-climateOrange/30"
                >
                  {t('replay.peakChip', { time: formatHourMinute(new Date(peak.startMs).toISOString()), count: peak.total })}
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
