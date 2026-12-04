import { useQuery, useQueryClient } from '@tanstack/react-query'
import { preferenceStateStorage } from '@/services/storage/preferenceStorage'
import { useAuthStore } from '@/stores/authStore'

// Giữ tối đa ngần này lần xuất gần nhất trên máy
const MAX_ENTRIES = 20

// Một lần chia sẻ báo cáo ra PDF / CSV
export interface ReportExportEntry {
  reportId: string
  // Lần xuất từ bản cũ chưa có houseId: lọc theo tên nhà
  houseId?: string
  houseName: string
  // "Tuần 23/11 – 29/11/2026", dựng lúc xuất
  periodText: string
  format: 'pdf' | 'csv'
  at: string
}

function readEntries(key: string): ReportExportEntry[] {
  const text = preferenceStateStorage.getItem(key)
  if (typeof text !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(text)
    return Array.isArray(parsed) ? (parsed as ReportExportEntry[]) : []
  } catch {
    return []
  }
}

// Lịch sử xuất báo cáo (user, 01/12/2026): backend chưa lưu lần xuất nên lịch sử nằm trên máy này, theo tài khoản; mới nhất trước
export function useReportExportHistory() {
  const userId = useAuthStore(state => state.user?._id ?? '')
  const key = `report-exports-${userId}`
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['report-exports', userId],
    queryFn: () => readEntries(key),
    enabled: Boolean(userId),
    staleTime: Infinity,
  })

  const add = (entry: ReportExportEntry) => {
    const next = [entry, ...readEntries(key)].slice(0, MAX_ENTRIES)
    void preferenceStateStorage.setItem(key, JSON.stringify(next))
    queryClient.setQueryData(['report-exports', userId], next)
  }

  return { entries: query.data ?? [], add }
}
