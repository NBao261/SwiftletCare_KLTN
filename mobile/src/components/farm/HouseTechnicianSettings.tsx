import { useRef, useState } from 'react'
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { FormKeyboardToolbar, FORM_KEYBOARD_BOTTOM_OFFSET } from '@/components/common/FormKeyboardToolbar'
import { TechnicianDeviceDetailSheet, type TechnicianSelectedDevice } from '@/components/farm/TechnicianDeviceDetailSheet'
import { TechnicianAddDeviceSheet, type TechnicianAddDeviceTarget } from '@/components/farm/settings/TechnicianAddDeviceSheet'
import { TechnicianDeviceListSection } from '@/components/farm/settings/TechnicianDeviceListSection'
import { TechnicianLullabySection } from '@/components/farm/settings/TechnicianLullabySection'
import { TechnicianThresholdSection } from '@/components/farm/settings/TechnicianThresholdSection'
import { TechnicianZoneSettingsTabs } from '@/components/farm/settings/TechnicianZoneSettingsTabs'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useRemovedDevices } from '@/hooks/device/useRemovedDevices'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useSingleSectionEdit } from '@/hooks/farm/useSingleSectionEdit'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { CameraNode, SensorNode } from '@/types'
import { canPerform } from '@/utils/permission.utils'
import { getSettingsSectionId, parseSettingsSectionKind } from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 76
const SKELETON_COUNT = 4

// Thiết bị đang mở trong sheet chi tiết, tra theo id trong danh sách hiện tại; thiết bị không còn (gỡ, dời) thì null, sheet đóng
function findSelectedDevice(
  key: { kind: TechnicianSelectedDevice['kind']; id: string } | null,
  controllers: SensorNode[],
  cameras: CameraNode[],
): TechnicianSelectedDevice | null {
  if (!key) return null
  if (key.kind === 'controller') {
    const device = controllers.find(controller => controller._id === key.id)
    return device ? { kind: 'controller', device } : null
  }
  const device = cameras.find(camera => camera._id === key.id)
  return device ? { kind: 'camera', device } : null
}

/** Thiết bị và tham số của một nhà được giao (⚙ ở màn nhà của kỹ thuật viên). Thiết bị trước vì là việc của thợ (SF-01, G-34):
 * camera đếm chim (thêm bằng QR, địa chỉ camera IP, gỡ — FARM-FR-004/004b/008) và bộ điều khiển của tầng đang chọn (thêm, dời
 * tầng, thay, gỡ — FARM-FR-007b/008; chi tiết có khởi động lại, cài lại Wi-Fi — FARM-FR-003b/013), loa ru chỉ xem. Sau đó chỉ
 * ngưỡng môi trường của tầng, chỉ xem: hệ số, phát hiện, mức giảm tỷ lệ về tổ, lịch đếm, luật thời tiết ẩn với kỹ thuật viên
 * (Report 3 §2.4 "read" là được xem, không bắt buộc hiện; user 05/12/2026). Màn riêng của kỹ thuật viên */
export function HouseTechnicianSettings() {
  const palette = usePalette()
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  // deviceId: mở từ phiếu lắp đặt, mã trên nhãn của máy phiếu phải lắp, điền sẵn vào bảng thêm thiết bị
  const params = useLocalSearchParams<{ houseId: string; section?: string; zoneId?: string; setup?: string; deviceId?: string }>()
  const houseId = params.houseId
  const user = useAuthStore(state => state.user)
  const { userId, prefs } = useFarmPrefs()
  const setLastZone = useFarmPrefsStore(state => state.setLastZone)
  const housesQuery = useAllHouses()
  const house = housesQuery.houses.find(item => item._id === houseId) ?? null
  // Mở từ nút "Chỉnh…" ở màn khác (Phân tích, thông báo): mục đó sổ sẵn để xem, kỹ thuật viên không sửa
  const targetKind = parseSettingsSectionKind(params.section)
  const targetSectionId = targetKind ? getSettingsSectionId(targetKind, params.zoneId) : null
  const editor = useSingleSectionEdit(targetSectionId ? { sectionId: targetSectionId, isEditing: false } : null)
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const focusLayout = useRef({ isUserScrolled: false })
  const toast = useToastMessage()
  const zonesQuery = useHouseZones(houseId)
  const zones = zonesQuery.data ?? []
  const [pickedZoneId, setPickedZoneId] = useState<string | null>(null)
  // Tầng: chọn trên màn → tầng truyền vào (đang xem ở màn nhà) → tầng xem lần trước → tầng đầu, cùng thứ tự với màn nhà
  const zone =
    zones.find(item => item._id === (pickedZoneId ?? params.zoneId)) ??
    zones.find(item => item._id === prefs.lastZoneIdByHouse[houseId]) ??
    zones[0] ??
    null
  const cameraNodesQuery = useCameraNodes()
  const sensorNodesQuery = useSensorNodes()
  const cameras = (cameraNodesQuery.data?.data ?? []).filter(camera => camera.house_id === houseId)
  const controllers = (sensorNodesQuery.data?.data ?? []).filter(node => node.zone_id === zone?._id)
  const [deviceTarget, setDeviceTarget] = useState<TechnicianAddDeviceTarget | null>(null)
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<{ kind: TechnicianSelectedDevice['kind']; id: string } | null>(null)
  const selectedDevice = findSelectedDevice(selectedDeviceKey, controllers, cameras)
  // Mỗi lần mở sheet một key mới để sheet bắt đầu trống (không giữ mã kích hoạt của lần trước)
  const [sheetKey, setSheetKey] = useState(0)

  // Thiết lập, dời, thay, gỡ thiết bị ở nhà được giao (G-34): backend trả 403 ở nhà khác
  const canRegisterCamera = canPerform(user, 'registerCamera')
  const canRegisterController = canPerform(user, 'setupDevice')
  const canViewLullaby = canPerform(user, 'viewLullaby')
  // Thiết bị gỡ trong 24 giờ còn khôi phục được (FARM-FR-008), như phần của chủ trại: controller theo tầng đang xem, camera theo nhà
  const removedDevices = useRemovedDevices(canRegisterController || canRegisterCamera)
  const removedControllers = removedDevices.controllers.filter(node => node.zone_id === zone?._id)
  const removedCameras = removedDevices.cameras.filter(camera => camera.house_id === houseId)
  const zoneOptions = zones.map(item => ({ _id: item._id, name: item.name }))

  const openDeviceSheet = (target: TechnicianAddDeviceTarget) => {
    setSheetKey(key => key + 1)
    setDeviceTarget(target)
  }

  // Mở từ phiếu lắp đặt (setup=controller|camera): mở sẵn bảng thêm thiết bị một lần, khi nhà và Zone đã tải; không đủ quyền thì thôi
  const setupKind = params.setup === 'controller' || params.setup === 'camera' ? params.setup : null
  const [isSetupHandled, setSetupHandled] = useState(false)
  if (setupKind && !isSetupHandled && house) {
    if (setupKind === 'camera') {
      setSetupHandled(true)
      if (canRegisterCamera) {
        openDeviceSheet({ kind: 'camera', houseId: house._id, name: house.name, expectedDeviceId: params.deviceId })
      }
    } else if (zone && !zonesQuery.isLoading) {
      setSetupHandled(true)
      if (canRegisterController) {
        openDeviceSheet({
          kind: 'controller',
          zoneId: zone._id,
          name: zone.name,
          zones: zoneOptions,
          expectedDeviceId: params.deviceId,
        })
      }
    }
  }

  const handleSelectZone = (zoneId: string) => {
    setPickedZoneId(zoneId)
    if (userId) setLastZone(userId, houseId, zoneId)
  }

  const retry = () => refetchVisibleQueries(queryClient)

  // Mục được mở nằm thẳng trong vùng cuộn: cuộn tới vị trí của nó, tới khi người dùng tự cuộn
  const handleSectionLayout = (sectionId: string, event: LayoutChangeEvent) => {
    if (sectionId !== targetSectionId || focusLayout.current.isUserScrolled) return
    scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - Spacing.sm), animated: true })
  }

  if (!house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Thiết bị và tham số')} onBack={goBack} />
        <View style={styles.content}>
          {housesQuery.isLoading ? (
            Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <Skeleton key={index} width="100%" height={SECTION_SKELETON_HEIGHT} delayMs={index * 75} />
            ))
          ) : (
            <EmptyState
              message={housesQuery.isError ? t('Không tải được') : t('Nhà này không còn trong danh sách được giao')}
              actionLabel={housesQuery.isError ? t('Thử lại') : undefined}
              onAction={housesQuery.isError ? retry : undefined}
            />
          )}
        </View>
      </View>
    )
  }

  const renderGroupLabel = (label: string) => (
    <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.groupLabel}>
      {label}
    </Text>
  )

  // Bộ điều khiển và loa ru của tầng đang chọn
  const renderZoneDevices = () => {
    if (zonesQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
    if (zonesQuery.isError) {
      return <EmptyState message={t('Không tải được danh sách khu vực')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!zone) return <EmptyState message={t('Nhà chưa có khu vực. Chủ trại thêm khu vực trước khi lắp bộ điều khiển.')} />
    return (
      <View key={`devices-${zone._id}`} style={styles.group}>
        <TechnicianDeviceListSection
          id={`controllers:${zone._id}`}
          kind="controller"
          devices={controllers}
          scopeLabel={zone.name}
          editor={editor}
          onAdd={
            canRegisterController
              ? () => openDeviceSheet({ kind: 'controller', zoneId: zone._id, name: zone.name, zones: zoneOptions })
              : undefined
          }
          manage={
            canRegisterController
              ? {
                  zone: { _id: zone._id, zones: zoneOptions },
                  onReplace: device =>
                    openDeviceSheet({
                      kind: 'replace',
                      oldRecordId: device._id,
                      oldDeviceId: device.device_id,
                      zoneId: zone._id,
                      name: zone.name,
                    }),
                  onDone: toast.show,
                }
              : undefined
          }
          onOpenDetail={device => setSelectedDeviceKey({ kind: 'controller', id: device._id })}
          removed={{ items: removedControllers, isError: removedDevices.isError, onRetry: () => void removedDevices.refetch() }}
        />
        {canViewLullaby &&
          controllers.map(controller => (
            <TechnicianLullabySection
              key={controller._id}
              controller={controller}
              zoneName={zone.name}
              showDeviceId={controllers.length > 1}
              editor={editor}
            />
          ))}
      </View>
    )
  }

  // Ngưỡng môi trường của tầng đang chọn, chỉ xem
  const renderZoneThresholds = () => {
    if (!zone) return null
    return (
      <View
        key={`thresholds-${zone._id}`}
        onLayout={event => handleSectionLayout(getSettingsSectionId('thresholds', zone._id), event)}
      >
        <TechnicianThresholdSection zone={zone} editor={editor} />
      </View>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Thiết bị và tham số')} onBack={goBack} />
        <KeyboardAwareScrollView
          ref={scrollRef}
          bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => {
            focusLayout.current.isUserScrolled = true
          }}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
        >
          <Text variant="heading">{house.name}</Text>
          {zones.length > 0 && (
            <TechnicianZoneSettingsTabs zones={zones} selectedZoneId={zone?._id ?? null} onSelect={handleSelectZone} />
          )}

          {renderGroupLabel(t('Thiết bị'))}
          <TechnicianDeviceListSection
            id="cameras"
            kind="camera"
            devices={cameras}
            scopeLabel={t('Nhà')}
            editor={editor}
            onAdd={
              canRegisterCamera ? () => openDeviceSheet({ kind: 'camera', houseId: house._id, name: house.name }) : undefined
            }
            // Gỡ camera, địa chỉ camera IP (FARM-FR-004b, 008): camera gắn nhà, không dời khu vực, không có API thay
            manage={canRegisterCamera ? { onDone: toast.show } : undefined}
            onOpenDetail={device => setSelectedDeviceKey({ kind: 'camera', id: device._id })}
            removed={{ items: removedCameras, isError: removedDevices.isError, onRetry: () => void removedDevices.refetch() }}
          />
          {renderZoneDevices()}
          {renderZoneThresholds()}
        </KeyboardAwareScrollView>
        <FormKeyboardToolbar />

        <TechnicianAddDeviceSheet
          key={`device-${sheetKey}`}
          target={deviceTarget}
          onClose={() => setDeviceTarget(null)}
          onRegistered={message => {
            setDeviceTarget(null)
            toast.show(message)
          }}
        />
        <TechnicianDeviceDetailSheet
          selected={selectedDevice}
          onClose={() => setSelectedDeviceKey(null)}
          houseName={house.name}
        />
      </View>
      {/* Toast nằm ngoài phần dựng lại theo ngôn ngữ để không mất khi đổi ngôn ngữ */}
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  group: { gap: Spacing.md },
  // Nhãn nhóm viết hoa như các trang cài đặt khác
  groupLabel: { textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.sm },
})
