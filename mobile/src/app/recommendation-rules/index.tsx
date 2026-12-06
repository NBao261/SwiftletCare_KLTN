import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LightbulbFilamentIcon, PlusIcon } from 'phosphor-react-native'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { RuleFormSheet } from '@/components/recommendation-rule/RuleFormSheet'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useFarms } from '@/hooks/farm/useFarms'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useRecommendationRuleEffects } from '@/hooks/recommendation/useRecommendationRuleEffects'
import { useRecommendationRules } from '@/hooks/recommendation/useRecommendationRules'
import { useRuleFarmId } from '@/hooks/recommendation/useRuleFarmId'
import { useSaveRecommendationRule } from '@/hooks/recommendation/useSaveRecommendationRule'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { RecommendationRule } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'
import {
  createRuleDraft,
  describeRecommendationAction,
  describeRuleCondition,
  ruleInputOf,
  toggledRuleInput,
  type RuleDraft,
} from '@/utils/recommendation.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 88

// Câu lỗi khi lưu luật: 400 là chỉ số, giá trị hay hành động không hợp lệ
function getRuleErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, { 400: t('Có giá trị ngoài khoảng hoặc hành động không hợp lệ') })
}

/** Luật khuyến nghị của trang trại và hiệu quả của từng luật (EXPERT-FR-016, 019): mỗi luật một dòng gồm điều kiện, việc khi chủ trại
 * chấp nhận, công tắc bật / tắt và "Đã mở · Chấp nhận · Cải thiện". Chủ trại và chuyên gia viết, sửa; farm có chuyên gia thì luật của
 * chủ trại tắt, chờ chuyên gia bật (BR-22 nhóm B), dòng đó ghi "Chờ chuyên gia bật". Mở từ thẻ "Chuyên môn của trang trại", Cài đặt
 * farm, màn Khuyến nghị, hàng việc chờ và thông báo recommendation_rule (?ruleId mở thẳng luật đó) */
export default function RecommendationRulesScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const params = useLocalSearchParams<{ farmId?: string; ruleId?: string }>()
  const [pickedFarmId, setPickedFarmId] = useState<string | undefined>(params.farmId)
  const { rememberFarm } = useRememberFarmChoice()
  const [isFarmSheetOpen, setFarmSheetOpen] = useState(false)
  // Mở từ thông báo hoặc việc chờ chỉ có ruleId: người thuộc nhiều farm thì tìm farm của luật để mở đúng farm đó (chưa chọn farm tay)
  const allFarmIds = (useFarms().data?.data ?? []).map(item => item._id)
  const ruleFarmId = useRuleFarmId(params.ruleId, allFarmIds, !pickedFarmId && allFarmIds.length > 1)
  const farmQuery = useCurrentFarm(pickedFarmId ?? ruleFarmId)
  const farm = farmQuery.farm
  const farmId = farm?._id ?? ''
  const hasExpert = useFarmHasExpert(farmId)
  const rulesQuery = useRecommendationRules(farmId)
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(rulesQuery)
  const effectsQuery = useRecommendationRuleEffects(farmId)
  const rules = rulesQuery.data?.pages.flatMap(page => page.data) ?? []
  const effectByRule = new Map((effectsQuery.data ?? []).map(effect => [effect.rule_id, effect]))
  const saveRule = useSaveRecommendationRule()
  // Form: null đóng; key mới mỗi lần mở để form bắt đầu từ bản nháp mới
  const [form, setForm] = useState<{ draft: RuleDraft; ruleId?: string; key: number } | null>(null)
  // Mở từ thông báo hoặc hàng việc chờ (?ruleId): form của luật đó tự hiện khi danh sách đã có, tới khi người dùng đóng hoặc lưu
  const [isDeepLinkDone, setDeepLinkDone] = useState(!params.ruleId)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const canView = canPerform(user, 'viewRecommendationRules')
  const canEdit = canPerform(user, 'editRecommendationRules')
  const canActivate = canPerform(user, 'activateRecommendationRule', { farmHasExpert: hasExpert })
  // Chờ chuyên gia chỉ khi đã biết farm có chuyên gia (đang tải thì chưa nói gì)
  const awaitsExpert = canEdit && hasExpert === true && !canActivate
  // Farm Owner trên farm có chuyên gia chỉ sửa luật còn chờ bật; luật chuyên gia đã bật thì chỉ xem (EXPERT-FR-016, backend trả 403).
  // Chưa biết farm có chuyên gia hay không thì cũng chỉ mở luật chờ bật, để không mời một thao tác bị từ chối
  const canEditRule = (rule: RecommendationRule) => canEdit && (canActivate || Boolean(rule.pending_approval))

  const openForm = (rule?: RecommendationRule) => {
    saveRule.reset()
    setForm(current => ({ draft: createRuleDraft(rule), ruleId: rule?._id, key: (current?.key ?? 0) + 1 }))
  }

  const linkedRule = !isDeepLinkDone ? rules.find(rule => rule._id === params.ruleId) : undefined
  const deepLinkRule = linkedRule && canEditRule(linkedRule) ? linkedRule : undefined
  const shownForm = form ?? (deepLinkRule ? { draft: createRuleDraft(deepLinkRule), ruleId: deepLinkRule._id, key: 0 } : null)
  const closeForm = () => {
    setDeepLinkDone(true)
    setForm(null)
  }

  if (!canView) return <Redirect href="/(tabs)/home" />

  const retry = () => (farm ? Promise.all([rulesQuery.refetch(), effectsQuery.refetch()]) : farmQuery.refetch())

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await retry()
    } finally {
      setRefreshing(false)
    }
  }

  const save = (draft: RuleDraft) => {
    if (!shownForm) return
    saveRule.mutate(
      { farmId, ruleId: shownForm.ruleId, input: ruleInputOf(draft) },
      {
        onSuccess: saved => {
          closeForm()
          toast.show(saved.pending_approval ? t('Đã lưu luật, chờ chuyên gia bật') : t('Đã lưu luật'))
        },
      },
    )
  }

  const toggle = (rule: RecommendationRule) => {
    setTogglingId(rule._id)
    saveRule.mutate(
      { farmId, ruleId: rule._id, input: toggledRuleInput(rule) },
      {
        onSuccess: updated => toast.show(updated.active ? t('Đã bật luật') : t('Đã tắt luật')),
        onError: error => toast.show(getRuleErrorMessage(error)),
        onSettled: () => setTogglingId(null),
      },
    )
  }

  const renderList = () => {
    if (rulesQuery.isLoading || farmQuery.isLoading) {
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
    if (rulesQuery.isError || farmQuery.isError) {
      return <EmptyState message={t('Không tải được luật khuyến nghị')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (rules.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {canEdit ? t('Chưa có luật nào. Bấm + để viết luật đầu tiên.') : t('Chưa có luật nào')}
        </Text>
      )
    }
    return rules.map((rule, index) => {
      const effect = effectByRule.get(rule._id)
      const details = [
        describeRecommendationAction(rule.action),
        effect
          ? t('Đã mở {raised} · Chấp nhận {accepted} · Cải thiện {improved}/{measured}', {
              raised: effect.raised,
              accepted: effect.accepted,
              improved: effect.improved,
              measured: effect.measured,
            })
          : null,
        rule.pending_approval ? (canActivate ? t('Chủ trại đề xuất, chờ bạn bật') : t('Chờ chuyên gia bật')) : null,
      ].filter((line): line is string => Boolean(line))
      return (
        <ProfileRow
          key={rule._id}
          icon={LightbulbFilamentIcon}
          label={rule.name}
          caption={describeRuleCondition(rule)}
          details={details}
          onPress={canEditRule(rule) ? () => openForm(rule) : undefined}
          trailing={
            canActivate ? (
              <Switch
                value={rule.active}
                onValueChange={() => toggle(rule)}
                isPending={togglingId === rule._id}
                accessibilityLabel={
                  rule.active ? t('Tắt luật {name}', { name: rule.name }) : t('Bật luật {name}', { name: rule.name })
                }
              />
            ) : (
              <Text variant="small" color={palette.textSecondary}>
                {rule.active ? t('Bật') : t('Tắt')}
              </Text>
            )
          }
          hasDivider={index < rules.length - 1}
        />
      )
    })
  }

  const title = t('Luật khuyến nghị')
  const addButton = canEdit ? <IconButton icon={PlusIcon} label={t('Viết luật')} onPress={() => openForm()} /> : undefined

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        {/* Tên màn ở trên, tên farm ở dưới; thuộc từ 2 farm thì chạm để đổi farm */}
        <AppHeader
          onBack={goBack}
          leading={
            <HeaderPicker
              title={title}
              subtitle={farm?.name}
              onPress={farmQuery.hasMultipleFarms ? () => setFarmSheetOpen(true) : undefined}
              accessibilityLabel={farm ? t('{title}, {farm}', { title, farm: farm.name }) : title}
            />
          }
          right={addButton}
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={palette.textSecondary}
              colors={[palette.text]}
            />
          }
        >
          <Card>{renderList()}</Card>
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Luật đang bật được xét mỗi ngày sau đánh giá sức khỏe của nhà. Thoả điều kiện thì mở một khuyến nghị cho chủ trại; hiệu quả đo sau 7 ngày kể từ khi chấp nhận.',
            )}
          </Text>
        </ScrollView>
      </View>
      {shownForm && (
        <RuleFormSheet
          key={shownForm.key}
          visible
          initialDraft={shownForm.draft}
          isEditing={Boolean(shownForm.ruleId)}
          isSaving={saveRule.isPending}
          error={saveRule.error ? getRuleErrorMessage(saveRule.error) : null}
          awaitsExpert={awaitsExpert}
          onSave={save}
          onClose={closeForm}
        />
      )}
      <OptionSheet
        visible={isFarmSheetOpen}
        title={t('Chọn trang trại')}
        options={farmQuery.farms.map(item => ({ id: item._id, label: item.name }))}
        selectedId={farm?._id}
        onSelect={nextFarmId => {
          setFarmSheetOpen(false)
          setPickedFarmId(nextFarmId)
          rememberFarm(nextFarmId)
        }}
        onClose={() => setFarmSheetOpen(false)}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
})
