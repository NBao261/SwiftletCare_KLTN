import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, ClockIcon, PackageIcon, type Icon } from 'phosphor-react-native'
import { HomeSection } from '@/components/home/HomeSection'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { formatDate, formatVietnamTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import {
  getPlanProgress,
  getPlanStatusLabel,
  getTechnicianPlanActions,
  isPlanShownToTechnician,
  splitPlans,
} from '@/utils/installationPlan.utils'
import { canPerform } from '@/utils/permission.utils'
import { findCurrentAndNextShift, formatShiftDay, formatShiftHours, getRosterRoleLabel } from '@/utils/roster.utils'

// Ca đổi theo phút: cập nhật mỗi phút
const CLOCK_INTERVAL_MS = 60 * 1000
// Số phiếu đang mở hiện ngay trên màn nhà; nhiều hơn thì "Xem tất cả" mở tab Công việc lọc sẵn nhà
const VISIBLE_WORK_ORDERS = 3
const ROW_SKELETON_HEIGHT = 56

interface TechnicianHouseWorkProps {
  house: House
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

/** "Việc ở nhà này" ở tab Việc của màn nhà kỹ thuật viên: ca của tôi ở nhà (AUTH-FR-014), kế hoạch lắp đặt đang mở (hoặc vừa đóng) khi có
 * (MF-09, FARM-FR-019) rồi các phiếu công việc đang mở của nhà (OPS-FR-002). Cảnh báo chờ xác nhận là dòng nền cam phía trên, thiết bị ở tab Thiết bị (user, 03/12/2026) */
export function TechnicianHouseWork({ house }: TechnicianHouseWorkProps) {
  const palette = usePalette()
  const now = useNow(CLOCK_INTERVAL_MS)
  const workOrdersQuery = useWorkOrders({ houseId: house._id, open: 'true' })
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const workOrderTotal = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrders.length
  const user = useAuthStore(state => state.user)
  const plansQuery = useInstallationPlans(canPerform(user, 'receiveInstallation') ? house._id : '')
  const { open: openPlan, lastClosed } = splitPlans(plansQuery.data ?? [])
  const shownPlan = isPlanShownToTechnician(openPlan) ? openPlan : null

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

  // Dòng lắp đặt: cam khi Quản trị viên đã cấp máy mà còn máy chưa nhận, việc đang chờ kỹ thuật viên
  // Không có kế hoạch đang chạy thì một dòng xám mở lại kế hoạch đã đóng gần nhất, như web
  const renderInstallationLine = () => {
    const openPlanScreen = () => router.push({ pathname: '/installation/[houseId]', params: { houseId: house._id } })
    if (!shownPlan) {
      if (!lastClosed) return null
      return (
        <WorkLine
          icon={PackageIcon}
          text={t('Kế hoạch lắp đặt: {status}, {date}', {
            status: getPlanStatusLabel(lastClosed.status),
            date: formatDate(lastClosed.commissioned_at ?? lastClosed.created_at),
          })}
          hasDivider
          onPress={openPlanScreen}
          accessibilityHint={t('Mở kế hoạch lắp đặt của nhà')}
        />
      )
    }
    const progress = getPlanProgress(shownPlan)
    const isWaitingReceive = getTechnicianPlanActions(shownPlan.status).includes('receive') && progress.received < progress.total
    return (
      <WorkLine
        icon={PackageIcon}
        text={t('{status} · đã nhận {received}/{total} thiết bị', {
          status: getPlanStatusLabel(shownPlan.status),
          received: progress.received,
          total: progress.total,
        })}
        isUrgent={isWaitingReceive}
        hasDivider
        onPress={openPlanScreen}
        accessibilityHint={t('Mở kế hoạch lắp đặt của nhà')}
      />
    )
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
        {renderInstallationLine()}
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
