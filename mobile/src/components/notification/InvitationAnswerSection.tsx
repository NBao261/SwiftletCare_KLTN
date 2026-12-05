import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowRightIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useReceivedInvitations } from '@/hooks/profile/useReceivedInvitations'
import { type InvitationAnswer, useRespondInvitation } from '@/hooks/profile/useRespondInvitation'
import { usePalette } from '@/hooks/theme/usePalette'
import { getInvitedRoleLabel } from '@/utils/account.utils'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { formatDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

const SECTION_SKELETON_HEIGHT = 96

interface InvitationAnswerSectionProps {
  // ref.id của thông báo: _id của lời mời
  invitationId: string
  onDone: (message: string) => void
}

// Lời mời đã trả lời trên trang này: giữ tên farm để báo kết quả, vì lời mời không còn trong danh sách đang chờ
interface AnsweredInvitation {
  answer: InvitationAnswer
  farmId: string
  farmName: string
}

/** Trả lời lời mời vào farm ngay trên trang chi tiết thông báo (AUTH-FR-010), như trang lời mời của web: farm, vai trò, hạn, rồi
 * [Từ chối] · [Chấp nhận]. Lời mời đã trả lời (kể cả qua thư), hết hạn hoặc farm đã xoá thì không còn trong GET /invitations/received */
export function InvitationAnswerSection({ invitationId, onDone }: InvitationAnswerSectionProps) {
  const palette = usePalette()
  const invitationsQuery = useReceivedInvitations(true)
  const respond = useRespondInvitation()
  const [answered, setAnswered] = useState<AnsweredInvitation | null>(null)
  const [pendingAnswer, setPendingAnswer] = useState<InvitationAnswer | null>(null)

  if (answered) {
    return (
      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {answered.answer === 'accept'
            ? t('Bạn đã tham gia {farm}', { farm: answered.farmName })
            : t('Bạn đã từ chối lời mời vào {farm}', { farm: answered.farmName })}
        </Text>
        {answered.answer === 'accept' && (
          <Button
            label={t('Xem trang trại')}
            size="md"
            trailingIcon={ArrowRightIcon}
            // Về bản tab đang có dưới chuông (gỡ chuông và trang thông báo) thay vì chồng thêm một bản tab lên stack gốc
            onPress={() => router.dismissTo({ pathname: '/(tabs)/farms', params: { farmId: answered.farmId } })}
          />
        )}
      </View>
    )
  }

  if (invitationsQuery.isLoading) return <Skeleton width="100%" height={SECTION_SKELETON_HEIGHT} radius={Radius.md} />
  if (invitationsQuery.isError) {
    return (
      <EmptyState message={t('Không tải được lời mời')} actionLabel={t('Thử lại')} onAction={() => invitationsQuery.refetch()} />
    )
  }

  const invitation = invitationsQuery.data?.find(item => item._id === invitationId)
  if (!invitation) {
    return (
      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {t('Lời mời không còn hiệu lực')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Lời mời đã được trả lời, đã hết hạn hoặc trang trại đã bị xoá.')}
        </Text>
      </View>
    )
  }

  const send = (answer: InvitationAnswer) => {
    setPendingAnswer(answer)
    respond.mutate(
      { token: invitation.token, answer },
      {
        onSuccess: () => {
          setAnswered({ answer, farmId: invitation.farm._id, farmName: invitation.farm.name })
          onDone(answer === 'accept' ? t('Đã chấp nhận lời mời') : t('Đã từ chối lời mời'))
        },
        onError: error =>
          onDone(
            getSettingsErrorMessage(error, {
              403: t('Bạn đang đăng nhập bằng email khác email được mời'),
              404: t('Trang trại không còn tồn tại'),
              409: t('Lời mời đã được trả lời hoặc đã hết hạn'),
            }),
          ),
        onSettled: () => setPendingAnswer(null),
      },
    )
  }

  // Từ chối không hoàn tác được: hỏi lại trước khi gửi
  const confirmDecline = () =>
    Alert.alert(
      t('Từ chối lời mời'),
      t('Từ chối lời mời vào {farm}? Muốn tham gia sau này phải được mời lại.', { farm: invitation.farm.name }),
      [
        { text: t('Huỷ'), style: 'cancel' },
        { text: t('Từ chối'), style: 'destructive', onPress: () => send('decline') },
      ],
    )

  return (
    <View style={styles.section}>
      <View style={[styles.facts, { backgroundColor: palette.surfaceStrong }]}>
        <Text variant="body" weight="semiBold">
          {invitation.farm.name}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Vai trò: {role}', { role: getInvitedRoleLabel(invitation.invited_role) })}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Hết hạn ngày {date}', { date: formatDate(invitation.expires_at) })}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label={t('Từ chối')}
          variant="outline"
          size="md"
          onPress={confirmDecline}
          loading={pendingAnswer === 'decline'}
          disabled={respond.isPending}
          style={styles.action}
        />
        <Button
          label={t('Chấp nhận')}
          size="md"
          onPress={() => send('accept')}
          loading={pendingAnswer === 'accept'}
          disabled={respond.isPending}
          style={styles.action}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: Spacing.sm, gap: Spacing.md },
  facts: { borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  action: { flex: 1 },
})
