import type { Server } from 'socket.io'
import { attachDataChanged, emitDataChanged } from '@/socket/dataChanged.util'

describe('emitDataChanged', () => {
  const emitAll = jest.fn()
  const emitRoom = jest.fn()
  const to = jest.fn(() => ({ emit: emitRoom }))

  beforeAll(() => {
    jest.useFakeTimers()
    attachDataChanged({ emit: emitAll, to } as unknown as Server)
  })
  afterAll(() => jest.useRealTimers())
  beforeEach(() => jest.clearAllMocks())

  it('gom các thay đổi trong 300 ms thành một sự kiện cho mọi người', () => {
    emitDataChanged('alerts')
    emitDataChanged('work-orders')
    emitDataChanged('alerts')
    expect(emitAll).not.toHaveBeenCalled()
    jest.advanceTimersByTime(300)
    expect(emitAll).toHaveBeenCalledTimes(1)
    expect(emitAll).toHaveBeenCalledWith('DATA_CHANGED', { resources: ['alerts', 'work-orders'] })
  })

  it('thay đổi riêng chỉ tới room của chính người đó', () => {
    emitDataChanged('notifications', 'u1')
    jest.advanceTimersByTime(300)
    expect(emitAll).not.toHaveBeenCalled()
    expect(to).toHaveBeenCalledWith('user:u1')
    expect(emitRoom).toHaveBeenCalledWith('DATA_CHANGED', { resources: ['notifications'] })
  })
})
