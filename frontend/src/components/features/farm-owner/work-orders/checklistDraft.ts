import type { ChecklistResult, WorkOrderChecklistItem } from '@/types/workOrder.types'

// Kết quả đang chọn nhưng chưa lưu, theo số thứ tự mục; mục không có trong bảng = giữ kết quả đã lưu
export type ChecklistDraft = Record<number, ChecklistResult>

export interface ChecklistChange {
  itemIndex: number
  result: ChecklistResult
  note: string | null
}

// Bấm ô của một kết quả: chọn kết quả đó; bấm lại ô đang chọn thì về kết quả đã lưu
export function toggleDraft(draft: ChecklistDraft, itemIndex: number, result: ChecklistResult, saved: ChecklistResult | null): ChecklistDraft {
  const next = (draft[itemIndex] ?? saved) === result ? saved : result
  const { [itemIndex]: _dropped, ...rest } = draft
  return next && next !== saved ? { ...rest, [itemIndex]: next } : rest
}

// Mục đổi so với đã lưu: Đạt trước, Hỏng sau (Hỏng ở phiếu lắp đặt chuyển phiếu sang chờ thiết bị, mục sau đó bị 409); kèm ghi chú cũ vì backend xoá ghi chú khi không gửi
export function pendingChanges(checklist: WorkOrderChecklistItem[], draft: ChecklistDraft): ChecklistChange[] {
  return Object.entries(draft)
    .map(([key, result]) => ({ itemIndex: Number(key), result }))
    .filter(({ itemIndex, result }) => checklist[itemIndex] !== undefined && checklist[itemIndex].result !== result)
    .sort((left, right) => Number(left.result === 'DEFECT') - Number(right.result === 'DEFECT') || left.itemIndex - right.itemIndex)
    .map(({ itemIndex, result }) => ({ itemIndex, result, note: checklist[itemIndex].note }))
}

// Thứ tự gửi: mục Hỏng đi sau, vì Hỏng ở phiếu lắp đặt chuyển phiếu sang chờ thiết bị và các mục sau bị từ chối
export function saveOrder(changes: ChecklistChange[]): ChecklistChange[] {
  return [...changes].sort((left, right) => Number(left.result === 'DEFECT') - Number(right.result === 'DEFECT'))
}
