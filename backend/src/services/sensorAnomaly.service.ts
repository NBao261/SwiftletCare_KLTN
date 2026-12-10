import { Types } from 'mongoose'
import { SensorNode, IN_SERVICE } from '@/models/device.model'
import { Zone } from '@/models/houseZone.model'
import { Telemetry } from '@/models/telemetry.model'
import { Alert } from '@/models/alert.model'
import { createAlert, OPEN_STATUSES } from '@/services/alert.service'
import { findSpikes, findStuck, STUCK_MIN_MS, type AnomalyFinding, type AnomalySample } from '@/utils/sensorAnomaly.util'

const SCAN_WINDOW_MS = STUCK_MIN_MS + 10 * 60_000

async function resolveOpen(filter: { node_id?: Types.ObjectId | null; zone_id?: Types.ObjectId }, now: Date) {
  const { modifiedCount } = await Alert.updateMany(
    { type: 'SENSOR_ANOMALY', status: { $in: OPEN_STATUSES }, ...filter },
    { status: 'RESOLVED', resolved_at: now, acknowledgement_note: 'Cảm biến đã hoạt động bình thường trở lại' },
  )
  return modifiedCount
}

// 1 truy vấn ~720 mẫu mỗi thiết bị; nhiều thiết bị thì gộp 1 aggregation
export async function scanSensorAnomalies(now = new Date()): Promise<{ raised: number; resolved: number }> {
  const nodes = await SensorNode.find({ status: 'ONLINE', ...IN_SERVICE }).select('_id zone_id device_id').lean()
  const zones = await Zone.find({ _id: { $in: nodes.map(n => n.zone_id) } }).select('_id farm_id name').lean()
  const zoneById = new Map(zones.map(z => [String(z._id), z]))
  let raised = 0
  let resolved = 0

  for (const node of nodes) {
    const zone = zoneById.get(String(node.zone_id))
    if (!zone) continue
    const samples = await Telemetry.find({ node_id: node._id, timestamp: { $gte: new Date(now.getTime() - SCAN_WINDOW_MS) } })
      .sort({ timestamp: 1 }).select('timestamp temperature humidity nh3_ppm co2_ppm').lean<AnomalySample[]>()

    const findings: AnomalyFinding[] = [...findStuck(samples), ...findSpikes(samples)]
    if (findings.length > 0) {
      const alert = await createAlert({
        farmId: String(zone.farm_id), zoneId: String(zone._id), nodeId: String(node._id),
        type: 'SENSOR_ANOMALY',
        title: `Cảm biến bất thường tại ${zone.name}`,
        message: findings.map(f => f.detail).join('; '),
        metadata: { findings, device_id: node.device_id },
      })
      if (alert) raised++
    } else {
      resolved += await resolveOpen({ node_id: node._id }, now)
    }

  }

  // Mỗi Zone một Bộ điều khiển nên không còn so lệch giữa các thiết bị: đóng cảnh báo cấp Zone còn mở từ trước
  resolved += await resolveOpen({ node_id: null }, now)
  return { raised, resolved }
}
