import { useEffect, useRef, useState } from 'react'
import { useEventListener } from 'expo'
import { useVideoPlayer } from 'expo-video'
import type { RecordedSession } from '@/types'
import { findSegmentFrom } from '@/utils/recording.utils'

export type ReplayStatus = 'idle' | 'opening' | 'playing' | 'paused' | 'failed' | 'ended'

interface PlayingSegment {
  start: number
  end: number
}

// Trình phát phiên đếm đã ghi (VISION-FR-021): phát lần lượt các đoạn 10 phút của phiên từ một mốc, hết đoạn thì sang đoạn kế
// (bỏ qua chỗ camera mất hình), như trang Xem lại của web. resetKey đổi (camera, ngày, phiên) thì dừng bản đang phát
export function useSessionReplayPlayer(session: RecordedSession | undefined, resetKey: string, isActive: boolean) {
  const player = useVideoPlayer(null, videoPlayer => {
    videoPlayer.muted = true
    videoPlayer.timeUpdateEventInterval = 1
  })
  const [status, setStatus] = useState<ReplayStatus>('idle')
  // Mốc đang xem (ms) để vẽ vạch trên thanh thời gian; null là chưa chọn
  const [positionMs, setPositionMs] = useState<number | null>(null)
  const [playing, setPlaying] = useState<PlayingSegment | null>(null)
  // Đổi camera, ngày hay phiên: quên đoạn đang phát ngay trong lần render này (không đợi effect, tránh vẽ trạng thái cũ một nhịp)
  const [shownResetKey, setShownResetKey] = useState(resetKey)
  if (shownResetKey !== resetKey) {
    setShownResetKey(resetKey)
    setPlaying(null)
    setPositionMs(null)
    setStatus('idle')
  }
  // Giây cần tua khi đoạn mới mở xong
  const pendingSeekSec = useRef(0)
  // Đoạn đang phát cho các sự kiện của trình phát: sự kiện tới giữa hai lần render vẫn đọc đúng đoạn vừa mở
  const playingRef = useRef<PlayingSegment | null>(null)
  // Số lượt mở đoạn: mở đoạn mất vài giây, trong lúc đó người dùng có thể chọn mốc khác, đổi phiên hay rời màn; lượt nào không
  // còn là lượt mới nhất thì bỏ kết quả, không phát đoạn cũ
  const openAttempt = useRef(0)
  // Màn còn hiện không, đọc sau khi mở đoạn xong: rời màn giữa chừng thì không tự phát
  const isActiveRef = useRef(isActive)

  // Phát một đoạn từ mốc atMs; không còn đoạn nào sau mốc thì báo hết phiên
  const playFrom = async (atMs: number, sessionToPlay: RecordedSession | undefined = session) => {
    if (!sessionToPlay) return
    const attempt = ++openAttempt.current
    const next = findSegmentFrom(sessionToPlay, atMs)
    if (!next) {
      player.pause()
      setStatus('ended')
      return
    }
    setStatus('opening')
    pendingSeekSec.current = next.offsetSec
    playingRef.current = { start: next.start, end: next.end }
    setPlaying(playingRef.current)
    setPositionMs(next.start + next.offsetSec * 1000)
    try {
      await player.replaceAsync({ uri: next.segment.url })
      if (attempt !== openAttempt.current) return
      if (isActiveRef.current) player.play()
      else setStatus('paused')
    } catch {
      if (attempt === openAttempt.current) setStatus('failed')
    }
  }

  useEventListener(player, 'statusChange', ({ status: playerStatus }) => {
    if (playerStatus === 'error') setStatus('failed')
    if (playerStatus === 'readyToPlay' && pendingSeekSec.current > 0) {
      // Tua tới đúng mốc trong đoạn vừa mở (seekBy tính từ vị trí hiện tại, nên trừ đi currentTime)
      player.seekBy(pendingSeekSec.current - player.currentTime)
      pendingSeekSec.current = 0
    }
  })
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setStatus('playing')
    else setStatus(current => (current === 'playing' ? 'paused' : current))
  })
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const current = playingRef.current
    if (current) setPositionMs(current.start + currentTime * 1000)
  })
  // Hết một đoạn thì sang đoạn kế tiếp
  useEventListener(player, 'playToEnd', () => {
    const current = playingRef.current
    if (current) void playFrom(current.end)
  })

  // Đổi camera, ngày hay phiên: dừng trình phát; trạng thái đã đặt lại lúc render ở trên. Đổi tiếp hoặc rời màn thì lượt mở
  // đang chờ thành lượt cũ
  useEffect(() => {
    player.pause()
    playingRef.current = null
    pendingSeekSec.current = 0
    return () => {
      openAttempt.current += 1
    }
  }, [player, resetKey])

  // Rời màn hoặc mở sheet: tạm dừng
  useEffect(() => {
    isActiveRef.current = isActive
    if (!isActive) player.pause()
  }, [player, isActive])

  const togglePause = () => {
    if (status === 'playing') player.pause()
    else if (status === 'paused') player.play()
  }

  return { player, status, positionMs, setPositionMs, playing, playFrom, togglePause }
}
