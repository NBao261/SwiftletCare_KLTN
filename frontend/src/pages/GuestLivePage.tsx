import { useRef } from 'react'
import { useParams } from 'react-router-dom'

import { streamApi } from '@/apis/shared/stream.api'
import { RetryButton, StreamMessage } from '@/components/features/farm-owner/vision/LiveCameraCard'
import { dashboardDict } from '@/constants/dashboard.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import { useWhepStream } from '@/hooks/shared/useWhepStream'
import { cn } from '@/lib/cn'

// Link khách của người hướng dẫn: chỉ hình trực tiếp có khung chim, không đăng nhập, không số liệu
export default function GuestLivePage() {
  const { t } = useTranslation(dashboardDict)
  useDocumentTitle('SwiftletCare')
  const { code } = useParams<{ code: string }>()
  const videoRef = useRef<HTMLVideoElement>(null)
  const { status, retry } = useWhepStream(videoRef, code, streamApi.guestToken)
  const isPlaying = status === 'playing'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 p-4">
      <img src="/Logo_SCare_Text.png" alt="SwiftletCare" className="h-8 w-auto" />
      <div className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-2xl bg-graphite">
        <video ref={videoRef} autoPlay muted playsInline className={cn('absolute inset-0 h-full w-full object-contain', !isPlaying && 'invisible')} />
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {status === 'failed'
              ? <StreamMessage title={t('camera.failed')} description={t('camera.failedDesc')} action={<RetryButton label={t('camera.retry')} onClick={retry} />} />
              : <StreamMessage title={t('camera.connecting')} />}
          </div>
        )}
      </div>
    </div>
  )
}
