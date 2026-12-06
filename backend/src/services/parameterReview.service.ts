import { isDeepStrictEqual } from 'node:util'
import {
  ParameterReview, type FalseAlertEvidence, type IParameterReview, type ParameterGroup, type ParameterReviewSource,
} from '@/models/parameterReview.model'
import { User } from '@/models/user.model'
import { createInAppNotification, findFarmExperts, findRecipients } from '@/services/notification.service'
import { farmHasActiveExpert } from '@/utils/farmAccess.util'
import logger from '@/utils/logger.util'
import type { IFarm } from '@/models/farm.model'
import type { IZone } from '@/models/houseZone.model'
import type { CurrentUser } from '@/types'

// Không báo Farm Owner hai lần
export interface ReviewApplyOptions { fromReview?: boolean }

const ZONE_GROUPS: ParameterGroup[] = ['thresholds', 'fuzzy', 'detection']
const HOUSE_GROUPS: ParameterGroup[] = ['return_rate_drop', 'health_levels', 'counting_schedule']

export interface ReviewTarget {
  farm: IFarm
  zone?: Pick<IZone, '_id' | 'name'>
  house?: { _id: unknown; name: string }
  camera?: { _id: unknown; device_id: string }
}

function targetOf(target: ReviewTarget, group: ParameterGroup) {
  if (ZONE_GROUPS.includes(group)) {
    if (!target.zone) throw new Error(`Nhóm ${group} cần Zone`)
    return { id: target.zone._id, place: `Zone "${target.zone.name}"` }
  }
  if (HOUSE_GROUPS.includes(group)) {
    if (!target.house) throw new Error(`Nhóm ${group} cần nhà`)
    return { id: target.house._id, place: `Nhà "${target.house.name}"` }
  }
  if (!target.camera) throw new Error(`Nhóm ${group} cần camera`)
  return { id: target.camera._id, place: `Camera ${target.camera.device_id}` }
}

// Sửa rồi sửa lại như cũ thì mục đang chờ không còn gì để duyệt: bỏ mục đó
async function dropIfUnchanged(review: IParameterReview | null): Promise<void> {
  if (!review) return
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? {}))
  if (isDeepStrictEqual(plain(review.old_values), plain(review.new_values))) await ParameterReview.deleteOne({ _id: review._id })
}

// Gọi sau khi áp. Không import nơi áp giá trị để tránh import vòng (hoàn lại ở expertReview.service). Không throw
export async function trackParameterChange(
  target: ReviewTarget,
  user: CurrentUser,
  group: ParameterGroup,
  before: object,
  after: object,
): Promise<void> {
  const { farm } = target
  try {
    const { id: targetId, place } = targetOf(target, group)
    if (user.role === 'DOMAIN_EXPERT') {
      await ParameterReview.updateOne(
        { target_id: targetId, group, status: 'PENDING_REVIEW' },
        { status: 'ADJUSTED', reviewed_by: user._id, reviewed_at: new Date() },
      )
      return
    }
    // Chuyên gia duyệt đúng vòng đang chạy
    if (user.role === 'FARM_TECHNICIAN') {
      await dropIfUnchanged(await ParameterReview.findOneAndUpdate(
        { target_id: targetId, group, status: 'PENDING_REVIEW' }, { new_values: after }, { new: true },
      ))
      return
    }
    if (user.role !== 'FARM_OWNER' || !(await farmHasActiveExpert(farm))) return

    const updateOpen = async () => {
      const open = await ParameterReview.findOneAndUpdate(
        { target_id: targetId, group, status: 'PENDING_REVIEW' },
        { new_values: after, changed_by: user._id },
        { new: true },
      )
      await dropIfUnchanged(open)
      return open
    }
    if (await updateOpen()) return
    // Không đổi gì thì không có gì để duyệt
    if (JSON.stringify(before) === JSON.stringify(after)) return

    let review
    try {
      review = await ParameterReview.create({
        target_id: targetId, zone_id: target.zone?._id, house_id: target.house?._id, camera_node_id: target.camera?._id,
        farm_id: farm._id, group, old_values: before, new_values: after, changed_by: user._id,
      })
    } catch (err) {
      // 2 lần sửa đầu tới cùng lúc: ghi vào mục lần kia vừa mở
      if ((err as { code?: number }).code !== 11000) throw err
      if (await updateOpen()) return
      // Chỉ mục cũ { zone_id, group } còn trong DB
      throw new Error('Chỉ mục cũ của mục duyệt còn: chạy npm run migrate:review-targets trước khi khởi động backend')
    }
    await notifyExpertsOfReview(farm._id, user, group, place, String(review._id))
  } catch (err) {
    logger.error('Ghi mục duyệt thay đổi của Farm Owner thất bại', { err, farmId: String(farm._id), group })
  }
}

export const GROUP_LABEL: Record<ParameterGroup, string> = {
  thresholds: 'ngưỡng',
  fuzzy: 'hệ số điều khiển mờ',
  detection: 'tham số phát hiện',
  return_rate_drop: 'mức giảm tỷ lệ chim về',
  health_levels: 'mức chỉ số sức khoẻ',
  counting_schedule: 'lịch đếm chim',
  counting_ring: 'vòng đếm',
}

async function notifyExpertsOfReview(farmId: unknown, owner: CurrentUser, group: ParameterGroup, place: string, reviewId: string) {
  const [experts, author] = await Promise.all([
    findFarmExperts(farmId), User.findById(owner._id).select('full_name').lean(),
  ])
  await Promise.all(experts.map(expertId => createInAppNotification(expertId, {
    title: `Cần duyệt: ${author?.full_name ?? owner.email} đã sửa ${GROUP_LABEL[group]}`,
    body: `${place}: thay đổi đã được áp dụng, chờ chuyên gia giữ, hoàn tác hoặc chỉnh lại.`,
    ref: { kind: 'parameter_review', id: reviewId },
  })))
}

export interface ParameterProposal {
  farm: Pick<IFarm, '_id' | 'members'>
  group: 'thresholds' | 'detection' | 'return_rate_drop'
  zone?: Pick<IZone, '_id' | 'name'>
  house: { _id: unknown; name: string }
  current: object
  proposed: Record<string, number>
  source: ParameterReviewSource
  workOrderId?: unknown
  alertId?: unknown
  evidence?: FalseAlertEvidence[]
  // Đề xuất của hệ thống: thông báo riêng thay câu về phiếu công việc
  notice?: { title: string; body: string }
}

// Không áp gì. Đề xuất mới cùng nguồn thay đề xuất đang chờ của cùng đối tượng, để người quyết định chỉ xét số mới nhất
export async function proposeParameterChange(input: ParameterProposal, user?: CurrentUser): Promise<IParameterReview> {
  const houseLevel = input.group === 'return_rate_drop'
  const target = houseLevel ? input.house : input.zone
  if (!target) throw new Error(`Nhóm ${input.group} cần Zone`)
  const filter = { target_id: target._id, group: input.group, source: input.source, status: 'PROPOSED' }
  const update = {
    $set: {
      kind: 'PROPOSAL', farm_id: input.farm._id, house_id: input.house._id, ...(!houseLevel && { zone_id: input.zone?._id }),
      old_values: input.current, new_values: input.proposed, ...(user && { changed_by: user._id }),
      work_order_id: input.workOrderId, alert_id: input.alertId, ...(input.evidence && { evidence: input.evidence }),
    },
  }
  let review: IParameterReview | null = null
  for (let attempt = 0; attempt < 2 && !review; attempt++) {
    try {
      review = await ParameterReview.findOneAndUpdate(filter, update, { upsert: true, new: true })
    } catch (err) {
      // Hai đề xuất tới cùng lúc: lần sau gộp vào mục lần kia vừa tạo
      if ((err as { code?: number }).code !== 11000 || attempt === 1) throw err
    }
  }
  if (!review) throw new Error('Không ghi được đề xuất')

  try {
    const [deciders, author] = await Promise.all([
      (await farmHasActiveExpert(input.farm))
        ? findFarmExperts(input.farm._id)
        : findRecipients(String(input.farm._id)).then(users => users.map(u => String(u._id))),
      user ? User.findById(user._id).select('full_name').lean() : null,
    ])
    const place = houseLevel ? `Nhà "${input.house.name}"` : `Zone "${input.zone?.name}"`
    const notice = input.notice ?? {
      title: `Cần quyết định: ${author?.full_name ?? user?.email ?? ''} đề xuất sửa ${GROUP_LABEL[input.group]}`,
      body: `${place}: phiếu công việc kết luận cảnh báo là báo động giả. Chưa áp dụng gì cho tới khi đề xuất được chấp nhận.`,
    }
    await Promise.all(deciders.map(id => createInAppNotification(id, {
      ...notice, ref: { kind: 'parameter_review', id: String(review._id) },
    })))
  } catch (err) {
    logger.warn('Báo người quyết định về đề xuất tham số thất bại', { err, reviewId: String(review._id) })
  }
  return review
}
