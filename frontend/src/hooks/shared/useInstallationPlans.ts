import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { installationPlansApi, type InstallationPlanInput, type ListInstallationPlansQuery } from '@/apis/shared/installationPlans.api'
import type { InstallationPlan, InstallationPlanStatus, InstallationProblem } from '@/types'

const KEY = 'installation-plans'
// Trần limit của backend; một trang trại chỉ có vài kế hoạch
const PAGE_LIMIT = 100

export function useInstallationPlans(query: ListInstallationPlansQuery, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [KEY, 'list', query],
    queryFn: () => installationPlansApi.list({ limit: PAGE_LIMIT, ...query }).then(response => response.data.data),
    enabled: options?.enabled ?? true,
  })
}

// Một kế hoạch theo mã; chỉ tải khi có mã (phiếu lắp đặt mở thiết lập đúng máy của dòng)
export function useInstallationPlan(planId: string | null | undefined) {
  return useQuery({
    queryKey: [KEY, 'one', planId],
    queryFn: () => installationPlansApi.get(planId as string).then(response => response.data.data),
    enabled: Boolean(planId),
  })
}

// Một tab gộp nhiều trạng thái: mỗi trạng thái một lần gọi, mới gửi trước
// ponytail: chỉ trang đầu 100 kế hoạch mỗi trạng thái, thêm phân trang khi một cài đặt có nhiều hơn
export function useInstallationPlansByStatus(statuses: InstallationPlanStatus[], options?: { enabled?: boolean; refetchInterval?: number }) {
  const results = useQueries({
    queries: statuses.map(status => ({
      queryKey: [KEY, 'list', { status, limit: PAGE_LIMIT }],
      queryFn: () => installationPlansApi.list({ status, limit: PAGE_LIMIT }).then(response => response.data.data),
      ...options,
    })),
  })
  const plans = results.flatMap(result => result.data ?? [])
    .sort((a, b) => Date.parse(b.submitted_at ?? b.created_at) - Date.parse(a.submitted_at ?? a.created_at))
  return {
    plans,
    isLoading: results.some(result => result.isLoading),
    isError: results.some(result => result.isError),
    error: results.find(result => result.error)?.error ?? null,
    refetch: () => results.forEach(result => void result.refetch()),
  }
}

// Mọi thao tác đổi kế hoạch, phiếu lắp đặt (nhận máy mở phiếu) và kho (cấp máy)
export function useInstallationPlanActions() {
  const queryClient = useQueryClient()
  const onSuccess = () => {
    void queryClient.invalidateQueries({ queryKey: [KEY] })
    void queryClient.invalidateQueries({ queryKey: ['work-orders'] })
    void queryClient.invalidateQueries({ queryKey: ['admin-device-stock'] })
  }
  const unwrap = (promise: Promise<{ data: { data: InstallationPlan } }>) => promise.then(response => response.data.data)
  return {
    create: useMutation({ mutationFn: (input: InstallationPlanInput & { house_id: string }) => unwrap(installationPlansApi.create(input)), onSuccess }),
    update: useMutation({ mutationFn: ({ id, input }: { id: string; input: InstallationPlanInput }) => unwrap(installationPlansApi.update(id, input)), onSuccess }),
    submit: useMutation({ mutationFn: (id: string) => unwrap(installationPlansApi.submit(id)), onSuccess }),
    cancel: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrap(installationPlansApi.cancel(id, reason)), onSuccess }),
    returnPlan: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => unwrap(installationPlansApi.returnPlan(id, reason)), onSuccess }),
    allocate: useMutation({
      mutationFn: ({ id, items }: { id: string; items: Array<{ index: number; provisioned_device_id: string }> }) => unwrap(installationPlansApi.allocate(id, items)),
      onSuccess,
    }),
    receive: useMutation({ mutationFn: ({ id, deviceId }: { id: string; deviceId: string }) => unwrap(installationPlansApi.receive(id, deviceId)), onSuccess }),
    report: useMutation({
      mutationFn: ({ id, ...input }: { id: string; index: number; problem: InstallationProblem; note?: string; photo?: File }) => unwrap(installationPlansApi.report(id, input)),
      onSuccess,
    }),
  }
}
