import { useMemo } from 'react'
import { CaretRightIcon, CpuIcon, VideoCameraIcon } from '@phosphor-icons/react'
import { ActionsMenu, type DataTableColumn } from '@/components/ui'
import FixedRowsTable from '@/components/ui/FixedRowsTable'
import TableEmptyState from '@/components/common/TableEmptyState'
import SimulatedBadge from '@/components/common/SimulatedBadge'
import StatusDot from '@/components/common/StatusDot'
import { useTranslation } from '@/hooks/common/useTranslation'
import { farmDict } from '@/constants/farmStructure.i18n'
import { wifiQuality, type DeviceRow } from '@/components/features/farm-owner/farms/farmStructure'
import { NO_VALUE } from '@/constants/display'
import { versionLabel } from '@/lib/helpers'

interface DeviceListTableProps {
  devices: DeviceRow[]
  // Có thì thêm cột "Zone" (tab Thiết bị của cả nhà); trang zone không cần
  zoneNameById?: Map<string, string>
  onSelect: (device: DeviceRow) => void
  // Có thì mỗi hàng có menu "Gỡ thiết bị": xoá Zone, nhà hay trang trại phải gỡ thiết bị trước
  onRemove?: (device: DeviceRow) => void
}

// Bảng thiết bị (sensor + camera) của 1 zone hoặc 1 nhà: bấm "Chi tiết" mở drawer bên phải
export default function DeviceListTable({ devices, zoneNameById, onSelect, onRemove }: DeviceListTableProps) {
  const { t, ago } = useTranslation(farmDict)

  const columns = useMemo<DataTableColumn<DeviceRow>[]>(() => {
    const cols: DataTableColumn<DeviceRow>[] = [
      {
        key: 'device', header: t('device.col.device'), className: 'w-[30%]',
        render: device => (
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warmGray/10 text-charcoal">
              {device.type === 'sensor' ? <CpuIcon size={18} /> : <VideoCameraIcon size={18} />}
            </span>
            <div className="min-w-0">
              <p title={device.deviceId} className="flex items-center gap-2 font-semibold text-charcoal">
                <span className="truncate">{device.deviceId}</span>
                <SimulatedBadge simulated={device.simulated} />
              </p>
              <p className="truncate text-small text-warmGray">{t(device.type === 'sensor' ? 'device.sensor.name' : 'device.camera.name')} · {t(device.type === 'sensor' ? 'device.sensor.model' : 'device.camera.model')}</p>
            </div>
          </div>
        ),
      },
    ]
    if (zoneNameById) {
      cols.push({ key: 'zone', header: 'Zone', className: 'w-[10%]', render: device => <span className="text-charcoal">{zoneNameById.get(device.zoneId) ?? NO_VALUE}</span> })
    }
    cols.push(
      { key: 'status', header: t('device.col.status'), className: 'w-[14%]', render: device => <StatusDot status={device.status} colored /> },
      {
        key: 'wifi', header: 'Wi-Fi', className: 'w-[17%] whitespace-nowrap',
        render: device => {
          const q = wifiQuality(device.rssi)
          return device.rssi === undefined || !q
            ? <span className="text-warmGray">{NO_VALUE}</span>
            : <span className="text-charcoal">{device.rssi} dBm <span className="text-warmGray">· {t(`wifi.${q}`)}</span></span>
        },
      },
      { key: 'fw', header: t('device.col.version'), className: 'w-[9%] whitespace-nowrap', render: device => <span title={device.firmware} className="block max-w-[9rem] truncate text-charcoal">{device.firmware ? versionLabel(device.firmware) : NO_VALUE}</span> },
      { key: 'hb', header: t('device.col.lastSeen'), className: 'w-[12%] whitespace-nowrap', render: device => <span className="text-warmGray">{ago(device.lastHeartbeat)}</span> },
      {
        key: 'actions', header: '', align: 'right', className: onRemove ? 'w-[8%]' : 'w-[4%]',
        render: device => (
          <div className="flex items-center justify-end gap-1">
            {onRemove && (
              // Menu vẽ qua portal nhưng sự kiện vẫn lan theo cây React: chặn để không mở luôn ngăn chi tiết
              <div onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
                <ActionsMenu items={[{ label: t('device.remove'), onClick: () => onRemove(device), danger: true }]} />
              </div>
            )}
            <CaretRightIcon size={16} weight="bold" aria-hidden className="text-warmGray" />
          </div>
        ),
      },
    )
    return cols
  }, [t, ago, zoneNameById, onRemove])

  return <FixedRowsTable columns={columns} rows={devices} getRowKey={device => device.id} onRowClick={onSelect} emptyNotice={t(zoneNameById ? 'house.noDevice' : 'device.empty')} emptyContent={<TableEmptyState title={t(zoneNameById ? 'house.noDevice' : 'device.empty')} />} rowHeight={64} pageSize={5} />
}
