import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ConfigProfile } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getDetectionTuningLabel, getFuzzyTuningLabel, getHouseStageLabel, getThresholdKeyLabel } from '@/utils/label.utils'
import {
  DETECTION_KEYS,
  FUZZY_KEYS,
  getConfigProfileStatusLabel,
  getProfileGroupLabel,
  getProfileGroups,
  THRESHOLD_KEYS,
} from '@/utils/profile.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'

interface ProfileDetailSheetProps {
  profile: ConfigProfile | null
  // Farm của hồ sơ, và farm đang xem (để chép hồ sơ farm khác sang farm này)
  farmName: string
  currentFarmName: string | null
  isOtherFarm: boolean
  // Thao tác hiện theo quyền và trạng thái (màn quyết định, sheet chỉ vẽ)
  canEdit: boolean
  canDecide: boolean
  canApply: boolean
  isDeciding: boolean
  error: string | null
  onEdit: () => void
  // Hồ sơ đã duyệt không sửa được (backend): chép thành bản mới để sửa
  onReplace: () => void
  onCopyToCurrentFarm: () => void
  onApprove: () => void
  onArchive: () => void
  onApply: () => void
  onClose: () => void
}

// Số kèm đơn vị; thiếu thì "_"
function formatValue(value: number | undefined, unit: string): string {
  if (value === undefined) return '_'
  return unit ? `${formatStoredNumber(value)} ${unit}` : formatStoredNumber(value)
}

// Chi tiết một hồ sơ cấu hình: trạng thái, giai đoạn, lần áp, giá trị từng nhóm; nút theo quyền và trạng thái — bản nháp: Sửa, Duyệt
// (chuyên gia); đã duyệt: Áp cho nhà (chủ trại), Lưu trữ (chuyên gia); đã lưu trữ: chỉ xem
export function ProfileDetailSheet({
  profile,
  farmName,
  currentFarmName,
  isOtherFarm,
  canEdit,
  canDecide,
  canApply,
  isDeciding,
  error,
  onEdit,
  onReplace,
  onCopyToCurrentFarm,
  onApprove,
  onArchive,
  onApply,
  onClose,
}: ProfileDetailSheetProps) {
  const palette = usePalette()
  if (!profile) return null
  const lastApplication = profile.applications?.at(-1)
  const groups = getProfileGroups(profile)

  return (
    <BottomSheet visible onClose={onClose}>
      <Text variant="heading">{profile.name}</Text>
      <View>
        <StatRow label={t('Trang trại')} value={farmName} />
        <StatRow label={t('Trạng thái')} value={getConfigProfileStatusLabel(profile.status)} isWarning={profile.status === 'DRAFT'} />
        <StatRow label={t('Giai đoạn nhà')} value={profile.stage ? getHouseStageLabel(profile.stage) : t('Không chỉ định')} />
        <StatRow label={t('Sửa lần cuối')} value={formatDateTime(profile.updated_at)} />
        {profile.approved_at && <StatRow label={t('Duyệt lúc')} value={formatDateTime(profile.approved_at)} />}
        <StatRow
          label={t('Đã áp')}
          value={
            lastApplication
              ? t('{count} lần, gần nhất {time}', {
                  count: profile.applications?.length ?? 0,
                  time: formatDateTime(lastApplication.applied_at),
                })
              : t('Chưa áp lần nào')
          }
        />
      </View>
      {groups.map(group => (
        <View key={group} style={[styles.group, { borderTopColor: palette.divider }]}>
          <Text variant="body" weight="semiBold">
            {getProfileGroupLabel(group)}
          </Text>
          {group === 'thresholds' &&
            THRESHOLD_KEYS.map(key => {
              const { label, unit } = getThresholdKeyLabel(key)
              return <StatRow key={key} label={label} value={formatValue(profile.thresholds?.[key], unit)} />
            })}
          {group === 'fuzzy_tuning' && (
            <>
              {FUZZY_KEYS.map(key => {
                const { label, unit } = getFuzzyTuningLabel(key)
                return <StatRow key={key} label={label} value={formatValue(profile.fuzzy_tuning?.[key], unit)} />
              })}
              <StatRow
                label={getFuzzyTuningLabel('fuzzy_input_filter').label}
                value={profile.fuzzy_tuning?.fuzzy_input_filter === false ? t('Tắt') : t('Bật')}
              />
            </>
          )}
          {group === 'detection_tuning' &&
            DETECTION_KEYS.map(key => {
              const { label, unit } = getDetectionTuningLabel(key)
              return <StatRow key={key} label={label} value={formatValue(profile.detection_tuning?.[key], unit)} />
            })}
          {group === 'speaker_schedule' && (
            <StatRow
              label={profile.speaker_schedule?.enabled ? t('Bật') : t('Tắt')}
              value={(profile.speaker_schedule?.windows ?? []).map(window => `${window.start}–${window.end}`).join(' · ') || '_'}
            />
          )}
        </View>
      ))}
      <FormMessage message={error} />
      {/* Hồ sơ của farm khác: chép sang farm đang xem rồi dùng ở đó (hồ sơ thuộc từng farm ở backend) */}
      {isOtherFarm && canEdit && currentFarmName && (
        <Button
          label={t('Dùng cho {farm}', { farm: currentFarmName })}
          variant="secondary"
          onPress={onCopyToCurrentFarm}
          disabled={isDeciding}
        />
      )}
      {/* Duyệt, Lưu trữ theo từng hồ sơ nên chuyên gia quyết được cả hồ sơ của farm khác (EXPERT-FR-014: chuyên gia có nhiều farm mở
          bản nháp từ thư viện, thông báo hay việc chờ); Sửa, Áp chỉ ở farm đang xem vì form và danh sách nhà theo farm đó */}
      {profile.status === 'DRAFT' && ((canEdit && !isOtherFarm) || canDecide) && (
        <View style={styles.actions}>
          {canEdit && !isOtherFarm && (
            <Button label={t('Sửa')} variant="outline" onPress={onEdit} disabled={isDeciding} style={styles.flex} />
          )}
          {canDecide && <Button label={t('Duyệt')} onPress={onApprove} loading={isDeciding} style={styles.flex} />}
        </View>
      )}
      {!isOtherFarm && profile.status === 'APPROVED' && canEdit && (
        <Button label={t('Sửa thành bản mới')} variant="link" onPress={onReplace} disabled={isDeciding} />
      )}
      {profile.status === 'APPROVED' && (canDecide || (canApply && !isOtherFarm)) && (
        <View style={styles.actions}>
          {canDecide && (
            <Button label={t('Lưu trữ')} variant="outline" onPress={onArchive} loading={isDeciding} style={styles.flex} />
          )}
          {canApply && !isOtherFarm && (
            <Button label={t('Áp cho nhà…')} onPress={onApply} disabled={isDeciding} style={styles.flex} />
          )}
        </View>
      )}
      {!isOtherFarm && profile.status === 'DRAFT' && !canDecide && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chuyên gia duyệt rồi bạn mới áp được hồ sơ này.')}
        </Text>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  group: { gap: Spacing.xs, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
