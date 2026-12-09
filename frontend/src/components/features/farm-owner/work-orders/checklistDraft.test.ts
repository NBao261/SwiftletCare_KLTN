import { describe, expect, it } from 'vitest'

import { pendingChanges, saveOrder, toggleDraft } from '@/components/features/farm-owner/work-orders/checklistDraft'
import type { WorkOrderChecklistItem } from '@/types/workOrder.types'

const item = (result: WorkOrderChecklistItem['result'], note: string | null = null): WorkOrderChecklistItem => (
  { item: 'x', result, note, photo_url: null, by: null, at: null, repair_work_order_id: null }
)

describe('toggleDraft: tick rồi mới lưu một lần', () => {
  it('mục chưa làm: tick Đạt thì vào nháp, bấm lại thì bỏ', () => {
    const ticked = toggleDraft({}, 0, 'OK', null)
    expect(ticked).toEqual({ 0: 'OK' })
    expect(toggleDraft(ticked, 0, 'OK', null)).toEqual({})
  })

  it('đổi giữa Đạt và Hỏng chỉ đổi nháp, không gọi lưu', () => {
    const ok = toggleDraft({}, 1, 'OK', null)
    expect(toggleDraft(ok, 1, 'DEFECT', null)).toEqual({ 1: 'DEFECT' })
  })

  it('mục đã lưu Đạt: bấm Đạt không đổi gì, bấm Hỏng rồi bấm Đạt thì về như đã lưu', () => {
    expect(toggleDraft({}, 2, 'OK', 'OK')).toEqual({})
    const defect = toggleDraft({}, 2, 'DEFECT', 'OK')
    expect(defect).toEqual({ 2: 'DEFECT' })
    expect(toggleDraft(defect, 2, 'OK', 'OK')).toEqual({})
  })

  it('không đụng nháp của mục khác', () => {
    expect(toggleDraft({ 0: 'OK' }, 1, 'DEFECT', null)).toEqual({ 0: 'OK', 1: 'DEFECT' })
  })
})

describe('pendingChanges', () => {
  it('chỉ lấy mục khác đã lưu, theo thứ tự mục, kèm ghi chú cũ', () => {
    const checklist = [item(null), item('DEFECT', 'rò nước'), item('OK')]
    expect(pendingChanges(checklist, { 2: 'DEFECT', 1: 'OK', 0: 'OK' })).toEqual([
      { itemIndex: 0, result: 'OK', note: null },
      { itemIndex: 1, result: 'OK', note: 'rò nước' },
      { itemIndex: 2, result: 'DEFECT', note: null },
    ])
  })

  it('Hỏng đứng sau mọi mục Đạt, để một Hỏng ở phiếu lắp đặt không làm hỏng các mục sau nó', () => {
    const checklist = [item(null), item(null), item(null), item(null)]
    expect(pendingChanges(checklist, { 0: 'DEFECT', 1: 'OK', 2: 'OK', 3: 'DEFECT' }).map(change => change.itemIndex)).toEqual([1, 2, 0, 3])
  })

  it('bỏ mục trùng kết quả đã lưu và mục không còn trong danh sách', () => {
    expect(pendingChanges([item('OK')], { 0: 'OK', 5: 'OK' })).toEqual([])
  })
})

describe('saveOrder', () => {
  it('gửi mục Đạt trước, mục Hỏng sau, giữ thứ tự mục trong mỗi nhóm', () => {
    const change = (itemIndex: number, result: 'OK' | 'DEFECT') => ({ itemIndex, result, note: null })
    expect(saveOrder([change(0, 'DEFECT'), change(1, 'OK'), change(2, 'DEFECT'), change(3, 'OK')]).map(c => c.itemIndex)).toEqual([1, 3, 0, 2])
  })
})
