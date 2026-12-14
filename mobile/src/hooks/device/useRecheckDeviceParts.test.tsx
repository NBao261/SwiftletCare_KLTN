import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native'
import { useRecheckDeviceParts } from '@/hooks/device/useRecheckDeviceParts'
import { alertApi } from '@/services/api/alert.api'
import { deviceApi } from '@/services/api/device.api'
import { telemetryApi } from '@/services/api/telemetry.api'

jest.mock('@/services/api/alert.api', () => ({ alertApi: { list: jest.fn() } }))
jest.mock('@/services/api/device.api', () => ({ deviceApi: { listSensorNodes: jest.fn() } }))
jest.mock('@/services/api/telemetry.api', () => ({ telemetryApi: { getLatest: jest.fn() } }))

type ApiMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>
const listAlerts = alertApi.list as unknown as ApiMock
const listSensorNodes = deviceApi.listSensorNodes as unknown as ApiMock
const getLatest = telemetryApi.getLatest as unknown as ApiMock

const controller = { _id: 'node-1', zone_id: 'zone-1' }
const NODES_KEY = ['devices', 'sensor-nodes']
const READING_KEY = ['telemetry', 'latest', 'zone-1']
const ALERTS_KEY = ['alerts', 'device-open', 'node-1']
const oldNodes = { data: [{ _id: 'node-1', status: 'OFFLINE' }] }

const clients: QueryClient[] = []

async function renderRecheck() {
  const client = new QueryClient()
  clients.push(client)
  client.setQueryData(NODES_KEY, oldNodes)
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const { result } = await renderHook(() => useRecheckDeviceParts(controller), { wrapper })
  return { client, result }
}

describe('useRecheckDeviceParts', () => {
  beforeEach(() => {
    listSensorNodes.mockResolvedValue({ data: { data: [{ _id: 'node-1', status: 'ONLINE' }] } })
    getLatest.mockResolvedValue({ data: { data: { node_id: 'node-1', temperature: 29 } } })
    listAlerts.mockResolvedValue({ data: { data: [] } })
  })

  // Xoá cache để không còn timer gcTime giữ Jest lại sau khi chạy xong
  afterEach(async () => {
    await cleanup()
    clients.splice(0).forEach(client => client.clear())
  })

  it('tải lại bộ điều khiển, số đo và cảnh báo còn mở của đúng thiết bị, ghi giờ kiểm tra', async () => {
    const { client, result } = await renderRecheck()
    await act(async () => {
      await result.current.mutateAsync()
    })

    expect(getLatest).toHaveBeenCalledWith('zone-1')
    expect(listAlerts).toHaveBeenCalledWith({ nodeId: 'node-1', open: 'true', limit: '20' })
    expect(client.getQueryData(NODES_KEY)).toEqual({ data: [{ _id: 'node-1', status: 'ONLINE' }] })
    expect(client.getQueryData(READING_KEY)).toEqual({ data: { node_id: 'node-1', temperature: 29 } })
    expect(client.getQueryData(ALERTS_KEY)).toEqual({ data: [] })
    await waitFor(() => expect(result.current.data?.checkedAt).toBeTruthy())
  })

  it('một nguồn lỗi thì báo lỗi và giữ nguyên dữ liệu đang hiện', async () => {
    getLatest.mockRejectedValue(new Error('mất mạng'))
    const { client, result } = await renderRecheck()
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined)
    })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(client.getQueryData(NODES_KEY)).toEqual(oldNodes)
    expect(client.getQueryState(NODES_KEY)?.status).toBe('success')
    expect(client.getQueryData(ALERTS_KEY)).toBeUndefined()
  })
})
