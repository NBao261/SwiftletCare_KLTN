import { useState } from 'react'
import { Alert as NativeAlert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WarningIcon } from 'phosphor-react-native'
import { CappedList } from '@/components/common/CappedList'
import { LabelReceiveSheet } from '@/components/common/LabelReceiveSheet'
import { ReasonSheet } from '@/components/common/ReasonSheet'
import { InstallationLineRow, getLineTitle } from '@/components/installation/InstallationLineRow'
import { InstallationPlanFormSheet } from '@/components/installation/InstallationPlanFormSheet'
import { InstallationReportSheet } from '@/components/installation/InstallationReportSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useInstallationPlanActions } from '@/hooks/installation/useInstallationPlanActions'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import type { InstallationPlan, InstallationPlanLine } from '@/types'
import { readApiError, getSettingsErrorMessage } from '@/utils/apiError.utils'
import { formatDate } from '@/utils/date.utils'
import {
  EMPTY_PLAN_FORM,
  PLAN_STEPS,
  canReceiveLine,
  canReportLine,
  getFormFromPlan,
  getPlanActions,
  getPlanProgress,
  getPlanStatusLabel,
  splitPlans,
} from '@/utils/installationPlan.utils'
import { t } from '@/utils/i18n.utils'

const STEP_BAR_HEIGHT = 6
const SKELETON_HEIGHT = 200

// Câu lỗi của các thao tác trên kế hoạch: Zone vừa có Bộ điều khiển, nhà đã có kế hoạch, nhãn không thuộc kế hoạch
function getPlanErrorMessage(error: unknown): string {
  const { code } = readApiError(error)
  if (code === 'ZONE_HAS_CONTROLLER') {
    return t('Có Zone vừa được lắp Bộ điều khiển nên không lắp thêm được. Tải lại, bỏ Zone đó khỏi kế hoạch rồi lưu lại.')
  }
  if (code === 'DEVICE_NOT_IN_PLAN') return t('Thiết bị này không thuộc kế hoạch lắp đặt của nhà.')
  return getSettingsErrorMessage(error, {
    409: t('Kế hoạch vừa đổi trạng thái hoặc nhà đã có kế hoạch chưa xong. Tải lại để xem.'),
  })
}

type OpenSheet = 'form' | 'receive' | 'cancel' | null

/** Kế hoạch lắp đặt của một nhà (FARM-FR-016…021, MF-09), như thẻ Kế hoạch lắp đặt ở trang Zone của web: chủ trại lập kế hoạch số
 * thiết bị cho từng Zone, gửi Quản trị viên; khi đã cấp máy thì nhận từng máy bằng quét nhãn hay nút "Đã nhận" trên dòng (mỗi máy mở một phiếu lắp đặt), báo máy
 * thiếu hay hỏng, rồi theo dõi từng máy tới khi vào vận hành. Thanh bước cho thấy kế hoạch đang ở đâu; nút đổi theo trạng thái ở đáy */
export function InstallationPlanScreen({ houseId, startsWithForm = false }: { houseId: string; startsWithForm?: boolean }) {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const plansQuery = useInstallationPlans(houseId)
  const zonesQuery = useHouseZones(houseId)
  const sensorNodesQuery = useSensorNodes()
  const { houses } = useAllHouses()
  const houseName = houses.find(house => house._id === houseId)?.name
  const actions = useInstallationPlanActions()
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const [reportingLine, setReportingLine] = useState<InstallationPlanLine | null>(null)
  const [isShowingOld, setShowingOld] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)

  const { open, lastClosed } = splitPlans(plansQuery.data ?? [])
  const shown: InstallationPlan | null = open ?? (isShowingOld ? lastClosed : null)
  const planActions = open ? getPlanActions(open.status) : []
  const zones = zonesQuery.data ?? []
  const zoneIds = new Set(zones.map(zone => zone._id))
  const takenZoneIds = new Set(
    (sensorNodesQuery.data?.data ?? []).filter(node => zoneIds.has(node.zone_id)).map(node => node.zone_id),
  )

  const openSheetOf = (sheet: OpenSheet) => {
    actions.save.reset()
    actions.receive.reset()
    actions.cancel.reset()
    setSheetKey(key => key + 1)
    setOpenSheet(sheet)
  }
  const closeSheet = () => setOpenSheet(null)

  // Mở từ nút "Lập kế hoạch": form mở một lần khi danh sách kế hoạch đã tải và nhà chưa có kế hoạch đang mở
  const [isStartHandled, setStartHandled] = useState(!startsWithForm)
  if (!isStartHandled && plansQuery.isSuccess) {
    setStartHandled(true)
    // Đặt thẳng trạng thái (không qua openSheetOf): đang dựng màn, các thao tác vừa mới tạo nên không có lỗi cũ cần xoá
    if (!open) setOpenSheet('form')
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([plansQuery.refetch(), zonesQuery.refetch(), sensorNodesQuery.refetch()])
    } finally {
      setRefreshing(false)
    }
  }

  const submitPlan = (plan: InstallationPlan) =>
    actions.submit.mutate(plan._id, {
      onSuccess: () => toast.show(t('Đã gửi kế hoạch cho Quản trị viên')),
      onError: error => toast.show(getPlanErrorMessage(error)),
    })

  // Nhận một máy ngay trên dòng của nó: chủ trại xác nhận mã trên nhãn khớp mã đã cấp, như web
  const confirmReceive = (planId: string, deviceId: string) =>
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
              { planId, deviceId },
              {
                onSuccess: () => toast.show(t('Đã nhận thiết bị {device}', { device: deviceId })),
                onError: error => NativeAlert.alert(t('Không nhận được thiết bị'), getPlanErrorMessage(error)),
              },
            ),
        },
      ],
    )

  const renderSteps = (plan: InstallationPlan) => {
    const currentStep = PLAN_STEPS.indexOf(plan.status)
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

  const renderPlan = (plan: InstallationPlan) => {
    const progress = getPlanProgress(plan)
    return (
      <>
        <Card style={styles.gap}>
          <View style={styles.titleRow}>
            <Text variant="heading" style={styles.flex}>
              {getPlanStatusLabel(plan.status)}
            </Text>
            {PLAN_STEPS.includes(plan.status) && (
              <Text variant="small" color={palette.textSecondary}>
                {t('Bước {n}/{total}', { n: PLAN_STEPS.indexOf(plan.status) + 1, total: PLAN_STEPS.length })}
              </Text>
            )}
          </View>
          {renderSteps(plan)}
          {progress.total > 0 && (
            <Text variant="small" color={palette.textSecondary}>
              {t('{received}/{total} thiết bị đã nhận · {done}/{total} đang vận hành', {
                received: progress.received,
                done: progress.commissioned,
                total: progress.total,
              })}
            </Text>
          )}
          {plan.note ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Ghi chú: {note}', { note: plan.note })}
            </Text>
          ) : null}
        </Card>

        {/* Quản trị viên trả kế hoạch về: việc chờ chủ trại sửa nên hiện cam */}
        {plan.status === 'DRAFT' && plan.return_reason && (
          <Card style={styles.notice}>
            <WarningIcon size={20} color={palette.alert} weight="fill" />
            <Text variant="small" style={styles.flex}>
              {t('Quản trị viên trả kế hoạch về: {reason}', { reason: plan.return_reason })}
            </Text>
          </Card>
        )}
        {plan.status === 'CANCELLED' && plan.cancel_reason && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Lý do huỷ: {reason}', { reason: plan.cancel_reason })}
          </Text>
        )}

        <Text variant="body" weight="semiBold" accessibilityRole="header">
          {t('Thiết bị ({count})', { count: plan.devices.length })}
        </Text>
        {/* Kế hoạch nhiều Zone: hiện 5 dòng rồi cuộn trong card, không kéo dài cả trang */}
        <Card style={styles.list}>
          <CappedList
            cardPaddingVertical={0}
            emptyText={t('Kế hoạch chưa có thiết bị')}
            rows={plan.devices.map((line, index) => (
              <InstallationLineRow
                key={line._id}
                line={line}
                hasDivider={index > 0}
                canReport={plan === open && canReportLine(line, plan.status)}
                onReport={() => {
                  actions.report.reset()
                  setSheetKey(key => key + 1)
                  setReportingLine(line)
                }}
                onReceive={
                  plan === open && canReceiveLine(line, plan.status) && !actions.receive.isPending
                    ? () => confirmReceive(plan._id, line.device_id as string)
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
    return (
      <>
        {!open && (
          <Card style={styles.gap}>
            <Text variant="body">{t('Nhà chưa có kế hoạch lắp đặt nào đang mở.')}</Text>
            <Text variant="small" color={palette.textSecondary}>
              {t(
                'Bạn lập kế hoạch số thiết bị cho từng Zone, Quản trị viên cấp thiết bị từ kho, rồi nhận, lắp và đưa từng thiết bị vào vận hành.',
              )}
            </Text>
            {lastClosed && (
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
            )}
          </Card>
        )}
        {shown && renderPlan(shown)}
      </>
    )
  }

  // Nút ở đáy theo trạng thái: lập kế hoạch khi chưa có; nháp thì sửa + gửi; đã cấp thì nhận máy; huỷ khi chưa nhận máy
  const renderBar = () => {
    if (plansQuery.isLoading || plansQuery.isError) return null
    if (!open) {
      return <Button label={t('Lập kế hoạch lắp đặt')} onPress={() => openSheetOf('form')} style={styles.flex} />
    }
    if (planActions.length === 0) return null
    return (
      <>
        {planActions.includes('edit') && (
          <Button
            label={open.return_reason ? t('Sửa và gửi lại') : t('Sửa')}
            variant="secondary"
            onPress={() => openSheetOf('form')}
            style={styles.flex}
          />
        )}
        {planActions.includes('submit') && (
          <Button
            label={t('Gửi Quản trị viên')}
            onPress={() => submitPlan(open)}
            loading={actions.submit.isPending}
            style={styles.flex}
          />
        )}
        {planActions.includes('receive') && (
          <Button label={t('Quét nhãn nhận máy')} onPress={() => openSheetOf('receive')} style={styles.flex} />
        )}
      </>
    )
  }

  const barContent = renderBar()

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
        {open && planActions.includes('cancel') && (
          <Button label={t('Huỷ kế hoạch')} variant="link" color={palette.alert} onPress={() => openSheetOf('cancel')} />
        )}
        <FormMessage message={actions.submit.error ? getPlanErrorMessage(actions.submit.error) : null} tone="error" />
      </ScrollView>
      {barContent && <View style={[styles.bar, { borderTopColor: palette.divider }]}>{barContent}</View>}

      <InstallationPlanFormSheet
        key={`form-${sheetKey}`}
        visible={openSheet === 'form'}
        isEditing={Boolean(open)}
        zones={zones}
        takenZoneIds={takenZoneIds}
        initialForm={open ? getFormFromPlan(open, takenZoneIds) : EMPTY_PLAN_FORM}
        isSubmitting={actions.save.isPending}
        error={actions.save.error ? getPlanErrorMessage(actions.save.error) : null}
        onSubmit={input =>
          actions.save.mutate(
            { houseId, planId: open?._id ?? null, input },
            {
              onSuccess: () => {
                closeSheet()
                toast.show(t('Đã lưu nháp kế hoạch'))
              },
            },
          )
        }
        onClose={closeSheet}
      />
      <LabelReceiveSheet
        key={`receive-${sheetKey}`}
        visible={openSheet === 'receive'}
        title={t('Nhận thiết bị')}
        hint={t('Nhận xong, hệ thống tạo phiếu lắp đặt cho thiết bị đó.')}
        submitLabel={t('Nhận thiết bị')}
        isSubmitting={actions.receive.isPending}
        error={actions.receive.error ? getPlanErrorMessage(actions.receive.error) : null}
        onSubmit={deviceId =>
          open &&
          actions.receive.mutate(
            { planId: open._id, deviceId },
            {
              onSuccess: () => {
                closeSheet()
                toast.show(t('Đã nhận thiết bị {device}', { device: deviceId }))
              },
            },
          )
        }
        onClose={closeSheet}
      />
      {openSheet === 'cancel' && (
        <ReasonSheet
          key={`cancel-${sheetKey}`}
          visible
          title={t('Huỷ kế hoạch lắp đặt')}
          description={t('Thiết bị đã cấp trả về kho. Kế hoạch đã nhận máy thì không huỷ được.')}
          placeholder={t('Lý do huỷ')}
          submitLabel={t('Huỷ kế hoạch')}
          isSubmitting={actions.cancel.isPending}
          error={actions.cancel.error ? getPlanErrorMessage(actions.cancel.error) : null}
          onSubmit={reason =>
            open &&
            actions.cancel.mutate(
              { planId: open._id, reason },
              {
                onSuccess: () => {
                  closeSheet()
                  toast.show(t('Đã huỷ kế hoạch'))
                },
              },
            )
          }
          onClose={closeSheet}
        />
      )}
      <InstallationReportSheet
        key={`report-${sheetKey}`}
        line={reportingLine}
        lineTitle={reportingLine ? getLineTitle(reportingLine) : ''}
        isSubmitting={actions.report.isPending}
        error={actions.report.error ? getPlanErrorMessage(actions.report.error) : null}
        onSubmit={input =>
          open &&
          actions.report.mutate(
            { planId: open._id, input },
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  steps: { flexDirection: 'row', gap: Spacing.xs },
  stepBar: { flex: 1, height: STEP_BAR_HEIGHT, borderRadius: Radius.full },
  notice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // overflow hidden: dòng cuộn trong khung bị cắt theo góc bo của card
  list: { paddingVertical: 0, gap: 0, overflow: 'hidden' },
  oldRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  bar: { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.lg, borderTopWidth: BorderWidth.hairline },
  flex: { flex: 1 },
})
