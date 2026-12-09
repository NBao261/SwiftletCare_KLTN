// ADMIN: Kế hoạch lắp đặt các nhà đã gửi (FARM-FR-017), cấp thiết bị từ kho; API /installation-plans
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Badge, SectionCard } from '@/components/ui'
import DataTable, { type DataTableColumn } from '@/components/ui/DataTable'
import LoadingSkeleton from '@/components/ui/LoadingSkeleton'
import LoadError from '@/components/ui/LoadError'
import StatusTabs from '@/components/common/StatusTabs'
import InstallationPlanDrawer from '@/components/features/admin/installation-plans/InstallationPlanDrawer'
import { installationPlanStatusDict } from '@/constants/enumLabels.i18n'
import { NO_VALUE } from '@/constants/display'
import type { NotificationFocusState } from '@/constants/notificationTargets'
import { useInstallationPlan, useInstallationPlansByStatus } from '@/hooks/shared/useInstallationPlans'
import { formatDateTime } from '@/lib/i18n'
import { useLanguageStore } from '@/stores/languageStore'
import { t } from '@/i18n'
import type { InstallationPlan, InstallationPlanStatus } from '@/types'

type PlanTab = 'waiting' | 'installing' | 'done'

const TAB_STATUSES: Record<PlanTab, InstallationPlanStatus[]> = {
  waiting: ['SUBMITTED'],
  installing: ['ALLOCATED', 'INSTALLING'],
  done: ['COMMISSIONED', 'CANCELLED'],
}

const countOf = (plan: InstallationPlan, kind: 'SENSOR' | 'CAMERA') => plan.devices.filter(line => line.kind === kind).length

// Không hiện số đo hay cảnh báo môi trường của nhà (FARM-FR-009); in nhãn vẫn ở trang Kho thiết bị
export default function AdminInstallationPlansPage() {
  const lang = useLanguageStore(s => s.lang)
  const [tab, setTab] = useState<PlanTab>('waiting')
  const [openId, setOpenId] = useState<string | null>(null)
  const { plans, isLoading, isError, error, refetch } = useInstallationPlansByStatus(TAB_STATUSES[tab])
  const waiting = useInstallationPlansByStatus(TAB_STATUSES.waiting)
  // Bấm thông báo kế hoạch: chuyển sang tab của kế hoạch rồi mở ngăn, một lần cho mỗi lượt điều hướng
  const location = useLocation()
  const linkedPlanId = (location.state as NotificationFocusState | null)?.installationPlanId
  const linkedPlan = useInstallationPlan(linkedPlanId).data
  const handledKey = useRef<string>()
  useEffect(() => {
    if (!linkedPlan || handledKey.current === location.key) return
    handledKey.current = location.key
    setTab((Object.keys(TAB_STATUSES) as PlanTab[]).find(key => TAB_STATUSES[key].includes(linkedPlan.status)) ?? 'waiting')
    setOpenId(linkedPlan._id)
  }, [linkedPlan, location.key])
  // Ngăn kéo đọc kế hoạch từ danh sách để thấy ngay số thiết bị vừa cấp
  const openPlan = useMemo(() => plans.find(plan => plan._id === openId) ?? null, [plans, openId])

  const columns: DataTableColumn<InstallationPlan>[] = [
    { key: 'farm', header: 'Trang trại', className: 'w-[20%]', render: plan => plan.farm_name ?? NO_VALUE },
    { key: 'house', header: 'Nhà', className: 'w-[20%]', render: plan => <span className="font-semibold text-charcoal">{plan.house_name ?? NO_VALUE}</span> },
    { key: 'controllers', header: 'Bộ điều khiển', className: 'w-[12%]', render: plan => countOf(plan, 'SENSOR') },
    { key: 'cameras', header: 'Camera', className: 'w-[10%]', render: plan => countOf(plan, 'CAMERA') },
    { key: 'submitted', header: 'Gửi lúc', className: 'w-[16%] whitespace-nowrap', render: plan => (plan.submitted_at ? formatDateTime(plan.submitted_at) : NO_VALUE) },
    {
      key: 'status', header: 'Trạng thái', className: 'w-[22%]',
      render: plan => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="neutral">{installationPlanStatusDict[lang][plan.status]}</Badge>
          {/* Kế hoạch đang lắp có thiết bị bị báo thiếu hay hỏng: cần cấp thiết bị thay */}
          {plan.devices.some(line => line.state === 'REPLACEMENT_REQUESTED') && <Badge tone="warning">{t('Cần thiết bị thay')}</Badge>}
        </div>
      ),
    },
  ]

  return (
    <SectionCard
      description={t('Kế hoạch lắp đặt Chủ nhà yến đã gửi. Mở một kế hoạch để cấp thiết bị từ kho hoặc trả về để sửa.')}
      action={(
        <StatusTabs
          ariaLabel={t('Trạng thái kế hoạch lắp đặt')}
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'waiting', label: t('Chờ cấp'), badge: waiting.plans.length },
            { id: 'installing', label: t('Đang lắp') },
            { id: 'done', label: t('Xong') },
          ]}
        />
      )}
    >
      {isLoading && <LoadingSkeleton count={5} className="h-14 w-full" />}
      {isError && <LoadError title={t('Không tải được kế hoạch lắp đặt')} error={error} onRetry={refetch} />}
      {!isLoading && !isError && (
        <DataTable
          columns={columns}
          rows={plans}
          getRowKey={plan => plan._id}
          onRowClick={plan => setOpenId(plan._id)}
          emptyMessage={tab === 'waiting' ? 'Không có kế hoạch nào chờ cấp thiết bị.' : 'Chưa có kế hoạch nào ở nhóm này.'}
        />
      )}
      <InstallationPlanDrawer plan={openPlan} onClose={() => setOpenId(null)} />
    </SectionCard>
  )
}
