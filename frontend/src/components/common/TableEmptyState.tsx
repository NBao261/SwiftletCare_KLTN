import { Bird, Camera, Cpu, Thermometer, Wifi, Wrench, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

interface TableEmptyStateProps {
  title: string;
  description?: string;
}

// Icon quanh hình minh hoạ, đối xứng 3 hàng
const FLOATING_ICONS: Array<{ icon: LucideIcon; positionClass: string }> = [
  { icon: Bird, positionClass: 'left-3 top-2' },
  // Màn hẹp: icon giữa nằm trong khung để hình không rộng hơn thẻ chứa nó
  { icon: Thermometer, positionClass: 'left-0 top-1/2 -translate-y-1/2 sm:-left-6' },
  { icon: Wrench, positionClass: 'left-3 bottom-2' },
  { icon: Wifi, positionClass: 'right-3 top-2' },
  { icon: Cpu, positionClass: 'right-0 top-1/2 -translate-y-1/2 sm:-right-6' },
  { icon: Camera, positionClass: 'right-3 bottom-2' },
];

// Chấm hoạ tiết nhỏ rải trên các vòng tròn, đối xứng hai bên
const DECORATION_DOTS: string[] = [
  'left-14 top-0 h-1.5 w-1.5',
  'right-14 top-0 h-1.5 w-1.5',
  'left-0 top-10 h-1 w-1',
  'right-0 top-10 h-1 w-1',
  'left-0 bottom-10 h-1 w-1',
  'right-0 bottom-10 h-1 w-1',
  'left-14 bottom-0 h-1.5 w-1.5',
  'right-14 bottom-0 h-1.5 w-1.5',
];

// Một thẻ giả trong chồng thẻ minh hoạ
function PlaceholderCard({ isHighlighted }: { isHighlighted: boolean }): JSX.Element {
  const frameClass = isHighlighted
    ? 'border-2 border-accent-600 bg-white shadow-card'
    : 'border border-warmGray/15 bg-white/80';

  return (
    <div className={cn('flex w-40 items-center gap-3 rounded-xl px-3 py-2.5 sm:w-56', frameClass)}>
      <span className="h-7 w-7 shrink-0 rounded-full bg-warmGray/10" />
      <span className="flex flex-1 flex-col gap-1.5">
        <span className="h-2 w-16 rounded-full bg-warmGray/15 sm:w-28" />
        <span className="h-2 w-12 rounded-full bg-warmGray/10 sm:w-20" />
      </span>
    </div>
  );
}

// Trạng thái rỗng chuẩn của bảng; trên điện thoại hình nhỏ lại (224 px) để vừa thẻ, chữ xuống dòng trong khung
export default function TableEmptyState({ title, description }: TableEmptyStateProps): JSX.Element {
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4 text-center sm:px-4">
      <div className="relative flex h-44 w-56 items-center justify-center overflow-hidden sm:w-80 sm:overflow-visible" aria-hidden>
        {/* Hoạ tiết nền: 3 vòng tròn (vòng giữa nét đứt), quầng sáng xanh chanh sau thẻ giữa, chấm nhỏ hai bên */}
        <span className="absolute h-56 w-56 rounded-full border border-warmGray/10 sm:h-64 sm:w-64" />
        <span className="absolute h-44 w-44 rounded-full border border-dashed border-warmGray/20" />
        <span className="absolute h-24 w-24 rounded-full border border-warmGray/15" />
        <span className="absolute h-14 w-44 rounded-full bg-limeMist/70 blur-2xl sm:w-60" />
        {DECORATION_DOTS.map(dotClass => (
          <span key={dotClass} className={cn('absolute rounded-full bg-accent-600/50', dotClass)} />
        ))}

        <div className="relative flex flex-col items-center gap-2">
          <PlaceholderCard isHighlighted={false} />
          <PlaceholderCard isHighlighted />
          <PlaceholderCard isHighlighted={false} />
        </div>

        {FLOATING_ICONS.map(({ icon: FloatingIcon, positionClass }) => (
          <span
            key={positionClass}
            className={cn('absolute flex h-8 w-8 items-center justify-center rounded-lg bg-white text-graphite shadow-card ring-1 ring-warmGray/10', positionClass)}
          >
            <FloatingIcon size={16} className={FloatingIcon === Bird ? 'text-accent-700' : undefined} />
          </span>
        ))}
      </div>

      <div className="flex w-full min-w-0 max-w-sm flex-col gap-1 break-words">
        <p className="text-h3 text-charcoal">{title}</p>
        {description && <p className="text-small text-warmGray">{description}</p>}
      </div>
    </div>
  );
}
