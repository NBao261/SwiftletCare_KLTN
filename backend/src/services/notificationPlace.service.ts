import { Alert } from '@/models/alert.model'
import { AuditLog } from '@/models/auditLog.model'
import { CameraNode, SensorNode } from '@/models/device.model'
import { CoefficientProposal } from '@/models/coefficientProposal.model'
import { ConfigProfile } from '@/models/configProfile.model'
import { HarvestCycle } from '@/models/harvestCycle.model'
import { House, Zone } from '@/models/houseZone.model'
import { HouseHealthDay } from '@/models/houseHealthDay.model'
import { HouseHealthReport } from '@/models/houseHealthReport.model'
import { Invitation } from '@/models/invitation.model'
import { InstallationPlan } from '@/models/installationPlan.model'
import type { NotificationRefKind } from '@/models/notification.model'
import { ParameterReview } from '@/models/parameterReview.model'
import { RecommendationRule } from '@/models/recommendationRule.model'
import { WorkOrder } from '@/models/workOrder.model'

// Nơi một thông báo nói tới; client dùng để đặt khung lọc farm, nhà trước khi mở mục
export interface NotificationPlace {
  farm_id: string | null
  house_id: string | null
}

type Ref = { kind: NotificationRefKind; id: string }
// Dòng của model đích: chỉ các trường chỉ nơi; mỗi model có một phần
interface Row {
  _id: unknown
  farm_id?: unknown
  house_id?: unknown
  zone_id?: unknown
}

const OBJECT_ID = /^[0-9a-f]{24}$/i
const NO_PLACE: NotificationPlace = { farm_id: null, house_id: null }
const keyOf = (kind: string, id: unknown): string => `${kind}:${String(id)}`
const text = (value: unknown): string | null => (value ? String(value) : null)

// Mỗi loại ref → model giữ nơi của nó. Model chỉ biết Zone (bộ điều khiển, đề xuất hệ số) hoặc nhà (camera) thì
// bước sau tra tiếp Zone → nhà → farm
type Finder = (ids: string[]) => PromiseLike<Row[]>
const SOURCES: Partial<Record<NotificationRefKind, Finder[]>> = {
  alert: [ids => Alert.find({ _id: { $in: ids } }).select('farm_id house_id zone_id').lean()],
  work_order: [ids => WorkOrder.find({ _id: { $in: ids } }).select('farm_id house_id zone_id').lean()],
  health_report: [ids => HouseHealthReport.find({ _id: { $in: ids } }).select('farm_id house_id').lean()],
  health_day: [ids => HouseHealthDay.find({ _id: { $in: ids } }).select('farm_id house_id').lean()],
  parameter_review: [ids => ParameterReview.find({ _id: { $in: ids } }).select('farm_id house_id zone_id').lean()],
  coefficient_proposal: [ids => CoefficientProposal.find({ _id: { $in: ids } }).select('farm_id zone_id').lean()],
  harvest_cycle: [ids => HarvestCycle.find({ _id: { $in: ids } }).select('farm_id house_id zone_id').lean()],
  // thiết bị là bộ điều khiển (thuộc Zone) hoặc camera (thuộc nhà); id chỉ trùng một model
  device_action: [
    ids => SensorNode.find({ _id: { $in: ids } }).select('zone_id').lean(),
    ids => CameraNode.find({ _id: { $in: ids } }).select('house_id').lean(),
  ],
  // `weather_rules` trỏ tới nhà
  weather_rules: [ids => House.find({ _id: { $in: ids } }).select('farm_id').lean().then(rows => rows.map(row => ({ ...row, house_id: row._id })))],
  config_profile: [ids => ConfigProfile.find({ _id: { $in: ids } }).select('farm_id').lean()],
  recommendation_rule: [ids => RecommendationRule.find({ _id: { $in: ids } }).select('farm_id').lean()],
  expert_decision: [ids => AuditLog.find({ _id: { $in: ids } }).select('farm_id').lean()],
  invitation: [ids => Invitation.find({ _id: { $in: ids } }).select('farm_id').lean()],
  installation_plan: [ids => InstallationPlan.find({ _id: { $in: ids } }).select('farm_id house_id').lean()],
}

// Tra nơi của nhiều thông báo một lượt: mỗi loại ref một truy vấn, thêm tối đa hai truy vấn tra Zone và nhà.
// Không tìm thấy (mục đã xoá) thì không có nơi, client mở trang theo khung lọc hiện tại
export async function placesOfRefs(refs: Ref[]): Promise<Map<string, NotificationPlace>> {
  const idsByKind = new Map<NotificationRefKind, Set<string>>()
  for (const ref of refs) idsByKind.set(ref.kind, (idsByKind.get(ref.kind) ?? new Set()).add(ref.id))

  const rows = new Map<string, Row>()
  await Promise.all([...idsByKind].map(async ([kind, ids]) => {
    // Id không phải ObjectId làm Mongoose ném CastError cho cả loại: bỏ riêng id đó, các thông báo khác vẫn có nơi
    const valid = [...ids].filter(id => OBJECT_ID.test(id))
    const finders = SOURCES[kind]
    if (!finders || valid.length === 0) return
    const found = (await Promise.all(finders.map(find => find(valid)))).flat()
    for (const row of found) rows.set(keyOf(kind, row._id), row)
  }))

  // Zone → nhà (và farm của Zone)
  const zoneIds = [...new Set([...rows.values()].filter(row => !row.house_id && row.zone_id).map(row => String(row.zone_id)))]
  const zones = new Map((zoneIds.length ? await Zone.find({ _id: { $in: zoneIds } }).select('house_id farm_id').lean() : [])
    .map(zone => [String(zone._id), zone]))
  for (const row of rows.values()) {
    const zone = row.zone_id ? zones.get(String(row.zone_id)) : undefined
    if (zone && !row.house_id) row.house_id = zone.house_id
    if (zone && !row.farm_id) row.farm_id = zone.farm_id
  }
  // nhà → farm (camera chỉ biết nhà)
  const houseIds = [...new Set([...rows.values()].filter(row => !row.farm_id && row.house_id).map(row => String(row.house_id)))]
  const houses = new Map((houseIds.length ? await House.find({ _id: { $in: houseIds } }).select('farm_id').lean() : [])
    .map(house => [String(house._id), house]))
  for (const row of rows.values()) {
    if (!row.farm_id && row.house_id) row.farm_id = houses.get(String(row.house_id))?.farm_id
  }

  return new Map(refs.map(ref => {
    const row = rows.get(keyOf(ref.kind, ref.id))
    return [keyOf(ref.kind, ref.id), row ? { farm_id: text(row.farm_id), house_id: text(row.house_id) } : NO_PLACE]
  }))
}

export { keyOf as placeKey }
