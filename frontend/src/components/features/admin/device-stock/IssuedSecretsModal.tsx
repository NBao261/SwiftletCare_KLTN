import { useEffect, useState } from 'react'
import { UsbIcon } from '@phosphor-icons/react'
import { Button, Modal, ModalHeader } from '@/components/ui'
import { deviceLabelCode, printQrLabels, qrDataUrl } from '@/lib/qrCode'
import { useToastStore } from '@/stores/toastStore'
import { t } from '@/i18n'
import type { IssuedDeviceSecrets } from '@/types'

// Mã hiện đúng 1 lần (backend chỉ lưu hash). Mật khẩu broker để flash, không in lên nhãn.
// `onReflash`: vừa cấp lại mật khẩu cho một bộ điều khiển, mở trạm nạp ghi mật khẩu này ngay
export default function IssuedSecretsModal({ issued, onClose, onReflash }: {
  issued: IssuedDeviceSecrets | null; onClose: () => void; onReflash?: () => void
}) {
  const push = useToastStore(s => s.push)
  const [qr, setQr] = useState<string>()
  const key = issued?.secret_key
  const code = issued && key ? deviceLabelCode(issued.device_id, key) : undefined

  useEffect(() => {
    setQr(undefined)
    if (code) void qrDataUrl(code).then(setQr)
  }, [code])

  if (!issued) return null

  function print() {
    if (!issued || !key || !code) return
    void printQrLabels(issued.device_id, [{
      code,
      lines: [
        { text: 'SwiftletCare', strong: true },
        { text: t('Mã thiết bị') },
        { text: issued.device_id, mono: true },
        { text: t('Mã kích hoạt') },
        { text: key, mono: true },
      ],
    }])
  }

  function copy(value: string) {
    navigator.clipboard.writeText(value).then(
      () => push(t('Đã sao chép mật khẩu kết nối')),
      () => push(t('Không chép được. Chọn và chép tay.'), 'error'),
    )
  }

  const title = t('Mã của {{id}}', { id: issued.device_id })
  return (
    <Modal open onClose={onClose} size="lg" ariaLabel={title}>
      <div className="flex flex-col gap-5">
        <ModalHeader title={title} description="Chỉ hiện một lần. Đóng popup là không xem lại được, chỉ cấp lại được mã mới." />

        {key && (
          <section className="flex flex-col gap-3">
            <h3 className="text-body font-semibold text-charcoal">{t('Nhãn thiết bị')}</h3>
            <div className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-4">
              {qr
                ? <img src={qr} alt={t('Mã QR nhãn thiết bị')} className="h-28 w-28 shrink-0 rounded-lg bg-white" />
                : <div className="h-28 w-28 shrink-0 animate-pulse rounded-lg bg-gray-200" />}
              <dl className="min-w-0 text-sm">
                <dt className="text-warmGray">{t('Mã thiết bị')}</dt>
                <dd className="break-all font-mono font-bold text-charcoal">{issued.device_id}</dd>
                <dt className="mt-2 text-warmGray">{t('Mã kích hoạt')}</dt>
                <dd className="break-all font-mono font-bold text-charcoal">{key}</dd>
              </dl>
            </div>
            <p className="text-xs text-warmGray">{t('Dán nhãn lên thiết bị. Nhãn cũ (nếu có) không còn dùng được.')}</p>
            <Button variant="secondary" onClick={print} className="self-start">In nhãn</Button>
          </section>
        )}

        {/* Máy đếm chim nhận mật khẩu mới khi nhập mã cài đặt: mật khẩu này không dùng tới */}
        {issued.kind === 'CAMERA' && (
          <p className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-charcoal">
            {t('Bước tiếp theo: mở menu của dòng camera này trong bảng, chọn Mã cài đặt camera đếm chim rồi nhập mã đó trên máy chạy phần mềm đếm chim.')}
          </p>
        )}

        {issued.broker_secret && issued.kind !== 'CAMERA' && (
          <section className="flex flex-col gap-3">
            <h3 className="text-body font-semibold text-charcoal">{t('Mật khẩu kết nối')}</h3>
            <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4">
              <code className="min-w-0 flex-1 select-all break-all font-mono text-sm font-bold text-charcoal">{issued.broker_secret}</code>
              <Button variant="secondary" size="sm" onClick={() => copy(issued.broker_secret!)}>Sao chép</Button>
            </div>
            <p className="text-xs text-warmGray">
              {onReflash
                ? t('Thiết bị chỉ kết nối lại được sau khi nạp mật khẩu này: bấm Nạp lại qua USB, hoặc dùng firmware/tools/flash_identity.py. Không in lên nhãn.')
                : t('Chỉ cần khi nạp bằng firmware/tools/flash_identity.py: thêm bộ điều khiển qua USB thì trang tự cấp mật khẩu mới. Không in lên nhãn.')}
            </p>
          </section>
        )}

        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 pt-4">
          {onReflash ? (
            <>
              <Button variant="secondary" onClick={onClose}>{t('Để sau')}</Button>
              <Button onClick={onReflash}><UsbIcon size={16} aria-hidden />{t('Nạp lại qua USB')}</Button>
            </>
          ) : (
            <Button onClick={onClose}>Đã lưu, đóng</Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
