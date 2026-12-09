import { CoefficientProposal, ICoefficientProposal, type CoefficientProposalStatus } from '@/models/coefficientProposal.model'
import { logAction } from '@/services/auditLog.service'
import { formatChanges, notifyExpertDecision } from '@/services/expertActivity.service'
import { applyFuzzyTuning } from '@/services/farm.service'
import { createInAppNotification, findFarmExperts, findRecipients } from '@/services/notification.service'
import type { IFarm } from '@/models/farm.model'
import { getTuningSuggestion } from '@/services/tuningSuggestion.service'
import { assertExpertDecision, assertFarmAccess, assertZoneAccess, farmHasActiveExpert } from '@/utils/farmAccess.util'
import { assertValidFuzzyTuning, pickFuzzyTuning } from '@/utils/fuzzyTuning.util'
import { paginate } from '@/utils/helpers.util'
import { ConflictError, ForbiddenError, NotFoundError } from '@/utils/appError.util'
import logger from '@/utils/logger.util'
import type { CurrentUser } from '@/types'

// Không có gợi ý thì 409 kèm lý do
async function currentSuggestion(user: CurrentUser, zoneId: string) {
  const result = await getTuningSuggestion(user, zoneId)
  if (!result.suggestion) throw ConflictError(result.reason ?? 'Hiện chưa có gợi ý hệ số cho Zone này')
  return result as typeof result & { suggestion: NonNullable<typeof result.suggestion> }
}

const SUBMIT_ATTEMPTS = 3

// Rà soát đóng cắt mở thay đề xuất đang chờ của Zone; không áp gì
export async function openSwitchingProposal(
  zone: { _id: unknown; name: string; farm_id?: unknown; fuzzy_tuning: object }, farm: Pick<IFarm, '_id' | 'members'>,
  suggestion: Record<string, unknown>, predicted: Record<string, number>, reviewDate: string,
): Promise<ICoefficientProposal> {
  let proposal: ICoefficientProposal | undefined
  for (let attempt = 1; !proposal; attempt++) {
    await CoefficientProposal.updateMany({ zone_id: zone._id, status: 'PROPOSED' }, { status: 'SUPERSEDED' })
    try {
      proposal = await CoefficientProposal.create({
        zone_id: zone._id, farm_id: farm._id, source: 'SWITCHING_REVIEW', review_date: reviewDate,
        suggested_values: suggestion, current_values: zone.fuzzy_tuning, predicted,
      })
    } catch (err) {
      if ((err as { code?: number }).code !== 11000 || attempt >= SUBMIT_ATTEMPTS) throw err
    }
  }
  try {
    const deciders = (await farmHasActiveExpert(farm))
      ? await findFarmExperts(farm._id)
      : (await findRecipients(String(farm._id))).map(u => String(u._id))
    await Promise.all(deciders.map(id => createInAppNotification(id, {
      title: `Cần duyệt: rơ-le ở Zone "${zone.name}" bật tắt quá nhiều`,
      body: `Rà soát hôm qua thấy rơ-le vượt giới hạn bật tắt mỗi ngày hoặc có chu kỳ ngắn. Hệ thống gợi ý bộ hệ số ít bật tắt hơn, chưa áp dụng gì.`,
      ref: { kind: 'coefficient_proposal', id: String(proposal._id) },
    })))
  } catch (err) {
    logger.warn('Báo người duyệt về đề xuất rà soát đóng cắt thất bại', { err, proposalId: String(proposal._id) })
  }
  return proposal
}

// Có chuyên gia thì chuyên gia duyệt; không có thì Chủ nhà yến duyệt đề xuất của rà soát đóng cắt
async function loadPendingProposal(proposalId: string, user: CurrentUser) {
  const proposal = await CoefficientProposal.findById(proposalId)
  if (!proposal) throw NotFoundError('Không tìm thấy đề xuất')
  const chain = await assertZoneAccess(String(proposal.zone_id), user)
  const decider = (await farmHasActiveExpert(chain.farm)) ? 'DOMAIN_EXPERT' : 'FARM_OWNER'
  if (user.role !== decider) {
    throw ForbiddenError(decider === 'DOMAIN_EXPERT' ? 'Chỉ chuyên gia duyệt đề xuất hệ số' : 'Trang trại chưa có chuyên gia: chủ nhà yến duyệt đề xuất')
  }
  if (proposal.status !== 'PROPOSED') throw ConflictError('Đề xuất này đã đóng')
  return { proposal, chain }
}

// Có điều kiện: 2 thao tác cùng lúc chỉ 1 cái thành công
async function closeProposal(proposal: ICoefficientProposal, user: CurrentUser, status: CoefficientProposalStatus, note?: string) {
  const closed = await CoefficientProposal.findOneAndUpdate(
    { _id: proposal._id, status: 'PROPOSED' },
    { status, decided_by: user._id, decided_at: new Date(), ...(note && { note }) },
    { new: true },
  )
  if (!closed) throw ConflictError('Đề xuất này đã đóng')
  return closed
}

export async function approveProposal(proposalId: string, user: CurrentUser): Promise<ICoefficientProposal> {
  const { proposal, chain } = await loadPendingProposal(proposalId, user)
  const suggested = pickFuzzyTuning(proposal.suggested_values)
  const before = chain.zone.toObject().fuzzy_tuning
  assertValidFuzzyTuning({ ...before, ...suggested })

  // Đóng trước rồi mới áp: 2 chuyên gia cùng duyệt chỉ 1 người áp. Áp lỗi thì về PROPOSED
  const closed = await closeProposal(proposal, user, 'APPROVED')
  try {
    // Lịch sử chỉ hiện PROPOSAL_APPROVED
    await applyFuzzyTuning(chain, user, suggested, 'SUGGESTION_APPROVED', { notify: false, logDetails: { decided_in: 'coefficient_proposal' } })
  } catch (err) {
    await CoefficientProposal.updateOne(
      { _id: proposal._id, status: 'APPROVED' },
      { status: 'PROPOSED', $unset: { decided_by: 1, decided_at: 1 } },
    ).catch((reopenErr: Error) => logger.warn('Mở lại đề xuất sau khi áp lỗi thất bại', { err: reopenErr, proposalId }))
    throw err
  }

  const auditId = await logAction(user._id, 'PROPOSAL_APPROVED', 'coefficient_proposal', String(proposal._id), {
    zone_id: String(chain.zone._id), house_id: String(chain.house._id), before, after: { ...before, ...suggested },
  }, { farmId: String(chain.farm._id) })
  await notifyExpertDecision(user, chain.farm._id, auditId, {
    what: 'duyệt đề xuất hệ số điều khiển mờ', place: `Zone "${chain.zone.name}"`,
    detail: formatChanges(before, { ...before, ...suggested }),
  })
  return closed
}

// Lý do bắt buộc (422 ở route)
export async function rejectProposal(proposalId: string, user: CurrentUser, note: string): Promise<ICoefficientProposal> {
  const { proposal, chain } = await loadPendingProposal(proposalId, user)
  const closed = await closeProposal(proposal, user, 'REJECTED', note.trim())

  const auditId = await logAction(user._id, 'PROPOSAL_REJECTED', 'coefficient_proposal', String(proposal._id), {
    zone_id: String(chain.zone._id), house_id: String(chain.house._id), note: note.trim(),
  }, { farmId: String(chain.farm._id) })
  await notifyExpertDecision(user, chain.farm._id, auditId, {
    what: 'từ chối đề xuất hệ số điều khiển mờ', place: `Zone "${chain.zone.name}"`, detail: note.trim(),
  })
  return closed
}

export interface ListProposalsQuery {
  farmId: string
  zoneId?: string
  status?: CoefficientProposalStatus
  page?: string | number
  limit?: string | number
}

export async function listProposals(user: CurrentUser, query: ListProposalsQuery) {
  const farm = await assertFarmAccess(query.farmId, user)
  const filter = {
    farm_id: farm._id,
    ...(query.zoneId && { zone_id: query.zoneId }),
    ...(query.status && { status: query.status }),
  }
  const { page, skip, limit } = paginate(query.page, query.limit)
  const [records, total] = await Promise.all([
    CoefficientProposal.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).lean(),
    CoefficientProposal.countDocuments(filter),
  ])
  return { records, total, page, limit }
}

// Farm có chuyên gia thì chỉ chuyên gia áp gợi ý (BR-22)
export async function applySuggestionDirect(user: CurrentUser, zoneId: string) {
  const chain = await assertZoneAccess(zoneId, user)
  await assertExpertDecision(chain.farm, user)
  const { suggestion } = await currentSuggestion(user, zoneId)
  return applyFuzzyTuning(chain, user, pickFuzzyTuning(suggestion), 'SUGGESTION_APPROVED')
}
