// Bước 3: kết nối AP của thiết bị; app chỉ hướng dẫn, không gửi WiFi qua mạng
import { useState } from 'react'
import { Button } from '@/components/ui'
import { Copy, Check, CheckCircle2, ArrowRight, ArrowLeft, AlertTriangle } from 'lucide-react'
import type { OnboardingState } from './onboardingTypes'
import { deviceSetupDict } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'

interface Props {
  data: OnboardingState
  onNext: () => void
  onBack: () => void
}

export function Step3ConnectAP({ data, onNext, onBack }: Props) {
  const { t } = useTranslation(deviceSetupDict)
  const ssidAP  = `SwiftletCare-Setup-${data.deviceId || 'DEVICE_ID'}`
  const [copied, setCopied]         = useState(false)
  const [apDone, setApDone]         = useState(false)

  function copySSID() {
    void navigator.clipboard.writeText(ssidAP)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-bold text-charcoal">{t('wifi.title')}</h2>
        <p className="mt-1 text-sm text-warmGray">{t('wifi.hint')}</p>
      </div>

      {/* SSID display */}
      <div className="flex items-center gap-3 rounded-xl bg-graphite/[0.08] p-4">
        <div className="flex-1">
          <p className="label-caption">{t('wifi.apName')}</p>
          <p className="mt-1 tabular-nums text-lg font-bold text-charcoal">{ssidAP}</p>
          <p className="mt-0.5 text-sm text-warmGray">{t('wifi.apOpen')}</p>
        </div>
        <button
          type="button"
          onClick={copySSID}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-charcoal shadow-sm hover:bg-graphite/5"
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-success" />
              <span>{t('wifi.copied')}</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              <span>{t('wifi.copy')}</span>
            </>
          )}
        </button>
      </div>

      {/* Thiết bị chỉ có anten 2,4 GHz: nhập Wi-Fi 5 GHz thì không bao giờ kết nối được */}
      <div className="flex items-start gap-3 rounded-xl bg-climateOrange/10 p-4" role="note">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-climateOrange" aria-hidden />
        <div className="text-sm text-charcoal">
          <p className="font-semibold">{t('wifi.bandTitle')}</p>
          <p className="mt-0.5 text-warmGray">{t('wifi.bandHint')}</p>
        </div>
      </div>

      {/* Các bước hướng dẫn */}
      <ol className="flex flex-col gap-3">
        {[
          t('wifi.step1', { ssid: ssidAP }),
          t('wifi.step2'),
          t('wifi.step3'),
          t('wifi.step4'),
        ].map((s, i) => (
          <li key={i} className="flex items-start gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-charcoal text-xs font-bold text-white">
              {i + 1}
            </span>
            <p className="text-sm text-charcoal">{s}</p>
          </li>
        ))}
      </ol>

      {/* Confirm AP done trước khi sang WaitOnline */}
      {!apDone ? (
        <Button onClick={() => setApDone(true)} className="w-full justify-center">
          <CheckCircle2 className="h-4 w-4" />
          {t('wifi.done')}
        </Button>
      ) : (
        <>
          {/* Nhắc lại đúng lúc thiết bị bắt đầu nối Wi-Fi */}
          <p className="text-center text-sm text-warmGray">{t('wifi.restartNote')}</p>
          <Button onClick={onNext} className="w-full justify-center">
            {t('wifi.next')}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </>
      )}

      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center justify-center gap-1.5 self-center text-sm text-warmGray hover:text-charcoal"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{t('wifi.noAp')}</span>
      </button>
    </div>
  )
}
