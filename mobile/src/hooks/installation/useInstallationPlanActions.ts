import { useMutation, useQueryClient } from '@tanstack/react-query'
import { installationPlanApi } from '@/services/api/installationPlan.api'
import type { InstallationPlanInput, InstallationReportInput } from '@/types'

// Các thao tác trên kế hoạch lắp đặt (FARM-FR-016…019): xong thì tải lại kế hoạch; nhận máy và báo hỏng đổi phiếu lắp đặt nên tải lại
// cả phiếu công việc
export function useInstallationPlanActions() {
  const queryClient = useQueryClient()
  const refreshPlans = () => queryClient.invalidateQueries({ queryKey: ['installation-plans'] })
  const refreshPlansAndWorkOrders = async () => {
    await Promise.all([refreshPlans(), queryClient.invalidateQueries({ queryKey: ['work-orders'] })])
  }

  const save = useMutation({
    mutationFn: ({ houseId, planId, input }: { houseId: string; planId: string | null; input: InstallationPlanInput }) =>
      planId ? installationPlanApi.update(planId, input) : installationPlanApi.create(houseId, input),
    onSuccess: refreshPlans,
  })
  const submit = useMutation({
    mutationFn: (planId: string) => installationPlanApi.submit(planId),
    onSuccess: refreshPlans,
  })
  const cancel = useMutation({
    mutationFn: ({ planId, reason }: { planId: string; reason: string }) => installationPlanApi.cancel(planId, reason),
    onSuccess: refreshPlans,
  })
  const receive = useMutation({
    mutationFn: ({ planId, deviceId }: { planId: string; deviceId: string }) => installationPlanApi.receive(planId, deviceId),
    onSuccess: refreshPlansAndWorkOrders,
  })
  const report = useMutation({
    mutationFn: ({ planId, input }: { planId: string; input: InstallationReportInput }) => installationPlanApi.report(planId, input),
    onSuccess: refreshPlansAndWorkOrders,
  })

  return { save, submit, cancel, receive, report }
}
