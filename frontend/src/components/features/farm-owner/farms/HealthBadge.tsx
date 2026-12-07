import { CircleIcon, WarningIcon } from '@phosphor-icons/react'
import { useTranslation } from '@/hooks/common/useTranslation'
import { farmDict } from '@/constants/farmStructure.i18n'
import { cn } from '@/lib/cn'
import type { HouseHealth } from '@/components/features/farm-owner/farms/farmStructure'

// Lime chỉ dùng ở badge và dải thông báo của nhà bình thường
export const HEALTH_STYLE: Record<HouseHealth, { badge: string; card: string; iconBox: string; banner: string }> = {
  EMPTY: {
    badge: 'border-warmGray/15 bg-warmGray/10 text-warmGray',
    card: 'border-warmGray/20',
    iconBox: 'bg-warmGray/10 text-warmGray',
    banner: 'border-warmGray/15 bg-warmGray/5 text-warmGray',
  },
  NORMAL: {
    badge: 'border-accent-600 bg-accent-600 px-3 text-xs text-charcoal',
    card: 'border-warmGray/20',
    iconBox: 'bg-warmGray/10 text-charcoal',
    banner: 'border-accent-600 bg-accent-600 text-xs text-charcoal',
  },
  // Cam safetyOrange như huy hiệu số trên tab và mức Cao (FE_Design 2.6.1)
  ALERT: {
    badge: 'border-safetyOrange bg-safetyOrange text-white',
    card: 'border-safetyOrange/40 shadow-sm',
    iconBox: 'bg-safetyOrange/10 text-safetyOrange',
    banner: 'border-safetyOrange/50 bg-safetyOrange/10 text-safetyOrange',
  },
}

const LABEL_KEY = { EMPTY: 'health.empty', NORMAL: 'health.normal', ALERT: 'health.alert' } as const

// Nhãn trạng thái nhà/zone: luôn kèm chữ và ký hiệu, không chỉ truyền bằng màu (FE_Design 13.11)
export default function HealthBadge({ health }: { health: HouseHealth }) {
  const { t } = useTranslation(farmDict)
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-caption', HEALTH_STYLE[health].badge)}>
      {health === 'ALERT' ? <WarningIcon size={12} weight="bold" /> : <CircleIcon size={8} weight={health === 'NORMAL' ? 'fill' : 'bold'} />}
      {t(LABEL_KEY[health])}
    </span>
  )
}
