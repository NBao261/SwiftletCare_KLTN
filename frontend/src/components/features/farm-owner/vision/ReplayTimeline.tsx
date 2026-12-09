import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { RecordedSession } from '@/apis/shared/stream.api'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { cn } from '@/lib/cn'
import { activityAt, clockSeconds, isRecordedAt, positionPct, timeAtPct, timelineParts, type ActivityBucket } from './sessionReplay'

// Bước tua của phím mũi tên
const KEY_STEP_MS = 30_000

interface ReplayTimelineProps {
  session: RecordedSession
  activity: ActivityBucket[]
  positionMs: number | null
  onSeek: (atMs: number) => void
}

// Thanh thời gian của phiên kiểu YouTube: đồ thị chim ra, vào theo 5 phút phía trên, đoạn đông nhất màu cam, rê chuột hiện giờ và số đếm
export default function ReplayTimeline({ session, activity, positionMs, onSeek }: ReplayTimelineProps) {
  const { t } = useTranslation(dashboardDict)
  const [hoverPct, setHoverPct] = useState<number | null>(null)

  const pctOf = (event: PointerEvent<HTMLDivElement>): number => {
    const box = event.currentTarget.getBoundingClientRect()
    return Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100))
  }
  const hoverMs = hoverPct === null ? null : timeAtPct(session, hoverPct)
  const hovered = hoverMs === null ? undefined : activityAt(activity, hoverMs)
  const nowPct = positionMs === null ? 0 : positionPct(session, positionMs)

  let tip: string | null = null
  if (hoverMs !== null) {
    if (!isRecordedAt(session, hoverMs)) tip = t('replay.tipGap')
    else if (hovered && hovered.total > 0) tip = t('replay.tipBirds', { exit: hovered.exit, entry: hovered.entry })
    else tip = t('replay.tipNone')
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const start = Date.parse(session.start)
    const end = Date.parse(session.end)
    const current = positionMs ?? start
    const target = { ArrowRight: current + KEY_STEP_MS, ArrowLeft: current - KEY_STEP_MS, Home: start, End: end - 1000 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    onSeek(Math.min(end - 1000, Math.max(start, target)))
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t('replay.seek')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(nowPct)}
      aria-valuetext={positionMs === null ? undefined : clockSeconds(positionMs)}
      onKeyDown={onKeyDown}
      onPointerMove={event => setHoverPct(pctOf(event))}
      onPointerLeave={() => setHoverPct(null)}
      onClick={event => onSeek(timeAtPct(session, ((event.clientX - event.currentTarget.getBoundingClientRect().left) / event.currentTarget.getBoundingClientRect().width) * 100))}
      className="group/bar relative cursor-pointer select-none rounded-sm pt-1 outline-none focus-visible:ring-2 focus-visible:ring-accent-600"
    >
      {/* Đồ thị chim ra, vào mỗi 5 phút: cột cao theo mức đông, đoạn đông nhất màu cam */}
      <div className="relative h-8 w-full">
        {activity.filter(item => item.total > 0).map(item => (
          <span
            key={item.startMs}
            className={cn('absolute bottom-0 box-border border-x border-transparent bg-clip-padding transition-opacity', item.isPeak ? 'bg-climateOrange' : 'bg-accent-600/70 group-hover/bar:bg-accent-600')}
            style={{ left: `${item.leftPct}%`, width: `${item.widthPct}%`, height: `${Math.max(14, item.level * 100)}%` }}
          />
        ))}
      </div>

      {/* Thanh: chỗ trống, đoạn có hình, đoạn có chim đậm dần theo mức đông, phần đã xem tối đi; rê chuột thì dày lên */}
      <div className="relative flex h-3 items-center">
        <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/25 transition-[height] group-hover/bar:h-3">
          {timelineParts(session).filter(part => part.recorded).map(part => (
            <span key={part.leftPct} className="absolute inset-y-0 bg-white/55" style={{ left: `${part.leftPct}%`, width: `${part.widthPct}%` }} />
          ))}
          {activity.filter(item => item.total > 0).map(item => (
            <span
              key={item.startMs}
              className={cn('absolute inset-y-0', item.isPeak ? 'bg-climateOrange' : 'bg-accent-600')}
              style={{ left: `${item.leftPct}%`, width: `${item.widthPct}%`, opacity: item.isPeak ? 1 : 0.45 + item.level * 0.55 }}
            />
          ))}
          <span className="absolute inset-y-0 left-0 bg-black/30" style={{ width: `${nowPct}%` }} />
        </div>
        {positionMs !== null && (
          <span
            aria-hidden
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow transition-transform group-hover/bar:scale-100 group-focus-visible/bar:scale-100"
            style={{ left: `${nowPct}%` }}
          />
        )}
      </div>

      {hoverPct !== null && hoverMs !== null && (
        <>
          <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-white/70" style={{ left: `${hoverPct}%` }} />
          <div
            role="tooltip"
            className="pointer-events-none absolute bottom-full z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg bg-charcoal/95 px-2.5 py-1.5 text-center text-xs text-white shadow-lg"
            style={{ left: `clamp(64px, ${hoverPct}%, calc(100% - 64px))` }}
          >
            <p className="text-sm font-bold tabular-nums">{clockSeconds(hoverMs)}</p>
            <p className={cn('text-white/80', hovered?.isPeak && 'font-semibold text-climateOrange')}>
              {hovered?.isPeak ? `${t('replay.peak')} · ${tip}` : tip}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
