import { useEffect, useRef, useState } from 'react'
import { isAxiosError } from 'axios'
import { CheckCircleIcon, UsbIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { Button, Input, Modal, ModalHeader } from '@/components/ui'
import { useAddStockDevice, useFindStockDevice, useRotateBrokerSecret } from '@/hooks/admin/useDeviceStock'
import { useDownloadFirmwareImage, useFirmwareImages } from '@/hooks/admin/useFirmwareImages'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { isWebSerialSupported, nextDeviceId, requestSerialPort, suggestDeviceId } from '@/lib/deviceSerial'
import { buildIdentityNvs, openFlashSession, withIdentity, type FlashSession } from '@/lib/firmwareFlasher'
import { deviceLabelCode, printQrLabels, qrDataUrl } from '@/lib/qrCode'
import { useToastStore } from '@/stores/toastStore'
import { NEW_DEVICE_ID_MESSAGE, NEW_DEVICE_ID_PATTERN } from '@/validations/common/deviceId.validation'
import { t } from '@/i18n'
import type { IssuedDeviceSecrets, ProvisionedDevice } from '@/types'

// Cùng mẫu backend và firmware: mã là username và một đoạn topic trên broker
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/

type Step = 'start' | 'connecting' | 'ready' | 'writing' | 'done'

interface Flashed {
  deviceId: string
  mac: string
  // Chỉ có khi vừa thêm vào kho (mã kích hoạt trả đúng một lần); nạp lại thì nhãn cũ trên bo vẫn dùng
  secretKey?: string
  // Mật khẩu vừa nạp vào chip: hiện ở màn xong để lưu lại nếu cần nạp tay
  brokerSecret?: string
}

function printLabel(item: Flashed): void {
  if (!item.secretKey) return
  void printQrLabels(item.deviceId, [{
    code: deviceLabelCode(item.deviceId, item.secretKey),
    lines: [
      { text: 'SwiftletCare', strong: true },
      { text: t('Mã thiết bị') },
      { text: item.deviceId, mono: true },
      { text: t('Mã kích hoạt') },
      { text: item.secretKey, mono: true },
    ],
  }])
}

// Lỗi của bo mạch hoặc câu do màn này ném thì báo nguyên câu (đã có bản dịch); mọi lỗi axios, kể cả mất mạng, báo câu chung
function isLocalError(err: unknown): err is Error {
  return err instanceof Error && !isAxiosError(err)
}

// Trạm nạp ở xưởng: cắm ESP32 qua USB, một lần ghi firmware mới nhất của kho cùng mã và mật khẩu broker, in nhãn.
// Wi-Fi không nạp ở đây: Chủ nhà yến cài khi lắp đặt
// `target`: nạp lại đúng mục kho này (menu của dòng); mã khoá theo mục, bo đang cắm phải là bo của mục đó.
// `issuedSecret`: mật khẩu Administrator vừa cấp lại cho `target`, ghi đúng mật khẩu đó thay vì cấp thêm
export default function FlashDeviceModal({ open, onClose, target = null, issuedSecret = null }: {
  open: boolean; onClose: () => void; target?: ProvisionedDevice | null; issuedSecret?: IssuedDeviceSecrets | null
}) {
  const add = useAddStockDevice()
  const findStock = useFindStockDevice()
  const rotateBroker = useRotateBrokerSecret()
  const { data: firmwareImages } = useFirmwareImages()
  const downloadFirmware = useDownloadFirmwareImage()
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(s => s.push)
  const boardRef = useRef<FlashSession | null>(null)

  const [step, setStep] = useState<Step>('start')
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [mac, setMac] = useState<string | null>(null)
  const [stockEntry, setStockEntry] = useState<ProvisionedDevice | null>(null)
  // Mã cũ của bo này đã bị thu hồi: nhắc Administrator vì sao mã đề xuất khác mã cũ
  const [revokedId, setRevokedId] = useState<string | null>(null)
  const [deviceId, setDeviceId] = useState('')
  // Đã thêm vào kho nhưng ghi chip lỗi: nạp lại dùng đúng mục kho đó, không thêm lần nữa
  const [pending, setPending] = useState<Flashed | null>(null)
  const [last, setLast] = useState<Flashed | null>(null)
  const [session, setSession] = useState<Flashed[]>([])
  const [qr, setQr] = useState<string>()

  const supported = isWebSerialSupported()
  // Backend trả mới nhất trước theo số phiên bản
  const latestFirmware = firmwareImages?.[0]

  async function closeBoard(): Promise<void> {
    const board = boardRef.current
    boardRef.current = null
    await board?.close()
  }

  useEffect(() => {
    if (open) return
    void closeBoard()
    // `pending` giữ qua lần đóng: mã kích hoạt chỉ trả một lần, cắm lại đúng bo vẫn in được nhãn (tải lại trang thì mất,
    // khi đó cấp lại mã kích hoạt ở menu của dòng kho)
    setStep('start'); setError(null); setMac(null); setStockEntry(null); setRevokedId(null); setLast(null); setSession([])
  }, [open])

  useEffect(() => {
    setQr(undefined)
    if (last?.secretKey) void qrDataUrl(deviceLabelCode(last.deviceId, last.secretKey)).then(setQr)
  }, [last])

  // Đưa bo vào chế độ nạp, đọc MAC rồi tìm mục kho của chip này (bo đã nạp trước đây giữ mã cũ)
  async function connect(): Promise<void> {
    setError(null); setMac(null); setStockEntry(null); setRevokedId(null); setLast(null)
    await closeBoard()
    setStep('connecting')
    let board: FlashSession | null = null
    try {
      board = await openFlashSession(await requestSerialPort())
      const found = await findStock.mutateAsync({ chipMac: board.mac })
      // Mục đã thu hồi không nạp lại được: coi như bo mới, thêm vào kho với mã kế tiếp vì mã cũ vẫn nằm trong kho
      // (backend nhả MAC của mục cũ)
      const entry = found?.revoked_at ? null : found
      // Chip đã thuộc mục khác, hoặc mục cần nạp đã gắn một chip khác: không ghi mã của mục này lên nhầm bo
      if (target && (entry ? entry._id !== target._id : !!target.chip_mac)) {
        throw new Error(t('Bo đang cắm không phải {{id}}. Cắm đúng bo của dòng này rồi kết nối lại.', { id: target.device_id }))
      }
      boardRef.current = board
      setMac(board.mac)
      setStockEntry(target ?? entry)
      setRevokedId(!target && found?.revoked_at ? found.device_id : null)
      setDeviceId(target?.device_id ?? (found?.revoked_at ? nextDeviceId(found.device_id) : entry?.device_id ?? suggestDeviceId(board.mac)))
      setStep('ready')
    } catch (err) {
      await board?.close()
      setStep('start')
      setError(isLocalError(err) ? t(err.message) : apiErrorMessage(err, t('Không kết nối được bo mạch')))
    }
  }

  const trimmedId = deviceId.trim()
  const idError = trimmedId && !DEVICE_ID_PATTERN.test(trimmedId) ? t('Mã thiết bị chỉ gồm chữ, số, "_", "-", tối đa 40 ký tự') : undefined
  const isReflash = stockEntry !== null && stockEntry.device_id === trimmedId
  const canFlash = step === 'ready' && trimmedId !== '' && !idError

  async function flash(): Promise<void> {
    const board = boardRef.current
    if (!board || !mac || !latestFirmware || !canFlash) return
    setError(null)
    setProgress(0)
    setStep('writing')
    try {
      // Tải firmware trước: tải lỗi thì chưa thêm gì vào kho
      const image = await downloadFirmware.mutateAsync(latestFirmware)
      // Mục kho có sẵn (nạp lại hoặc lần trước ghi lỗi): cấp mật khẩu broker mới; chưa có thì thêm vào kho kèm MAC
      let flashed: Flashed
      let secret: { broker_secret?: string; broker_host?: string | null }
      const retry = pending?.deviceId === trimmedId ? pending : null
      // Mã gõ vào đã có trong kho (thêm bằng mã khi không có cáp, hoặc lần trước ghi lỗi): dùng lại mục đó
      const found = isReflash ? stockEntry : await findStock.mutateAsync({ deviceId: trimmedId })
      const entry = found && !found.revoked_at ? found : null
      if (entry?.chip_mac && entry.chip_mac !== mac) throw new Error(t('Mã {{id}} đã gắn với một bo mạch khác', { id: trimmedId }))
      if (entry) {
        secret = issuedSecret?.broker_secret && entry._id === target?._id ? issuedSecret : await rotateBroker.mutateAsync(entry._id)
        flashed = { deviceId: trimmedId, mac, secretKey: retry?.secretKey }
      } else {
        if (!NEW_DEVICE_ID_PATTERN.test(trimmedId)) throw new Error(t(NEW_DEVICE_ID_MESSAGE))
        const issued = await add.mutateAsync({ device_id: trimmedId, kind: 'SENSOR', chip_mac: mac })
        secret = issued
        flashed = { deviceId: trimmedId, mac, secretKey: issued.secret_key }
        setPending(flashed)
      }
      const brokerSecret = secret.broker_secret
      if (!brokerSecret) throw new Error(t('Máy chủ không trả mật khẩu kết nối'))
      const nvs = buildIdentityNvs({ deviceId: trimmedId, brokerSecret, broker: secret.broker_host })
      await board.write(withIdentity(image, nvs), setProgress)
      setPending(null)
      // Danh sách trong phiên không giữ mật khẩu, chỉ màn xong của bo vừa nạp
      setLast({ ...flashed, brokerSecret })
      setSession(previous => [flashed, ...previous.filter(item => item.deviceId !== flashed.deviceId)])
      setStep('done')
      // Bo mạch đã khởi động lại với firmware và mã mới; cổng đóng để cắm bo tiếp theo
      await closeBoard()
    } catch (err) {
      // Phiên nạp có thể đã hỏng giữa chừng: kết nối lại từ đầu, mục kho vừa thêm được tìm lại theo MAC
      await closeBoard()
      setStep('start')
      setError(isLocalError(err) ? t(err.message) : apiErrorMessage(err, t('Nạp thất bại')))
    }
  }

  function copySecret(value: string): void {
    navigator.clipboard.writeText(value).then(
      () => push(t('Đã sao chép mật khẩu kết nối')),
      () => push(t('Không chép được. Chọn và chép tay.'), 'error'),
    )
  }

  const title = target ? t('Nạp lại {{id}} qua USB', { id: target.device_id }) : t('Thêm bộ điều khiển qua USB')
  // Không đóng giữa lúc kết nối hay nạp: connect()/flash() chạy tiếp sẽ để lại cổng USB đang mở
  return (
    <Modal open={open} onClose={step === 'connecting' || step === 'writing' ? () => undefined : onClose} size="lg" ariaLabel={title}>
      <div className="flex flex-col gap-5">
        <ModalHeader
          title={title}
          description="Cắm bộ điều khiển vào máy tính bằng cáp USB. Firmware mới nhất được nạp cùng mã thiết bị và mật khẩu kết nối, rồi in nhãn dán lên bo mạch. Wi-Fi do Chủ nhà yến cài khi lắp đặt."
        />

        {!supported && (
          <p className="flex items-start gap-2 rounded-2xl bg-orange-50 p-4 text-sm text-orange-700">
            <WarningCircleIcon size={18} className="mt-0.5 shrink-0" aria-hidden />
            {t('Trình duyệt này không kết nối được USB. Dùng Chrome hoặc Edge trên máy tính.')}
          </p>
        )}

        {supported && (step === 'start' || step === 'connecting') && (
          <section className="flex flex-col items-start gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4">
            {latestFirmware ? (
              <p className="text-sm text-charcoal">{t('Cắm bo mạch rồi bấm Kết nối, chọn cổng của nó (thường là CP210x hoặc CH340).')}</p>
            ) : (
              <p className="text-sm text-charcoal">{t('Tải firmware lên ở trang Cập nhật firmware để nạp được từ đây.')}</p>
            )}
            <Button onClick={() => void connect()} loading={step === 'connecting'} disabled={!latestFirmware}>
              <UsbIcon size={16} aria-hidden />{t('Kết nối bo mạch')}
            </Button>
            <p className="text-xs text-warmGray">{t('Không thấy cổng: cài driver CP210x hoặc CH340, và dùng cáp USB có truyền dữ liệu.')}</p>
          </section>
        )}

        {mac && step === 'ready' && (
          <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <dt className="text-warmGray">{t('MAC của chip')}</dt>
              <dt className="text-warmGray">{t('Firmware sẽ nạp')}</dt>
              <dd className="font-mono font-semibold text-charcoal">{mac}</dd>
              <dd className="font-mono font-semibold text-charcoal">{latestFirmware?.version}</dd>
            </dl>
            <Input
              label="Mã thiết bị"
              required
              autoComplete="off"
              value={deviceId}
              onChange={event => setDeviceId(event.target.value)}
              error={idError}
              disabled={target !== null}
            />
            {target?.stock_status === 'IN_SERVICE' && (
              <p className="flex items-start gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-700">
                <WarningCircleIcon size={18} className="mt-0.5 shrink-0" aria-hidden />
                {t('Thiết bị này đang dùng ở một nhà yến: nạp lại xoá Wi-Fi, thiết bị mất kết nối tới khi Chủ nhà yến cài lại Wi-Fi.')}
              </p>
            )}
            {revokedId && (
              <p className="text-xs text-warmGray">
                {t('Mã cũ {{id}} của bo này đã bị thu hồi. Bo được thêm vào kho với mã mới và nhãn mới.', { id: revokedId })}
              </p>
            )}
            {isReflash && (
              <p className="text-xs text-warmGray">
                {t('Mã này đã có trong kho: nạp lại sẽ cấp mật khẩu kết nối mới cho bo mạch. Nhãn cũ trên bo vẫn dùng được.')}
              </p>
            )}
            <p className="text-xs text-warmGray">{t('Mọi thứ đang có trên bo bị ghi đè, kể cả Wi-Fi và cài đặt cũ.')}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => void connect()}>{t('Kết nối bo khác')}</Button>
              <Button onClick={() => void flash()} disabled={!canFlash}>
                {isReflash ? t('Nạp lại') : t('Thêm vào kho và nạp')}
              </Button>
            </div>
          </section>
        )}

        {step === 'writing' && (
          <section className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4" aria-live="polite">
            <p className="text-sm font-semibold text-charcoal">
              {downloadFirmware.isPending
                ? t('Đang tải firmware {{version}}…', { version: latestFirmware?.version ?? '' })
                : t('Đang nạp firmware {{version}}: {{percent}} %', { version: latestFirmware?.version ?? '', percent: progress })}
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-accent-600 transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-warmGray">{t('Đừng rút cáp cho tới khi nạp xong.')}</p>
          </section>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-2xl bg-orange-50 p-4 text-sm text-orange-700">
            <WarningCircleIcon size={18} className="mt-0.5 shrink-0" aria-hidden />{error}
          </p>
        )}

        {step === 'done' && last && (
          <section className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <p className="flex items-center gap-2 text-body font-semibold text-charcoal">
              <CheckCircleIcon size={20} weight="fill" className="text-accent-600" aria-hidden />
              {t('Đã nạp {{id}}. Bo mạch đang khởi động lại với mã mới.', { id: last.deviceId })}
            </p>
            {last.secretKey ? (
              <div className="flex items-center gap-4">
                {qr
                  ? <img src={qr} alt={t('Mã QR nhãn thiết bị')} className="h-28 w-28 shrink-0 rounded-lg bg-white" />
                  : <div className="h-28 w-28 shrink-0 animate-pulse rounded-lg bg-gray-200" />}
                <div className="flex min-w-0 flex-col items-start gap-2">
                  <dl className="text-sm">
                    <dt className="text-warmGray">{t('Mã thiết bị')}</dt>
                    <dd className="break-all font-mono font-bold text-charcoal">{last.deviceId}</dd>
                    <dt className="mt-1 text-warmGray">{t('Mã kích hoạt')}</dt>
                    <dd className="break-all font-mono font-bold text-charcoal">{last.secretKey}</dd>
                  </dl>
                  <p className="text-sm text-charcoal">{t('Dán nhãn lên bo mạch đang cắm.')}</p>
                  <Button variant="secondary" onClick={() => printLabel(last)}>{t('In nhãn')}</Button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-warmGray">{t('Nhãn cũ trên bo mạch vẫn dùng được.')}</p>
            )}
            {last.brokerSecret && (
              <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3">
                <span className="text-sm text-warmGray">{t('Mật khẩu kết nối')}</span>
                <div className="flex items-center gap-3">
                  <code className="min-w-0 flex-1 select-all break-all font-mono text-sm font-bold text-charcoal">{last.brokerSecret}</code>
                  <Button variant="secondary" size="sm" onClick={() => copySecret(last.brokerSecret!)}>{t('Sao chép')}</Button>
                </div>
                <p className="text-xs text-warmGray">{t('Đã nạp vào bo. Chỉ hiện một lần, không in lên nhãn.')}</p>
              </div>
            )}
            <Button className="self-start" onClick={() => void connect()}>
              <UsbIcon size={16} aria-hidden />{t('Nạp bo tiếp theo')}
            </Button>
          </section>
        )}

        {session.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-small font-semibold text-warmGray">{t('Đã nạp trong phiên ({{n}})', { n: session.length })}</h3>
            <ul className="divide-y divide-gray-200 rounded-2xl border border-gray-200">
              {session.map(item => (
                <li key={item.deviceId} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <span className="font-mono text-charcoal">{item.deviceId}</span>
                  <span className="font-mono text-xs text-warmGray">{item.mac}</span>
                  {item.secretKey
                    ? <Button variant="secondary" size="sm" onClick={() => printLabel(item)}>{t('In lại nhãn')}</Button>
                    : <span className="text-xs text-warmGray">{t('Nạp lại')}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Modal>
  )
}
