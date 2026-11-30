import { ScrollView, StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CoefficientProposal } from '@/types'
import { getProposalLines } from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Phần nội dung cuộn được tối đa cao chừng này để hai nút quyết định luôn thấy
const CONTENT_MAX_HEIGHT = 360

interface CoefficientProposalSheetProps {
  // null: sheet đóng
  proposal: CoefficientProposal | null
  // Nhà › Zone của gợi ý
  scopeText: string
  isApproving: boolean
  error?: string | null
  onApprove: () => void
  // Mở sheet nhập lý do từ chối
  onReject: () => void
  onClose: () => void
}

// Gợi ý hệ số chủ trại gửi chuyên gia (EXPERT-FR-011): Zone, lúc gửi, hệ số hiện tại → gợi ý, lý do. Duyệt thì hệ số áp cho Zone,
// từ chối cần lý do
export function CoefficientProposalSheet({
  proposal,
  scopeText,
  isApproving,
  error,
  onApprove,
  onReject,
  onClose,
}: CoefficientProposalSheetProps) {
  const palette = usePalette()
  const lines = proposal ? getProposalLines(proposal) : []

  const closeUnlessBusy = () => {
    if (!isApproving) onClose()
  }

  return (
    <BottomSheet visible={proposal !== null} onClose={closeUnlessBusy}>
      {proposal && (
        <>
          <View style={styles.header}>
            <Text variant="heading">{t('Gợi ý hệ số')}</Text>
            <Text variant="small" color={palette.textSecondary}>
              {t('Chủ trại gửi gợi ý của hệ thống, chờ bạn duyệt')}
            </Text>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View>
              <StatRow label={t('Nơi')} value={scopeText || '_'} />
              <StatRow label={t('Lúc gửi')} value={formatDateTime(proposal.created_at)} />
            </View>
            <View style={styles.field}>
              <Text variant="body" weight="semiBold">
                {t('Hệ số hiện tại → gợi ý')}
              </Text>
              {lines.length === 0 ? (
                <Text variant="small">_</Text>
              ) : (
                lines.map((line, index) => (
                  <Text key={`${index}-${line}`} variant="small">
                    {line}
                  </Text>
                ))
              )}
            </View>
          </ScrollView>
          <FormMessage message={error} />
          <View style={styles.actions}>
            <Button label={t('Từ chối')} variant="outline" onPress={onReject} disabled={isApproving} style={styles.flex} />
            <Button label={t('Duyệt')} onPress={onApprove} loading={isApproving} style={styles.flex} />
          </View>
        </>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  scroll: { maxHeight: CONTENT_MAX_HEIGHT, flexGrow: 0 },
  body: { gap: Spacing.lg },
  field: { gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
