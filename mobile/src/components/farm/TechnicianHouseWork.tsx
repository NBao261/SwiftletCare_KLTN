import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, ClockIcon, WarningIcon, WifiSlashIcon, type Icon } from 'phosphor-react-native'
import { HomeSection } from '@/components/home/HomeSection'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useOpenAlertCountsOfHouses } from '@/hooks/alert/useOpenAlertCountsOfHouses'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import type { House, Zone } from '@/types'
import { formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { findCurrentAndNextShift, formatShiftDay, formatShiftHours, getRosterRoleLabel } from '@/utils/roster.utils'
import { countDevicesByHouse } from '@/utils/technicianHouse.utils'

// Ca đổi theo phút: cập nhật mỗi phút
const CLOCK_INTERVAL_MS = 60 * 1000
// Số phiếu đang mở hiện ngay trên màn nhà; nhiều hơn thì "Xem tất cả" mở tab Công việc lọc sẵn nhà
const VISIBLE_WORK_ORDERS = 3
const ROW_SKELETON_HEIGHT = 56

interface TechnicianHouseWorkProps {
  house: House
  // Các tầng của nhà: đếm controller của cả nhà (không chỉ tầng đang xem)
  zones: readonly Zone[]
  onOpenAlerts: () => void
  onOpenDevices: () => void
}

interface WorkLineProps {
  icon: Icon
  text: string
  // Việc đang chờ người dùng: chữ và icon cam (cảnh báo, thiết bị mất kết nối)
  isUrgent?: boolean
  hasDivider: boolean
  onPress?: () => void
  accessibilityHint?: string
}

// Một dòng của khối: icon, câu, › khi chạm được
function WorkLine({ icon: LineIcon, text, isUrgent = false, hasDivider, onPress, accessibilityHint }: WorkLineProps) {
  const palette = usePalette()
  const color = isUrgent ? palette.alert : palette.textSecondary
  const content: ReactNode = (
    <>
      <LineIcon size={16} color={color} weight={isUrgent ? 'fill' : 'regular'} />
      <Text
        variant="small"
        weight={isUrgent ? 'semiBold' : 'regular'}
        color={isUrgent ? palette.alert : palette.text}
        style={styles.flex}
      >
        {text}
      </Text>
      {onPress && <CaretRightIcon size={14} color={palette.textSecondary} />}
    </>
  )
  const lineStyle = [styles.line, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]
  if (!onPress) return <View style={lineStyle}>{content}</View>
  return (
    <Pressable
      onPress={onPress}
      style={lineStyle}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityHint={accessibilityHint}
    >
      {content}
    </Pressable>
  )
}

/** "Việc ở nhà này" ở đầu màn nhà của kỹ thuật viên: ca của tôi ở nhà (AUTH-FR-014), cảnh báo đang mở (mở tab Cảnh báo lọc sẵn
 * nhà), thiết bị mất kết nối (mở Thiết bị và tham số), rồi các phiếu công việc đang mở của nhà (OPS-FR-002). Số chưa tải được
 * hiện "_" */
export function TechnicianHouseWork({ house, zones, onOpenAlerts, onOpenDevices }: TechnicianHouseWorkProps) {
  const palette = usePalette()
  const now = useNow(CLOCK_INTERVAL_MS)
  const alertCounts = useOpenAlertCountsOfHouses([house._id])
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const workOrdersQuery = useWorkOrders({ houseId: house._id, open: 'true' })
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const workOrderTotal = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrders.length
  const alertCount = alertCounts.countByHouse.get(house._id)
  const devices = countDevicesByHouse(zones, sensorNodesQuery.data?.data ?? [], cameraNodesQuery.data?.data ?? []).get(house._id)
  const isDeviceCountMissing =
    sensorNodesQuery.isError || cameraNodesQuery.isError || sensorNodesQuery.isLoading || cameraNodesQuery.isLoading
  const offlineCount = devices?.offline ?? 0

  // Ca của tôi ở nhà này: đang trong ca, ca kế tiếp, hoặc chưa xếp ca
  const shiftText = () => {
    if ((house.roster?.length ?? 0) === 0) return t('Chưa có ca trực ở nhà này')
    const { current, next } = findCurrentAndNextShift([house], now)
    if (current) {
      return t('Đang trong ca · {hours} · {role} · hết ca lúc {time}', {
        hours: formatShiftHours(current.shift),
        role: getRosterRoleLabel(current.shift.role),
        time: formatVietnamTime(new Date(current.endsAt).toISOString()),
      })
    }
    if (!next) return t('Chưa có ca trực ở nhà này')
    return t('Ca kế tiếp: {day} {hours} · {role}', {
      day: formatShiftDay(next.startsAt, now),
      hours: formatShiftHours(next.shift),
      role: getRosterRoleLabel(next.shift.role),
    })
  }

  const alertText = () => {
    if (alertCount === undefined) return alertCounts.isError ? t('Cảnh báo đang mở: _') : t('Đang tải cảnh báo')
    return alertCount > 0 ? t('{count} cảnh báo đang mở', { count: alertCount }) : t('Không có cảnh báo đang mở')
  }

  const openWorkTab = () => router.navigate({ pathname: '/(tabs)/work', params: { tab: 'orders', houseId: house._id } })

  const renderWorkOrders = () => {
    if (workOrdersQuery.isLoading) {
      return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} color={palette.surfaceStrong} />
    }
    if (workOrdersQuery.isError) {
      return (
        <Text variant="small" color={palette.textSecondary} style={styles.note}>
          {t('Không tải được phiếu công việc')}
        </Text>
      )
    }
    if (workOrders.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary} style={styles.note}>
          {t('Không có phiếu nào đang mở ở nhà này')}
        </Text>
      )
    }
    const visible = workOrders.slice(0, VISIBLE_WORK_ORDERS)
    return visible.map((workOrder, index) => (
      <WorkOrderRow
        key={workOrder._id}
        workOrder={workOrder}
        houseName={house.name}
        hasDivider={index < visible.length - 1}
        onPress={() => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id } })}
      />
    ))
  }

  return (
    <HomeSection
      title={t('Việc ở nhà này')}
      actionLabel={workOrderTotal > VISIBLE_WORK_ORDERS ? t('Xem tất cả phiếu ({count})', { count: workOrderTotal }) : undefined}
      onAction={openWorkTab}
      hasChevron
    >
      <Card>
        <WorkLine icon={ClockIcon} text={shiftText()} hasDivider />
        <WorkLine
          icon={WarningIcon}
          text={alertText()}
          isUrgent={(alertCount ?? 0) > 0}
          hasDivider
          onPress={(alertCount ?? 0) > 0 ? onOpenAlerts : undefined}
          accessibilityHint={t('Mở tab Cảnh báo lọc sẵn nhà này')}
        />
        {!isDeviceCountMissing && offlineCount > 0 && (
          <WorkLine
            icon={WifiSlashIcon}
            text={t('{count} thiết bị mất kết nối', { count: offlineCount })}
            isUrgent
            hasDivider
            onPress={onOpenDevices}
            accessibilityHint={t('Mở thiết bị của nhà')}
          />
        )}
        <Text variant="small" weight="semiBold" style={styles.subtitle}>
          {workOrdersQuery.isLoading || workOrdersQuery.isError
            ? t('Phiếu đang mở')
            : t('Phiếu đang mở ({count})', { count: workOrderTotal })}
        </Text>
        {renderWorkOrders()}
      </Card>
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 44, paddingVertical: Spacing.xs },
  subtitle: { marginTop: Spacing.sm },
  note: { paddingVertical: Spacing.xs },
})
