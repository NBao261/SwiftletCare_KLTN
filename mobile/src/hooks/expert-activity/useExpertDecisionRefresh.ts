import { useQueryClient } from '@tanstack/react-query'

// Dữ liệu một quyết định của chuyên gia có thể đổi: hàng việc, thông báo, Zone, nhà, camera và các mục cài đặt nhà
const DECISION_QUERY_KEYS = [
  'expert-activity',
  'notifications',
  'zones',
  'houses',
  'devices',
  'counting-schedule',
  'health-levels',
  'weather-rules',
] as const

// Hàm đọc lại sau một quyết định của chuyên gia (duyệt, hoàn nguyên, từ chối), dùng chung cho các mutation của hàng việc
export function useExpertDecisionRefresh(): () => Promise<unknown> {
  const queryClient = useQueryClient()
  return () => Promise.all(DECISION_QUERY_KEYS.map(key => queryClient.invalidateQueries({ queryKey: [key] })))
}
