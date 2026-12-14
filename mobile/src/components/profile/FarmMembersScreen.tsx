import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { CrownIcon, EnvelopeSimpleIcon, UserIcon, UserMinusIcon, UsersIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { HomeSection } from '@/components/home/HomeSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { InviteMemberSheet } from '@/components/profile/InviteMemberSheet'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useRemoveFarmMember } from '@/hooks/farm/useRemoveFarmMember'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePendingInvitations } from '@/hooks/profile/usePendingInvitations'
import { useNow } from '@/hooks/time/useNow'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { FarmMember } from '@/types'
import { getDaysLeft, getInvitedRoleLabel, getMemberRoleLabel, sortMembers, summarizeMembers } from '@/utils/account.utils'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { formatDate } from '@/utils/date.utils'
import { farmHasExpert } from '@/utils/farm.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const HOUR_MS = 60 * 60 * 1000

interface FarmMembersScreenProps {
  // Mở từ Cài đặt trang trại: chỉ xem farm đó, không có hàng chip đổi farm
  isFarmFixed?: boolean
}

/**
 * Thành viên farm (AUTH-FR-005, EXPERT-FR-001, §6.4): Farm Owner xem chủ chính, đồng sở hữu, chuyên gia;
 * chỉ Primary Owner mời và gỡ. Khoá tài khoản là việc của Administrator (AUTH-FR-011), không có ở đây.
 * Hai lối vào: Tài khoản › Thành viên farm, và khối "Chuyên gia của farm" ở Cài đặt trang trại (route trong tab Trang trại,
 * để ‹ quay về đúng trang cài đặt đó)
 */
export function FarmMembersScreen({ isFarmFixed = false }: FarmMembersScreenProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const current = useCurrentFarm()
  // Mở từ Cài đặt trang trại: farmId của farm đó
  const { farmId: requestedFarmId } = useLocalSearchParams<{ farmId?: string }>()
  const returnBack = useReturnBack()
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null)
  // Farm chọn ở đây thành farm mở mặc định lần sau
  const { rememberFarm } = useRememberFarmChoice()
  const linkedFarmId = current.farms.some(item => item._id === requestedFarmId) ? requestedFarmId : undefined
  const farmId = selectedFarmId ?? linkedFarmId ?? current.farm?._id ?? ''
  const detailQuery = useFarmDetail(farmId)
  const removeMember = useRemoveFarmMember(farmId)
  const toast = useToastMessage()
  // Số ngày còn lại của lời mời: cập nhật mỗi giờ là đủ
  const now = useNow(HOUR_MS)
  const [isInviteOpen, setInviteOpen] = useState(false)
  // Mỗi lần mở sheet mời là một sheet mới, không giữ email cũ
  const [inviteSheetKey, setInviteSheetKey] = useState(0)

  const farm = detailQuery.data?.data ?? current.farms.find(item => item._id === farmId) ?? null
  const isPrimaryOwner = Boolean(farm && user && farm.owner_id === user._id)
  const invitationsQuery = usePendingInvitations(farmId, isPrimaryOwner)
  const canManage = canPerform(user, 'manageFarmMembers', { isPrimaryOwner })
  // Theo has_active_expert của GET /farms như tab Trang trại (GET /farms/{id} không có cờ này); chưa có danh sách thì đếm thành viên
  const hasExpert = useFarmHasExpert(farmId) ?? (farm ? farmHasExpert(farm) : false)

  if (!canPerform(user, 'viewFarmMembers')) return <Redirect href="/(tabs)/profile" />

  const confirmRemove = (member: FarmMember) => {
    const name = member.full_name || member.email || t('thành viên này')
    Alert.alert(t('Gỡ thành viên'), t('Gỡ {name} khỏi {farm}? Người này không xem được farm nữa.', { name, farm: farm?.name ?? '' }), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Gỡ'),
        style: 'destructive',
        onPress: () =>
          removeMember.mutate(member.user_id, {
            onSuccess: () => toast.show(t('Đã gỡ {name}', { name })),
            onError: error =>
              toast.show(
                getSettingsErrorMessage(error, {
                  400: t('Không gỡ được chủ chính của farm'),
                  403: t('Chỉ chủ chính của farm mới gỡ được thành viên'),
                }),
              ),
          }),
      },
    ])
  }

  const renderMembers = () => {
    if (detailQuery.isLoading) {
      return (
        <View style={styles.list} accessibilityLabel={t('Đang tải')}>
          {[0, 1, 2].map(index => (
            <Skeleton key={index} width="100%" height={56} radius={Radius.md} />
          ))}
        </View>
      )
    }
    if (detailQuery.isError || !farm) {
      return <EmptyState message={t('Không tải được danh sách thành viên')} actionLabel={t('Thử lại')} onAction={() => detailQuery.refetch()} />
    }
    const members = sortMembers(farm.members, farm.owner_id)
    return (
      <Card style={styles.listCard}>
        {/* Tổng theo nhóm, tự cập nhật khi mời / gỡ; danh sách đã xếp chủ chính → đồng sở hữu → chuyên gia → kỹ thuật viên */}
        <Text variant="small" color={palette.textSecondary} style={styles.summary}>
          {summarizeMembers(farm.members, farm.owner_id)}
        </Text>
        {members.map((member, index) => {
          const isOwner = member.is_primary || member.user_id === farm.owner_id
          const isSelf = member.user_id === user?._id
          const canRemove = canManage && !isOwner && !isSelf
          return (
            <ProfileRow
              key={member.user_id}
              icon={isOwner ? CrownIcon : UserIcon}
              label={`${member.full_name || member.email || '_'}${isSelf ? ` (${t('bạn')})` : ''}`}
              caption={`${getMemberRoleLabel(member, farm.owner_id)} · ${t('Từ {date}', { date: formatDate(member.joined_at) })}`}
              hasDivider={index < members.length - 1}
              trailing={
                canRemove ? (
                  <IconButton
                    icon={UserMinusIcon}
                    label={t('Gỡ {name}', { name: member.full_name || member.email || '' })}
                    color={palette.alert}
                    // Đang gỡ thì khoá nút (IconButton không có onPress là bị khoá)
                    onPress={removeMember.isPending ? undefined : () => confirmRemove(member)}
                  />
                ) : undefined
              }
            />
          )
        })}
      </Card>
    )
  }

  const renderInvitations = () => {
    // Backend chỉ trả lời mời cho chủ chính (AUTH-FR-005); đồng sở hữu chỉ thấy thành viên
    if (!isPrimaryOwner) return <EmptyState message={t('Chỉ chủ chính của farm xem được lời mời')} />
    const invitations = invitationsQuery.data ?? []
    if (invitationsQuery.isLoading) return <Skeleton width="100%" height={56} radius={Radius.md} />
    if (invitationsQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được lời mời')}
          actionLabel={t('Thử lại')}
          onAction={() => invitationsQuery.refetch()}
        />
      )
    }
    if (invitations.length === 0) return <EmptyState message={t('Không có lời mời nào đang chờ')} />
    return (
      <Card style={styles.listCard}>
        {invitations.map((invitation, index) => (
          <ProfileRow
            key={invitation._id}
            icon={EnvelopeSimpleIcon}
            label={invitation.invited_email}
            caption={`${getInvitedRoleLabel(invitation.invited_role)} · ${t('còn {days} ngày', {
              days: getDaysLeft(invitation.expires_at, now),
            })}`}
            hasDivider={index < invitations.length - 1}
          />
        ))}
      </Card>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        title={t('Thành viên farm')}
        onBack={returnBack ?? (() => router.back())}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.lg + TAB_BAR_OVERLAP }]}
      >
        {/* Thuộc từ 2 farm: hàng chip tên farm (cùng kiểu tab Trang trại), chạm chip đổi farm ngay; 1 farm thì chỉ ghi tên farm */}
        {current.hasMultipleFarms && !isFarmFixed ? (
          <ChoiceChips
            isFullBleed
            options={current.farms.map(item => ({ id: item._id, label: item.name }))}
            selectedId={farmId || null}
            onSelect={id => {
              setSelectedFarmId(id)
              rememberFarm(id)
            }}
            accessibilityLabel={t('Chọn farm, đang xem {farm}', { farm: farm?.name ?? '' })}
          />
        ) : (
          <Text variant="heading" numberOfLines={1} accessibilityRole="header">
            {farm?.name ?? '_'}
          </Text>
        )}

        {/* Farm chưa có chuyên gia thì tham số giữ nguyên, chủ trại chỉ kết luận cảnh báo suy luận (BR-22); gợi ý mời chuyên gia */}
        {farm && !hasExpert && (
          <Card style={styles.hint}>
            <View style={[styles.hintIcon, { backgroundColor: palette.surfaceStrong }]}>
              <UsersIcon size={20} color={palette.text} />
            </View>
            <View style={styles.hintText}>
              <Text variant="body" weight="medium">
                {t('Farm chưa có chuyên gia')}
              </Text>
              <Text variant="small" color={palette.textSecondary}>
                {t('Khi chưa có chuyên gia, tham số giữ nguyên và chủ trại kết luận cảnh báo suy luận. Mời chuyên gia để chỉnh tham số và kiểm chứng cảnh báo.')}
              </Text>
            </View>
          </Card>
        )}

        <HomeSection title={farm ? t('Thành viên ({count})', { count: farm.members.length }) : t('Thành viên')}>
          {renderMembers()}
        </HomeSection>
        <HomeSection
          title={
            invitationsQuery.data
              ? t('Lời mời đang chờ ({count})', { count: invitationsQuery.data.length })
              : t('Lời mời đang chờ')
          }
        >
          {renderInvitations()}
        </HomeSection>

        {canManage ? (
          <Button
            label={t('Mời thành viên')}
            onPress={() => {
              setInviteSheetKey(key => key + 1)
              setInviteOpen(true)
            }}
          />
        ) : (
          <Text variant="small" color={palette.textSecondary} center>
            {t('Chỉ chủ chính của farm mới mời và gỡ được thành viên.')}
          </Text>
        )}
      </ScrollView>

      {farm && (
        <InviteMemberSheet
          key={inviteSheetKey}
          visible={isInviteOpen}
          farmId={farm._id}
          farmName={farm.name}
          defaultRole={hasExpert ? 'FARM_OWNER' : 'DOMAIN_EXPERT'}
          onInvited={email => {
            setInviteOpen(false)
            toast.show(t('Đã gửi lời mời tới {email}', { email }))
          }}
          onClose={() => setInviteOpen(false)}
        />
      )}
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </View>
  )
}

const HINT_ICON_SIZE = 40

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.xl },
  list: { gap: Spacing.sm },
  listCard: { paddingVertical: Spacing.xs },
  summary: { paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  hintIcon: {
    width: HINT_ICON_SIZE,
    height: HINT_ICON_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: { flex: 1, gap: Spacing.xs },
})
