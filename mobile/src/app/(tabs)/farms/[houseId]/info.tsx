import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { FormKeyboardToolbar, FORM_KEYBOARD_BOTTOM_OFFSET } from '@/components/common/FormKeyboardToolbar'
import { CreateItemSheet } from '@/components/farm/settings/CreateItemSheet'
import { HouseInfoSection } from '@/components/farm/settings/HouseInfoSection'
import { HouseLocationSection } from '@/components/farm/settings/HouseLocationSection'
import { HouseStageSection } from '@/components/farm/settings/HouseStageSection'
import { ZoneInfoSection } from '@/components/farm/settings/ZoneInfoSection'
import { ZoneSettingsTabs } from '@/components/farm/settings/ZoneSettingsTabs'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCreateZone } from '@/hooks/farm/useCreateZone'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useSingleSectionEdit } from '@/hooks/farm/useSingleSectionEdit'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { getZoneFloorRule } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 76
const SKELETON_COUNT = 3

/** Thông tin một nhà yến (⋮ của thẻ farm › Cài đặt trang trại › Nhà yến): thông tin nhà, giai đoạn nhà, vị trí nhà yến, rồi các
 * khu vực của nhà — thêm, sửa tên và tầng, xoá (FARM-FR-002/003, BR-46). Tham số, camera và bộ điều khiển ở Cài đặt nhà (⚙ của
 * màn nhà). Mỗi mục sửa và lưu riêng, mỗi lúc một mục */
export default function HouseInfoScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const { houseId } = useLocalSearchParams<{ houseId: string }>()
  const housesQuery = useAllHouses()
  const house = housesQuery.houses.find(item => item._id === houseId) ?? null
  // Nhà dùng toạ độ của trang trại chứa nó (backend chưa có toạ độ riêng của nhà)
  const farmsQuery = useFarms()
  const farmCoordinates = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id)?.coordinates ?? null
  const user = useAuthStore(state => state.user)
  const zonesQuery = useHouseZones(houseId)
  const zones = zonesQuery.data ?? []
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
  const zone = zones.find(item => item._id === selectedZoneId) ?? zones[0] ?? null
  const createZone = useCreateZone()
  const canCreateZone = canPerform(user, 'createZone')
  const editor = useSingleSectionEdit()
  const toast = useToastMessage()
  // Mỗi lần mở sheet một key mới để sheet bắt đầu trống
  const [sheetKey, setSheetKey] = useState(0)
  const [isZoneSheetOpen, setZoneSheetOpen] = useState(false)

  // Đổi khu vực khi đang sửa dở thì hỏi bỏ thay đổi trước
  const selectZone = (zoneId: string) =>
    editor.confirmDiscard(() => {
      editor.finishEditing()
      setSelectedZoneId(zoneId)
    })

  const openZoneSheet = () => {
    setSheetKey(key => key + 1)
    setZoneSheetOpen(true)
  }

  const retry = () => refetchVisibleQueries(queryClient)

  if (!house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Thông tin nhà')} onBack={() => router.back()} />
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

  const renderZone = () => {
    if (zonesQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
    if (zonesQuery.isError) {
      return <EmptyState message={t('Không tải được danh sách khu vực')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!zone) {
      return (
        <EmptyState
          message={t('Nhà chưa có khu vực')}
          actionLabel={canCreateZone ? t('Thêm khu vực') : undefined}
          onAction={canCreateZone ? openZoneSheet : undefined}
        />
      )
    }
    return (
      // key = zone: đổi khu vực thì mục dựng lại, không mang bản nháp của khu vực trước
      <ZoneInfoSection
        key={zone._id}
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
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Thông tin nhà')} onBack={() => router.back()} />
        <KeyboardAwareScrollView
          bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
        >
          <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.groupLabel}>
            {house.name}
          </Text>
          <HouseInfoSection
            house={house}
            zones={zones}
            otherHouseNames={housesQuery.houses.flatMap(item =>
              item.farm_id === house.farm_id && item._id !== house._id ? [item.name] : [],
            )}
            editor={editor}
            onSaved={toast.show}
            // Nhà đã xoá: không còn gì để xem, về danh sách farm của tab Trang trại
            onDeleted={() => router.dismissTo('/(tabs)/farms')}
          />
          <HouseStageSection house={house} editor={editor} onSaved={toast.show} />
          <HouseLocationSection farmCoordinates={farmCoordinates} editor={editor} />

          <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.groupLabel}>
            {t('Theo khu vực')}
          </Text>
          {zones.length > 0 && (
            <ZoneSettingsTabs
              zones={zones}
              selectedZoneId={zone?._id ?? null}
              onSelect={selectZone}
              onAdd={canCreateZone ? openZoneSheet : undefined}
            />
          )}
          {renderZone()}
        </KeyboardAwareScrollView>
        <FormKeyboardToolbar />

        <CreateItemSheet
          key={`zone-${sheetKey}`}
          visible={isZoneSheetOpen}
          title={t('Thêm khu vực')}
          scopeLabel={house.name}
          nameLabel={t('Tên khu vực')}
          numberLabel={t('Tầng số')}
          numberRule={getZoneFloorRule(house.floors)}
          existingNames={zones.map(item => item.name)}
          duplicateMessage={t('Nhà đã có khu vực tên này')}
          submit={async (name, floor) => {
            const created = await createZone.mutateAsync({ houseId: house._id, payload: { name, floor } })
            setSelectedZoneId(created._id)
          }}
          onCreated={() => {
            setZoneSheetOpen(false)
            toast.show(t('Đã thêm khu vực'))
          }}
          onClose={() => setZoneSheetOpen(false)}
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
  // Nhãn nhóm viết hoa như "BILL TO" trong ảnh mẫu
  groupLabel: { textTransform: 'uppercase', letterSpacing: 1, marginTop: Spacing.sm },
})
