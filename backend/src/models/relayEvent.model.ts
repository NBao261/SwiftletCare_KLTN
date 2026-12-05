import { Schema, model, Document, Types } from 'mongoose'

export const RELAY_EVENT_TTL_SECONDS = 90 * 24 * 60 * 60

export const RELAY_EVENT_RELAYS = ['misting', 'ventilation', 'speaker'] as const
export type RelayEventRelay = typeof RELAY_EVENT_RELAYS[number]
export const RELAY_EVENT_CAUSES = ['AUTO', 'MANUAL', 'OVERRIDE_END', 'SAFE_STATE', 'MISTING_LATCH'] as const
export type RelayEventCause = typeof RELAY_EVENT_CAUSES[number]

// Một dòng mỗi lần relay đổi trạng thái, kèm điều kiện gây ra lúc đó
export interface IRelayEvent extends Document {
  _id: Types.ObjectId
  node_id: Types.ObjectId
  zone_id: Types.ObjectId
  at: Date
  relay: RelayEventRelay
  state: boolean
  mode: 'AUTO' | 'MANUAL'
  cause: RelayEventCause
  temperature?: number
  humidity?: number
  demand_pct?: number
  compensation_pct?: number
  override_log_id?: Types.ObjectId
}

const relayEventSchema = new Schema<IRelayEvent>(
  {
    node_id: { type: Schema.Types.ObjectId, ref: 'SensorNode', required: true },
    zone_id: { type: Schema.Types.ObjectId, ref: 'Zone', required: true },
    at:      { type: Date, required: true },
    relay:   { type: String, enum: RELAY_EVENT_RELAYS, required: true },
    state:   { type: Boolean, required: true },
    mode:    { type: String, enum: ['AUTO', 'MANUAL'], required: true },
    cause:   { type: String, enum: RELAY_EVENT_CAUSES, required: true },
    temperature:      { type: Number },
    humidity:         { type: Number },
    demand_pct:       { type: Number },
    compensation_pct: { type: Number },
    override_log_id:  { type: Schema.Types.ObjectId, ref: 'RelayOverrideLog' },
  },
  { versionKey: false },
)

relayEventSchema.index({ node_id: 1, relay: 1, at: 1 }, { unique: true })
relayEventSchema.index({ zone_id: 1, at: 1 })
relayEventSchema.index({ at: 1 }, { expireAfterSeconds: RELAY_EVENT_TTL_SECONDS })

export const RelayEvent = model<IRelayEvent>('RelayEvent', relayEventSchema)
