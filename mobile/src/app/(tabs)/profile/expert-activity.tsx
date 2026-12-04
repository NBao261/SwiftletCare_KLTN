import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router } from 'expo-router'
import { CaretDownIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { EXPERT_ACTION_TYPES, getExpertActionLabel } from '@/utils/account.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Giá trị "Tất cả" của bảng chọn loại quyết định
const ALL_TYPES = '__all__'

/**
 * Hoạt động chuyên gia của Domain Expert: mọi quyết định chuyên gia đã đưa ra trên farm (EXPERT-FR-009, GET /expert-activity), lọc
 * theo loại, tải theo trang (meta). Mở từ thẻ Hoạt động chuyên gia ở tab Tài khoản. Chủ trại xem quyết định chuyên gia ở màn riêng
 * expert-decisions (mục Quyết định chuyên gia ở Trang chủ), nên link cũ tới đây chuyển sang màn đó
 */
export default function ExpertActivityScreen() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const { farm } = useCurrentFarm()
  // Lọc một loại quyết định; null là mọi loại
  const [actionType, setActionType] = useState<string | null>(null)
  const [isTypeSheetOpen, setTypeSheetOpen] = useState(false)

  if (!canPerform(user, 'viewExpertQueue')) {
    return <Redirect href={canPerform(user, 'viewExpertActivity') ? '/expert-decisions' : '/(tabs)/profile'} />
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Hoạt động chuyên gia')} onBack={() => router.back()} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.lg + TAB_BAR_OVERLAP }]}
      >
        <Text variant="small" color={palette.textSecondary}>
          {t('Mọi quyết định bạn đã đưa ra trên {farm}.', { farm: farm?.name ?? '_' })}
        </Text>
        {farm && (
          <Button
            label={t('Loại: {type}', { type: actionType ? getExpertActionLabel(actionType) : t('Tất cả') })}
            variant="outline"
            size="sm"
            trailingIcon={CaretDownIcon}
            onPress={() => setTypeSheetOpen(true)}
            style={styles.typeButton}
          />
        )}
        {farm ? (
          <ExpertDecisionList farmId={farm._id} enabled actionType={actionType ?? undefined} />
        ) : (
          <EmptyState message={t('Chưa có farm')} />
        )}
      </ScrollView>
      <OptionSheet
        visible={isTypeSheetOpen}
        title={t('Loại quyết định')}
        options={[
          { id: ALL_TYPES, label: t('Tất cả') },
          ...EXPERT_ACTION_TYPES.map(type => ({ id: type, label: getExpertActionLabel(type) })),
        ]}
        selectedId={actionType ?? ALL_TYPES}
        onSelect={id => {
          setActionType(id === ALL_TYPES ? null : id)
          setTypeSheetOpen(false)
        }}
        onClose={() => setTypeSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  typeButton: { alignSelf: 'flex-start' },
})
