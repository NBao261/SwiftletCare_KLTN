import { StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AlertDetailContent } from '@/components/alert/AlertDetailContent'
import { ExpertAlertDetailContent } from '@/components/alert/ExpertAlertDetailContent'
import { AppHeader } from '@/components/layout/AppHeader'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { t } from '@/utils/i18n.utils'
import { buildAlertReturnTo } from '@/utils/navigation.utils'
import { canPerform } from '@/utils/permission.utils'

/** Chi tiết cảnh báo dạng trang (ALERT-FR-007…009, 014) — chỗ duy nhất xem chi tiết cảnh báo: mở từ hàng ở tab Cảnh báo,
 * Trang chủ, chuông, thông báo đẩy và phiếu công việc (chuyển trang, không có sheet chi tiết). ‹ quay về màn đã mở; mở thẳng
 * từ thông báo đẩy lúc app vừa khởi động (không có màn trước) thì về Trang chủ */
export default function AlertDetailScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const toast = useToastMessage()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  // Chuyên gia xem bản chi tiết riêng (kết luận, bằng chứng); chủ trại và kỹ thuật viên xem bản xác nhận, xử lý
  const DetailContent = canPerform(user, 'viewExpertQueue') ? ExpertAlertDetailContent : AlertDetailContent
  // fromHouseId: mở từ màn nhà đó — bỏ nút "Đi tới khu vực" dẫn về lại chính màn nhà
  const { alertId, verdict, fromHouseId } = useLocalSearchParams<{ alertId: string; verdict?: string; fromHouseId?: string }>()
  // Bấm "Bác bỏ" / "Xác nhận" ngay trên hàng của trang kiểm chứng: mở trang với sheet kết luận đó mở sẵn
  const initialVerdict = verdict === 'CONFIRMED' || verdict === 'REJECTED' ? verdict : null

  return (
    <View style={[styles.screen, { backgroundColor: palette.background, paddingBottom: insets.bottom }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Chi tiết cảnh báo')} onBack={goBack} />
        <DetailContent
          alertId={alertId}
          isReady
          initialVerdict={initialVerdict}
          fromHouseId={fromHouseId}
          onMessage={toast.show}
          returnTo={buildAlertReturnTo(alertId)}
        />
      </View>
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl * 2} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
})
