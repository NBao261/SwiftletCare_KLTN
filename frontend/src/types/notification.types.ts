// thông báo trong ứng dụng (api-spec `Notification`), khác cảnh báo vận hành (`Alert`)
export type NotificationRefKind =
  | 'alert' | 'health_report' | 'health_day' | 'expert_decision'
  | 'parameter_review' | 'coefficient_proposal' | 'work_order' | 'device_action'
  // việc Farm Owner gửi chuyên gia duyệt; nhắc việc mùa vụ
  | 'weather_rules' | 'config_profile' | 'recommendation_rule' | 'harvest_cycle'
  // lời mời vào trang trại gửi tới tài khoản đã có; id là lời mời
  | 'invitation'
  // kế hoạch lắp đặt gửi tới Administrator; id là kế hoạch
  | 'installation_plan'

export interface AppNotification {
  _id: string
  title: string
  body: string
  ref?: { kind: NotificationRefKind; id: string } | null
  // Nơi thông báo nói tới; null khi không rõ (mục đã xoá). Khung lọc farm, nhà đặt theo đây trước khi mở mục
  farm_id?: string | null
  house_id?: string | null
  read_at?: string | null
  created_at: string
}
