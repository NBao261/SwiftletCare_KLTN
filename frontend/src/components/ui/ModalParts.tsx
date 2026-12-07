import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { tr, trChildren } from '@/i18n'

// Mảnh dựng popup 2 cột, dùng với <Modal size="xl"> không có title

// Tiêu đề popup trải ngang + dòng mô tả + thanh ngang bên dưới; pr-12 chừa nút ✕
export function ModalHeader({ title, description }: { title: ReactNode; description?: ReactNode }) {
  return (
    <div className="border-b border-gray-200 pb-5 pr-12">
      {/* Tiêu đề xuống dòng thay vì cắt: trên điện thoại tên thiết bị, tên luật thường dài hơn một dòng */}
      <h2 className="break-words text-h2 text-charcoal">{tr(title)}</h2>
      {description && <p className="mt-1 text-sm text-warmGray">{tr(description)}</p>}
    </div>
  )
}

// Tiêu đề nhóm: cùng cỡ ở 2 cột để thẳng hàng
export const MODAL_SECTION_TITLE = 'mb-2 text-body font-semibold text-charcoal'

// Nhóm: tiêu đề + khối nền xám bo góc có viền mảnh (`padded=false` khi bên trong là các dòng chia vạch)
export function ModalSection({ title, children, padded = true, className }: {
  title?: string; children: ReactNode; padded?: boolean; className?: string
}) {
  return (
    <section className={className}>
      {title && <h3 className={MODAL_SECTION_TITLE}>{tr(title)}</h3>}
      <div className={cn('rounded-2xl border border-gray-200 bg-gray-50', padded ? 'p-4' : 'divide-y divide-gray-200 px-4')}>{children}</div>
    </section>
  )
}

// Chân popup form: vạch ngăn, nút canh phải (Huỷ trước, nút chính sau), điện thoại xếp dọc nút chính trên cùng.
// Từ sm: dính đáy màn hình khi form dài hơn màn hình để nút lưu luôn trong tầm tay (điện thoại không dính: nút xếp dọc che mất form).
// Phải là phần tử cuối của popup
export function ModalFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('z-10 -mb-6 sm:sticky sm:bottom-0 flex flex-col-reverse gap-3 border-t border-gray-200 bg-white pb-6 pt-4 sm:flex-row sm:items-center sm:justify-end', className)}>
      {children}
    </div>
  )
}

// 1 dòng tóm tắt (cột "Hiện tại" / "Mặc định gốc"): nhãn caption trên, giá trị dưới
export function ModalSummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-2.5">
      <dt className="label-caption">{tr(label)}</dt>
      <dd className="truncate text-body font-medium text-charcoal">{trChildren(children)}</dd>
    </div>
  )
}
