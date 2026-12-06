import { describe, expect, it } from 'vitest'
import { filledProposals, parseParameterInput, proposalValueErrors } from '@/validations/common/parameterProposal.validation'

describe('parameterProposal.validation', () => {
  it('ô trống là null, dấu phẩy thập phân được nhận, gõ sai là NaN', () => {
    expect(parseParameterInput('  ')).toBeNull()
    expect(parseParameterInput('32,5')).toBe(32.5)
    expect(Number.isNaN(parseParameterInput('abc'))).toBe(true)
    expect([...filledProposals({ temp_max: '33', temp_min: '' })]).toEqual([['temp_max', 33]])
  })

  it('cặp tối thiểu, tối đa đảo thì báo ở ô vừa sửa', () => {
    expect(proposalValueErrors({ temp_min: '34' }, 'thresholds', { temp_min: 26, temp_max: 32 })).toEqual({ temp_min: 'range' })
  })

  it('thiếu đầu kia của cặp thì không chặn, để backend kiểm', () => {
    expect(proposalValueErrors({ temp_max: '33' }, 'thresholds', { humidity_min: 70 })).toEqual({})
    expect(proposalValueErrors({ temp_max: '33' }, 'thresholds', {})).toEqual({})
  })
})
