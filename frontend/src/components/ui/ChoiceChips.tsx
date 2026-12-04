import FilterChip from '@/components/ui/FilterChip'

export interface ChoiceChipOption<Value extends string> {
  value: Value
  label: string
}

interface ChoiceChipsProps<Value extends string> {
  value: Value
  options: ChoiceChipOption<Value>[]
  onChange: (next: Value) => void
  ariaLabel: string
}

// Hàng chip chọn một trạng thái (VD Chờ duyệt · Đã giữ…): chip đang chọn nền đen chữ trắng, chip khác rê chuột cũng tô đen
export default function ChoiceChips<Value extends string>({ value, options, onChange, ariaLabel }: ChoiceChipsProps<Value>): JSX.Element {
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-2">
      {options.map(option => (
        <FilterChip
          key={option.value}
          active={option.value === value}
          label={option.label}
          onClick={() => onChange(option.value)}
          className={option.value === value ? 'bg-charcoal text-white shadow-none ring-charcoal' : 'hover:bg-charcoal hover:text-white'}
        />
      ))}
    </div>
  )
}
