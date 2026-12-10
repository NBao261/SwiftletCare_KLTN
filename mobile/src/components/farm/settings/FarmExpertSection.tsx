import { router } from 'expo-router'
import { GraduationCapIcon } from 'phosphor-react-native'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_ID = 'farm-expert'
const SKELETON_HEIGHT = 56

interface FarmExpertSectionProps {
  farmId: string
  editor: SectionEditor
}

// Chuyên gia của farm (EXPERT-FR-001): chuyên gia làm việc trên cả farm, không giao theo nhà như kỹ thuật viên. Mục chỉ để xem
// ai đang phụ trách; mời, gỡ ở trang Thành viên farm. Chỉ chuyên gia chỉnh tham số; farm chưa có chuyên gia thì
// tham số giữ nguyên và chủ trại kết luận cảnh báo suy luận (BR-22, Report 3 4.10.0)
export function FarmExpertSection({ farmId, editor }: FarmExpertSectionProps) {
  const palette = usePalette()
  // GET /farms/{id} mới có tên và email thành viên
  const farmQuery = useFarmDetail(farmId)
  const hasActiveExpert = useFarmHasExpert(farmId)
  const experts = (farmQuery.data?.data.members ?? []).filter(member => member.role === 'DOMAIN_EXPERT')
  // has_active_expert không đếm chuyên gia bị khoá tài khoản: còn tên trong danh sách nhưng farm coi như chưa có chuyên gia
  const isExpertLocked = experts.length > 0 && hasActiveExpert === false

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (farmQuery.isError || !farmQuery.data) {
      return (
        <>
          <Text variant="small" color={palette.textSecondary}>
            {t('Không tải được danh sách thành viên')}
          </Text>
          <Button variant="outline" size="sm" label={t('Thử lại')} onPress={() => farmQuery.refetch()} />
        </>
      )
    }
    return (
      <>
        <Text variant="small" color={palette.textSecondary}>
          {t('Chuyên gia làm việc trên mọi nhà của farm: kiểm chứng cảnh báo, chỉnh ngưỡng và tham số, viết kết luận.')}
        </Text>
        <SettingsList isEmpty={experts.length === 0} emptyText={t('Farm chưa có chuyên gia: tham số giữ nguyên, bạn kết luận cảnh báo suy luận.')}>
          {experts.map((expert, index) => (
            <SettingsListRow
              key={expert.user_id}
              title={expert.full_name || expert.email || '_'}
              caption={[expert.full_name ? expert.email : undefined, t('Từ {date}', { date: formatDate(expert.joined_at) })]
                .filter(Boolean)
                .join(' · ')}
              hasDivider={index < experts.length - 1}
            />
          ))}
        </SettingsList>
        {isExpertLocked && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Tài khoản chuyên gia đang bị khoá: tham số giữ nguyên, bạn kết luận cảnh báo suy luận tới khi tài khoản được mở lại.')}
          </Text>
        )}
        <Button
          label={t('Quản lý thành viên')}
          variant="outline"
          size="sm"
          onPress={() => router.push({ pathname: '/(tabs)/farms/farm-members', params: { farmId } })}
        />
      </>
    )
  }

  const subtitle =
    experts.length === 0 ? t('Chưa có chuyên gia') : experts.map(expert => expert.full_name || expert.email || '_').join(', ')

  return (
    <SettingsSection
      icon={GraduationCapIcon}
      title={t('Chuyên gia của farm')}
      subtitle={farmQuery.data ? subtitle : undefined}
      scopeLabel={t('Trang trại')}
      isExpanded={editor.isExpanded(SECTION_ID)}
      onToggle={() => editor.toggle(SECTION_ID)}
    >
      {renderBody()}
    </SettingsSection>
  )
}
