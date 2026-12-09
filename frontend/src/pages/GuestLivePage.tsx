import { useRef } from 'react'
import { useParams } from 'react-router-dom'

import { RetryButton, StreamMessage } from '@/components/features/farm-owner/vision/LiveCameraCard'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import { useGuestLive } from '@/hooks/shared/useGuestLive'
import { cn } from '@/lib/cn'

// Link khách của người hướng dẫn: chỉ hình trực tiếp có khung chim, không đăng nhập, không số liệu
export default function GuestLivePage() {
  const { t } = useTranslation(dashboardDict)
  useDocumentTitle('SwiftletCare')
  const { code } = useParams<{ code: string }>()
  const videoRef = useRef<HTMLVideoElement>(null)
  const { status, retry, isInvalidLink } = useGuestLive(videoRef, code)
  const isPlaying = status === 'playing'

  let message = <StreamMessage title={t('camera.connecting')} />
  if (status === 'failed') {
    message = isInvalidLink
      ? <StreamMessage title={t('camera.guestInvalid')} description={t('camera.guestInvalidDesc')} />
      : <StreamMessage title={t('camera.failed')} description={t('camera.failedDesc')} action={<RetryButton label={t('camera.retry')} onClick={retry} />} />
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-4">
      <img src="/Logo_SCare_Text.png" alt="SwiftletCare" className="h-8 w-auto" />
      <div className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-2xl bg-graphite">
        <video ref={videoRef} autoPlay muted playsInline className={cn('absolute inset-0 h-full w-full object-contain', !isPlaying && 'invisible')} />
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {message}
          </div>
        )}
      </div>
    </div>
  )
}
