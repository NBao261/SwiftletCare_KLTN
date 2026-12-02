import { router } from 'expo-router'
import { ClipboardTextIcon, LightbulbFilamentIcon } from 'phosphor-react-native'
import { HomeSection } from '@/components/home/HomeSection'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Card } from '@/components/ui/card'
import { Spacing } from '@/constants/theme'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { useAuthStore } from '@/stores/authStore'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

interface FarmExpertiseCardProps {
  farmId: string
  // Trong sheet: sheet tự vẽ tiêu đề lớn nên bỏ tiêu đề nhỏ của thẻ
  hidesTitle?: boolean
}

// Thẻ "Chuyên môn của trang trại" (01/12/2026): lối vào hồ sơ cấu hình và luật khuyến nghị, hai thứ thuộc cả farm, không thuộc nhà nào.
// Chuyên gia thấy số việc chờ mình ngay trên dòng (bản nháp chờ duyệt, luật chờ bật; cùng số với Trang chủ). Ở đầu tab Trang trại của
// chuyên gia và trong Cài đặt farm của chủ trại; role không xem được thì không hiện
export function FarmExpertiseCard({ farmId, hidesTitle = false }: FarmExpertiseCardProps) {
  const user = useAuthStore(state => state.user)
  const pendingWork = usePendingWork()
  const canViewProfiles = canPerform(user, 'viewConfigProfiles')
  const canViewRules = canPerform(user, 'viewRecommendationRules')
  if (!canViewProfiles && !canViewRules) return null
  const totals = pendingWork.summarize({ farmId, isFarmLevel: true }).totalsByKind
  const draftCount = totals.get('profile_draft') ?? 0
  const ruleCount = totals.get('recommendation_rule') ?? 0

  const card = (
    <Card style={{ paddingVertical: Spacing.xs }}>
      {canViewProfiles && (
        <ProfileRow
          icon={ClipboardTextIcon}
          label={t('Hồ sơ cấu hình')}
          caption={
            draftCount > 0 ? t('● {count} bản nháp chờ duyệt', { count: draftCount }) : t('Bộ cấu hình mẫu để áp cho nhiều nhà')
          }
          onPress={() =>
            router.push({ pathname: '/profiles', params: { farmId, ...(draftCount > 0 ? { status: 'DRAFT' } : {}) } })
          }
          hasDivider={canViewRules}
        />
      )}
      {canViewRules && (
        <ProfileRow
          icon={LightbulbFilamentIcon}
          label={t('Luật khuyến nghị')}
          caption={ruleCount > 0 ? t('● {count} luật chờ bật', { count: ruleCount }) : t('Điều kiện mở khuyến nghị cho các nhà')}
          onPress={() => router.push({ pathname: '/recommendation-rules', params: { farmId } })}
        />
      )}
    </Card>
  )

  if (hidesTitle) return card
  return (
    <HomeSection title={t('Chuyên môn của trang trại')} isCompact>
      {card}
    </HomeSection>
  )
}
