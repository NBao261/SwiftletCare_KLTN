import type { FarmMember, House } from '@/types'

// Một kỹ thuật viên của farm nhìn từ một nhà: đã được giao chưa, có là thợ chính không (AUTH-FR-013)
export interface HouseTechnicianRow {
  userId: string
  name: string
  isAssigned: boolean
  isPrimary: boolean
}

// Mọi kỹ thuật viên của farm kèm trạng thái giao ở nhà này: thợ chính trước, rồi người đã giao, rồi người chưa giao, cùng nhóm
// xếp theo tên. Tên thiếu thì dùng email, thiếu nữa thì "_"
export function getHouseTechnicianRows(members: readonly FarmMember[], house: Pick<House, 'technicians'>): HouseTechnicianRow[] {
  const assignment = new Map((house.technicians ?? []).map(item => [item.user_id, item.primary]))
  const rank = (row: HouseTechnicianRow) => (row.isPrimary ? 0 : row.isAssigned ? 1 : 2)
  return members
    .filter(member => member.role === 'FARM_TECHNICIAN')
    .map(member => ({
      userId: member.user_id,
      name: member.full_name || member.email || '_',
      isAssigned: assignment.has(member.user_id),
      isPrimary: assignment.get(member.user_id) === true,
    }))
    .sort((first, second) => rank(first) - rank(second) || first.name.localeCompare(second.name, 'vi'))
}
