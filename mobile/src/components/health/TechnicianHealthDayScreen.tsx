import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HealthDayDetail } from '@/components/health/HealthDayDetail'
import { HealthRatingForm } from '@/components/health/HealthRatingForm'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useHealthDay } from '@/hooks/health/useHealthDay'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { readApiError } from '@/utils/apiError.utils'
import { formatHealthDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { pickNextPendingDay } from '@/utils/technicianRating.utils'

const SKELETON_HEIGHT = 320

/** Một ngày của một nhà được giao, cho kỹ thuật viên: còn chờ chấm thì hiện trạng thái của hệ thống rồi hỏi xác nhận hoặc sửa theo
 * quan sát tại nhà yến (EXPERT-FR-012, BR-31, BR-37); chấm xong hiện chi tiết và nút sang ngày chờ tiếp theo (cùng nhà trước, ngày
 * cũ trước) để chấm liền một lượt. Màn riêng của kỹ thuật viên, dùng chung khối HealthRatingForm, HealthDayDetail */
export function TechnicianHealthDayScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  // Mở từ thông báo đẩy (không có màn trước) thì về Trang chủ thay vì đứng yên
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const { dayId } = useLocalSearchParams<{ dayId: string }>()
  const dayQuery = useHealthDay(dayId)
  const day = dayQuery.data
  // Vừa chấm hoặc bỏ qua ngày này trên màn: hết ngày chờ thì báo đã xong (mở lại một ngày cũ thì không báo)
  const [hasRatedHere, setRatedHere] = useState(false)
  const pendingDays = usePendingHealthDays()
  const nextDay = day ? pickNextPendingDay(pendingDays.data, day._id, day.house_id) : null
  // Ngày chờ còn lại, không tính ngày đang mở (danh sách có thể chưa tải lại sau khi chấm)
  const remainingCount = pendingDays.data.filter(item => item._id !== dayId).length

  // Thay màn hiện tại để nút ‹ không phải bấm lùi qua từng ngày đã chấm
  const openNextDay = () => {
    if (nextDay) router.replace({ pathname: '/health/[dayId]', params: { dayId: nextDay._id } })
  }

  const renderNextDay = () => {
    if (pendingDays.isLoading || pendingDays.isError) return null
    if (!nextDay) {
      if (!hasRatedHere) return null
      return (
        <Card>
          <Text variant="body" weight="semiBold">
            {t('Bạn đã đánh giá hết các ngày chờ')}
          </Text>
        </Card>
      )
    }
    const isSameHouse = nextDay.house_id === day?.house_id
    return (
      <Card style={styles.nextCard}>
        <Text variant="body" weight="semiBold" color={palette.alert}>
          {t('Còn {count} ngày chờ bạn đánh giá', { count: remainingCount })}
        </Text>
        <Button
          label={
            isSameHouse
              ? t('Chấm tiếp ngày {date}', { date: formatHealthDate(nextDay.date) })
              : t('Chấm tiếp {house} · {date}', { house: nextDay.house_name || '_', date: formatHealthDate(nextDay.date) })
          }
          size="md"
          onPress={openNextDay}
        />
      </Card>
    )
  }

  const renderBody = () => {
    if (dayQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
    if (dayQuery.isError || !day) {
      return readApiError(dayQuery.error).status === 404 ? (
        <EmptyState message={t('Không tìm thấy ngày này')} />
      ) : (
        <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => dayQuery.refetch()} />
      )
    }
    // Kỹ thuật viên là người chấm của nhà được giao (rateHealthDay): còn PENDING thì chấm, còn lại xem chi tiết
    if (day.my_rating_state !== 'PENDING') {
      return (
        <>
          {renderNextDay()}
          <HealthDayDetail day={day} onMessage={toast.show} />
        </>
      )
    }
    return (
      <HealthRatingForm
        key={day._id}
        day={day}
        onDone={message => {
          setRatedHere(true)
          toast.show(message)
        }}
        onClosed={message => {
          toast.show(message)
          dayQuery.refetch()
        }}
      />
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader title={t('Trạng thái ngày')} onBack={goBack} />
        <KeyboardAwareScrollView
          bottomOffset={Spacing.xl}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl }]}
        >
          {renderBody()}
        </KeyboardAwareScrollView>
      </View>
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  nextCard: { gap: Spacing.sm },
})
