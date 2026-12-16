import { describe, expect, it } from '@jest/globals'
import { CAMERA_VIDEO_TIMEOUT_MS, getCameraHelpTexts, getCameraVideoStep, isCameraVideoOverdue } from '@/utils/deviceSetup.utils'

describe('getCameraVideoStep', () => {
  it('camera chưa kết nối thì bước có hình chưa tới, dù còn tình trạng cũ', () => {
    expect(getCameraVideoStep(null, null).state).toBe('upcoming')
    expect(getCameraVideoStep('PENDING', null).state).toBe('upcoming')
    expect(getCameraVideoStep('OFFLINE', 'OK').state).toBe('upcoming')
  })

  it('có hình là xong; chưa báo hoặc chưa nhận được địa chỉ là đang chờ', () => {
    expect(getCameraVideoStep('ONLINE', 'OK')).toEqual({ state: 'done' })
    expect(getCameraVideoStep('ONLINE', null).state).toBe('waiting')
    expect(getCameraVideoStep('ONLINE', 'NO_SOURCE').state).toBe('waiting')
  })

  it('sai mật khẩu, không kết nối được, không có hình là lỗi kèm lý do', () => {
    expect(getCameraVideoStep('ONLINE', 'AUTH_FAILED')).toEqual({
      state: 'problem',
      caption: 'Sai tài khoản hoặc mật khẩu camera',
    })
    expect(getCameraVideoStep('ONLINE', 'UNREACHABLE').state).toBe('problem')
    expect(getCameraVideoStep('ONLINE', 'NO_FRAMES').state).toBe('problem')
  })
})

describe('isCameraVideoOverdue', () => {
  const startedAt = 1_000
  const late = startedAt + CAMERA_VIDEO_TIMEOUT_MS + 1

  it('chỉ báo khi camera đã kết nối, chưa có hình và chờ quá 15 phút', () => {
    expect(isCameraVideoOverdue('ONLINE', 'UNREACHABLE', startedAt, late)).toBe(true)
    expect(isCameraVideoOverdue('ONLINE', null, startedAt, late)).toBe(true)
    expect(isCameraVideoOverdue('ONLINE', null, startedAt, startedAt + CAMERA_VIDEO_TIMEOUT_MS)).toBe(false)
    expect(isCameraVideoOverdue('ONLINE', 'OK', startedAt, late)).toBe(false)
    expect(isCameraVideoOverdue('PENDING', null, startedAt, late)).toBe(false)
  })
})

describe('getCameraHelpTexts', () => {
  it('chỉ có gợi ý khi camera IP báo lỗi', () => {
    expect(getCameraHelpTexts('UNREACHABLE')).toHaveLength(3)
    expect(getCameraHelpTexts('AUTH_FAILED')).toHaveLength(2)
    expect(getCameraHelpTexts('NO_FRAMES')).toHaveLength(2)
    expect(getCameraHelpTexts('OK')).toEqual([])
    expect(getCameraHelpTexts('NO_SOURCE')).toEqual([])
    expect(getCameraHelpTexts(null)).toEqual([])
  })
})
