import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'

// Lưu lựa chọn farm / nhà cuối cùng của người dùng (theo tài khoản, lưu trên máy) để lần sau mở màn có chọn farm, nhà thì bắt đầu ở
// đúng chỗ đó — dùng chung currentFarmId và nhà xem gần nhất của farm với tab Trang trại, Phân tích. Trang chủ của chuyên gia không
// dùng: luôn mở ở "Tất cả trang trại"
export function useRememberFarmChoice() {
  const { userId, prefs } = useFarmPrefs()
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const setLastHouse = useFarmPrefsStore(state => state.setLastHouse)

  return {
    // Nhà chọn lần cuối của farm đang chọn lần cuối; chưa chọn thì undefined
    lastHouseId: prefs.currentFarmId ? prefs.lastHouseIdByFarm[prefs.currentFarmId] : undefined,
    rememberFarm: (farmId: string) => {
      if (userId) setCurrentFarm(userId, farmId)
    },
    rememberHouse: (house: { _id: string; farm_id: string }) => {
      if (!userId) return
      setCurrentFarm(userId, house.farm_id)
      setLastHouse(userId, house.farm_id, house._id)
    },
  }
}
