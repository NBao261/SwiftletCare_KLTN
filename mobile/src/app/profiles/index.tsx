import { useState } from 'react'
import { Alert as NativeAlert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ClipboardTextIcon, PlusIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { ActionPill } from '@/components/common/ActionPill'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { ApplyProfileSheet } from '@/components/profile-config/ApplyProfileSheet'
import { ProfileDetailSheet } from '@/components/profile-config/ProfileDetailSheet'
import { ProfileFormSheet } from '@/components/profile-config/ProfileFormSheet'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useApplyConfigProfile } from '@/hooks/config-profile/useApplyConfigProfile'
import { useConfigProfile } from '@/hooks/config-profile/useConfigProfile'
import { useConfigProfiles } from '@/hooks/config-profile/useConfigProfiles'
import { useConfigProfilesOfFarms } from '@/hooks/config-profile/useConfigProfilesOfFarms'
import { useDecideConfigProfile } from '@/hooks/config-profile/useDecideConfigProfile'
import { useSaveConfigProfile } from '@/hooks/config-profile/useSaveConfigProfile'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useAuthStore } from '@/stores/authStore'
import type { ConfigProfile, ConfigProfileStatus } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'
import { getExpertOwnedNote } from '@/utils/settingsSection.utils'
import {
  createProfileDraft,
  getConfigProfileStatusLabel,
  getProfileGroups,
  profileInputOf,
  type ProfileDraft,
} from '@/utils/profile.utils'

type ProfileFilter = 'all' | ConfigProfileStatus
const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 72

// Câu lỗi của thao tác trên hồ sơ: 409 là hồ sơ vừa đổi trạng thái (danh sách đã tải lại), 400 là giá trị hoặc nhà không hợp lệ
function getProfileErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    409: t('Hồ sơ vừa đổi trạng thái, hãy xem lại'),
    400: t('Có giá trị ngoài khoảng, hoặc nhà không thuộc trang trại này'),
  })
}

/** Hồ sơ cấu hình của trang trại (EXPERT-FR-014, 015): bộ ngưỡng, hệ số, tham số phát hiện và lịch loa mẫu để áp cho nhiều nhà cùng
 * lúc. Chỉ chuyên gia soạn bản nháp (soạn nhanh bằng "Lấy giá trị từ khu vực…"), ở mọi farm (BR-22, Report 3 4.10.0);
 * chỉ chuyên gia duyệt và lưu trữ; chỉ chủ
 * trại áp hồ sơ đã duyệt cho các nhà. Bản nháp chờ duyệt có nút "Duyệt" ngay trên dòng với chuyên gia. Mở từ thẻ "Chuyên môn của
 * trang trại" (tab Trang trại của chuyên gia), Cài đặt farm (chủ trại), hàng việc chờ và thông báo config_profile (?profileId) */
export default function ConfigProfilesScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const params = useLocalSearchParams<{ farmId?: string; profileId?: string; status?: string }>()
  const [filter, setFilter] = useState<ProfileFilter>(params.status === 'DRAFT' ? 'DRAFT' : 'all')
  const [pickedFarmId, setPickedFarmId] = useState<string | undefined>(params.farmId)
  const { rememberFarm } = useRememberFarmChoice()
  const [isFarmSheetOpen, setFarmSheetOpen] = useState(false)
  const farmQuery = useCurrentFarm(pickedFarmId)
  const farm = farmQuery.farm
  const farmId = farm?._id ?? ''
  // Phạm vi: farm đang xem, hoặc thư viện hồ sơ của mọi farm (mặc định khi thuộc từ 2 farm, để soạn một lần dùng nhiều farm)
  const [isLibrary, setLibrary] = useState(true)
  const showsLibrary = isLibrary && farmQuery.hasMultipleFarms
  const status = filter === 'all' ? undefined : filter
  const farmProfilesQuery = useConfigProfiles(farmId, status)
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(farmProfilesQuery, !showsLibrary)
  const libraryQuery = useConfigProfilesOfFarms(
    farmQuery.farms.map(item => item._id),
    status,
    showsLibrary,
  )
  const profilesQuery = showsLibrary
    ? {
        isLoading: libraryQuery.isLoading,
        isError: libraryQuery.isError,
        refetch: libraryQuery.refetch,
        hasNextPage: false,
        isFetchingNextPage: false,
        fetchNextPage: () => undefined,
      }
    : farmProfilesQuery
  const profiles = showsLibrary ? libraryQuery.profiles : (farmProfilesQuery.data?.pages.flatMap(page => page.data) ?? [])
  const farmNameById = new Map(farmQuery.farms.map(item => [item._id, item.name]))
  const directory = useZoneDirectory()
  // Hồ sơ đang mở trong sheet chi tiết: mở từ thông báo thì đọc thẳng hồ sơ đó
  const [openedId, setOpenedId] = useState<string | null>(params.profileId ?? null)
  const openedQuery = useConfigProfile(openedId ?? undefined)
  const opened = profiles.find(profile => profile._id === openedId) ?? openedQuery.data ?? null
  const currentFarmHasExpert = useFarmHasExpert(farmId)
  const openedFarmHasExpert = useFarmHasExpert(opened?.farm_id ?? '')
  // Form soạn: null đóng; key mới mỗi lần mở để form bắt đầu từ bản nháp mới
  // profileId: sửa bản nháp đó; replacesId: bản mới thay một hồ sơ đã duyệt (chuyên gia duyệt xong thì lưu trữ bản cũ)
  const [form, setForm] = useState<{ draft: ProfileDraft; profileId?: string; replacesId?: string; key: number } | null>(null)
  const [applyTarget, setApplyTarget] = useState<{ profile: ConfigProfile; key: number } | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const saveProfile = useSaveConfigProfile()
  const decideProfile = useDecideConfigProfile()
  const applyProfile = useApplyConfigProfile()

  const canView = canPerform(user, 'viewConfigProfiles')
  // Soạn, sửa bản nháp: chỉ chuyên gia, ở mọi farm (BR-22, Report 3 4.10.0, backend 403 với chủ trại)
  const canEdit = canPerform(user, 'editConfigProfileDraft', { farmHasExpert: currentFarmHasExpert })
  const canEditOpened = canPerform(user, 'editConfigProfileDraft', { farmHasExpert: openedFarmHasExpert })
  const lockedNote = getExpertOwnedNote(user?.role, currentFarmHasExpert)
  const canDecide = canPerform(user, 'decideConfigProfile')
  const canApply = canPerform(user, 'applyConfigProfile')
  if (!canView) return <Redirect href="/(tabs)/home" />

  const houses = [...directory.houseById.values()].filter(house => house.farm_id === farmId)
  const retry = () => (farm ? profilesQuery.refetch() : farmQuery.refetch())

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await retry()
    } finally {
      setRefreshing(false)
    }
  }

  // Mở form: sửa bản nháp, soạn mới, hoặc "Sửa thành bản mới" từ hồ sơ đã duyệt (backend không cho sửa hồ sơ đã duyệt)
  const openForm = (profile?: ConfigProfile, mode: 'edit' | 'replace' = 'edit') => {
    saveProfile.reset()
    setOpenedId(null)
    setForm(current => ({
      draft: createProfileDraft(profile),
      profileId: mode === 'edit' ? profile?._id : undefined,
      replacesId: mode === 'replace' ? profile?._id : undefined,
      key: (current?.key ?? 0) + 1,
    }))
  }

  // Chuyên gia lưu là duyệt luôn (user, 01/12/2026: chuyên gia tự soạn thì không cần thêm bước duyệt); bản mới thay hồ sơ đã duyệt
  // thì lưu trữ bản cũ sau khi duyệt. Chủ trại lưu thì thành bản nháp chờ chuyên gia
  const finishSave = (profile: ConfigProfile, replacesId?: string) => {
    setOpenedId(profile._id)
    if (!canDecide || profile.status !== 'DRAFT') {
      toast.show(t('Đã lưu bản nháp. Chuyên gia duyệt rồi bạn mới áp được.'))
      return
    }
    decideProfile.mutate(
      { profileId: profile._id, decision: 'approve' },
      {
        onSuccess: () => {
          if (!replacesId) {
            toast.show(t('Đã lưu và duyệt hồ sơ'))
            return
          }
          // Câu "bản cũ đã lưu trữ" chỉ hiện khi lưu trữ xong thật; hỏng thì nói rõ bản mới đã duyệt, bản cũ cần lưu trữ lại
          decideProfile.mutate(
            { profileId: replacesId, decision: 'archive' },
            {
              onSuccess: () => toast.show(t('Đã lưu và duyệt bản mới, bản cũ đã lưu trữ')),
              onError: () => toast.show(t('Đã duyệt bản mới nhưng chưa lưu trữ được bản cũ. Thử lưu trữ lại bản cũ.')),
            },
          )
        },
        // Bản nháp đã lưu nhưng duyệt hỏng: báo lý do, bản nháp vẫn mở để duyệt lại
        onError: error => toast.show(getProfileErrorMessage(error)),
      },
    )
  }

  const save = (draft: ProfileDraft) => {
    if (!form) return
    const replacesId = form.replacesId
    saveProfile.mutate(
      { farmId, profileId: form.profileId, input: profileInputOf(draft) },
      {
        onSuccess: profile => {
          setForm(null)
          finishSave(profile, replacesId)
        },
      },
    )
  }

  // Dùng hồ sơ của farm khác cho farm đang xem: chép nội dung thành hồ sơ của farm này (chuyên gia chép thì duyệt luôn)
  const copyToCurrentFarm = (profile: ConfigProfile) => {
    saveProfile.mutate(
      { farmId, input: profileInputOf(createProfileDraft(profile)) },
      { onSuccess: copied => finishSave(copied), onError: error => toast.show(getProfileErrorMessage(error)) },
    )
  }

  const decide = (profile: ConfigProfile, decision: 'approve' | 'archive') => {
    const run = () =>
      decideProfile.mutate(
        { profileId: profile._id, decision },
        {
          onSuccess: () => toast.show(decision === 'approve' ? t('Đã duyệt hồ sơ, chủ trại sẽ được báo') : t('Đã lưu trữ hồ sơ')),
        },
      )
    if (decision === 'approve') {
      run()
      return
    }
    NativeAlert.alert(t('Lưu trữ hồ sơ?'), t('Hồ sơ đã lưu trữ không áp được nữa.'), [
      { text: t('Huỷ'), style: 'cancel' },
      { text: t('Lưu trữ'), style: 'destructive', onPress: run },
    ])
  }

  const apply = (houseIds: string[]) => {
    if (!applyTarget) return
    applyProfile.mutate(
      { profileId: applyTarget.profile._id, houseIds },
      {
        onSuccess: result => {
          setApplyTarget(null)
          toast.show(t('Đã áp hồ sơ cho {count} khu vực, đang gửi xuống bộ điều khiển', { count: result.zones.length }))
        },
      },
    )
  }

  const renderList = () => {
    if (profilesQuery.isLoading || farmQuery.isLoading) {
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
    if (profilesQuery.isError || farmQuery.isError) {
      return <EmptyState message={t('Không tải được hồ sơ cấu hình')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (profiles.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {filter === 'DRAFT' ? t('Không có bản nháp nào chờ duyệt') : t('Chưa có hồ sơ nào. Bấm + để soạn hồ sơ đầu tiên.')}
        </Text>
      )
    }
    return profiles.map((profile, index) => {
      const groupCount = getProfileGroups(profile).length
      const isAwaitingYou = profile.status === 'DRAFT' && canDecide
      return (
        <ProfileRow
          key={profile._id}
          icon={ClipboardTextIcon}
          label={profile.name}
          // Ghi rõ farm của hồ sơ để biết hồ sơ đó soạn cho đâu
          caption={[
            farmNameById.get(profile.farm_id) ?? '_',
            getConfigProfileStatusLabel(profile.status),
            t('{count} nhóm', { count: groupCount }),
          ].join(' · ')}
          details={[formatDateTime(profile.updated_at)]}
          onPress={() => setOpenedId(profile._id)}
          trailing={
            isAwaitingYou ? <ActionPill label={t('Duyệt')} tone="pending" onPress={() => setOpenedId(profile._id)} /> : undefined
          }
          hasDivider={index < profiles.length - 1}
        />
      )
    })
  }

  const title = t('Hồ sơ cấu hình')
  const addButton = canEdit ? <IconButton icon={PlusIcon} label={t('Soạn hồ sơ')} onPress={() => openForm()} /> : undefined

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
          {farmQuery.hasMultipleFarms && (
            <ChoiceChips
              isFullBleed
              options={[
                { id: 'library', label: t('Mọi trang trại') },
                { id: 'farm', label: t('Trang trại này') },
              ]}
              selectedId={showsLibrary ? 'library' : 'farm'}
              onSelect={id => setLibrary(id === 'library')}
              accessibilityLabel={t('Chọn phạm vi hồ sơ')}
            />
          )}
          <ChoiceChips<ProfileFilter>
            isFullBleed
            options={[
              { id: 'all', label: t('Tất cả') },
              { id: 'DRAFT', label: getConfigProfileStatusLabel('DRAFT') },
              { id: 'APPROVED', label: getConfigProfileStatusLabel('APPROVED') },
              { id: 'ARCHIVED', label: getConfigProfileStatusLabel('ARCHIVED') },
            ]}
            selectedId={filter}
            onSelect={setFilter}
            accessibilityLabel={t('Lọc hồ sơ theo trạng thái')}
          />
          <Card>{renderList()}</Card>
          {lockedNote && (
            <Text variant="small" color={palette.textSecondary}>
              {lockedNote}
            </Text>
          )}
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Hồ sơ là bộ ngưỡng, hệ số và tham số mẫu. Bản nháp cần chuyên gia duyệt; hồ sơ đã duyệt thì chủ trại áp cho nhiều nhà một lần.',
            )}
          </Text>
        </ScrollView>
      </View>
      <ProfileDetailSheet
        profile={form || applyTarget ? null : opened}
        canEdit={canEditOpened}
        canDecide={canDecide}
        canApply={canApply}
        isDeciding={decideProfile.isPending}
        error={decideProfile.error ? getProfileErrorMessage(decideProfile.error) : null}
        farmName={opened ? (farmNameById.get(opened.farm_id) ?? '_') : '_'}
        currentFarmName={farm?.name ?? null}
        isOtherFarm={Boolean(opened && farm && opened.farm_id !== farm._id)}
        onEdit={() => opened && openForm(opened)}
        onReplace={() => opened && openForm(opened, 'replace')}
        onCopyToCurrentFarm={() => opened && copyToCurrentFarm(opened)}
        onApprove={() => opened && decide(opened, 'approve')}
        onArchive={() => opened && decide(opened, 'archive')}
        onApply={() => {
          if (!opened) return
          applyProfile.reset()
          setApplyTarget(current => ({ profile: opened, key: (current?.key ?? 0) + 1 }))
        }}
        onClose={() => {
          decideProfile.reset()
          setOpenedId(null)
        }}
      />
      {form && (
        <ProfileFormSheet
          key={form.key}
          visible
          farmId={farmId}
          initialDraft={form.draft}
          isEditing={Boolean(form.profileId)}
          saveLabel={canDecide ? t('Lưu và duyệt') : t('Lưu bản nháp')}
          isSaving={saveProfile.isPending}
          error={saveProfile.error ? getProfileErrorMessage(saveProfile.error) : null}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
      {applyTarget && (
        <ApplyProfileSheet
          key={applyTarget.key}
          visible
          profileName={applyTarget.profile.name}
          houses={houses}
          isApplying={applyProfile.isPending}
          error={applyProfile.error ? getProfileErrorMessage(applyProfile.error) : null}
          onApply={apply}
          onClose={() => setApplyTarget(null)}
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
