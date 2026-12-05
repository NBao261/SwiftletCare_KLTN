import { StyleSheet, View } from 'react-native'
import { ChangeRowList } from '@/components/expert-decision/ChangeRowList'
import { ReviewStatusLabel } from '@/components/expert-decision/ReviewStatusLabel'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CoefficientProposal } from '@/types'
import { getProposalImpactLines } from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getPersonName, getPlaceText, getProposalChangeRows, type PlaceDirectory } from '@/utils/expertDecision.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface CoefficientProposalCardProps {
  proposal: CoefficientProposal
  // Tên nhà, Zone đã tải (useZoneDirectory) để ghi nơi thay vì id
  directory: PlaceDirectory
}

// Thẻ một đề xuất hệ số mờ chủ trại đã gửi, như thẻ cùng tên của web ở chế độ chỉ xem (EXPERT-FR-011): trạng thái, nơi · người gửi ·
// giờ, từng hệ số đang dùng → đề xuất, hiệu quả dự kiến, rồi lý do chuyên gia từ chối hoặc ai đã duyệt và áp dụng. Chỉ chuyên gia
// duyệt được nên chủ trại chỉ xem
export function CoefficientProposalCard({ proposal, directory }: CoefficientProposalCardProps) {
  const palette = usePalette()
  const place = getPlaceText({ zoneId: proposal.zone_id }, directory) ?? t('Zone không xác định')
  // Backend chỉ trả id người quyết định nên ghi tên vai trò như web
  const author = getPersonName(proposal.submitted_by, getRoleLabel('FARM_OWNER'))
  const decider = getPersonName(proposal.decided_by, getRoleLabel('DOMAIN_EXPERT'))
  const impactLines = getProposalImpactLines(proposal)

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="body" weight="semiBold" style={styles.title}>
          {t('Đề xuất hệ số mờ')}
        </Text>
        <ReviewStatusLabel status={proposal.status} />
      </View>
      <Text variant="small" color={palette.textSecondary}>
        <Text variant="small" weight="semiBold">
          {place}
        </Text>
        {` · ${author} · ${formatDateTime(proposal.created_at)}`}
      </Text>
      <ChangeRowList rows={getProposalChangeRows(proposal)} />
      {impactLines.map(line => (
        <Text key={line} variant="small" color={palette.textSecondary}>
          {line}
        </Text>
      ))}
      {proposal.status === 'REJECTED' && proposal.note ? (
        <View style={[styles.notice, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small">
            <Text variant="small" weight="semiBold">
              {t('Lý do từ chối của chuyên gia ({name}):', { name: decider })}
            </Text>
            {` ${proposal.note}`}
          </Text>
        </View>
      ) : null}
      {proposal.status === 'APPROVED' && proposal.decided_at ? (
        <View style={[styles.notice, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" color={palette.textSecondary}>
            {`${t('Duyệt và áp dụng bởi')} `}
            <Text variant="small" weight="semiBold">
              {decider}
            </Text>
            {` · ${formatDateTime(proposal.decided_at)}`}
          </Text>
        </View>
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  title: { flex: 1, minWidth: 0 },
  notice: { borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
})
