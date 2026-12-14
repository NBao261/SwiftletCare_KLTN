import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useFocusEffect } from 'expo-router'
import { installationPlanApi } from '@/services/api/installationPlan.api'

// Kế hoạch lắp đặt của một nhà, mới cập nhật trước (FARM-FR-016, 021). Trạng thái từng dòng đổi theo việc ở màn khác (phiếu lắp
// đặt, đăng ký thiết bị) và việc của Quản trị viên, job kiểm vận hành: mỗi lần màn dùng nó hiện lại thì tải lại, không giữ bản
// 5 phút của cache (cancelRefetch false: đang tải thì dùng chung lần tải đó)
export function useInstallationPlans(houseId: string) {
  const query = useQuery({
    queryKey: ['installation-plans', houseId],
    queryFn: () => installationPlanApi.listByHouse(houseId).then(response => response.data.data),
    enabled: Boolean(houseId),
  })
  const { refetch } = query
  useFocusEffect(
    useCallback(() => {
      if (houseId) void refetch({ cancelRefetch: false })
    }, [houseId, refetch]),
  )
  return query
}
