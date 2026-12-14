import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, CpuIcon, VideoCameraIcon } from 'phosphor-react-native'
import type { TechnicianSelectedDevice } from '@/components/farm/TechnicianDeviceDetailSheet'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { HomeSection } from '@/components/home/HomeSection'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useLatestTelemetryOfZones } from '@/hooks/telemetry/useLatestTelemetryOfZones'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import type { DeviceStatus, House, Zone } from '@/types'
import { formatElapsed } from '@/utils/date.utils'
import { getDeviceStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// "x giây trước" của tín hiệu và số đo chạy theo từng giây
const CLOCK_INTERVAL_MS = 1000
// Bộ điều khiển im quá 30 giây là mất kết nối (BR-10), và số đo cũ hơn mốc đó không còn tính (BR-34): báo tầng chưa có số mới
const TELEMETRY_GAP_MS = 30 * 1000
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000
const DOT_SIZE = 8
const ROW_SKELETON_HEIGHT = 56
// Cao của một ô kết quả kiểm tra: nhãn một dòng + số một dòng
const STAT_HEIGHT = 56

interface TechnicianDeviceSectionProps {
  house: House
  // Mọi tầng của nhà: bộ điều khiển và số đo của cả nhà, không chỉ tầng đang xem
  zones: readonly Zone[]
  onOpenDevice: (selected: TechnicianSelectedDevice) => void
  // Thêm, dời tầng, thay, gỡ thiết bị (SF-01, G-34) ở Thiết bị và tham số
  onManage: () => void
}

// Giờ:phút:giây theo giờ Việt Nam, không phụ thuộc múi giờ của máy
function formatVietnamClock(time: number): string {
  return new Date(time + VIETNAM_OFFSET_MS).toISOString().slice(11, 19)
}

/** "Thiết bị của nhà" ở tab Thiết bị của màn nhà kỹ thuật viên (user, 03/12/2026): mọi camera và bộ điều khiển của nhà với trạng
 * thái và tín hiệu gần nhất (FARM-FR-006), chạm mở chi tiết — khởi động lại để kết nối lại (FARM-FR-013, chỉ khi đang trực tuyến),
 * cài lại Wi-Fi. Hai nút ngay dưới danh sách (user, 04/12/2026): "Tải lại trạng thái" tải lại trạng thái kết nối, kết quả là 3 ô cố
 * định (trực tuyến, mất kết nối, giờ kiểm tra) và việc làm tiếp; "Tải lại số đo" tải lại số đo mới nhất từng tầng — số hiện ở mục
 * Môi trường phía trên, ở đây ghi giờ tải, giờ đo của số mới nhất và tầng chưa có số mới. Backend chưa có lệnh bắt bộ điều khiển đo
 * ngay, nên nút chỉ tải lại lần gửi gần nhất của nó, không gọi là "đọc cảm biến". Màn riêng của kỹ thuật viên */
export function TechnicianDeviceSection({ house, zones, onOpenDevice, onManage }: TechnicianDeviceSectionProps) {
  const palette = usePalette()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const zoneIds = zones.map(zone => zone._id)
  const telemetryQuery = useLatestTelemetryOfZones(zoneIds)
  const [checkedAt, setCheckedAt] = useState<number | null>(null)
  const [isChecking, setChecking] = useState(false)
  const [isCheckError, setCheckError] = useState(false)
  const [readAt, setReadAt] = useState<number | null>(null)
  const [isReading, setReading] = useState(false)
  const [isReadError, setReadError] = useState(false)

  const zoneById = new Map(zones.map(zone => [zone._id, zone]))
  const controllers = (sensorNodesQuery.data?.data ?? []).filter(node => zoneById.has(node.zone_id))
  const cameras = (cameraNodesQuery.data?.data ?? []).filter(camera => camera.house_id === house._id)
  const devices: TechnicianSelectedDevice[] = [
    ...cameras.map(device => ({ kind: 'camera' as const, device })),
    ...controllers.map(device => ({ kind: 'controller' as const, device })),
  ]
  const onlineCount = devices.filter(({ device }) => device.status === 'ONLINE').length
  const offlineCount = devices.filter(({ device }) => device.status === 'OFFLINE').length
  const isListLoading = sensorNodesQuery.isLoading || cameraNodesQuery.isLoading
  const isListError = sensorNodesQuery.isError || cameraNodesQuery.isError
  const statusDotColor: Record<DeviceStatus, string> = {
    ONLINE: palette.deviceOnline,
    OFFLINE: palette.deviceOffline,
    PENDING: palette.devicePending,
  }

  // Tải lại trạng thái, tín hiệu của mọi thiết bị; kết quả ghi giờ kiểm tra
  const checkConnection = async () => {
    setChecking(true)
    setCheckError(false)
    const results = await Promise.all([sensorNodesQuery.refetch(), cameraNodesQuery.refetch()])
    setCheckError(results.some(result => result.isError))
    setCheckedAt(Date.now())
    setChecking(false)
  }

  // Tải lại số đo mới nhất của mọi tầng, hiện ngay bên dưới
  const readSensors = async () => {
    setReading(true)
    setReadError(false)
    try {
      await Promise.all(
        zoneIds.map(zoneId =>
          queryClient.refetchQueries({ queryKey: ['telemetry', 'latest', zoneId], exact: true }, { throwOnError: true }),
        ),
      )
    } catch {
      setReadError(true)
    }
    setReadAt(Date.now())
    setReading(false)
  }

  // Dòng phụ của một thiết bị: loại, tầng (bộ điều khiển), tín hiệu gần nhất
  const getCaption = ({ kind, device }: TechnicianSelectedDevice): string => {
    const typeLabel = kind === 'controller' ? (zoneById.get(device.zone_id)?.name ?? t('Bộ điều khiển')) : t('Camera AI')
    const heartbeat = device.last_heartbeat
      ? t('tín hiệu {elapsed} trước', { elapsed: formatElapsed(now - new Date(device.last_heartbeat).getTime()) })
      : t('chưa có tín hiệu')
    return `${typeLabel} · ${heartbeat}`
  }

  const renderDevices = () => {
    if (isListLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} />
    if (isListError && devices.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Không tải được danh sách thiết bị')}
        </Text>
      )
    }
    if (devices.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Nhà chưa có thiết bị')}
        </Text>
      )
    }
    return devices.map((selected, index) => {
      const { device } = selected
      const isOffline = device.status === 'OFFLINE'
      const statusLabel = getDeviceStatusLabel(device.status)
      const DeviceIcon = selected.kind === 'controller' ? CpuIcon : VideoCameraIcon
      const caption = getCaption(selected)
      return (
        <Pressable
          key={device._id}
          style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
          onPress={() => onOpenDevice(selected)}
          accessibilityRole="button"
          accessibilityLabel={`${device.device_id}, ${caption}, ${statusLabel}`}
          accessibilityHint={t('Xem chi tiết, khởi động lại thiết bị')}
        >
          <DeviceIcon size={20} color={isOffline ? palette.alert : palette.textSecondary} />
          <View style={styles.texts}>
            <View style={styles.titleRow}>
              <Text variant="body" weight="semiBold" numberOfLines={1} style={styles.title}>
                {device.device_id}
              </Text>
              <SimulatedBadge simulated={device.simulated} />
            </View>
            <Text variant="small" color={isOffline ? palette.alert : palette.textSecondary} numberOfLines={1}>
              {caption}
            </Text>
          </View>
          <View style={styles.status}>
            <View style={[styles.dot, { backgroundColor: statusDotColor[device.status] }]} />
            <Text variant="small">{statusLabel}</Text>
          </View>
          <CaretRightIcon size={16} color={palette.textSecondary} />
        </Pressable>
      )
    })
  }

  // Một ô số của kết quả kiểm tra: khung cố định, nhãn trên, số đậm dưới; số đổi không làm xê dịch ô khác
  const renderStat = (label: string, value: string, isUrgent = false) => (
    <View style={[styles.stat, { backgroundColor: palette.surfaceStrong }]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
        {label}
      </Text>
      <Text
        variant="body"
        weight="semiBold"
        color={isUrgent ? palette.alert : palette.text}
        numberOfLines={1}
        style={styles.tabular}
      >
        {value}
      </Text>
    </View>
  )

  // Kết quả kiểm tra ngay dưới hai nút: 3 ô (trực tuyến, mất kết nối, giờ kiểm tra), rồi việc làm tiếp tại chỗ
  const renderCheckResult = () => {
    if (checkedAt === null) return null
    if (isCheckError) {
      return (
        <Text variant="small" weight="semiBold" color={palette.alert}>
          {t('Không kiểm tra được lúc {time}: mạng của điện thoại hoặc máy chủ có lỗi', { time: formatVietnamClock(checkedAt) })}
        </Text>
      )
    }
    return (
      <View style={styles.result}>
        <View style={styles.stats}>
          {renderStat(t('Trực tuyến'), `${onlineCount}/${devices.length}`)}
          {renderStat(t('Mất kết nối'), String(offlineCount), offlineCount > 0)}
          {renderStat(t('Kiểm lúc'), formatVietnamClock(checkedAt))}
        </View>
        <Text variant="small" weight="semiBold" color={offlineCount > 0 ? palette.alert : palette.textSecondary}>
          {offlineCount > 0
            ? t(
                'Thiết bị mất kết nối không nhận lệnh từ xa: kiểm tra nguồn điện và Wi-Fi tại nhà rồi bấm kiểm tra lại; đổi Wi-Fi thì chạm thiết bị › Cài lại Wi-Fi.',
              )
            : t('Muốn bộ điều khiển kết nối lại: chạm vào nó › Khởi động lại.')}
        </Text>
      </View>
    )
  }

  // Kết quả tải lại: số đo hiện ở mục Môi trường phía trên (cùng bộ nhớ tạm), ở đây ghi giờ tải, giờ đo mới nhất, tầng chưa có số mới
  const renderReadResult = () => {
    if (readAt === null) return null
    if (isReadError) {
      return (
        <Text variant="small" weight="semiBold" color={palette.alert}>
          {t('Không tải được số đo lúc {time}: mạng của điện thoại hoặc máy chủ có lỗi', { time: formatVietnamClock(readAt) })}
        </Text>
      )
    }
    // Tầng chưa có số đo, hoặc số đo cũ hơn 30 giây (bộ điều khiển chưa gửi số mới)
    const staleZoneNames = zones
      .filter(zone => {
        const record = telemetryQuery.latestByZoneId.get(zone._id)
        return !record || now - new Date(record.timestamp).getTime() > TELEMETRY_GAP_MS
      })
      .map(zone => zone.name)
    // Giờ đo của số mới nhất trong các tầng: cho thấy số đang xem là lúc nào, không chỉ lúc bấm tải
    const measuredTimes = zones.flatMap(zone => {
      const record = telemetryQuery.latestByZoneId.get(zone._id)
      return record ? [new Date(record.timestamp).getTime()] : []
    })
    const measuredText = measuredTimes.length > 0 ? formatVietnamClock(Math.max(...measuredTimes)) : '_'
    return (
      <View style={styles.result}>
        <Text variant="small" weight="semiBold" style={styles.tabular}>
          {t('Tải lúc {time} · số đo mới nhất đo lúc {measuredAt}, xem ở mục Môi trường phía trên', {
            time: formatVietnamClock(readAt),
            measuredAt: measuredText,
          })}
        </Text>
        {staleZoneNames.length > 0 && (
          <Text variant="small" weight="semiBold" color={palette.alert}>
            {t('Chưa có số mới: {zones}. Bấm Tải lại trạng thái.', { zones: staleZoneNames.join(', ') })}
          </Text>
        )}
      </View>
    )
  }

  return (
    <HomeSection
      title={t('Thiết bị của nhà')}
      caption={
        isListLoading || isListError
          ? undefined
          : t('{online}/{total} trực tuyến', { online: onlineCount, total: devices.length })
      }
      actionLabel={t('Quản lý')}
      onAction={onManage}
      hasChevron
    >
      <Card style={styles.card}>
        <View>{renderDevices()}</View>
        <View style={[styles.actions, { borderTopColor: palette.divider }]}>
          <Button
            label={t('Tải lại trạng thái')}
            variant="outline"
            size="sm"
            loading={isChecking}
            onPress={() => void checkConnection()}
            style={styles.action}
          />
          <Button
            label={t('Tải lại số đo')}
            variant="outline"
            size="sm"
            loading={isReading}
            disabled={zones.length === 0}
            onPress={() => void readSensors()}
            style={styles.action}
          />
        </View>
        {renderCheckResult()}
        {renderReadResult()}
      </Card>
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 44, paddingVertical: Spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  title: { flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
  // Hai nút nằm ngay dưới danh sách, ngăn bằng đường kẻ mảnh
  actions: { flexDirection: 'row', gap: Spacing.sm, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  action: { flex: 1 },
  result: { gap: Spacing.sm },
  // Ba ô bằng nhau, cao cố định: số đổi (vd. 3/4 → 4/4, giờ kiểm tra) không đẩy ô bên cạnh
  stats: { flexDirection: 'row', gap: Spacing.sm },
  stat: {
    flex: 1,
    minHeight: STAT_HEIGHT,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
  },
  // Chữ số cùng bề ngang: giờ kiểm tra, giờ đọc không làm chữ nhảy
  tabular: { fontVariant: ['tabular-nums'] },
})
