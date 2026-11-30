import type { AlertType, MaintenanceEquipment, ParameterReviewGroup, RecommendationIndicator, RelayName } from '@/types'
import { getChangeKeyLabel } from '@/utils/account.utils'
import { getCurrentLanguage, t, type TranslationValues } from '@/utils/i18n.utils'
import {
  ALERT_TYPES,
  getAlertTypeLabel,
  getMaintenanceEquipmentLabel,
  getParameterReviewGroupLabel,
  getRecommendationIndicatorLabel,
  getRelayLabel,
  RECOMMENDATION_INDICATORS,
} from '@/utils/label.utils'
import { getWorkOrderTitle } from '@/utils/workOrder.utils'

/*
 * Backend ghép sẵn tiêu đề, nội dung thông báo (và tiêu đề việc chờ chuyên gia) bằng tiếng Việt rồi lưu chuỗi đó, không gửi khoá
 * nào để dịch. Ở tiếng Anh, app đọc lại các mẫu câu backend dùng (notification.service, expertActivity.service, alertRouting,
 * parameterReview, maintenance, device…) rồi dựng câu tiếng Anh qua t(); tên người, nhà, Zone, thiết bị giữ nguyên. Câu không khớp
 * mẫu nào thì hiện nguyên tiếng Việt. Đây là cách tạm: backend đổi một chữ trong mẫu là dòng đó về tiếng Việt (mobile/CLAUDE.md
 * Known debt) — sửa gốc là backend gửi khoá + tham số
 */

// Cách dịch một phần của câu: tên riêng giữ nguyên (không có trong bảng), phần do backend viết thì dịch theo loại
type FragmentKind =
  | 'group'
  | 'equipment'
  | 'relay'
  | 'relays'
  | 'metric'
  | 'alert'
  | 'alertCode'
  | 'place'
  | 'actor'
  | 'detail'
  | 'stage'
  | 'house'
  | 'part'
  | 'condition'
  | 'workOrder'
  | 'defaultLines'

interface TextRule {
  // Câu tiếng Việt backend ghép, biến viết {tên}; cũng là khoá của t()
  template: string
  // Biến cần dịch tiếp (không có trong đây = tên riêng, giữ nguyên)
  fragments?: Partial<Record<string, FragmentKind>>
  // Biến chỉ khớp một dạng (mặc định khớp mọi chữ), ví dụ số đo đứng ngay sau tên chỉ số nhiều chữ
  patterns?: Partial<Record<string, string>>
}

// Số đo backend ghép (có thể âm, có phần thập phân)
const NUMBER_PATTERN = '-?\\d+(?:[.,]\\d+)?'
// Tên chỉ số trong danh sách vượt ngưỡng: không chứa dấu nối danh sách, để một phần không nuốt cả phần trước
const METRIC_NAME_PATTERN = '[^,;()]+'

interface CompiledRule extends TextRule {
  pattern: RegExp
  names: string[]
}

// Tên nhóm tham số backend ghép vào câu (parameterReview.service GROUP_LABEL) → nhóm của app
const GROUP_BY_BACKEND_LABEL: Record<string, ParameterReviewGroup> = {
  'ngưỡng': 'thresholds',
  'hệ số điều khiển mờ': 'fuzzy',
  'tham số phát hiện': 'detection',
  'mức giảm tỷ lệ chim về': 'return_rate_drop',
  'mức chỉ số sức khoẻ': 'health_levels',
  'lịch đếm chim': 'counting_schedule',
  'vòng đếm': 'counting_ring',
}

// Tên thiết bị bảo trì (maintenance.service EQUIPMENT_LABEL, relayUsage.service RELAY_LABEL) → thiết bị của app
const EQUIPMENT_BY_BACKEND_LABEL: Record<string, MaintenanceEquipment> = {
  'bơm phun sương': 'PUMP',
  'quạt thông gió': 'FAN',
  'vệ sinh cảm biến': 'SENSOR',
  'vệ sinh béc phun': 'NOZZLE',
  'hiệu chuẩn cảm biến': 'CALIBRATION',
}

// Tên relay trong cảnh báo giờ chạy (relayUsage.service RELAY_LABEL) → relay của app
const RELAY_BY_BACKEND_LABEL: Record<string, RelayName> = {
  'bơm phun sương': 'misting',
  'quạt thông gió': 'ventilation',
}

// Tên loại cảnh báo backend (displayLabel.util ALERT_TYPE_LABEL) → loại của app; dùng khi thiết bị không gửi tiêu đề riêng
const ALERT_TYPE_BY_BACKEND_LABEL: Record<string, AlertType> = {
  'Vượt ngưỡng': 'THRESHOLD_BREACH',
  'Thiết bị mất kết nối': 'NODE_OFFLINE',
  'Lỗi loa ru': 'SPEAKER_FAILURE',
  'Phun sương không hiệu quả': 'MISTING_INEFFECTIVE',
  'Tiếng ồn bất thường': 'NOISE_ANOMALY',
  'Tỷ lệ chim về thấp': 'LOW_RETURN_RATE',
  'Camera đếm chim gặp sự cố': 'EDGE_AI_DEGRADED',
  'Thiết bị tự khởi động lại': 'UNEXPECTED_RESTART',
  'Lỗi cảm biến': 'SENSOR_FAULT',
  'Lỗi đường truyền cảm biến': 'RS485_BUS_FAILURE',
  'Cảm biến bất thường': 'SENSOR_ANOMALY',
  'Sắp vượt ngưỡng': 'FORECAST_BREACH',
  'Đến hạn bảo trì bơm/quạt': 'MAINTENANCE_DUE',
  'Bơm hoặc quạt không chạy đúng': 'ACTUATOR_FAULT',
  // tên cũ, còn trong thông báo gửi trước 01/12/2026
  'Bơm, quạt hoặc loa không chạy': 'ACTUATOR_FAULT',
  'Thiết bị chưa nhận cấu hình mới': 'CONFIG_MISMATCH',
}

// Tên loại cảnh báo backend ghép đầu tiêu đề "{loại} tại {nơi}": chỉ khớp đúng các tên này
const ALERT_LABEL_PATTERN = Object.keys(ALERT_TYPE_BY_BACKEND_LABEL)
  .map(label => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join('|')
const REPAIR_PREFIX = 'Sửa chữa: '

// Tên tham số trong danh sách thay đổi (displayLabel.util PARAMETER_LABEL, có kèm đơn vị) → khoá trường của app
const FIELD_BY_BACKEND_LABEL: Record<string, string> = {
  'Nhiệt độ tối thiểu (°C)': 'temp_min',
  'Nhiệt độ tối đa (°C)': 'temp_max',
  'Độ ẩm tối thiểu (%)': 'humidity_min',
  'Độ ẩm tối đa (%)': 'humidity_max',
  'Ánh sáng tối đa (lux)': 'light_max',
  'Khí NH3 tối đa (ppm)': 'nh3_max',
  'Khí CO2 tối đa (ppm)': 'co2_max',
  'Dải biên độ ẩm (%RH)': 'fuzzy_humidity_band',
  'Dải biên nhiệt độ (°C)': 'fuzzy_temp_band',
  'Mức quạt hút khử ẩm (%)': 'fuzzy_fan_dry_level',
  'Chu kỳ điều khiển (giây)': 'fuzzy_window_sec',
  'Lọc nhiễu cảm biến đầu vào': 'fuzzy_input_filter',
  'Biên độ ồn vượt nền (dB)': 'noise_margin_db',
  'Thời gian ồn tối thiểu (giây)': 'noise_min_sec',
  'Thời gian bơm chạy không tăng ẩm (giây)': 'pump_dry_on_sec',
  'Độ ẩm cần tăng tối thiểu (%)': 'pump_dry_min_rise_pct',
  'Độ sụt âm lượng báo hỏng loa (%)': 'speaker_drop_pct',
  'Mức giảm tỷ lệ chim về (%)': 'return_rate_drop_pct',
  'Môi trường lệch nhẹ': 'in_range_slight_pct',
  'Môi trường lệch rõ': 'in_range_clear_pct',
  'Không khí lệch nhẹ': 'air_slight_h',
  'Không khí lệch rõ': 'air_clear_h',
  'Tiếng ồn lệch nhẹ': 'noise_slight',
  'Tiếng ồn lệch rõ': 'noise_clear',
}

// Giá trị chữ trong danh sách thay đổi (expertActivity.service formatValue)
const CHANGE_VALUE_KEYS = new Set(['chưa đặt', 'bật', 'tắt'])

// Câu trọn của tiêu đề và nội dung, xét theo thứ tự (mẫu cụ thể trước mẫu chung)
const SENTENCE_RULES: TextRule[] = [
  // Chủ trại gửi chuyên gia (notification.service notifyExpertsOfProposal, expertReminder.service)
  { template: 'Cần duyệt: {name} đề xuất hệ số điều khiển mờ' },
  { template: 'Cần duyệt: {name} đã sửa {group}', fragments: { group: 'group' } },
  { template: 'Cần duyệt: {name} soạn hồ sơ cấu hình "{profile}"' },
  { template: 'Cần duyệt: {name} sửa hồ sơ cấu hình "{profile}"' },
  { template: 'Cần duyệt: {name} đề xuất luật khuyến nghị "{rule}"' },
  { template: 'Cần duyệt: {name} đề xuất luật bù phun sương' },
  { template: 'Nhắc việc: {name} nhờ kết luận một cảnh báo suy luận' },
  { template: 'Nhắc việc: {name} nhờ viết kết luận báo cáo sức khoẻ' },
  { template: 'Nhắc việc: {name} nhờ viết kết luận mùa vụ' },
  // Quyết định của chuyên gia báo chủ trại (expertActivity.service notifyExpertDecision)
  { template: 'Chuyên gia {name} đã xác nhận một cảnh báo' },
  { template: 'Chuyên gia {name} đã bác bỏ một cảnh báo' },
  { template: 'Chuyên gia {name} đã duyệt đề xuất hệ số điều khiển mờ' },
  { template: 'Chuyên gia {name} đã từ chối đề xuất hệ số điều khiển mờ' },
  { template: 'Chuyên gia {name} đã duyệt hồ sơ cấu hình' },
  { template: 'Chuyên gia {name} đã đổi lịch đếm chim' },
  { template: 'Chuyên gia {name} đã vẽ lại vòng đếm' },
  { template: 'Chuyên gia {name} đã xoá vòng đếm' },
  { template: 'Chuyên gia {name} đã giữ thay đổi {group} của chủ nhà yến', fragments: { group: 'group' } },
  { template: 'Chuyên gia {name} đã hoàn tác thay đổi {group} của chủ nhà yến', fragments: { group: 'group' } },
  { template: 'Chuyên gia {name} đã áp gợi ý hệ số điều khiển mờ' },
  { template: 'Chuyên gia {name} đã chỉnh hệ số điều khiển mờ' },
  { template: 'Chuyên gia {name} đã chỉnh tham số phát hiện' },
  { template: 'Chuyên gia {name} đã khôi phục mặc định tham số phát hiện' },
  { template: 'Chuyên gia {name} đã chỉnh mức chỉ số sức khoẻ' },
  { template: 'Chuyên gia {name} đã đổi giai đoạn nhà' },
  { template: 'Chuyên gia {name} đã chỉnh mức giảm tỷ lệ chim về' },
  { template: 'Chuyên gia {name} đã khôi phục mặc định mức giảm tỷ lệ chim về' },
  { template: 'Chuyên gia {name} đã viết kết luận mùa vụ' },
  { template: 'Chuyên gia {name} đã đặt luật bù phun sương theo thời tiết' },
  { template: 'Chuyên gia {name} đã duyệt đề xuất luật bù phun sương của chủ nhà yến' },
  { template: 'Chuyên gia {name} đã từ chối đề xuất luật bù phun sương' },
  // Báo cáo (houseHealthReport.service)
  { template: 'Chuyên gia đã có kết luận cho báo cáo ngày của {house}' },
  { template: 'Chuyên gia đã có kết luận cho báo cáo tuần của {house}' },
  { template: 'Chuyên gia đã có kết luận cho báo cáo tháng của {house}' },
  { template: 'Chuyên gia đã có kết luận cho báo cáo theo yêu cầu của {house}' },
  { template: 'Chuyên gia đã sửa kết luận cho báo cáo ngày của {house}' },
  { template: 'Chuyên gia đã sửa kết luận cho báo cáo tuần của {house}' },
  { template: 'Chuyên gia đã sửa kết luận cho báo cáo tháng của {house}' },
  { template: 'Chuyên gia đã sửa kết luận cho báo cáo theo yêu cầu của {house}' },
  { template: 'Báo cáo ngày của {house}', fragments: { house: 'house' } },
  { template: 'Báo cáo tuần của {house}', fragments: { house: 'house' } },
  { template: 'Báo cáo tháng của {house}', fragments: { house: 'house' } },
  { template: 'Báo cáo theo yêu cầu của {house}', fragments: { house: 'house' } },
  { template: 'Báo cáo sức khoẻ {period} đã sẵn sàng.' },
  // Cảnh báo, đánh giá ngày (notification.service, alertRouting.service, healthAssessment.service)
  { template: 'Cảnh báo chờ kiểm chứng: {alert}', fragments: { alert: 'alert' } },
  { template: 'Cần kiểm tra tại chỗ: {alert}', fragments: { alert: 'alert' } },
  { template: 'Đánh giá ngày {date} của {house}', fragments: { house: 'house' } },
  // Bảo trì (maintenance.service, relayUsage.service)
  { template: 'Quá hạn bảo trì: {equipment}', fragments: { equipment: 'equipment' } },
  { template: 'Nhắc bảo trì: {equipment}', fragments: { equipment: 'equipment' } },
  { template: 'Chuyên gia góp ý kế hoạch {equipment}', fragments: { equipment: 'equipment' } },
  { template: 'Đến hạn bảo trì {relays} · {device}', fragments: { relays: 'relays' } },
  { template: 'Đã quá {days} ngày từ lúc đến hạn mà chưa ghi bảo trì.' },
  { template: 'Đã đến hạn {days} ngày mà chưa ghi bảo trì và chưa có phiếu công việc nào đang mở.' },
  // Thiết bị, firmware (device.service, firmwareRollout.service, configSync.service)
  { template: 'Cấu hình chưa được áp · {device}' },
  { template: 'Đợt cập nhật firmware {version} đã xong' },
  { template: 'Đợt cập nhật firmware {version} đã tạm dừng' },
  { template: '{actor} đã cập nhật firmware', fragments: { actor: 'actor' } },
  { template: '{actor} đã gửi lệnh tới thiết bị', fragments: { actor: 'actor' } },
  { template: '{device} đã được đăng ký vào Zone "{zone}".' },
  { template: '{device} đã được dời từ Zone "{from}" sang Zone "{to}".' },
  { template: 'Camera {device} đã được đăng ký vào nhà "{house}".' },
  { template: 'Kỹ thuật viên đã gỡ {device} khỏi {place}. Lý do: {reason}', fragments: { place: 'place' } },
  { template: 'Kỹ thuật viên đã khôi phục {device} tại {place}. Lý do: {reason}', fragments: { place: 'place' } },
  { template: '{device} đang được cập nhật lên firmware {version}.' },
  { template: '{done}/{total} bộ điều khiển đã chạy firmware {version}.' },
  // Khác (birdCount, recommendation, system.service)
  { template: 'Tỷ lệ chim về giảm tại {house}' },
  { template: 'Khuyến nghị mới cho nhà "{house}"' },
  {
    template: 'Luật "{rule}": {condition}. Mở mục Khuyến nghị để chấp nhận hoặc từ chối.',
    fragments: { condition: 'condition' },
  },
  { template: 'Ngưỡng mặc định đã đổi: {count} Zone của {farm} khác mặc định mới' },
  // Nội dung của mục duyệt, gợi ý, đề xuất
  { template: '{place}: thay đổi đã được áp dụng, chờ chuyên gia giữ, hoàn tác hoặc chỉnh lại.', fragments: { place: 'place' } },
  { template: 'Zone "{zone}": gợi ý của hệ thống chờ chuyên gia duyệt hoặc từ chối.' },
  { template: 'Nhà "{house}": luật mới chỉ chạy khi chuyên gia duyệt.' },
  // Tiêu đề việc chờ chuyên gia (expertQueue.service)
  { template: 'Thay đổi {group}', fragments: { group: 'group' } },
  { template: 'Đề xuất hệ số mờ của {zone}' },
  { template: 'Ngày {date} lệch đánh giá' },
  { template: 'Báo cáo ngày đến {date}' },
  { template: 'Báo cáo tuần đến {date}' },
  { template: 'Báo cáo tháng đến {date}' },
  { template: 'Báo cáo theo yêu cầu đến {date}' },
  { template: 'Mùa vụ {zone}' },
  // Nội dung quyết định của chuyên gia: "{nơi} lúc {giờ}. {chi tiết}"
  { template: '{place} lúc {time}. {detail}', fragments: { place: 'place', detail: 'detail' } },
  { template: '{place} lúc {time}', fragments: { place: 'place' } },
  // Nơi chốn đứng riêng (nội dung lời nhắc)
  { template: 'Nhà "{house}"' },
  { template: 'Trang trại "{farm}"' },
  // Tài khoản (admin.service): chủ chính xoá tài khoản, yêu cầu xoá bị từ chối
  { template: 'Chủ nhà yến của trang trại "{farm}" đã xoá tài khoản, quyền chủ sở hữu đã được chuyển cho bạn.' },
  { template: 'Yêu cầu xoá tài khoản của bạn chưa được thực hiện. Lý do: {reason}' },
  // Camera, thiết bị (cameraSource.service, device.service)
  { template: 'Địa chỉ camera {device} của nhà "{house}" đã được cập nhật.' },
  { template: 'Thiết bị {device} đã được dời từ Zone "{from}" sang Zone "{to}"' },
  { template: 'Thiết bị {device} đã được thay bằng {replacement}. Lý do: {reason}' },
  { template: 'Thiết bị {device} đã được gỡ khỏi {place}. Lý do: {reason}', fragments: { place: 'place' } },
  { template: 'Lệnh {command} đã được gửi tới {device} ở Zone "{zone}".' },
  // Ngưỡng mặc định đổi (system.service): từng Zone kèm khoá ngưỡng khác mặc định mới
  {
    template: '{lines}. Ngưỡng các Zone giữ nguyên; đặt lại hoặc sửa nếu cần.',
    fragments: { lines: 'defaultLines' },
  },
  // Phiếu công việc (workOrder.service): tiêu đề thông báo kèm tiêu đề phiếu
  { template: 'Phiếu công việc mới: {title}', fragments: { title: 'workOrder' } },
  { template: 'Sự cố quay lại: {title}', fragments: { title: 'workOrder' } },
  { template: 'Đến hạn bảo trì: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc đã có người nhận làm: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc chờ duyệt: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc bị mở lại: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc đã huỷ: {title}', fragments: { title: 'workOrder' } },
  { template: 'Cảnh báo của phiếu công việc đã bị bác bỏ: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc được giao cho bạn: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc chưa ai bắt đầu: {title}', fragments: { title: 'workOrder' } },
  { template: 'Phiếu công việc chuyển cho bạn: {title}', fragments: { title: 'workOrder' } },
  { template: 'Thiết bị của phiếu công việc đã bị gỡ: {title}', fragments: { title: 'workOrder' } },
  { template: 'Thiết bị của phiếu công việc đã được thay: {title}', fragments: { title: 'workOrder' } },
  { template: 'Thiết bị của phiếu công việc đã được dời: {title}', fragments: { title: 'workOrder' } },
  { template: 'Chưa ai xác nhận: {alert}', fragments: { alert: 'alert' } },
  { template: 'Nhắc lại: {alert}', fragments: { alert: 'alert' } },
  // Nội dung thông báo và ghi chú lịch sử phiếu công việc
  { template: '{name} đã nhận làm phiếu này thay bạn.' },
  { template: '{note} Phiếu vẫn mở: chủ nhà yến quyết định làm tiếp hay huỷ phiếu.' },
  { template: 'Nhận làm thay {name}', fragments: { name: 'actor' } },
  { template: 'Kiểm tra theo checklist "{checklist}" thấy hỏng' },
  { template: 'Báo xong, {note}' },
  { template: 'Cảnh báo đã bị bác bỏ: {note}' },
  { template: 'Cảnh báo của phiếu đã bị bác bỏ: {note}' },
  { template: 'Dữ liệu giữ phục hồi {minutes} phút (BR-41)' },
  // Bảo trì theo lịch (maintenance.service)
  { template: 'Đã đến hạn {days} ngày mà chưa ghi bảo trì.' },
  {
    template: 'Kế hoạch {equipment} của {house} đến hạn (mỗi {interval} ngày).',
    fragments: { equipment: 'equipment', house: 'house' },
  },
  // Lý do chưa có gợi ý hệ số (tuningSuggestion.service)
  { template: 'Cần ít nhất {min} ngày dữ liệu từ firmware ≥ 1.1.0 (hiện có {days} ngày)' },
  { template: 'Dữ liệu chưa đủ khớp để gợi ý (R² = {r2} < {min}), gợi ý chưa đáng tin' },
]

// Tiêu đề cảnh báo backend ghép (alert.service, sensorAnomaly, forecast, birdCount) — nằm trong tiêu đề thông báo
const ALERT_RULES: TextRule[] = [
  { template: 'Vượt ngưỡng tại {place}' },
  { template: 'Camera đếm chim {device} mất kết nối' },
  { template: 'Camera đếm chim {device} xử lý chậm' },
  { template: 'Thiết bị {device} mất kết nối' },
  { template: 'Cảm biến bất thường tại {zone}' },
  { template: 'Cảm biến giữa các thiết bị lệch nhau tại {zone}' },
  { template: 'Tỷ lệ chim về giảm tại {house}' },
  { template: '{metric} tại {zone} có thể sắp vượt ngưỡng', fragments: { metric: 'metric' } },
  { template: '{type} tại {place}', fragments: { type: 'alert' }, patterns: { type: ALERT_LABEL_PATTERN } },
]

// Ghi chú NH3/CO2 backend nối sau nội dung cảnh báo vượt ngưỡng (alert.service AIR_QUALITY_NOTE)
const AIR_QUALITY_NOTE =
  'NH3, CO2 chỉ để theo dõi và cảnh báo theo ngưỡng của Zone (chưa có giới hạn chuẩn cho nhà yến); quạt không tự chạy theo chỉ số này'
// Câu cuối backend nối sau danh sách giờ chạy bơm, quạt (relayUsage.service)
const MAINTENANCE_DUE_SUFFIX = 'Xác nhận cảnh báo sau khi bảo trì để đếm lại từ 0.'

// Nội dung cảnh báo (alert.message, cũng là mô tả phiếu sửa chữa) do backend hoặc firmware ghép; câu cố định của firmware
// dịch thẳng trong bảng dịch
const ALERT_MESSAGE_RULES: TextRule[] = [
  { template: 'Không nhận được tín hiệu từ camera đếm chim {device} tại {house}; số đếm chim đang gián đoạn.' },
  {
    template: 'Camera đếm chim {device} tại {house} chỉ xử lý {fps} khung hình/giây (cần từ {min}); số đếm chim có thể thiếu.',
  },
  { template: 'Không nhận được tín hiệu từ {device} tại {zone} quá thời gian cho phép.' },
  {
    template:
      '{device} ({zone}) vẫn chạy cấu hình cũ sau {count} lần kết nối liên tiếp; hệ thống đang gửi lại cấu hình mỗi phút.',
  },
  {
    template: 'Tỷ lệ chim về {rate}%, giảm {drop}% so với trung bình {days} ngày trước ({average}%); {rain}',
    fragments: { rain: 'part' },
  },
  {
    template: 'Dự báo khoảng {minutes} phút nữa {metric} lên {value} (ngưỡng {limit}) (sai số dự báo trung bình ±{error})',
    fragments: { metric: 'metric' },
  },
  {
    template: 'Dự báo khoảng {minutes} phút nữa {metric} xuống {value} (ngưỡng {limit}) (sai số dự báo trung bình ±{error})',
    fragments: { metric: 'metric' },
  },
  { template: 'Dự báo khoảng {minutes} phút nữa {metric} lên {value} (ngưỡng {limit})', fragments: { metric: 'metric' } },
  { template: 'Dự báo khoảng {minutes} phút nữa {metric} xuống {value} (ngưỡng {limit})', fragments: { metric: 'metric' } },
  { template: `{breaches}. ${AIR_QUALITY_NOTE}`, fragments: { breaches: 'part' } },
  { template: `{loads}. ${MAINTENANCE_DUE_SUFFIX}`, fragments: { loads: 'part' } },
  { template: 'Thiết bị {device} báo {type}', fragments: { type: 'alertCode' } },
  // Mô tả phiếu công việc mở từ khuyến nghị (recommendation.service)
  { template: 'Khuyến nghị từ luật "{rule}" ({condition})', fragments: { condition: 'condition' } },
  // Firmware (main.cpp): tải không theo relay, phun sương không tăng ẩm (số phút đổi theo PUMP_DRY_RETRY_MIN)
  { template: '{load} bật nhưng dòng chỉ {current} A (bình thường {normal} A)', fragments: { load: 'metric' } },
  { template: '{load} tắt nhưng vẫn có dòng {current} A', fragments: { load: 'metric' } },
  {
    template:
      'Phun sương không làm tăng độ ẩm — đã tự ngừng phun, sẽ thử lại sau {minutes} phút; kiểm tra nước, béc phun, cửa và vị trí cảm biến',
  },
  // Ghi chú hệ thống khi tự đóng cảnh báo (device.service)
  { template: 'Thiết bị đã được gỡ bỏ: {reason}', fragments: { reason: 'actor' } },
  // Cảnh báo bảo trì theo giờ chạy / lần đóng cắt (maintenance.service)
  {
    template:
      '{equipment} của {device} ({zone}) đã {count} giờ chạy kể từ lần bảo trì trước (kế hoạch: mỗi {interval} giờ chạy).',
    fragments: { equipment: 'equipment' },
    patterns: { count: NUMBER_PATTERN },
  },
  {
    template:
      '{equipment} của {device} ({zone}) đã {count} lần đóng cắt kể từ lần bảo trì trước (kế hoạch: mỗi {interval} lần đóng cắt).',
    fragments: { equipment: 'equipment' },
    patterns: { count: NUMBER_PATTERN },
  },
]

// Các phần nối thành danh sách trong nội dung cảnh báo: chỉ số vượt ngưỡng (", "), dấu hiệu cảm biến bất thường và giờ chạy
// bơm, quạt ("; "), mưa trong phiên đếm
const ALERT_PART_RULES: TextRule[] = [
  {
    template: '{metric} {value} (vượt ngưỡng {limit})',
    fragments: { metric: 'metric' },
    patterns: { metric: METRIC_NAME_PATTERN, value: NUMBER_PATTERN, limit: NUMBER_PATTERN },
  },
  {
    template: '{metric} {value} (dưới ngưỡng {limit})',
    fragments: { metric: 'metric' },
    patterns: { metric: METRIC_NAME_PATTERN, value: NUMBER_PATTERN, limit: NUMBER_PATTERN },
  },
  {
    template: '{metric} đứng yên ở {value} suốt {minutes} phút trong khi các chỉ số khác vẫn thay đổi, nghi cảm biến bị kẹt',
    fragments: { metric: 'metric' },
  },
  {
    template: '{metric} đứng yên ở {value} suốt {minutes} phút, mọi chỉ số đều đứng yên, nghi bộ điều khiển bị treo',
    fragments: { metric: 'metric' },
  },
  {
    template:
      '{metric} nhảy bất thường {count} lần (lớn nhất {max}) giữa 2 lần đo liền nhau. Nghi nhiễu đường truyền cảm biến hoặc cảm biến hỏng.',
    fragments: { metric: 'metric' },
  },
  {
    template: '{metric} của {first} và {second} lệch nhau {difference} (trung bình 1 giờ), một trong hai cảm biến có thể bị trôi',
    fragments: { metric: 'metric' },
  },
  {
    template:
      '{relay} của {device} ({zone}) đã chạy {hours} giờ / {switches} lần đóng cắt kể từ lần bảo trì trước (mốc {limitHours} giờ hoặc {limitSwitches} lần)',
    fragments: { relay: 'relay' },
  },
  { template: 'mưa trong phiên đếm {rain} mm' },
]

// Điều kiện luật khuyến nghị (recommendation.service describeCondition): chỉ số ghi bằng mã
const CONDITION_RULES: TextRule[] = [
  { template: '{indicator} ≥ {value} trong {days} ngày' },
  { template: '{indicator} ≤ {value} trong {days} ngày' },
]

// Nơi chốn trong nội dung (expertReview.service placeOf, các notifyExpertDecision)
const PLACE_RULES: TextRule[] = [
  { template: 'Camera {device}, nhà "{house}"' },
  { template: 'Nhà "{house}"' },
  { template: 'Hồ sơ "{profile}"' },
  // Nơi gỡ thiết bị (device.service locateDevice)
  { template: 'nhà "{house}"' },
  { template: 'Zone "{zone}"' },
  { template: '{zone}, chu kỳ đóng ngày {date}' },
]

// Chi tiết của quyết định (ngoài danh sách thay đổi tham số)
const DETAIL_RULES: TextRule[] = [
  { template: 'Lý do: {note}' },
  { template: '{count} vòng' },
  { template: '{count} luật đang bật' },
  { template: '{count} luật đang bật, đề xuất đang chờ của chủ nhà yến đã bỏ' },
  { template: 'Áp từ {date}: {profiles} hồ sơ theo mùa, {temporary} khung tạm' },
  { template: 'Áp từ {date}: {profiles} hồ sơ theo mùa, {temporary} khung tạm, về khung mặc định hệ thống' },
  {
    template:
      'Áp từ {date}: {profiles} hồ sơ theo mùa, {temporary} khung tạm, khung mặc định của nhà sáng {morning}, chiều {evening}',
  },
  { template: '{before} → {after}', fragments: { before: 'stage', after: 'stage' } },
]

// Đổi "{tên}" trong mẫu thành nhóm bắt; phần chữ còn lại thoát ký tự đặc biệt của RegExp
function compile(rules: TextRule[]): CompiledRule[] {
  return rules.map(rule => {
    const names: string[] = []
    const source = rule.template
      .split(/(\{\w+\})/)
      .map(part => {
        const variable = /^\{(\w+)\}$/.exec(part)
        if (!variable) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        names.push(variable[1])
        return `(${rule.patterns?.[variable[1]] ?? '.+?'})`
      })
      .join('')
    return { ...rule, names, pattern: new RegExp(`^${source}$`) }
  })
}

const COMPILED_SENTENCES = compile(SENTENCE_RULES)
const COMPILED_ALERTS = compile(ALERT_RULES)
const COMPILED_ALERT_MESSAGES = compile(ALERT_MESSAGE_RULES)
const COMPILED_ALERT_PARTS = compile(ALERT_PART_RULES)
const COMPILED_CONDITIONS = compile(CONDITION_RULES)
const COMPILED_PLACES = compile(PLACE_RULES)
const COMPILED_DETAILS = compile(DETAIL_RULES)

// Một khoá ngưỡng khác mặc định mới trong thông báo đổi ngưỡng mặc định (system.service): "humidity_min 70 (mặc định mới 75)"
const DEFAULT_ITEM_PATTERN = /^([a-z0-9_]+) (\S+) \(mặc định mới (\S+)\)$/

// Tiêu đề phiếu công việc nằm trong câu: "Sửa chữa: {tiêu đề cảnh báo}" dịch cả tiêu đề cảnh báo, "Đến hạn …" theo thiết bị
function translateWorkOrderTitle(title: string): string {
  if (title.startsWith(REPAIR_PREFIX)) {
    return t('Sửa chữa: {name}', { name: translateFragment(title.slice(REPAIR_PREFIX.length), 'alert') })
  }
  return getWorkOrderTitle({ title, kind: 'PREVENTIVE', alert_type: null })
}

// "Tầng 1: humidity_min 70 (mặc định mới 75), temperature_max 34 (mặc định mới 35); Tầng 2: …" → tên ngưỡng theo ngôn ngữ
function translateDefaultLines(text: string): string {
  return text
    .split('; ')
    .map(line => {
      const separator = line.indexOf(': ')
      if (separator < 0) return line
      const items = line
        .slice(separator + 2)
        .split(', ')
        .map(item => {
          const match = DEFAULT_ITEM_PATTERN.exec(item)
          const keyLabel = match ? getChangeKeyLabel(match[1]) : null
          if (!match || !keyLabel) return item
          return t('{key} {value} (mặc định mới {default})', { key: keyLabel.label, value: match[2], default: match[3] })
        })
      return `${line.slice(0, separator)}: ${items.join(', ')}`
    })
    .join('; ')
}

// Mẫu đầu tiên khớp → câu dịch; không mẫu nào khớp thì null
function applyRules(text: string, rules: CompiledRule[]): string | null {
  for (const rule of rules) {
    const match = rule.pattern.exec(text)
    if (!match) continue
    const values: TranslationValues = {}
    rule.names.forEach((name, index) => {
      const value = match[index + 1]
      const kind = rule.fragments?.[name]
      values[name] = kind ? translateFragment(value, kind) : value
    })
    return t(rule.template, values)
  }
  return null
}

// Một dòng "Tên tham số (đơn vị): cũ → mới" của danh sách thay đổi
function translateChange(segment: string): string {
  const match = /^(.+): (.+) → (.+)$/.exec(segment)
  if (!match) return applyRules(segment, COMPILED_DETAILS) ?? segment
  const field = FIELD_BY_BACKEND_LABEL[match[1]]
  const keyLabel = field ? getChangeKeyLabel(field) : null
  if (!keyLabel) return segment
  const unit = keyLabel.unit.trim()
  const label = unit ? `${keyLabel.label} (${unit})` : keyLabel.label
  const translateValue = (value: string) => (CHANGE_VALUE_KEYS.has(value) ? t(value) : value)
  return `${label}: ${translateValue(match[2])} → ${translateValue(match[3])}`
}

function translateFragment(value: string, kind: FragmentKind): string {
  switch (kind) {
    case 'group': {
      const group = GROUP_BY_BACKEND_LABEL[value]
      return group ? getParameterReviewGroupLabel(group).toLowerCase() : value
    }
    case 'equipment': {
      const equipment = EQUIPMENT_BY_BACKEND_LABEL[value]
      return equipment ? getMaintenanceEquipmentLabel(equipment).toLowerCase() : value
    }
    case 'relay': {
      const relay = RELAY_BY_BACKEND_LABEL[value]
      return relay ? getRelayLabel(relay).toLowerCase() : value
    }
    case 'relays':
      return value
        .split(', ')
        .map(part => translateFragment(part, 'relay'))
        .join(', ')
    case 'alert': {
      const alertType = ALERT_TYPE_BY_BACKEND_LABEL[value]
      if (alertType) return getAlertTypeLabel(alertType)
      return applyRules(value, COMPILED_ALERTS) ?? value
    }
    case 'alertCode':
      return ALERT_TYPES.includes(value as AlertType) ? getAlertTypeLabel(value as AlertType) : value
    case 'condition': {
      // Mã chỉ số đổi thành nhãn trước khi dựng câu; mã lạ thì giữ nguyên
      const match = /^(\w+) /.exec(value)
      const indicator = match?.[1] as RecommendationIndicator | undefined
      const label = indicator && RECOMMENDATION_INDICATORS.includes(indicator) ? getRecommendationIndicatorLabel(indicator).label : null
      const withLabel = label && match ? label + value.slice(match[1].length) : value
      return applyRules(withLabel, COMPILED_CONDITIONS) ?? withLabel
    }
    case 'part':
      return translateParts(value) ?? t(value)
    case 'workOrder':
      return translateWorkOrderTitle(value)
    case 'defaultLines':
      return translateDefaultLines(value)
    case 'metric': {
      // Backend viết thường tên chỉ số giữa câu ("độ ẩm"): tra theo chữ hoa đầu rồi viết thường lại
      const capitalized = value.charAt(0).toUpperCase() + value.slice(1)
      if (capitalized === value) return t(value)
      const translated = t(capitalized)
      return translated === capitalized ? value : translated.toLowerCase()
    }
    case 'place':
      return applyRules(value, COMPILED_PLACES) ?? value
    case 'detail':
      // Danh sách thay đổi tham số nối bằng "; "; còn lại là một câu chi tiết hoặc ghi chú người dùng gõ
      return value.split('; ').map(translateChange).join('; ')
    case 'house':
      return value === 'nhà yến' ? t('nhà yến') : value
    // actor, stage: nhãn đã có trong bảng dịch chung (Quản trị viên, Đang dẫn dụ…)
    default:
      return t(value)
  }
}

// Một danh sách các phần nối bằng "; " hoặc ", " của nội dung cảnh báo; chỉ dịch khi mọi phần đều khớp mẫu
function translateParts(text: string): string | null {
  for (const separator of ['; ', ', ']) {
    const parts = text.split(separator)
    const translated = parts.map(part => applyRules(part, COMPILED_ALERT_PARTS))
    if (translated.every(part => part !== null)) return translated.join(separator)
  }
  return null
}

// Tiêu đề, nội dung do backend ghép sẵn tiếng Việt (thông báo, cảnh báo, ghi chú tự đóng, mô tả phiếu công việc) theo ngôn ngữ
// của app; tiếng Việt giữ nguyên chuỗi backend
export function translateNotificationText(text: string): string {
  if (getCurrentLanguage() === 'vi' || text === '') return text
  const exact = t(text)
  if (exact !== text) return exact
  return (
    applyRules(text, COMPILED_SENTENCES) ??
    applyRules(text, COMPILED_ALERTS) ??
    applyRules(text, COMPILED_ALERT_MESSAGES) ??
    translateParts(text) ??
    text
  )
}
