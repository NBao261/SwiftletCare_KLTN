import { FarmMembersScreen } from '@/components/profile/FarmMembersScreen'

// Thành viên của một farm, mở từ khối "Chuyên gia của farm" ở Cài đặt trang trại (?farmId): nằm trong stack tab Trang trại
// để ‹ quay về đúng trang cài đặt đó
export default function FarmMembersRoute() {
  return <FarmMembersScreen isFarmFixed />
}
