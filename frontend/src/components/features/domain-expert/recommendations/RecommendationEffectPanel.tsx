import { Badge, DataTable, type DataTableColumn } from '@/components/ui'
import { recommendationsDict } from '@/constants/recommendations.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import type { RecommendationRuleEffect } from '@/types'

// mỗi luật: số khuyến nghị đã mở, đã chấp nhận, đã đo hiệu quả, có cải thiện
export default function RecommendationEffectPanel({ effects }: { effects: RecommendationRuleEffect[] }) {
  const { t, num } = useTranslation(recommendationsDict)
  const countCell = (value: number) => <span className="text-small tabular-nums text-charcoal">{num(value)}</span>

  const columns: DataTableColumn<RecommendationRuleEffect>[] = [
    {
      key: 'rule',
      header: t('effects.rule'),
      // Tên luật và nhãn "đang tắt" của luật; chỉ số theo dõi tách sang cột riêng
      render: row => (
        <span className="flex items-center gap-1.5">
          <span className="truncate text-small font-semibold text-charcoal">{row.name}</span>
          {!row.active && <Badge tone="neutral">{t('effects.off')}</Badge>}
        </span>
      ),
    },
    {
      key: 'indicator',
      header: t('effects.indicator'),
      className: 'whitespace-nowrap',
      render: row => <span className="text-small text-graphite">{t(`indicator.${row.indicator}`)}</span>,
    },
    { key: 'raised', header: t('effects.raised'), align: 'right', className: 'w-32 whitespace-nowrap', render: row => countCell(row.raised) },
    { key: 'accepted', header: t('effects.accepted'), align: 'right', className: 'w-32 whitespace-nowrap', render: row => countCell(row.accepted) },
    { key: 'measured', header: t('effects.measured'), align: 'right', className: 'w-32 whitespace-nowrap', render: row => countCell(row.measured) },
    {
      key: 'improved',
      header: t('effects.improved'),
      className: 'w-32 whitespace-nowrap',
      align: 'right',
      render: row => <span className="text-small font-semibold tabular-nums text-accent-800">{num(row.improved)}</span>,
    },
  ]

  return <DataTable columns={columns} rows={effects} getRowKey={row => row.rule_id} emptyMessage={t('effects.empty')} minTableWidth={640} />
}
