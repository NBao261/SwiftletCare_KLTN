import { useState } from 'react'
import { PlusIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { HarvestCycleCard } from '@/components/harvest/HarvestCycleCard'
import { HarvestRunDetailSheet } from '@/components/harvest/HarvestRunDetailSheet'
import { HarvestRunRow } from '@/components/harvest/HarvestRunRow'
import { HarvestRunSheet } from '@/components/harvest/HarvestRunSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius } from '@/constants/theme'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { useHarvestCycles } from '@/hooks/harvest/useHarvestCycles'
import { useShareHarvestCsv } from '@/hooks/harvest/useShareHarvestCsv'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { buildHarvestCsv, canEditHarvestRun, getRunCreatorName, groupHarvestRuns, type HarvestRun } from '@/utils/harvest.utils'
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
  // Nhà đang xem, hoặc mọi nhà của một farm ("Tất cả nhà"); luôn có ít nhất một nhà
  houses: House[]
  // Màn của chủ trại, chuyên gia: thêm số liệu trước thu và nút chia sẻ CSV như web; người ghi chỉ chủ trại thấy
  showsRecordDetails?: boolean
  // Ghi, sửa, xoá xong: màn hiện toast
  onDone: (message: string) => void
  // Tab mở sẵn: mở từ lời nhắc kết luận mùa vụ thì Chu kỳ thu
  initialTab?: HarvestRunsTab
}

/** Các lần thu và chu kỳ thu của một nhà hoặc mọi nhà của farm, như thẻ hai tab của trang Thu hoạch trên web (SF-04, HARVEST-FR-001…007): chủ trại và
 * kỹ thuật viên ghi, sửa lần thu; lần thu kỹ thuật viên ghi chờ chủ trại xác nhận; chuyên gia chỉ xem. Xem mọi nhà thì mỗi dòng
 * ghi tên nhà, và phải chọn một nhà mới ghi được lần thu */
export function HarvestRunsPanel({ houses, showsRecordDetails = false, onDone, initialTab = 'runs' }: HarvestRunsPanelProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const [tab, setTab] = useState<HarvestRunsTab>(initialTab)
  const [openSheet, setOpenSheet] = useState<OpenSheet | null>(null)
  // Lần thu đang xem ở chế độ chỉ xem (người không sửa được lần thu đó)
  const [viewedRun, setViewedRun] = useState<HarvestRun | null>(null)
  const queryClient = useQueryClient()
  const shareCsv = useShareHarvestCsv()
  const farmId = houses[0].farm_id
  // null: đang xem nhiều nhà
  const house = houses.length === 1 ? houses[0] : null
  const zonesQuery = useZonesOfHouses(houses.map(item => item._id))
  const harvestsQuery = useFarmHarvests(farmId)
  const cyclesQuery = useHarvestCycles(house ? { houseId: house._id } : { farmId })
  // Tên người ghi tra từ thành viên farm; backend chỉ trả đủ danh sách thành viên cho chủ trại, nên chuyên gia không thấy người ghi
  const showsCreator = showsRecordDetails && canPerform(user, 'viewFarmMembers')
  const members = useFarmDetail(showsCreator ? farmId : '').data?.data.members ?? []
  // Chủ trại trên farm có chuyên gia nhắc chuyên gia kết luận mùa đã đóng (BR-22 nhóm C)
  const hasExpert = useFarmHasExpert(farmId)
  const canRemindExpert = canPerform(user, 'remindExpert', { farmHasExpert: hasExpert })
  const canWriteConclusion = canPerform(user, 'writeConclusion')
  const zones = zonesQuery.zones
  const zoneById = new Map(zones.map(zone => [zone._id, zone]))
  const houseNameById = new Map(houses.map(item => [item._id, item.name]))
  const getHouseName = (zoneId: string) => houseNameById.get(zoneById.get(zoneId)?.house_id ?? '') ?? '_'
  const getCreatorName = (run: HarvestRun) => getRunCreatorName(run, members, user)
  const runs = groupHarvestRuns(
    harvestsQuery.data?.data ?? [],
    zones.map(zone => zone._id),
  )
  // Số lần thu còn chờ chủ trại xác nhận, ghi trên tab như web
  const pendingCount = runs.filter(run => run.isPending).length
  // Lần thu mới gắn vào zone tạo sớm nhất của nhà (useZonesOfHouses đã xếp zone tạo trước đứng đầu) — như web; xem
  // nhiều nhà thì chưa biết ghi cho nhà nào
  const targetZoneId = house ? (zones[0]?._id ?? '') : ''
  const canRecord = canPerform(user, 'recordHarvest')
  const hasNoZone = house !== null && !zonesQuery.isLoading && !zonesQuery.isError && targetZoneId === ''

  // Dòng phụ của một lần thu: tên nhà khi xem mọi nhà, rồi người ghi; không tra được tên thì bỏ
  const getCaption = (run: HarvestRun): string | undefined => {
    const names = [house ? '_' : getHouseName(run.zone_id), showsCreator ? getCreatorName(run) : '_']
    return names.filter(name => name !== '_').join(' · ') || undefined
  }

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
          onAction={() => Promise.all([queryClient.invalidateQueries({ queryKey: ['zones'] }), harvestsQuery.refetch()])}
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
          caption={getCaption(run)}
          canEdit={canEdit}
          // Sửa được thì mở form, không thì mở chi tiết chỉ xem (số và ảnh)
          onPress={canEdit ? () => openRunSheet(run) : () => setViewedRun(run)}
        />
      )
    })
  }

  // Chu kỳ thu của các zone trong phạm vi đang xem (HARVEST-FR-007): mỗi lần thu đã xác nhận đóng một kỳ
  const renderCycles = () => {
    if (cyclesQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} />
    if (cyclesQuery.isError) {
      return (
        <EmptyState message={t('Không tải được chu kỳ thu')} actionLabel={t('Thử lại')} onAction={() => cyclesQuery.refetch()} />
      )
    }
    const { cycles, total } = cyclesQuery.data ?? { cycles: [], total: 0 }
    if (cycles.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có chu kỳ thu: chu kỳ bắt đầu từ lần thu đã xác nhận đầu tiên của khu vực')}
        </Text>
      )
    }
    const getPlaceName = (zoneId: string) => {
      const zoneName = zoneById.get(zoneId)?.name ?? '_'
      return house ? zoneName : `${getHouseName(zoneId)} · ${zoneName}`
    }
    return (
      <>
        {cycles.map((cycle, index) => (
          <HarvestCycleCard
            key={cycle._id}
            cycle={cycle}
            zoneName={getPlaceName(cycle.zone_id)}
            hasDivider={index < cycles.length - 1}
            canRemindExpert={canRemindExpert}
            canWriteConclusion={canWriteConclusion}
          />
        ))}
        {!house && total > cycles.length && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Đang hiện {shown}/{total} chu kỳ mới nhất. Chọn một nhà để xem thêm.', { shown: cycles.length, total })}
          </Text>
        )}
      </>
    )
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
      {canRecord && !house && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chọn một nhà ở hàng lọc để ghi lần thu')}
        </Text>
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
          {showsRecordDetails && runs.length > 0 && (
            <>
              <Button
                label={t('Chia sẻ CSV')}
                variant="outline"
                size="md"
                onPress={() =>
                  shareCsv.mutate(
                    buildHarvestCsv(runs, {
                      getHouseName: run => getHouseName(run.zone_id),
                      getCreatorName: showsCreator ? getCreatorName : undefined,
                    }),
                  )
                }
                loading={shareCsv.isPending}
              />
              <FormMessage message={shareCsv.isError ? t('Chưa chia sẻ được, thử lại') : null} />
            </>
          )}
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
          farmId={farmId}
          houseName={openSheet.run ? getHouseName(openSheet.run.zone_id) : (house?.name ?? '_')}
          zoneId={targetZoneId}
          run={openSheet.run}
          showsSnapshot={showsRecordDetails}
          creatorName={showsCreator && openSheet.run ? getCreatorName(openSheet.run) : undefined}
          onDone={message => {
            setOpenSheet(null)
            onDone(message)
          }}
          onClose={() => setOpenSheet(null)}
        />
      )}
      <HarvestRunDetailSheet
        run={viewedRun}
        houseName={viewedRun ? getHouseName(viewedRun.zone_id) : '_'}
        showsSnapshot={showsRecordDetails}
        creatorName={showsCreator && viewedRun ? getCreatorName(viewedRun) : undefined}
        onClose={() => setViewedRun(null)}
      />
    </>
  )
}
