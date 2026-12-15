import { useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View, type ViewInstance } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { DeviceDetailSheet, type SelectedDevice } from '@/components/farm/DeviceDetailSheet'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { BirdCountTuningSection } from '@/components/farm/settings/BirdCountTuningSection'
import { ExpertCountingScheduleSection } from '@/components/farm/settings/ExpertCountingScheduleSection'
import { DetectionTuningSection } from '@/components/farm/settings/DetectionTuningSection'
import { DeviceListSection } from '@/components/farm/settings/DeviceListSection'
import { ExpertFuzzyTuningSection } from '@/components/farm/settings/ExpertFuzzyTuningSection'
import { ExpertLullabySection } from '@/components/farm/settings/ExpertLullabySection'
import { HealthLevelsSection } from '@/components/farm/settings/HealthLevelsSection'
import { HouseInfoSection } from '@/components/farm/settings/HouseInfoSection'
import { HouseLocationSection } from '@/components/farm/settings/HouseLocationSection'
import { HouseStageSection } from '@/components/farm/settings/HouseStageSection'
import { SettingsGroup } from '@/components/farm/settings/SettingsGroup'
import { ThresholdSection } from '@/components/farm/settings/ThresholdSection'
import { WeatherRulesSection } from '@/components/farm/settings/WeatherRulesSection'
import { ZoneInfoSection } from '@/components/farm/settings/ZoneInfoSection'
import { ZoneSettingsTabs } from '@/components/farm/settings/ZoneSettingsTabs'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useSingleSectionEdit } from '@/hooks/farm/useSingleSectionEdit'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { CameraNode, SensorNode } from '@/types'
import { canPerform } from '@/utils/permission.utils'
import {
  getExpertSettingsPlace,
  getSettingsSectionId,
  parseSettingsSectionKind,
  SETTINGS_SECTION_EDIT_ACTION,
  type ExpertSettingsTab,
} from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 76
const SKELETON_COUNT = 4

// Thiết bị đang mở trong sheet chi tiết, tra theo id trong danh sách hiện tại; thiết bị không còn (gỡ, dời) thì null, sheet đóng
function findSelectedDevice(
  key: { kind: SelectedDevice['kind']; id: string } | null,
  controllers: SensorNode[],
  cameras: CameraNode[],
): SelectedDevice | null {
  if (!key) return null
  if (key.kind === 'controller') {
    const device = controllers.find(controller => controller._id === key.id)
    return device ? { kind: 'controller', device } : null
  }
  const device = cameras.find(camera => camera._id === key.id)
  return device ? { kind: 'camera', device } : null
}

/** Cài đặt một nhà yến của chuyên gia (user, 01/12/2026): 2 tab lớn "Nhà" và "Khu vực", mỗi tab vài nhóm accordion.
 * Nhà — Vận hành & Thuật toán (giai đoạn, mức giảm tỷ lệ về tổ, bù phun sương theo thời tiết, mức chỉ số sức khỏe), Lịch & Phần
 * cứng (lịch đếm chim, camera chỉ xem), Hồ sơ cơ bản (thông tin nhà, vị trí). Khu vực (chip khu vực dính trên khi cuộn) — Điều
 * khiển tự động (ngưỡng, hệ số fuzzy), AI & Phần cứng vùng (tham số phát hiện, controller chỉ xem, thông tin khu vực). Mỗi mục sửa
 * và lưu riêng như bản của chủ trại; ?section= mở đúng tab, đúng nhóm rồi cuộn tới mục. Chuyên gia không thêm camera, controller,
 * khu vực (Report 3 §2.4) nên không có sheet thêm */
export function HouseExpertSettings() {
  const palette = usePalette()
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ houseId: string; section?: string; zoneId?: string; edit?: string }>()
  const houseId = params.houseId
  const user = useAuthStore(state => state.user)
  const housesQuery = useAllHouses()
  const house = housesQuery.houses.find(item => item._id === houseId) ?? null
  // Nhà dùng toạ độ của trang trại chứa nó (backend chưa có toạ độ riêng của nhà)
  const farmsQuery = useFarms()
  const farmCoordinates = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id)?.coordinates ?? null
  const hasExpert = useFarmHasExpert(house?.farm_id ?? '')
  // Mở từ lối tắt (⋮ "Chỉnh sửa" ở màn nhà, nút ở tab Kiểm chứng): mục đó sổ sẵn, có quyền thì mở sẵn chế độ sửa
  const targetKind = parseSettingsSectionKind(params.section)
  const targetSectionId = targetKind ? getSettingsSectionId(targetKind, params.zoneId) : null
  const targetPlace = targetKind ? getExpertSettingsPlace(targetKind) : null
  const editor = useSingleSectionEdit(
    targetKind && targetSectionId
      ? {
          sectionId: targetSectionId,
          isEditing:
            params.edit === '1' && canPerform(user, SETTINGS_SECTION_EDIT_ACTION[targetKind], { farmHasExpert: hasExpert }),
        }
      : null,
  )
  const [tab, setTab] = useState<ExpertSettingsTab>(targetPlace?.tab ?? 'house')
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const contentRef = useRef<ViewInstance>(null)
  const targetRef = useRef<ViewInstance>(null)
  // Người dùng tự cuộn thì thôi cuộn tới mục được mở
  const isUserScrolled = useRef(false)
  const toast = useToastMessage()
  const zonesQuery = useHouseZones(houseId)
  const zones = zonesQuery.data ?? []
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(params.zoneId ?? null)
  const zone = zones.find(item => item._id === selectedZoneId) ?? zones[0] ?? null
  const cameraNodesQuery = useCameraNodes()
  const sensorNodesQuery = useSensorNodes()
  const cameras = (cameraNodesQuery.data?.data ?? []).filter(camera => camera.house_id === houseId)
  const controllers = (sensorNodesQuery.data?.data ?? []).filter(node => node.zone_id === zone?._id)
  // Chạm một thiết bị mở chi tiết chẩn đoán, chỉ xem (Khởi động lại, Cài lại Wi-Fi tự ẩn vì chuyên gia không có quyền) — trước ở tab
  // Giám sát của màn nhà, nay chỉ ở đây (user, 05/12/2026)
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<{ kind: SelectedDevice['kind']; id: string } | null>(null)
  const selectedDevice = findSelectedDevice(selectedDeviceKey, controllers, cameras)

  const retry = () => refetchVisibleQueries(queryClient)

  // Đổi tab lớn hoặc đổi tầng khi đang sửa dở thì hỏi bỏ thay đổi trước
  const selectTab = (nextTab: ExpertSettingsTab) =>
    editor.confirmDiscard(() => {
      editor.finishEditing()
      setTab(nextTab)
    })
  const selectZone = (zoneId: string) =>
    editor.confirmDiscard(() => {
      editor.finishEditing()
      setSelectedZoneId(zoneId)
    })

  // Cuộn tới mục được mở: đo vị trí của mục so với nội dung cuộn (mục nằm trong nhóm, nhóm trong tab); các khối phía trên tải xong
  // làm mục dời xuống thì cuộn lại, tới khi người dùng tự cuộn
  const scrollToTarget = () => {
    if (isUserScrolled.current || !targetRef.current || !contentRef.current) return
    targetRef.current.measureLayout(contentRef.current, (_x, y) => {
      // Đo so với khối nội dung: tab Khu vực có hàng chip dính phía trên, cuộn tới đúng y này thì mục nằm ngay dưới hàng chip
      scrollRef.current?.scrollTo({ y: Math.max(0, y - Spacing.sm), animated: true })
    })
  }

  // Bọc một mục: mục được mở thì gắn ref để đo vị trí
  const wrapSection = (sectionId: string, children: ReactNode) =>
    sectionId === targetSectionId ? (
      <View ref={targetRef} onLayout={scrollToTarget}>
        {children}
      </View>
    ) : (
      children
    )
  // Mọi nhóm mở sẵn (user, 02/12/2026: Hồ sơ cơ bản cũng mở sẵn, không phải chạm thêm), thấy ngay dấu "● n chờ duyệt" dưới tên mục

  if (!house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Cài đặt nhà')} onBack={goBack} />
        <View style={styles.content}>
          {housesQuery.isLoading ? (
            Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <Skeleton key={index} width="100%" height={SECTION_SKELETON_HEIGHT} delayMs={index * 75} />
            ))
          ) : (
            <EmptyState
              message={housesQuery.isError ? t('Không tải được') : t('Không tìm thấy nhà yến')}
              actionLabel={housesQuery.isError ? t('Thử lại') : undefined}
              onAction={housesQuery.isError ? retry : undefined}
            />
          )}
        </View>
      </View>
    )
  }

  const renderHouseTab = () => (
    <>
      <SettingsGroup title={t('Vận hành & Thuật toán')} isInitiallyExpanded>
        {wrapSection(getSettingsSectionId('stage'), <HouseStageSection house={house} editor={editor} onSaved={toast.show} />)}
        {wrapSection(
          getSettingsSectionId('bird-count'),
          <BirdCountTuningSection house={house} editor={editor} onSaved={toast.show} />,
        )}
        {wrapSection(getSettingsSectionId('weather'), <WeatherRulesSection house={house} editor={editor} onSaved={toast.show} />)}
        {wrapSection(
          getSettingsSectionId('health-levels'),
          <HealthLevelsSection house={house} editor={editor} onSaved={toast.show} />,
        )}
      </SettingsGroup>
      <SettingsGroup title={t('Lịch & Phần cứng')} isInitiallyExpanded>
        {wrapSection(
          getSettingsSectionId('counting-schedule'),
          <ExpertCountingScheduleSection house={house} editor={editor} onSaved={toast.show} />,
        )}
        <DeviceListSection
          id="cameras"
          kind="camera"
          devices={cameras}
          scopeLabel={t('Nhà')}
          editor={editor}
          onOpenDetail={device => setSelectedDeviceKey({ kind: 'camera', id: device._id })}
        />
      </SettingsGroup>
      <SettingsGroup title={t('Hồ sơ cơ bản')} isInitiallyExpanded>
        <HouseInfoSection
          house={house}
          zones={zones}
          otherHouseNames={housesQuery.houses.flatMap(item =>
            item.farm_id === house.farm_id && item._id !== house._id ? [item.name] : [],
          )}
          editor={editor}
          onSaved={toast.show}
          onDeleted={() => router.dismissTo('/(tabs)/farms')}
        />
        <HouseLocationSection farmCoordinates={farmCoordinates} editor={editor} />
      </SettingsGroup>
    </>
  )

  const renderZoneSections = () => {
    if (zonesQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
    if (zonesQuery.isError) {
      return <EmptyState message={t('Không tải được danh sách khu vực')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!zone) return <EmptyState message={t('Nhà chưa có khu vực')} />
    return (
      // key = zone: đổi tầng thì các mục dựng lại, không mang bản nháp của khu vực trước
      <View key={zone._id} style={styles.group}>
        <SettingsGroup title={t('Điều khiển tự động')} isInitiallyExpanded>
          {wrapSection(
            getSettingsSectionId('thresholds', zone._id),
            <ThresholdSection zone={zone} farmId={house.farm_id} editor={editor} onSaved={toast.show} />,
          )}
          {wrapSection(
            getSettingsSectionId('fuzzy', zone._id),
            <ExpertFuzzyTuningSection zone={zone} farmId={house.farm_id} editor={editor} onSaved={toast.show} />,
          )}
        </SettingsGroup>
        <SettingsGroup title={t('AI & Phần cứng vùng')} isInitiallyExpanded>
          {wrapSection(
            getSettingsSectionId('detection', zone._id),
            <DetectionTuningSection zone={zone} farmId={house.farm_id} editor={editor} onSaved={toast.show} />,
          )}
          <DeviceListSection
            id={`controllers:${zone._id}`}
            kind="controller"
            devices={controllers}
            scopeLabel={zone.name}
            editor={editor}
            onOpenDetail={device => setSelectedDeviceKey({ kind: 'controller', id: device._id })}
          />
          {/* Loa ru chỉ xem, mỗi bộ điều khiển một mục (X6) */}
          {canPerform(user, 'viewLullaby') &&
            controllers.map(controller => (
              <ExpertLullabySection
                key={controller._id}
                controller={controller}
                zoneName={zone.name}
                showDeviceId={controllers.length > 1}
                editor={editor}
              />
            ))}
          <ZoneInfoSection
            zone={zone}
            houseFloors={house.floors}
            otherZoneNames={zones.flatMap(item => (item._id === zone._id ? [] : [item.name]))}
            editor={editor}
            onSaved={toast.show}
            onDeleted={message => {
              setSelectedZoneId(null)
              toast.show(message)
            }}
          />
        </SettingsGroup>
      </View>
    )
  }

  const isZoneTab = tab === 'zone'

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          onBack={goBack}
          leading={<HeaderPicker title={t('Cài đặt nhà')} subtitle={house.name} accessibilityLabel={t('Cài đặt nhà')} />}
        />
        {/* Tên tab Nhà · Khu vực như Cài đặt nhà của chủ trại (user, 05/12/2026). Hai tab lớn nằm ngoài vùng cuộn nên luôn thấy — thanh tab gạch chân dùng chung (components/ui/underline-tabs), như màn
            nhà và màn Sức khoẻ */}
        <View style={styles.tabBar}>
          <UnderlineTabs
            options={[
              { id: 'house', label: t('Nhà') },
              { id: 'zone', label: t('Khu vực') },
            ]}
            selectedId={tab}
            onSelect={selectTab}
            accessibilityLabel={t('Chọn phạm vi cài đặt')}
          />
        </View>
        <KeyboardAwareScrollView
          // Đổi tab lớn thì cuộn về đầu tab mới
          key={tab}
          ref={scrollRef}
          bottomOffset={Spacing.xl}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // Tab Khu vực: hàng chip khu vực dính trên khi cuộn
          stickyHeaderIndices={isZoneTab && zones.length > 0 ? [0] : undefined}
          onScrollBeginDrag={() => {
            isUserScrolled.current = true
          }}
          contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xxl }}
        >
          {isZoneTab && zones.length > 0 && (
            <View style={[styles.stickyZones, { backgroundColor: palette.background }]}>
              <ZoneSettingsTabs zones={zones} selectedZoneId={zone?._id ?? null} onSelect={selectZone} />
            </View>
          )}
          <View ref={contentRef} style={styles.content} onLayout={scrollToTarget}>
            {isZoneTab ? renderZoneSections() : renderHouseTab()}
          </View>
        </KeyboardAwareScrollView>
        <DeviceDetailSheet
          selected={selectedDevice}
          onClose={() => setSelectedDeviceKey(null)}
          houseName={house.name}
          showsRegisteredDate
        />
      </View>
      {/* Toast nằm ngoài phần dựng lại theo ngôn ngữ để không mất khi đổi ngôn ngữ */}
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabBar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing.sm },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.lg },
  group: { gap: Spacing.lg },
  stickyZones: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
})
