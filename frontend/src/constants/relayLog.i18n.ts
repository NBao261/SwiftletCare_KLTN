import type { Dictionary } from '@/lib/i18n';
import { prefixLabels, relayChangeCauseDict } from '@/constants/enumLabels.i18n';

// Từ điển tab Nhật ký relay của trang Zone (ENV-FR-031, ANALYTICS-FR-018)
const vi = {
  'tab.overview': 'Tổng quan',
  'tab.relayLog': 'Nhật ký rơ-le',
  'tab.label': 'Nội dung của Zone',

  'range.label': 'Khoảng thời gian',
  'range.24h': '24 giờ qua',
  'range.3d': '3 ngày',
  'range.7d': '7 ngày',

  'relay.misting': 'Phun sương',
  'relay.ventilation': 'Quạt',
  'relay.speaker': 'Loa',
  'relay.all': 'Tất cả rơ-le',
  'cause.all': 'Tất cả nguyên nhân',
  ...prefixLabels('cause.', relayChangeCauseDict.vi),

  'chart.title': 'Đóng cắt mỗi giờ',
  'chart.help': 'Số lần rơ-le đổi trạng thái mỗi giờ, tách theo tự động, chỉnh tay và bị ép.',
  'chart.auto': 'Tự động',
  'chart.manual': 'Chỉnh tay',
  'chart.forced': 'Bị ép',
  'chart.average': 'Mức trung bình cho phép mỗi giờ',
  'chart.offline': 'Bộ điều khiển mất kết nối, không có dữ liệu',
  'chart.offlineDevices': 'Mất kết nối: {devices}',
  'chart.axis': 'Số lần',
  'chart.budgetNote': 'Hạn mức tính trên lần tự động của cả ngày, nên vài giờ vượt đường trung bình chưa phải vượt hạn mức. Trong khoảng này: {auto} lần tự động, hạn mức {budget} lần.',
  'chart.empty': 'Chưa có lần đóng cắt nào trong khoảng này',
  'chart.loadError': 'Không tải được số lần đóng cắt',

  'table.title': 'Các lần đổi rơ-le',
  'table.help': 'Mới nhất trước. Mỗi dòng ghi nguyên nhân và số đo lúc đổi.',
  'table.filterRelay': 'Lọc theo rơ-le',
  'table.filterCause': 'Lọc theo nguyên nhân',
  'table.at': 'Lúc',
  'table.device': 'Bộ điều khiển',
  'table.relay': 'Rơ-le',
  'table.state': 'Bật/Tắt',
  'table.cause': 'Nguyên nhân',
  'table.detail': 'Chi tiết',
  'table.on': 'Bật',
  'table.off': 'Tắt',
  'table.emptyTitle': 'Chưa có lần đổi rơ-le nào',
  'table.emptyDesc': 'Đổi khoảng thời gian hoặc bộ lọc để xem thêm.',
  'table.loadError': 'Không tải được nhật ký rơ-le',

  'detail.demand': 'nhu cầu {value} %',
  'detail.compensation': 'bù thời tiết {value} điểm',
  'detail.manual': '{name}, tới {time}',
  'detail.safeState': 'Mẫu đo cũ hoặc lỗi cảm biến',
  'detail.mistingLatch': 'Phun sương không hiệu quả còn mở',
};

export type RelayLogKey = keyof typeof vi;

const en: Record<RelayLogKey, string> = {
  'tab.overview': 'Overview',
  'tab.relayLog': 'Relay log',
  'tab.label': 'Zone content',

  'range.label': 'Time range',
  'range.24h': 'Last 24 hours',
  'range.3d': '3 days',
  'range.7d': '7 days',

  'relay.misting': 'Misting',
  'relay.ventilation': 'Fan',
  'relay.speaker': 'Speaker',
  'relay.all': 'All relays',
  'cause.all': 'All causes',
  ...prefixLabels('cause.', relayChangeCauseDict.en),

  'chart.title': 'Switching per hour',
  'chart.help': 'How many times each relay changed state per hour, split into automatic, manual and forced.',
  'chart.auto': 'Automatic',
  'chart.manual': 'Manual',
  'chart.forced': 'Forced',
  'chart.average': 'Average allowed per hour',
  'chart.offline': 'Controller offline, no data',
  'chart.offlineDevices': 'Offline: {devices}',
  'chart.axis': 'Times',
  'chart.budgetNote': 'The budget counts the automatic changes of a whole day, so a few hours above the average line do not exceed it. In this range: {auto} automatic changes, budget {budget}.',
  'chart.empty': 'No switching in this range',
  'chart.loadError': 'Could not load the switching counts',

  'table.title': 'Relay changes',
  'table.help': 'Newest first. Each row gives the cause and the readings at the change.',
  'table.filterRelay': 'Filter by relay',
  'table.filterCause': 'Filter by cause',
  'table.at': 'At',
  'table.device': 'Controller',
  'table.relay': 'Relay',
  'table.state': 'On/Off',
  'table.cause': 'Cause',
  'table.detail': 'Details',
  'table.on': 'On',
  'table.off': 'Off',
  'table.emptyTitle': 'No relay changes yet',
  'table.emptyDesc': 'Change the time range or the filters to see more.',
  'table.loadError': 'Could not load the relay log',

  'detail.demand': 'demand {value} %',
  'detail.compensation': 'weather offset {value} points',
  'detail.manual': '{name}, until {time}',
  'detail.safeState': 'Stale reading or sensor fault',
  'detail.mistingLatch': 'Ineffective misting still open',
};

export const relayLogDict: Dictionary<RelayLogKey> = { vi, en };
