import { ParameterReview, IParameterReview, type ParameterReviewKind, type ParameterReviewStatus } from '@/models/parameterReview.model'
import { logAction } from '@/services/auditLog.service'
import { formatChanges, notifyExpertDecision } from '@/services/expertActivity.service'
import { applyFuzzyTuning, updateHouseBirdCountTuning, updateHouseHealthLevels, updateZoneDetectionTuning } from '@/services/farm.service'
import { updateCountingSchedule } from '@/services/countingSchedule.service'
import { updateCountingRing } from '@/services/device.service'
import { GROUP_LABEL } from '@/services/parameterReview.service'
import { CameraNode } from '@/models/device.model'
import { House, Zone } from '@/models/houseZone.model'
import { assertFarmAccess, assertZoneAccess, farmHasActiveExpert } from '@/utils/farmAccess.util'
import { createInAppNotification } from '@/services/notification.service'
import { assertValidFuzzyTuning, pickFuzzyTuning } from '@/utils/fuzzyTuning.util'
import { paginate } from '@/utils/helpers.util'
import logger from '@/utils/logger.util'
import { assertValidThresholds, pickThresholds } from '@/utils/thresholds.util'
import { applyThresholdUpdate } from '@/utils/thresholdUpdate.util'
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '@/utils/appError.util'
import type { CountingRing, CurrentUser, Thresholds } from '@/types'


export interface ListReviewsQuery {
  farmId: string
  zoneId?: string
  status?: ParameterReviewStatus
  kind?: ParameterReviewKind
  page?: string | number
  limit?: string | number
}

export async function listReviews(user: CurrentUser, query: ListReviewsQuery) {
  const farm = await assertFarmAccess(query.farmId, user)
  // Nhà, Zone đã xoá không còn gì để duyệt
  const [deletedZones, deletedHouses] = await Promise.all([
    Zone.find({ farm_id: farm._id, is_deleted: true }).distinct('_id'),
    House.find({ farm_id: farm._id, is_deleted: true }).distinct('_id'),
  ])
  const filter = {
    farm_id: farm._id,
    ...(query.zoneId && { zone_id: query.zoneId }),
    ...(query.status && { status: query.status }),
    // Bản ghi cũ không có kind là thay đổi
    ...(query.kind === 'PROPOSAL' && { kind: 'PROPOSAL' }),
    ...(query.kind === 'CHANGE' && { kind: { $ne: 'PROPOSAL' } }),
    $nor: [{ zone_id: { $in: deletedZones } }, { house_id: { $in: deletedHouses } }],
  }
  const { page, skip, limit } = paginate(query.page, query.limit)
  const [records, total] = await Promise.all([
    ParameterReview.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
    ParameterReview.countDocuments(filter),
  ])
  return { records, total, page, limit }
}

async function loadPendingReview(reviewId: string, user: CurrentUser) {
  const review = await ParameterReview.findById(reviewId)
  if (!review) throw NotFoundError('Không tìm thấy mục duyệt')
  const farm = await assertFarmAccess(String(review.farm_id), user)
  if (user.role !== 'DOMAIN_EXPERT') throw ForbiddenError('Chỉ chuyên gia duyệt thay đổi của chủ nhà yến')
  if (review.status !== 'PENDING_REVIEW') throw ConflictError('Mục duyệt này đã đóng')
  return { review, farm }
}

async function placeOf(review: IParameterReview): Promise<string> {
  if (review.zone_id) return `Zone "${(await Zone.findById(review.zone_id).select('name').lean())?.name ?? ''}"`
  if (review.camera_node_id) return `Camera ${(await CameraNode.findById(review.camera_node_id).select('device_id').lean())?.device_id ?? ''}`
  return `Nhà "${(await House.findById(review.house_id).select('name').lean())?.name ?? ''}"`
}

// Cấu trúc lồng: không liệt kê từng giá trị
const detailOf = (review: IParameterReview, before: object, after: object) =>
  (review.group === 'counting_schedule' || review.group === 'counting_ring' ? undefined : formatChanges(before, after))

// Có điều kiện: 2 thao tác cùng lúc chỉ 1 cái thành công
async function closeReview(review: IParameterReview, user: CurrentUser, status: ParameterReviewStatus) {
  const closed = await ParameterReview.findOneAndUpdate(
    { _id: review._id, status: 'PENDING_REVIEW' },
    { status, reviewed_by: user._id, reviewed_at: new Date() },
    { new: true },
  )
  if (!closed) throw ConflictError('Mục duyệt này đã đóng')
  return closed
}

const targetIds = (review: IParameterReview) => ({
  ...(review.zone_id && { zone_id: String(review.zone_id) }),
  ...(review.house_id && { house_id: String(review.house_id) }),
  ...(review.camera_node_id && { camera_node_id: String(review.camera_node_id) }),
})

export async function acceptReview(reviewId: string, user: CurrentUser) {
  const { review, farm } = await loadPendingReview(reviewId, user)
  const closed = await closeReview(review, user, 'ACCEPTED')

  const auditId = await logAction(user._id, 'REVIEW_ACCEPTED', 'parameter_review', String(review._id), {
    group: review.group, ...targetIds(review), before: review.old_values, after: review.new_values,
  }, { farmId: String(farm._id) })
  await notifyExpertDecision(user, farm._id, auditId, {
    what: `giữ thay đổi ${GROUP_LABEL[review.group]} của chủ nhà yến`,
    place: await placeOf(review),
    detail: detailOf(review, review.old_values, review.new_values),
  })
  return closed
}

// Dùng chính hàm cập nhật của nhóm để thiết bị nhận lại cấu hình
async function applyOldValues(review: IParameterReview, user: CurrentUser, current: object) {
  const old = review.old_values
  const opts = { fromReview: true }
  const what = `hoàn tác ${GROUP_LABEL[review.group]}`
  // Lịch sử chỉ hiện REVIEW_REVERTED
  const logDetails = { decided_in: 'parameter_review' }
  switch (review.group) {
    case 'thresholds': {
      const chain = await assertZoneAccess(String(review.zone_id), user)
      const restored = { ...current, ...pickThresholds(old) } as Thresholds
      await applyThresholdUpdate(chain, user, { thresholds: restored, historyValues: restored, source: 'EXPERT_REVERT', logDetails })
      return
    }
    case 'fuzzy':
      await applyFuzzyTuning(await assertZoneAccess(String(review.zone_id), user), user, pickFuzzyTuning(old), 'EXPERT_REVERT', { logDetails })
      return
    case 'detection':
      await updateZoneDetectionTuning(String(review.zone_id), user, old, what, opts)
      return
    case 'return_rate_drop':
      await updateHouseBirdCountTuning(String(review.house_id), user, old, what, opts)
      return
    case 'health_levels':
      await updateHouseHealthLevels(String(review.house_id), user, old, opts)
      return
    case 'counting_schedule':
      await updateCountingSchedule(String(review.house_id), user, old, opts)
      return
    case 'counting_ring': {
      // Mục duyệt cũ ghi 1 vòng (null = chưa vẽ): hoàn tác về đó, không có vòng thì về vòng mặc định
      const rings = (old.rings ?? (old.ring ? [old.ring] : [])) as CountingRing[]
      await updateCountingRing(String(review.camera_node_id), user, { rings }, opts)
    }
  }
}

// Kiểm giá trị, đóng mục rồi mới áp: người khác vừa chấp nhận thì 409; áp lỗi thì mở lại
export async function revertReview(reviewId: string, user: CurrentUser) {
  const { review, farm } = await loadPendingReview(reviewId, user)
  let current: object = review.new_values
  if (review.group === 'thresholds' || review.group === 'fuzzy') {
    const zone = (await assertZoneAccess(String(review.zone_id), user)).zone.toObject()
    current = review.group === 'thresholds' ? zone.thresholds : zone.fuzzy_tuning
    if (review.group === 'thresholds') assertValidThresholds({ ...current, ...pickThresholds(review.old_values) } as Thresholds)
    else assertValidFuzzyTuning({ ...zone.fuzzy_tuning, ...pickFuzzyTuning(review.old_values) })
  }

  const closed = await closeReview(review, user, 'REVERTED')
  try {
    await applyOldValues(review, user, current)
  } catch (err) {
    await ParameterReview.updateOne(
      { _id: review._id, status: 'REVERTED' },
      { status: 'PENDING_REVIEW', $unset: { reviewed_by: 1, reviewed_at: 1 } },
    ).catch((reopenErr: Error) => logger.warn('Mở lại mục duyệt sau khi hoàn lại lỗi thất bại', { err: reopenErr, reviewId }))
    throw err
  }

  const auditId = await logAction(user._id, 'REVIEW_REVERTED', 'parameter_review', String(review._id), {
    group: review.group, ...targetIds(review), before: current, after: review.old_values,
  }, { farmId: String(farm._id) })
  await notifyExpertDecision(user, farm._id, auditId, {
    what: `hoàn tác thay đổi ${GROUP_LABEL[review.group]} của chủ nhà yến`,
    place: await placeOf(review),
    detail: detailOf(review, current, review.old_values),
  })
  return closed
}

// Có chuyên gia thì chuyên gia quyết, không có thì Chủ nhà yến
async function loadProposal(reviewId: string, user: CurrentUser) {
  const review = await ParameterReview.findById(reviewId)
  if (!review || review.kind !== 'PROPOSAL') throw NotFoundError('Không tìm thấy đề xuất')
  const farm = await assertFarmAccess(String(review.farm_id), user)
  const decider = (await farmHasActiveExpert(farm)) ? 'DOMAIN_EXPERT' : 'FARM_OWNER'
  if (user.role !== decider) {
    throw ForbiddenError(decider === 'DOMAIN_EXPERT' ? 'Trang trại có chuyên gia: chỉ chuyên gia quyết định đề xuất' : 'Chỉ chủ nhà yến quyết định đề xuất')
  }
  if (review.status !== 'PROPOSED') throw ConflictError('Đề xuất này đã được quyết định')
  return { review, farm }
}

async function closeProposal(review: IParameterReview, user: CurrentUser, set: Record<string, unknown>) {
  const closed = await ParameterReview.findOneAndUpdate(
    { _id: review._id, status: 'PROPOSED' },
    { ...set, reviewed_by: user._id, reviewed_at: new Date() },
    { new: true },
  )
  if (!closed) throw ConflictError('Đề xuất này đã được quyết định')
  return closed
}

async function notifyProposer(review: IParameterReview, title: string, body: string): Promise<void> {
  if (!review.changed_by) return
  await createInAppNotification(String(review.changed_by), { title, body, ref: { kind: 'parameter_review', id: String(review._id) } })
    .catch((err: Error) => logger.warn('Báo người đề xuất thất bại', { err, reviewId: String(review._id) }))
}

// Người quyết định đặt giá trị qua đúng hàm sửa của nhóm (mặc định là số đề xuất); áp lỗi thì mở lại đề xuất
export async function applyProposal(reviewId: string, user: CurrentUser, values?: Record<string, unknown>) {
  const { review, farm } = await loadProposal(reviewId, user)
  const chosen = values && Object.keys(values).length > 0 ? values : review.new_values
  // Đề xuất khi có cảnh báo giả không kèm giá trị: người quyết định tự đặt
  if (Object.keys(chosen).length === 0) throw new AppError(422, 'VALIDATION_ERROR', 'Nhập giá trị mới cho tham số trước khi áp dụng')
  const closed = await closeProposal(review, user, { status: 'ACCEPTED', new_values: chosen })
  const logDetails = { decided_in: 'parameter_review' }
  try {
    switch (review.group) {
      case 'thresholds': {
        const chain = await assertZoneAccess(String(review.zone_id), user)
        const picked = pickThresholds(chosen)
        const merged = { ...chain.zone.toObject().thresholds, ...picked } as Thresholds
        assertValidThresholds(merged)
        await applyThresholdUpdate(chain, user, { thresholds: merged, historyValues: picked, source: 'PROPOSAL', logDetails })
        break
      }
      case 'detection':
        await updateZoneDetectionTuning(String(review.zone_id), user, chosen, 'áp đề xuất tham số phát hiện', { fromReview: true })
        break
      case 'return_rate_drop':
        await updateHouseBirdCountTuning(String(review.house_id), user, chosen, 'áp đề xuất mức giảm tỷ lệ chim về', { fromReview: true })
        break
      default:
        throw ConflictError('Nhóm tham số này không nhận đề xuất')
    }
  } catch (err) {
    await ParameterReview.updateOne(
      { _id: review._id, status: 'ACCEPTED' },
      { status: 'PROPOSED', new_values: review.new_values, $unset: { reviewed_by: 1, reviewed_at: 1 } },
    ).catch((reopenErr: Error) => logger.warn('Mở lại đề xuất sau khi áp lỗi thất bại', { err: reopenErr, reviewId }))
    throw err
  }
  const place = await placeOf(review)
  const auditId = await logAction(user._id, 'PROPOSAL_ACCEPTED', 'parameter_review', String(review._id), {
    group: review.group, ...targetIds(review), proposed: review.new_values, applied: chosen,
  }, { farmId: String(farm._id) })
  await notifyExpertDecision(user, farm._id, auditId, {
    what: `áp đề xuất sửa ${GROUP_LABEL[review.group]}`, place, detail: formatChanges(review.old_values, { ...review.old_values, ...chosen }),
  })
  await notifyProposer(closed, `Đề xuất sửa ${GROUP_LABEL[review.group]} đã được áp dụng`,
    `${place}: ${formatChanges(review.old_values, { ...review.old_values, ...chosen })}`)
  return closed
}

export async function rejectProposal(reviewId: string, user: CurrentUser, note: string) {
  const { review, farm } = await loadProposal(reviewId, user)
  const closed = await closeProposal(review, user, { status: 'REJECTED', note })
  const place = await placeOf(review)
  // Tên riêng: PROPOSAL_REJECTED là bác đề xuất hệ số
  const auditId = await logAction(user._id, 'PARAMETER_PROPOSAL_REJECTED', 'parameter_review', String(review._id), {
    group: review.group, ...targetIds(review), proposed: review.new_values, note,
  }, { farmId: String(farm._id) })
  await notifyExpertDecision(user, farm._id, auditId, { what: `từ chối đề xuất sửa ${GROUP_LABEL[review.group]}`, place, detail: note })
  await notifyProposer(closed, `Đề xuất sửa ${GROUP_LABEL[review.group]} không được áp dụng`, `${place}: ${note}`)
  return closed
}
