// Bước 3 của camera đếm chim: nhập địa chỉ camera IP ngay sau khi xác thực mã thiết bị (FARM-FR-004b, 012)
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui'
import CameraSourceForm from '@/components/features/farm-owner/devices/CameraSourceForm'
import { deviceSetupDict } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useUpdateCameraSource } from '@/hooks/farm-owner/useCameraSource'
import type { OnboardingState } from './onboardingTypes'

interface Props {
  data: OnboardingState
  onNext: () => void
  onBack: () => void
}

export function Step3CameraSource({ data, onNext, onBack }: Props) {
  const { t } = useTranslation(deviceSetupDict)
  const update = useUpdateCameraSource(data.deviceDbId)

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-charcoal">{t('source.title')}</h2>
        <p className="mt-1 text-sm text-warmGray">{t('source.hint')}</p>
      </div>
      <CameraSourceForm
        cameraId={data.deviceDbId}
        update={update}
        submitLabel={t('source.submit')}
        onSaved={onNext}
        secondary={(
          <Button variant="secondary" onClick={onBack} disabled={update.isPending}>
            <ArrowLeft className="h-4 w-4" />
            {t('common.back')}
          </Button>
        )}
      />
    </div>
  )
}
