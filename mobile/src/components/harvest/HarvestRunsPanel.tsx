import { useState } from 'react'
import { PlusIcon } from 'phosphor-react-native'
import { HarvestCycleCard } from '@/components/harvest/HarvestCycleCard'
import { HarvestRunDetailSheet } from '@/components/harvest/HarvestRunDetailSheet'
import { HarvestRunRow } from '@/components/harvest/HarvestRunRow'
import { HarvestRunSheet } from '@/components/harvest/HarvestRunSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius } from '@/constants/theme'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { useHarvestCycles } from '@/hooks/harvest/useHarvestCycles'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { canEditHarvestRun, groupHarvestRuns, type HarvestRun } from '@/utils/harvest.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 64

export type HarvestRunsTab = 'runs' | 'cycles'

// Sheet đang mở: ghi lần thu mới (run null) hoặc sửa một lần thu; key mới mỗi lần mở để form về trạng thái đầu
interface OpenSheet {
  key: number
  run: HarvestRun | null
}

interface HarvestRunsPanelProps {
  house: House
  // Ghi, sửa, xoá xong: màn hiện toast
  onDone: (message: string) => void
  // Tab mở sẵn: mở từ lời nhắc kết luận mùa vụ thì Chu kỳ thu
  initialTab?: HarvestRunsTab
}

/** Các lần thu và chu kỳ thu của một nhà, như thẻ hai tab của trang Thu hoạch trên web (SF-04, HARVEST-FR-001…007): chủ trại và
 * kỹ thuật viên ghi, sửa lần thu; lần thu kỹ thuật viên ghi chờ chủ trại xác nhận; chuyên gia chỉ xem. Dùng ở Trang chủ (tab Thu
 * hoạch) và màn /harvests */
export function HarvestRunsPanel({ house, onDone, initialTab = 'runs' }: HarvestRunsPanelProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const [tab, setTab] = useState<HarvestRunsTab>(initialTab)
  const [openSheet, setOpenSheet] = useState<OpenSheet | null>(null)
  // Lần thu đang xem ở chế độ chỉ xem (người không sửa được lần thu đó)
  const [viewedRun, setViewedRun] = useState<HarvestRun | null>(null)
  const zonesQuery = useHouseZones(house._id)
  const harvestsQuery = useFarmHarvests(house.farm_id)
  const cyclesQuery = useHarvestCycles(house._id)
  // Chủ trại trên farm có chuyên gia nhắc chuyên gia kết luận mùa đã đóng (BR-22 nhóm C)
  const hasExpert = useFarmHasExpert(house.farm_id)
  const canRemindExpert = canPerform(user, 'remindExpert', { farmHasExpert: hasExpert })
  const canWriteConclusion = canPerform(user, 'writeConclusion')
  const zones = zonesQuery.data ?? []
  const runs = groupHarvestRuns(
    harvestsQuery.data?.data ?? [],
    zones.map(zone => zone._id),
  )
  // Số lần thu còn chờ chủ trại xác nhận, ghi trên tab như web
  const pendingCount = runs.filter(run => run.isPending).length
  // Lần thu mới gắn vào zone tạo sớm nhất của nhà (useHouseZones đã xếp zone tạo trước đứng đầu) — như web
  const targetZoneId = zones[0]?._id ?? ''
  const canRecord = canPerform(user, 'recordHarvest')
  const hasNoZone = !zonesQuery.isLoading && !zonesQuery.isError && targetZoneId === ''

  const openRunSheet = (run: HarvestRun | null) => setOpenSheet(current => ({ key: (current?.key ?? 0) + 1, run }))

  const renderRuns = () => {
    if (zonesQuery.isLoading || harvestsQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (zonesQuery.isError || harvestsQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được')}
          actionLabel={t('Thử lại')}
          onAction={() => Promise.all([zonesQuery.refetch(), harvestsQuery.refetch()])}
        />
      )
    }
    if (runs.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có lần thu nào')}
        </Text>
      )
    }
    return runs.map((run, index) => {
      const canEdit = canEditHarvestRun(user, run)
      return (
        <HarvestRunRow
          key={run.key}
          run={run}
          hasDivider={index < runs.length - 1}
          canEdit={canEdit}
          // Sửa được thì mở form, không thì mở chi tiết chỉ xem (số và ảnh)
          onPress={canEdit ? () => openRunSheet(run) : () => setViewedRun(run)}
        />
      )
    })
  }

  // Chu kỳ thu của các zone trong nhà (HARVEST-FR-007): mỗi lần thu đã xác nhận đóng một kỳ
  const renderCycles = () => {
    if (cyclesQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} />
    if (cyclesQuery.isError) {
      return (
        <EmptyState message={t('Không tải được chu kỳ thu')} actionLabel={t('Thử lại')} onAction={() => cyclesQuery.refetch()} />
      )
    }
    const cycles = cyclesQuery.data ?? []
    if (cycles.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có chu kỳ thu: chu kỳ bắt đầu từ lần thu đã xác nhận đầu tiên của khu vực')}
        </Text>
      )
    }
    const zoneNameById = new Map(zones.map(zone => [zone._id, zone.name]))
    return cycles.map((cycle, index) => (
      <HarvestCycleCard
        key={cycle._id}
        cycle={cycle}
        zoneName={zoneNameById.get(cycle.zone_id) ?? '_'}
        hasDivider={index < cycles.length - 1}
        canRemindExpert={canRemindExpert}
        canWriteConclusion={canWriteConclusion}
      />
    ))
  }

  return (
    <>
      {canRecord && (
        <Button
          label={t('Ghi lần thu')}
          trailingIcon={PlusIcon}
          onPress={() => openRunSheet(null)}
          disabled={targetZoneId === ''}
        />
      )}
      {canRecord && hasNoZone && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Nhà này chưa có Zone nên chưa ghi được đợt thu')}
        </Text>
      )}
      {/* Thanh tab gạch chân dùng chung (components/ui/underline-tabs); số lần thu chờ xác nhận là ô cam trên tab */}
      <UnderlineTabs
        options={[
          { id: 'runs', label: t('Các lần thu'), count: pendingCount },
          { id: 'cycles', label: t('Chu kỳ thu') },
        ]}
        selectedId={tab}
        onSelect={setTab}
        accessibilityLabel={t('Lần thu hoặc chu kỳ thu')}
      />
      {tab === 'runs' ? (
        <>
          <Card>{renderRuns()}</Card>
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Một lần thu là các loại yến của cùng nhà, cùng ngày. Lần thu do kỹ thuật viên ghi chờ chủ trại xác nhận rồi mới tính vào sản lượng và chu kỳ thu hoạch.',
            )}
          </Text>
        </>
      ) : (
        <Card>{renderCycles()}</Card>
      )}
      {openSheet && (
        <HarvestRunSheet
          key={openSheet.key}
          visible
          farmId={house.farm_id}
          houseName={house.name}
          zoneId={targetZoneId}
          run={openSheet.run}
          onDone={message => {
            setOpenSheet(null)
            onDone(message)
          }}
          onClose={() => setOpenSheet(null)}
        />
      )}
      <HarvestRunDetailSheet run={viewedRun} houseName={house.name} onClose={() => setViewedRun(null)} />
    </>
  )
}
