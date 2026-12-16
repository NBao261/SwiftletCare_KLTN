import { useState } from 'react'
import { Alert as NativeAlert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CappedList } from '@/components/common/CappedList'
import { LabelReceiveSheet } from '@/components/common/LabelReceiveSheet'
import { InstallationLineRow, getLineTitle } from '@/components/installation/InstallationLineRow'
import { InstallationReportSheet } from '@/components/installation/InstallationReportSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useInstallationPlanActions } from '@/hooks/installation/useInstallationPlanActions'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import type { InstallationPlan, InstallationPlanLine } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { formatDate } from '@/utils/date.utils'
import {
  PLAN_STEPS,
  canReceiveLine,
  canReportLine,
  getPlanProgress,
  getPlanStatusLabel,
  getTechnicianPlanActions,
  isPlanShownToTechnician,
  splitPlans,
} from '@/utils/installationPlan.utils'
import { t } from '@/utils/i18n.utils'

const STEP_BAR_HEIGHT = 6
const SKELETON_HEIGHT = 200

// Câu lỗi khi nhận máy hay báo thiếu, hỏng: nhãn không thuộc kế hoạch, kế hoạch vừa đổi trạng thái, nhà không được giao
function getPlanErrorMessage(error: unknown): string {
  if (readApiError(error).code === 'DEVICE_NOT_IN_PLAN') return t('Thiết bị này không thuộc kế hoạch lắp đặt của nhà.')
  return getSettingsErrorMessage(error, {
    403: t('Chỉ kỹ thuật viên được giao nhà này hoặc chủ trại mới làm được'),
    409: t('Kế hoạch vừa đổi trạng thái. Tải lại để xem.'),
  })
}

/** Kế hoạch lắp đặt của một nhà được giao, màn riêng của kỹ thuật viên (FARM-FR-018, 019, MF-09), như phần kỹ thuật viên của thẻ
 * Kế hoạch lắp đặt trên web: thanh bước và tiến độ, từng thiết bị với phiếu lắp đặt của nó; khi Quản trị viên đã cấp máy thì nhận
 * từng máy bằng nút "Đã nhận" của dòng hoặc quét nhãn (mỗi máy mở một phiếu lắp đặt) và báo máy thiếu hay hỏng. Không còn kế hoạch
 * đang chạy thì xem lại kế hoạch đã đóng gần nhất. Không lập, sửa, gửi hay huỷ — việc của chủ trại */
export function TechnicianInstallationScreen({ houseId }: { houseId: string }) {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const plansQuery = useInstallationPlans(houseId)
  const { houses } = useAllHouses()
  const houseName = houses.find(house => house._id === houseId)?.name
  const actions = useInstallationPlanActions()
  const [isReceiveOpen, setReceiveOpen] = useState(false)
  const [sheetKey, setSheetKey] = useState(0)
  const [reportingLine, setReportingLine] = useState<InstallationPlanLine | null>(null)
  const [isShowingOld, setShowingOld] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)

  const { open, lastClosed } = splitPlans(plansQuery.data ?? [])
  const plan = isPlanShownToTechnician(open) ? open : null
  const canReceive = plan ? getTechnicianPlanActions(plan.status).includes('receive') : false

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await plansQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const openReceive = () => {
    actions.receive.reset()
    setSheetKey(key => key + 1)
    setReceiveOpen(true)
  }

  // Nhận một máy ngay trên dòng của nó: người nhận xác nhận mã trên nhãn khớp mã kế hoạch đã cấp, như web
  const confirmReceive = (deviceId: string) => {
    if (!plan) return
    NativeAlert.alert(
      t('Nhận thiết bị'),
      t('Mã trên nhãn của thiết bị bạn đang cầm có đúng là {device} không? Nhận xong, hệ thống tạo phiếu lắp đặt.', {
        device: deviceId,
      }),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Đã nhận'),
          onPress: () =>
            actions.receive.mutate(
              { planId: plan._id, deviceId },
              {
                onSuccess: () => toast.show(t('Đã nhận thiết bị {device}', { device: deviceId })),
                onError: error => NativeAlert.alert(t('Không nhận được thiết bị'), getPlanErrorMessage(error)),
              },
            ),
        },
      ],
    )
  }

  const renderSteps = (shown: InstallationPlan) => {
    const currentStep = PLAN_STEPS.indexOf(shown.status)
    if (currentStep < 0) return null
    return (
      <View style={styles.steps} accessibilityLabel={t('Bước {n}/{total}', { n: currentStep + 1, total: PLAN_STEPS.length })}>
        {PLAN_STEPS.map((step, index) => (
          <View
            key={step}
            style={[styles.stepBar, { backgroundColor: index <= currentStep ? palette.text : palette.surfaceStrong }]}
          />
        ))}
      </View>
    )
  }

  const renderPlan = (shown: InstallationPlan) => {
    const progress = getPlanProgress(shown)
    return (
      <>
        <Card style={styles.gap}>
          <Text variant="heading">{getPlanStatusLabel(shown.status)}</Text>
          {renderSteps(shown)}
          {progress.total > 0 && (
            <Text variant="small" color={palette.textSecondary}>
              {t('{received}/{total} thiết bị đã nhận · {done}/{total} đang vận hành', {
                received: progress.received,
                done: progress.commissioned,
                total: progress.total,
              })}
            </Text>
          )}
          {shown.status === 'SUBMITTED' && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Đang chờ Quản trị viên cấp thiết bị. Cấp xong bạn nhận từng máy ở đây.')}
            </Text>
          )}
          {shown.note ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Ghi chú: {note}', { note: shown.note })}
            </Text>
          ) : null}
        </Card>

        <Text variant="body" weight="semiBold" accessibilityRole="header">
          {t('Thiết bị ({count})', { count: shown.devices.length })}
        </Text>
        {/* Kế hoạch nhiều Zone: hiện 5 dòng rồi cuộn trong card, không kéo dài cả trang */}
        <Card style={styles.list}>
          <CappedList
            cardPaddingVertical={0}
            emptyText={t('Kế hoạch chưa có thiết bị')}
            rows={shown.devices.map((line, index) => (
              <InstallationLineRow
                key={line._id}
                line={line}
                hasDivider={index > 0}
                canReport={canReportLine(line, shown.status)}
                onReport={() => {
                  actions.report.reset()
                  setSheetKey(key => key + 1)
                  setReportingLine(line)
                }}
                onReceive={
                  canReceiveLine(line, shown.status) && !actions.receive.isPending
                    ? () => confirmReceive(line.device_id as string)
                    : undefined
                }
                onOpenWorkOrder={workOrderId => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })}
              />
            ))}
          />
        </Card>
      </>
    )
  }

  const renderBody = () => {
    if (plansQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (plansQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được kế hoạch lắp đặt')}
          actionLabel={t('Thử lại')}
          onAction={() => plansQuery.refetch()}
        />
      )
    }
    if (plan) return renderPlan(plan)
    if (!lastClosed) return <EmptyState message={t('Nhà chưa có kế hoạch lắp đặt nào cần nhận máy.')} />
    return (
      <>
        <Card style={styles.gap}>
          <Text variant="body">{t('Nhà chưa có kế hoạch lắp đặt nào cần nhận máy.')}</Text>
          <View style={styles.oldRow}>
            <Text variant="small" color={palette.textSecondary} style={styles.flex}>
              {t('Kế hoạch gần nhất: {status}, {date}', {
                status: getPlanStatusLabel(lastClosed.status),
                date: formatDate(lastClosed.commissioned_at ?? lastClosed.created_at),
              })}
            </Text>
            <Button
              label={isShowingOld ? t('Ẩn kế hoạch cũ') : t('Xem kế hoạch cũ')}
              variant="link"
              onPress={() => setShowingOld(value => !value)}
            />
          </View>
        </Card>
        {isShowingOld && renderPlan(lastClosed)}
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background, paddingBottom: insets.bottom }]}>
      <AppHeader title={t('Kế hoạch lắp đặt')} onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {houseName && (
          <Text variant="small" color={palette.textSecondary}>
            {houseName}
          </Text>
        )}
        {renderBody()}
      </ScrollView>
      {canReceive && (
        <View style={[styles.bar, { borderTopColor: palette.divider }]}>
          <Button label={t('Quét nhãn nhận máy')} onPress={openReceive} style={styles.flex} />
        </View>
      )}

      <LabelReceiveSheet
        key={`receive-${sheetKey}`}
        visible={isReceiveOpen}
        title={t('Nhận thiết bị')}
        hint={t('Nhận xong, hệ thống tạo phiếu lắp đặt cho thiết bị đó.')}
        submitLabel={t('Nhận thiết bị')}
        isSubmitting={actions.receive.isPending}
        error={actions.receive.error ? getPlanErrorMessage(actions.receive.error) : null}
        onSubmit={deviceId =>
          plan &&
          actions.receive.mutate(
            { planId: plan._id, deviceId },
            {
              onSuccess: () => {
                setReceiveOpen(false)
                toast.show(t('Đã nhận thiết bị {device}', { device: deviceId }))
              },
            },
          )
        }
        onClose={() => setReceiveOpen(false)}
      />
      <InstallationReportSheet
        key={`report-${sheetKey}`}
        line={reportingLine}
        lineTitle={reportingLine ? getLineTitle(reportingLine) : ''}
        isSubmitting={actions.report.isPending}
        error={actions.report.error ? getPlanErrorMessage(actions.report.error) : null}
        onSubmit={input =>
          plan &&
          actions.report.mutate(
            { planId: plan._id, input },
            {
              onSuccess: () => {
                setReportingLine(null)
                toast.show(t('Đã báo, dòng chuyển sang Chờ thiết bị thay'))
              },
            },
          )
        }
        onClose={() => setReportingLine(null)}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl * 2} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  gap: { gap: Spacing.sm },
  oldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  steps: { flexDirection: 'row', gap: Spacing.xs },
  stepBar: { flex: 1, height: STEP_BAR_HEIGHT, borderRadius: Radius.full },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  list: { paddingVertical: 0, gap: 0, overflow: 'hidden' },
  bar: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.lg, borderTopWidth: BorderWidth.hairline },
  flex: { flex: 1 },
})
