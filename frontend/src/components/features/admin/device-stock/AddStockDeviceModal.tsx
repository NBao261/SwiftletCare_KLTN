import { useEffect, useState, type FormEvent } from 'react'
import { UsbIcon } from '@phosphor-icons/react'
import { Button, Input, Modal, ModalFooter, ModalHeader, SelectMenu } from '@/components/ui'
import { useAddStockDevice } from '@/hooks/admin/useDeviceStock'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useToastStore } from '@/stores/toastStore'
import { t } from '@/i18n'
import { newDeviceIdError, toNewDeviceId } from '@/validations/common/deviceId.validation'
import type { IssuedDeviceSecrets, ProvisionedDeviceKind } from '@/types'


const KIND_OPTIONS: { value: ProvisionedDeviceKind; label: string }[] = [
  { value: 'SENSOR', label: 'Bộ điều khiển' },
  { value: 'CAMERA', label: 'Camera đếm chim' },
]

const validate = (deviceId: string): string | undefined => {
  const problem = newDeviceIdError(deviceId)
  return problem && t(problem)
}

// Thêm thiết bị vào kho: bộ điều khiển đi qua trạm nạp USB (`onFlash`); gõ mã cho camera đếm chim, hoặc bộ điều khiển
// khi không có cáp. Thành công thì trả mã (chỉ 1 lần) cho trang mở popup in nhãn
export default function AddStockDeviceModal({ open, onClose, onAdded, onFlash }: {
  open: boolean; onClose: () => void; onAdded: (issued: IssuedDeviceSecrets) => void; onFlash: () => void
}) {
  const add = useAddStockDevice()
  const push = useToastStore(s => s.push)
  const apiErrorMessage = useApiErrorMessage()
  const [deviceId, setDeviceId] = useState('')
  const [kind, setKind] = useState<ProvisionedDeviceKind>('SENSOR')
  const [touched, setTouched] = useState(false)
  // Mã backend vừa báo trùng (409), báo ngay ở ô nhập tới khi đổi mã
  const [duplicateId, setDuplicateId] = useState('')
  // Bộ điều khiển thêm bằng mã khi không có cáp USB: mật khẩu kết nối nạp sau bằng flash_identity.py
  const [byCode, setByCode] = useState(false)

  useEffect(() => { if (open) { setDeviceId(''); setKind('SENSOR'); setTouched(false); setDuplicateId(''); setByCode(false) } }, [open])

  const duplicateError = duplicateId && deviceId.trim() === duplicateId ? t('Mã thiết bị đã có trong kho') : undefined
  const error = touched ? validate(deviceId) ?? duplicateError : undefined

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (validate(deviceId)) return
    add.mutate({ device_id: deviceId.trim(), kind }, {
      onSuccess: onAdded,
      onError: err => {
        const status = (err as { response?: { status?: number } }).response?.status
        if (status === 409) setDuplicateId(deviceId.trim())
        else push(apiErrorMessage(err, t('Thêm thiết bị thất bại')), 'error')
      },
    })
  }

  const viaUsb = kind === 'SENSOR' && !byCode
  const title = t('Thêm thiết bị vào kho')
  return (
    <Modal open={open} onClose={onClose} size="lg" ariaLabel={title}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <ModalHeader
          title={title}
          description={viaUsb
            ? 'Cắm bộ điều khiển vào máy tính bằng cáp USB: firmware mới nhất được nạp cùng mã thiết bị, rồi in nhãn.'
            : 'Mã kích hoạt và mật khẩu kết nối chỉ hiện một lần, ngay sau khi thêm'}
        />
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="label-caption">{t('Loại')}</span>
            <SelectMenu
              field
              highlightFiltered={false}
              ariaLabel={t('Loại')}
              value={kind}
              options={KIND_OPTIONS}
              onChange={setKind}
            />
          </div>
          {!viaUsb && (
            <Input
              label="Mã thiết bị"
              required
              autoComplete="off"
              placeholder="VD: ctl-101"
              value={deviceId}
              onChange={e => setDeviceId(toNewDeviceId(e.target.value))}
              onBlur={() => setTouched(true)}
              error={error}
            />
          )}
        </div>
        {viaUsb ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" size="sm" onClick={() => setByCode(true)}>{t('Không có cáp USB? Thêm bằng mã')}</Button>
            <Button onClick={onFlash}><UsbIcon size={16} aria-hidden />{t('Kết nối qua USB')}</Button>
          </div>
        ) : (
          <ModalFooter>
            <Button type="submit" loading={add.isPending}>Thêm và in nhãn</Button>
          </ModalFooter>
        )}
      </form>
    </Modal>
  )
}
