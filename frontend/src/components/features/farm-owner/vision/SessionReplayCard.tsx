import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { PlayIcon, VideoCameraSlashIcon } from '@phosphor-icons/react'
import type { RecordedSession, RecordedSessionName } from '@/apis/shared/stream.api'
import { Button, Card, SelectMenu } from '@/components/ui'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useHouseCameras } from '@/hooks/farm-owner/useHouseCameras'
import { useSessionRecordings } from '@/hooks/shared/useSessionRecordings'
import { cn } from '@/lib/cn'
import { formatHourMinute, formatStandardDate } from '@/lib/i18n'
import { RetryButton, StreamMessage } from './LiveCameraCard'
import { positionPct, replayDates, segmentFrom, timeAtPct, timelineParts } from './sessionReplay'

export interface ReplayTarget {
  cameraId?: string
  date?: string
  session?: RecordedSessionName
  // Mốc mở sẵn (ISO), VD lúc có cảnh báo
  at?: string
}

interface Playing { start: number; end: number }

// Xem lại phiên đếm đã ghi của camera 1 nhà: chọn ngày và phiên, thanh thời gian có đoạn có hình và chỗ camera mất kết nối
export default function SessionReplayCard({ houseId, houseName, target }: { houseId: string; houseName: string; target?: ReplayTarget }) {
  const { t } = useTranslation(dashboardDict)
  const videoRef = useRef<HTMLVideoElement>(null)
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

  const [playing, setPlaying] = useState<Playing | null>(null)
  const [positionMs, setPositionMs] = useState<number | null>(null)
  const [status, setStatus] = useState<'idle' | 'opening' | 'playing' | 'failed' | 'ended'>('idle')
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

  const onSeek = (event: MouseEvent<HTMLButtonElement>) => {
    if (!session) return
    const box = event.currentTarget.getBoundingClientRect()
    void playFrom(session, timeAtPct(session, ((event.clientX - box.left) / box.width) * 100))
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

      <div className="relative mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-graphite">
        <video
          ref={videoRef}
          muted
          playsInline
          controls={status === 'playing'}
          onPlaying={() => setStatus('playing')}
          // Trình duyệt bỏ qua #t=
          onLoadedMetadata={event => {
            if (event.currentTarget.currentTime < seekSec.current - 1) event.currentTarget.currentTime = seekSec.current
          }}
          onTimeUpdate={event => playing && setPositionMs(playing.start + event.currentTarget.currentTime * 1000)}
          // Hết một đoạn thì sang đoạn kế, bỏ qua chỗ camera mất kết nối
          onEnded={() => session && playing && void playFrom(session, playing.end)}
          onError={() => playing && setStatus('failed')}
          className={cn('absolute inset-0 h-full w-full object-contain', status !== 'playing' && 'invisible')}
        />
        {overlay && <div className="absolute inset-0 flex items-center justify-center p-6">{overlay}</div>}
      </div>

      {session && hasRecording && (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onSeek}
            title={t('replay.seek')}
            aria-label={t('replay.seek')}
            className="relative h-4 w-full overflow-hidden rounded-full bg-gray-100"
          >
            {timelineParts(session).map(part => (
              <span
                key={part.leftPct}
                className={cn('absolute inset-y-0', part.recorded ? 'bg-accent-600/70' : 'bg-gray-200')}
                style={{ left: `${part.leftPct}%`, width: `${part.widthPct}%` }}
              />
            ))}
            {positionMs !== null && (
              <span className="absolute inset-y-0 w-0.5 bg-charcoal" style={{ left: `${positionPct(session, positionMs)}%` }} />
            )}
          </button>
          <div className="flex items-center justify-between gap-3 text-xs text-warmGray">
            <span>{formatHourMinute(session.start)}</span>
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent-600/70" />{t('replay.recorded')}</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gray-200" />{t('replay.gap')}</span>
              {positionMs !== null && <span className="font-semibold text-charcoal">{formatHourMinute(new Date(positionMs).toISOString())}</span>}
            </span>
            <span>{formatHourMinute(session.end)}</span>
          </div>
        </div>
      )}
    </Card>
  )
}
