// Step1Location: bước 1: chọn loại thiết bị và vị trí lắp đặt (camera gắn nhà, không có Zone)
import { Button, SelectMenu } from '@/components/ui'
import FieldError from '@/components/ui/FieldError'
import { useFarms, useHouses, useZones } from '@/hooks/shared/useFarms'
import { useSensorNodes } from '@/hooks/shared/useDevices'
import { CheckCircle2, Thermometer, Camera, ChevronRight, ArrowRight } from 'lucide-react'
import type { OnboardingState, DeviceType } from './onboardingTypes'
import { deviceSetupDict } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'

interface Props {
  data: OnboardingState
  patch: (p: Partial<OnboardingState>) => void
  onNext: () => void
}

export function Step1Location({ data, patch, onNext }: Props) {
  const { t: text } = useTranslation(deviceSetupDict)
  const { data: farms, isLoading: loadingFarms }   = useFarms()
  const { data: houses, isLoading: loadingHouses }  = useHouses(data.location.farmId)
  const { data: zones, isLoading: loadingZones }    = useZones(data.location.houseId)

  const isCamera  = data.deviceType === 'CAMERA_NODE'
  // Bước 2 đã đăng ký thiết bị vào vị trí này: khoá loại và vị trí (đổi chỗ thì dời thiết bị ở trang Thiết bị)
  const isRegistered = Boolean(data.deviceDbId)
  const farmName  = farms?.find(f => f._id === data.location.farmId)?.name
  const houseName = houses?.find(h => h._id === data.location.houseId)?.name
  const zoneName  = zones?.find(z => z._id === data.location.zoneId)?.name
  // Mỗi Zone một Bộ điều khiển: Zone đã có bộ đang chạy được đánh dấu và không cho đi tiếp
  const { data: controllers } = useSensorNodes(undefined, { enabled: !isCamera })
  const controllerByZone = new Map((controllers ?? []).map(node => [node.zone_id, node.device_id]))
  const takenBy = !isRegistered && data.location.zoneId ? controllerByZone.get(data.location.zoneId) : undefined

  // CAMERA_NODE gắn vào House (không cần Zone); SENSOR_NODE cần đủ Farm+House+Zone
  const isComplete = isCamera
    ? !!(data.location.farmId && data.location.houseId)
    : !!(data.location.farmId && data.location.houseId && data.location.zoneId && !takenBy)

  function handleDeviceTypeChange(t: DeviceType) {
    // Reset deviceDbId khi đổi loại; xóa zoneId khi chuyển sang CAMERA
    patch({
      deviceType: t,
      deviceDbId: '',
      location: t === 'CAMERA_NODE'
        ? { ...data.location, zoneId: undefined }
        : data.location,
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-charcoal">{text('location.title')}</h2>
        <p className="mt-1 text-sm text-warmGray">
          {text(isCamera ? 'location.hintCamera' : 'location.hintController')}
        </p>
      </div>

      {/* I-01: Device type selector */}
      <div className="flex flex-col gap-1.5">
        <label className="label-caption">{text('location.type')}</label>
        <div className="flex gap-2">
          {(['SENSOR_NODE', 'CAMERA_NODE'] as DeviceType[]).map(t => (
            <button
              key={t}
              type="button"
              onClick={() => handleDeviceTypeChange(t)}
              disabled={isRegistered}
              className={`flex-1 rounded-xl border-2 py-3 text-sm font-semibold transition-colors ${
                data.deviceType === t
                  ? 'border-charcoal bg-charcoal/5 text-charcoal'
                  : 'border-graphite/20 text-warmGray hover:border-graphite/40'
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <span className="flex items-center justify-center gap-1.5">
                {t === 'SENSOR_NODE' ? <Thermometer className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                {text(t === 'SENSOR_NODE' ? 'common.controller' : 'common.camera')}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Location selectors: inline thay vì FarmHouseZonePicker để ẩn Zone cho CAMERA */}
      <div className={`grid grid-cols-1 gap-3 ${isCamera ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {/* Trang trại */}
        <div className="flex flex-col gap-1.5">
          <label className="label-caption">
            {text('location.farm')} <span className="ml-0.5 text-alertRed" aria-hidden="true">*</span>
          </label>
          <SelectMenu
            field
            disabled={isRegistered || loadingFarms}
            value={data.location.farmId ?? ''}
            ariaLabel={text('location.pickFarm')}
            options={[
              { value: '', label: `-- ${text('location.pickFarm')} --` },
              ...(farms?.map(f => ({ value: f._id, label: f.name })) ?? []),
            ]}
            onChange={val => patch({ location: { farmId: val || undefined, houseId: undefined, zoneId: undefined } })}
          />
        </div>

        {/* Nhà */}
        <div className="flex flex-col gap-1.5">
          <label className="label-caption">
            {text('location.house')} <span className="ml-0.5 text-alertRed" aria-hidden="true">*</span>
          </label>
          <SelectMenu
            field
            disabled={isRegistered || !data.location.farmId || loadingHouses}
            value={data.location.houseId ?? ''}
            ariaLabel={text('location.pickHouse')}
            options={[
              { value: '', label: data.location.farmId ? `-- ${text('location.pickHouse')} --` : text('location.farmFirst') },
              ...(houses?.map(h => ({ value: h._id, label: h.name })) ?? []),
            ]}
            onChange={val => patch({ location: { ...data.location, houseId: val || undefined, zoneId: undefined } })}
          />
        </div>

        {/* Zone: chỉ hiện cho SENSOR_NODE */}
        {!isCamera && (
          <div className="flex flex-col gap-1.5">
            <label className="label-caption">
              {text('location.zone')} <span className="ml-0.5 text-alertRed" aria-hidden="true">*</span>
            </label>
            <SelectMenu
              field
              disabled={isRegistered || !data.location.houseId || loadingZones}
              value={data.location.zoneId ?? ''}
              ariaLabel={text('location.pickZone')}
              options={[
                { value: '', label: data.location.houseId ? `-- ${text('location.pickZone')} --` : text('location.houseFirst') },
                ...(zones?.map(z => {
                  const owner = isRegistered ? undefined : controllerByZone.get(z._id)
                  return { value: z._id, label: owner ? `${z.name} · ${owner}` : z.name, warning: Boolean(owner) }
                }) ?? []),
              ]}
              warningLabel={text('location.zoneHasController')}
              invalid={Boolean(takenBy)}
              onChange={val => patch({ location: { ...data.location, zoneId: val || undefined } })}
            />
            {takenBy && <FieldError>{text('location.zoneTaken', { id: takenBy })}</FieldError>}
          </div>
        )}
      </div>

      {isRegistered && (
        <p className="text-sm text-warmGray">{text('location.locked')}</p>
      )}

      {isComplete && (
        <div className="flex items-center gap-3 rounded-xl border border-limeMist/30 bg-limeMist/15 px-4 py-3">
          <CheckCircle2 className="h-6 w-6 text-success shrink-0" />
          <div>
            <p className="font-semibold text-charcoal">{text('location.chosen')}</p>
            <p className="flex flex-wrap items-center gap-1 text-sm text-charcoal/70">
              <span>{farmName}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-warmGray" />
              <span>{houseName}</span>
              {data.deviceType === 'SENSOR_NODE' && zoneName && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-warmGray" />
                  <span>{zoneName}</span>
                </>
              )}
            </p>
          </div>
        </div>
      )}

      <div className="flex justify-end pt-2">
        <Button onClick={onNext} disabled={!isComplete}>
          {text('common.next')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
