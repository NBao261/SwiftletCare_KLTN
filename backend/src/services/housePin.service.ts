import { User } from '@/models/user.model'
import { assertHouseAccess, listAccessibleHouseIds } from '@/utils/farmAccess.util'
import type { CurrentUser } from '@/types'

export interface PinnedHouses { house_ids: string[] }

// Lọc lúc đọc: nhà bị xoá hay người dùng mất quyền (thợ bị gỡ khỏi nhà, khỏi farm) tự rơi ra, khỏi dọn ở từng luồng xoá
export async function listPinnedHouseIds(user: CurrentUser): Promise<PinnedHouses> {
  const [doc, accessible] = await Promise.all([
    User.findById(user._id).select('pinned_house_ids').lean(),
    listAccessibleHouseIds(user),
  ])
  const allowed = new Set(accessible.map(String))
  return { house_ids: (doc?.pinned_house_ids ?? []).map(String).filter(id => allowed.has(id)) }
}

export async function pinHouse(houseId: string, user: CurrentUser): Promise<PinnedHouses> {
  const { house } = await assertHouseAccess(houseId, user)
  await User.updateOne({ _id: user._id }, { $addToSet: { pinned_house_ids: house._id } })
  return listPinnedHouseIds(user)
}

// Không kiểm quyền: người đã mất quyền vẫn bỏ được ghim cũ của mình
export async function unpinHouse(houseId: string, user: CurrentUser): Promise<PinnedHouses> {
  await User.updateOne({ _id: user._id }, { $pull: { pinned_house_ids: houseId } })
  return listPinnedHouseIds(user)
}
