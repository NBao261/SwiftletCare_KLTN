import { useState } from 'react'
import { printAsync } from 'expo-print'
import * as QRCode from 'qrcode'
import type { Zone } from '@/types'
import { buildZoneCode } from '@/utils/qrCode.utils'
import { buildFloorLabelLines, buildQrLabelsHtml, LABEL_INK, LABEL_PAPER } from '@/utils/qrLabel.utils'

// In nhãn mã QR của một tầng (FARM-FR-011): vẽ mã thành SVG (thư viện qrcode, như web) rồi mở hộp in của hệ thống, nơi có cả
// "Lưu PDF". Trả false khi không mở được hộp in để màn báo lỗi
export function usePrintFloorCode() {
  const [isPrinting, setPrinting] = useState(false)

  const print = async (zone: Pick<Zone, '_id' | 'name' | 'floor'>, houseName: string): Promise<boolean> => {
    setPrinting(true)
    try {
      const svg = await QRCode.toString(buildZoneCode(zone._id), {
        type: 'svg',
        margin: 1,
        color: { dark: LABEL_INK, light: LABEL_PAPER },
      })
      await printAsync({ html: buildQrLabelsHtml(zone.name, [{ svg, lines: buildFloorLabelLines(zone, houseName) }]) })
      return true
    } catch (error) {
      console.warn('Không mở được hộp in mã tầng', error)
      return false
    } finally {
      setPrinting(false)
    }
  }

  return { print, isPrinting }
}
