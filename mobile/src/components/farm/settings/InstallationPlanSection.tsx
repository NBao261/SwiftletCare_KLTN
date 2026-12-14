import { router } from 'expo-router'
import { PackageIcon } from 'phosphor-react-native'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House } from '@/types'
import { getPlanProgress, getPlanStatusLabel, splitPlans } from '@/utils/installationPlan.utils'
import { t } from '@/utils/i18n.utils'

// Mục này không sửa tại chỗ nên không thuộc danh sách mục có quyền sửa (settingsSection.utils), chỉ cần id mở / thu riêng
const SECTION_ID = 'installation-plan'
const SKELETON_HEIGHT = 48

interface InstallationPlanSectionProps {
  house: House
  editor: SectionEditor
}

// Mục "Kế hoạch lắp đặt" ở tab Nhà của Cài đặt nhà (FARM-FR-016…021, như thẻ ở trang nhà của web): kế hoạch đang mở thì tóm tắt
// trạng thái và số máy đã nhận, chưa có thì mời lập; nút mở trang kế hoạch, nơi làm mọi bước
export function InstallationPlanSection({ house, editor }: InstallationPlanSectionProps) {
  const palette = usePalette()
  const plansQuery = useInstallationPlans(house._id)
  const openPlan = splitPlans(plansQuery.data ?? []).open
  const progress = openPlan ? getPlanProgress(openPlan) : null
  const openPage = () => router.push({ pathname: '/installation/[houseId]', params: { houseId: house._id } })
  // "Lập kế hoạch": mở trang kế hoạch với form lập kế hoạch mở sẵn
  const openNewPlan = () => router.push({ pathname: '/installation/[houseId]', params: { houseId: house._id, create: '1' } })

  const renderBody = () => {
    if (plansQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (plansQuery.isError) {
      return (
        <>
          <Text variant="small" color={palette.textSecondary}>
            {t('Không tải được kế hoạch lắp đặt')}
          </Text>
          <Button variant="outline" size="sm" label={t('Thử lại')} onPress={() => plansQuery.refetch()} />
        </>
      )
    }
    if (openPlan && progress) {
      return (
        <>
          <Text variant="small" color={palette.textSecondary}>
            {t('Đã nhận {received}/{total} thiết bị · {commissioned} đang vận hành', progress)}
          </Text>
          <Button variant="outline" size="sm" label={t('Mở kế hoạch lắp đặt')} onPress={openPage} />
        </>
      )
    }
    return (
      <>
        <Text variant="small" color={palette.textSecondary}>
          {t('Lập kế hoạch các thiết bị cần lắp cho nhà; Quản trị viên cấp thiết bị theo kế hoạch.')}
        </Text>
        <Button variant="outline" size="sm" label={t('Lập kế hoạch')} onPress={openNewPlan} />
      </>
    )
  }

  return (
    <SettingsSection
      icon={PackageIcon}
      title={t('Kế hoạch lắp đặt')}
      subtitle={openPlan ? getPlanStatusLabel(openPlan.status) : t('Chưa có kế hoạch đang mở')}
      scopeLabel={t('Nhà')}
      isExpanded={editor.isExpanded(SECTION_ID)}
      onToggle={() => editor.toggle(SECTION_ID)}
    >
      {renderBody()}
    </SettingsSection>
  )
}
