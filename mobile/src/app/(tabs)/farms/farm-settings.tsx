import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { FormKeyboardToolbar, FORM_KEYBOARD_BOTTOM_OFFSET } from '@/components/common/FormKeyboardToolbar'
import { FarmExpertiseCard } from '@/components/farm/FarmExpertiseCard'
import { FarmExpertSection } from '@/components/farm/settings/FarmExpertSection'
import { FARM_INFO_SECTION_ID, FarmInfoSection } from '@/components/farm/settings/FarmInfoSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useDeleteFarm } from '@/hooks/farm/useDeleteFarm'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useFarms } from '@/hooks/farm/useFarms'
import { useSingleSectionEdit } from '@/hooks/farm/useSingleSectionEdit'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 76
const SKELETON_COUNT = 3

/** Cài đặt một trang trại (bánh răng của thẻ farm), chỉ việc của farm (user, 05/12/2026): thông tin và toạ độ, chuyên gia của farm
 * (10/12/2026), hồ sơ cấu hình và luật
 * khuyến nghị, xoá trang trại (FARM-FR-001). Nhà yến thêm ở danh sách nhà của farm, việc của từng nhà ở Cài đặt nhà. Mỗi mục sửa và
 * lưu riêng, mỗi lúc một mục */
export default function FarmSettingsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const { farmId } = useLocalSearchParams<{ farmId: string }>()
  const user = useAuthStore(state => state.user)
  // Thông tin trang trại mở sẵn khi vào trang (chỉ xem, bấm Sửa mới nhập — user, 05/12/2026)
  const editor = useSingleSectionEdit({ sectionId: FARM_INFO_SECTION_ID, isEditing: false })
  const toast = useToastMessage()
  const farmsQuery = useFarms()
  const farm = (farmsQuery.data?.data ?? []).find(item => item._id === farmId) ?? null
  const deleteFarm = useDeleteFarm()

  const canEditFarm = canPerform(user, 'editFarm')
  const canViewMembers = canPerform(user, 'viewFarmMembers')
  // Backend chỉ cho chủ chính xoá farm (FARM-FR-001)
  const canDeleteFarm = canPerform(user, 'deleteFarm') && farm?.owner_id === user?._id
  // Farm còn thiết bị đang dùng thì backend không cho xoá (409 HAS_ACTIVE_DEVICES): khoá nút và nói lý do, như web
  const directory = useZoneDirectory()
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const isInFarm = (houseId: string | undefined) => directory.houseById.get(houseId ?? '')?.farm_id === farmId
  const activeDeviceCount =
    (sensorNodesQuery.data?.data ?? []).filter(node => isInFarm(directory.zoneById.get(node.zone_id)?.house_id)).length +
    (cameraNodesQuery.data?.data ?? []).filter(camera => isInFarm(camera.house_id)).length

  const confirmDelete = () => {
    if (!farm) return
    NativeAlert.alert(
      t('Xoá trang trại?'),
      t('{farm} sẽ bị ẩn cùng các nhà yến; dữ liệu cũ vẫn được giữ. Cảnh báo chưa xử lý của farm sẽ được đóng.', {
        farm: farm.name,
      }),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Xoá'),
          style: 'destructive',
          onPress: () =>
            deleteFarm.mutate(farm._id, {
              onSuccess: () => router.dismissTo('/(tabs)/farms'),
              onError: error =>
                NativeAlert.alert(
                  t('Không xoá được'),
                  getSettingsErrorMessage(error, { 403: t('Chỉ chủ chính của trang trại mới xoá được') }),
                ),
            }),
        },
      ],
    )
  }

  const retry = () => refetchVisibleQueries(queryClient)

  const renderBody = () => {
    if (farmsQuery.isLoading) {
      return Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <Skeleton key={index} width="100%" height={SECTION_SKELETON_HEIGHT} delayMs={index * 75} />
      ))
    }
    if (!farm) {
      return (
        <EmptyState
          message={farmsQuery.isError ? t('Không tải được') : t('Không tìm thấy trang trại')}
          actionLabel={farmsQuery.isError ? t('Thử lại') : undefined}
          onAction={farmsQuery.isError ? retry : undefined}
        />
      )
    }
    return (
      <>
        <FarmInfoSection farm={farm} canEdit={canEditFarm} editor={editor} onSaved={toast.show} />
        {/* Chuyên gia phụ trách cả farm (không giao theo nhà như kỹ thuật viên): ai đang phụ trách, lối sang trang Thành viên farm */}
        {canViewMembers && <FarmExpertSection farmId={farm._id} editor={editor} />}
        {/* Hồ sơ cấu hình, luật khuyến nghị của farm (EXPERT-FR-014…016): chủ trại soạn, áp hồ sơ, viết luật */}
        <FarmExpertiseCard farmId={farm._id} />
        {canDeleteFarm && activeDeviceCount > 0 && (
          <Text variant="small" color={palette.textSecondary} style={styles.center}>
            {t('Trang trại còn {count} thiết bị đang dùng. Gỡ các thiết bị trước khi xoá trang trại', {
              count: activeDeviceCount,
            })}
          </Text>
        )}
        {canDeleteFarm && (
          <Button
            label={t('Xoá trang trại')}
            variant="link"
            color={palette.alert}
            onPress={confirmDelete}
            loading={deleteFarm.isPending}
            disabled={activeDeviceCount > 0}
            style={styles.center}
          />
        )}
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Cài đặt trang trại')} onBack={() => router.back()} />
        <KeyboardAwareScrollView
          bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_OVERLAP + Spacing.xxl }]}
        >
          {renderBody()}
        </KeyboardAwareScrollView>
        <FormKeyboardToolbar />
      </View>
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  center: { alignSelf: 'center' },
})
