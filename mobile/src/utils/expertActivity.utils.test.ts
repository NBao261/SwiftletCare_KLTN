import { describe, expect, it } from '@jest/globals'
import type { CoefficientProposal, ParameterReview } from '@/types'
import {
  countValues,
  getCoefficientProposalStatus,
  getFarmLoadErrors,
  getParameterProposalStatus,
  getProposalFilterOf,
  isInHouseScope,
  mergeProposalItems,
  resolveActivityTab,
} from '@/utils/expertActivity.utils'

describe('resolveActivityTab', () => {
  it('mở tab theo tham số reviews hoặc proposals', () => {
    expect(resolveActivityTab('reviews')).toBe('reviews')
    expect(resolveActivityTab('proposals')).toBe('proposals')
  })

  it('giá trị khác hoặc không có thì về tab Quyết định', () => {
    expect(resolveActivityTab(undefined)).toBe('decisions')
    expect(resolveActivityTab('decisions')).toBe('decisions')
    expect(resolveActivityTab('unknown')).toBe('decisions')
  })
})

describe('countValues', () => {
  it('đếm từng giá trị và tổng số', () => {
    const counts = countValues(['PENDING_REVIEW', 'ACCEPTED', 'PENDING_REVIEW'])
    expect(counts.total).toBe(3)
    expect(counts.byValue.get('PENDING_REVIEW')).toBe(2)
    expect(counts.byValue.get('ACCEPTED')).toBe(1)
    expect(counts.byValue.get('REVERTED')).toBeUndefined()
  })

  it('danh sách trống thì tổng là 0', () => {
    expect(countValues([]).total).toBe(0)
  })
})

describe('isInHouseScope', () => {
  it('không lọc nhà thì mọi mục đều thuộc', () => {
    expect(isInHouseScope(undefined, 'house-1', undefined)).toBe(true)
    expect(isInHouseScope(undefined, undefined, undefined)).toBe(true)
  })

  it('so nhà của mục trước, không có thì so nhà của khu vực', () => {
    expect(isInHouseScope('house-1', 'house-1', 'house-2')).toBe(true)
    expect(isInHouseScope('house-1', 'house-2', 'house-1')).toBe(false)
    expect(isInHouseScope('house-1', null, 'house-1')).toBe(true)
    expect(isInHouseScope('house-1', undefined, 'house-2')).toBe(false)
  })

  it('không biết nhà của mục thì không thuộc nhà đang lọc', () => {
    expect(isInHouseScope('house-1', undefined, undefined)).toBe(false)
  })
})

describe('getFarmLoadErrors', () => {
  it('mọi farm đều lỗi thì báo lỗi cả màn', () => {
    expect(getFarmLoadErrors([true, true])).toEqual({ isError: true, hasFailedFarm: false })
  })

  it('một phần farm lỗi thì vẫn hiện phần đã tải, kèm báo thiếu', () => {
    expect(getFarmLoadErrors([true, false, false])).toEqual({ isError: false, hasFailedFarm: true })
  })

  it('không farm nào lỗi, hoặc chưa có farm nào, thì không báo', () => {
    expect(getFarmLoadErrors([false, false])).toEqual({ isError: false, hasFailedFarm: false })
    expect(getFarmLoadErrors([])).toEqual({ isError: false, hasFailedFarm: false })
  })
})

describe('proposal filter', () => {
  it('maps each filter to the status of each kind, like the web', () => {
    expect(getParameterProposalStatus('PENDING')).toBe('PROPOSED')
    expect(getParameterProposalStatus('APPLIED')).toBe('ACCEPTED')
    expect(getCoefficientProposalStatus('APPLIED')).toBe('APPROVED')
    expect(getCoefficientProposalStatus('REJECTED')).toBe('REJECTED')
    expect(getParameterProposalStatus('ALL')).toBeUndefined()
    expect(getCoefficientProposalStatus('ALL')).toBeUndefined()
  })

  it('finds the filter of a status; a superseded suggestion only shows under All', () => {
    expect(getProposalFilterOf('PROPOSED')).toBe('PENDING')
    expect(getProposalFilterOf('ACCEPTED')).toBe('APPLIED')
    expect(getProposalFilterOf('APPROVED')).toBe('APPLIED')
    expect(getProposalFilterOf('REJECTED')).toBe('REJECTED')
    expect(getProposalFilterOf('SUPERSEDED')).toBeNull()
  })
})

describe('mergeProposalItems', () => {
  it('merges parameter proposals and coefficient suggestions, newest first', () => {
    const review = { _id: 'review-1', updated_at: '2026-12-09T08:00:00.000Z' } as ParameterReview
    const older = { _id: 'proposal-1', created_at: '2026-12-08T08:00:00.000Z' } as CoefficientProposal
    const newer = { _id: 'proposal-2', created_at: '2026-12-10T08:00:00.000Z' } as CoefficientProposal
    const items = mergeProposalItems([review], [older, newer])
    expect(items.map(item => item.id)).toEqual(['proposal-2', 'review-1', 'proposal-1'])
    expect(items.map(item => item.kind)).toEqual(['coefficient', 'parameter', 'coefficient'])
  })
})
