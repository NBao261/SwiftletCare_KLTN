import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { FormKeyboardToolbar, FORM_KEYBOARD_BOTTOM_OFFSET } from '@/components/common/FormKeyboardToolbar'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { CreateItemSheet } from '@/components/farm/settings/CreateItemSheet'
import { HOUSE_INFO_SECTION_ID, HouseInfoSection } from '@/components/farm/settings/HouseInfoSection'
import { HouseTechniciansSection } from '@/components/farm/settings/HouseTechniciansSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCreateZone } from '@/hooks/farm/useCreateZone'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useSingleSectionEdit } from '@/hooks/farm/useSingleSectionEdit'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { getZoneFloorRule } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 76

/** Trang "Thông tin nhà" của chủ trại (bánh răng của thẻ nhà trong danh sách nhà của farm — user, 05/12/2026): một khung ba phần nhà
 * · khu vực · vị trí, mở sẵn; "Sửa" sửa nhà và các khu vực trong một form, xoá khu vực ngay trong form; "+ Thêm khu vực" dưới danh
 * sách khu vực; xoá nhà ở cuối khung (FARM-FR-002); dưới khung là kỹ thuật viên của nhà (giao, thợ chính, mời — AUTH-FR-013).
 * Cài đặt của nhà (tham số, thiết bị, loa ru, lịch trực) ở ⚙ trong màn nhà */
function HouseInfoScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  // Mở từ lối tắt thì ‹ về màn đó, không thì về danh sách nhà
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  // isNew=1: vừa tạo nhà ở danh sách nhà — báo đã tạo và mở sẵn bảng thêm khu vực khi nhà chưa có khu vực nào
  const { houseId = '', isNew } = useLocalSearchParams<{ houseId?: string; isNew?: string }>()
  const user = useAuthStore(state => state.user)
  const housesQuery = useAllHouses()
  const house = housesQuery.houses.find(item => item._id === houseId) ?? null
  // Nhà dùng toạ độ của trang trại chứa nó (backend chưa có toạ độ riêng của nhà)
  const farmsQuery = useFarms()
  const farmCoordinates = (farmsQuery.data?.data ?? []).find(item => item._id === house?.farm_id)?.coordinates ?? null
  const zonesQuery = useHouseZones(houseId)
  const zones = zonesQuery.data ?? []
  const editor = useSingleSectionEdit({ sectionId: HOUSE_INFO_SECTION_ID, isEditing: false })
  const toast = useToastMessage()
  const createZone = useCreateZone()
  const [isZoneSheetOpen, setZoneSheetOpen] = useState(false)
  // Mỗi lần mở sheet một key mới để sheet bắt đầu trống
  const [sheetKey, setSheetKey] = useState(0)
  const canCreateZone = canPerform(user, 'createZone')
  const canDeleteZone = canPerform(user, 'deleteHouse')
  // Giao kỹ thuật viên vào nhà, thợ chính (AUTH-FR-013): ngay dưới khung thông tin, như nhóm Kỹ thuật viên ở trang nhà của web
  const canManageTechnicians = canPerform(user, 'manageHouseTechnicians')

  const openZoneSheet = () => {
    setSheetKey(key => key + 1)
    setZoneSheetOpen(true)
  }

  // Nhà mới: một lần, khi danh sách khu vực đã tải; mỗi tầng một khu vực để lắp bộ điều khiển
  const [isNewHouseHandled, setNewHouseHandled] = useState(isNew !== '1')
  if (!isNewHouseHandled && house && zonesQuery.isSuccess) {
    setNewHouseHandled(true)
    toast.show(t('Đã thêm nhà yến. Thêm khu vực cho từng tầng để lắp thiết bị.'))
    if (zones.length === 0 && canCreateZone) {
      setSheetKey(key => key + 1)
      setZoneSheetOpen(true)
    }
  }
  const retry = () => refetchVisibleQueries(queryClient)

  if (!house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Thông tin nhà')} onBack={goBack} />
        <View style={styles.content}>
          {housesQuery.isLoading ? (
            <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} />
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

  const farmId = house.farm_id

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          onBack={goBack}
          leading={<HeaderPicker title={t('Thông tin nhà')} subtitle={house.name} accessibilityLabel={t('Thông tin nhà')} />}
        />
        <KeyboardAwareScrollView
          bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
        >
          <HouseInfoSection
            house={house}
            zones={zones}
            otherHouseNames={housesQuery.houses.flatMap(item =>
              item.farm_id === house.farm_id && item._id !== house._id ? [item.name] : [],
            )}
            editor={editor}
            onSaved={toast.show}
            // Nhà đã xoá: về danh sách nhà của farm
            onDeleted={() => router.dismissTo({ pathname: '/(tabs)/farms/houses/[farmId]', params: { farmId } })}
            farmCoordinates={farmCoordinates}
            onAddZone={canCreateZone ? openZoneSheet : undefined}
            onZoneDeleted={canDeleteZone ? toast.show : undefined}
          />
          {canManageTechnicians && <HouseTechniciansSection house={house} editor={editor} onMessage={toast.show} />}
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
            await createZone.mutateAsync({ houseId: house._id, payload: { name, floor } })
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
})

/** Thông tin nhà là trang của chủ trại; vai trò khác (link cũ) sang Cài đặt nhà của cùng nhà như trước */
export default function HouseInfoRoute() {
  const user = useAuthStore(state => state.user)
  const { houseId = '' } = useLocalSearchParams<{ houseId?: string }>()
  if (!canPerform(user, 'editHouse')) {
    return <Redirect href={{ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId } }} />
  }
  return <HouseInfoScreen />
}
