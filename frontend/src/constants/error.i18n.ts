import type { Dictionary } from '@/lib/i18n';
import type { ApiErrorGroup } from '@/lib/apiError';

// Câu chung của từng nhóm lỗi API (FE_Design 13.16 b); {n} là số giây phải đợi
// rateLimitedNoWait: lỗi 429 mà backend không nói phải đợi bao lâu
export type ApiErrorSentenceKey = ApiErrorGroup | 'rateLimitedNoWait';

const vi: Record<ApiErrorSentenceKey, string> = {
  network: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
  server: 'Máy chủ đang gặp sự cố. Thử lại sau ít phút.',
  rateLimited: 'Bạn thao tác quá nhanh. Thử lại sau {n} giây.',
  rateLimitedNoWait: 'Bạn thao tác quá nhanh. Đợi một lát rồi thử lại.',
  session: 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  notFound: 'Không tìm thấy dữ liệu hoặc dữ liệu đã bị xoá.',
  invalid: 'Thông tin chưa hợp lệ. Kiểm tra các ô đã báo lỗi rồi thử lại.',
  conflict: 'Dữ liệu vừa được thay đổi hoặc đã tồn tại. Tải lại rồi thử lại.',
  upload: 'File quá lớn hoặc không đúng định dạng.',
};

const en: Record<ApiErrorSentenceKey, string> = {
  network: 'Could not reach the server. Check your connection and try again.',
  server: 'The server is having a problem. Try again in a few minutes.',
  rateLimited: 'You are going too fast. Try again in {n} seconds.',
  rateLimitedNoWait: 'You are going too fast. Wait a moment and try again.',
  session: 'Your session has expired. Sign in again to continue.',
  forbidden: "You don't have permission for this action.",
  notFound: 'The data was not found or has been removed.',
  invalid: 'The information is not valid. Check the fields marked with an error and try again.',
  conflict: 'The data has just changed or already exists. Reload and try again.',
  upload: 'The file is too large or in the wrong format.',
};

export const errorDict: Dictionary<ApiErrorSentenceKey> = { vi, en };

// Câu theo mã lỗi backend đã biết: màn cần nói đúng lý do. Câu do client viết, không lấy câu của backend
export type ApiErrorCode =
  | 'INVALID_CURRENT_PASSWORD'
  | 'PASSWORD_UNCHANGED'
  | 'INVALID_RESET_TOKEN'
  | 'ACCOUNT_DISABLED'
  | 'HAS_ACTIVE_DEVICES'
  | 'DUPLICATE_NAME'
  | 'RATING_CLOSED'
  | 'INVALID_UPLOAD'
  | 'SERVICE_UNAVAILABLE'
  | 'OTA_NOTHING_TO_RETRY'
  | 'OTA_ALREADY_ON_VERSION'
  | 'OTA_ROLLOUT_CANCELLED'
  | 'OTA_IMAGE_GONE'
  | 'OTA_IN_ROLLOUT'
  | 'DEVICE_NOT_ONLINE'
  | 'DEVICE_IN_SERVICE'
  | 'DEVICE_RESERVED';

const viCodes: Record<ApiErrorCode, string> = {
  INVALID_CURRENT_PASSWORD: 'Mật khẩu hiện tại chưa đúng.',
  PASSWORD_UNCHANGED: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  INVALID_RESET_TOKEN: 'Mã đặt lại không đúng hoặc đã hết hạn. Gửi lại mã mới.',
  ACCOUNT_DISABLED: 'Tài khoản này đã bị khoá. Liên hệ Quản trị viên để mở lại.',
  HAS_ACTIVE_DEVICES: 'Còn thiết bị đang dùng ở đây. Gỡ thiết bị ở tab Thiết bị của từng nhà yến rồi thử lại.',
  DUPLICATE_NAME: 'Đã có mục trùng tên. Đặt tên khác.',
  RATING_CLOSED: 'Đã hết hạn chấm ngày này.',
  INVALID_UPLOAD: 'File quá lớn, quá nhiều file hoặc không đúng định dạng.',
  SERVICE_UNAVAILABLE: 'Tính năng này tạm chưa dùng được. Thử lại sau ít phút.',
  OTA_NOTHING_TO_RETRY: 'Bản cập nhật này đã được gửi lại hoặc không còn lỗi. Tải lại trang để xem tình trạng mới.',
  OTA_ALREADY_ON_VERSION: 'Bộ điều khiển đã chạy bản firmware này, không cần gửi lại.',
  OTA_ROLLOUT_CANCELLED: 'Quản trị viên đã huỷ đợt cập nhật của bản này nên không gửi lại được.',
  OTA_IMAGE_GONE: 'Bản firmware này không còn trên hệ thống. Nhờ Quản trị viên gửi bản mới.',
  OTA_IN_ROLLOUT: 'Bộ điều khiển đang trong một đợt cập nhật firmware khác. Chờ đợt đó xong rồi thử lại.',
  DEVICE_NOT_ONLINE: 'Bộ điều khiển đang mất kết nối. Chỉ gửi được khi bộ điều khiển đang kết nối.',
  DEVICE_IN_SERVICE: 'Thiết bị đang hoạt động ở một trang trại. Gỡ thiết bị khỏi nhà yến trước rồi thử lại.',
  DEVICE_RESERVED: 'Thiết bị đã được cấp cho một kế hoạch lắp đặt hoặc phiếu thay máy đang mở. Đổi sang máy khác hay đóng kế hoạch, phiếu đó trước rồi thử lại.',
};

const enCodes: Record<ApiErrorCode, string> = {
  INVALID_CURRENT_PASSWORD: 'The current password is not correct.',
  PASSWORD_UNCHANGED: 'The new password must differ from the current one.',
  INVALID_RESET_TOKEN: 'The reset code is wrong or has expired. Request a new code.',
  ACCOUNT_DISABLED: 'This account is locked. Contact the administrator to reopen it.',
  HAS_ACTIVE_DEVICES: 'Devices are still in use here. Remove them in the Devices tab of each swiftlet house, then try again.',
  DUPLICATE_NAME: 'An item with this name already exists. Choose another name.',
  RATING_CLOSED: 'The rating period for this day has ended.',
  INVALID_UPLOAD: 'The file is too large, there are too many files, or the format is wrong.',
  SERVICE_UNAVAILABLE: 'This feature is not available right now. Try again in a few minutes.',
  OTA_NOTHING_TO_RETRY: 'This update was already sent again or has no error any more. Reload the page to see the latest state.',
  OTA_ALREADY_ON_VERSION: 'The controller already runs this firmware, so there is nothing to send again.',
  OTA_ROLLOUT_CANCELLED: 'The Administrator cancelled the rollout of this version, so it cannot be sent again.',
  OTA_IMAGE_GONE: 'This firmware is no longer on the system. Ask the Administrator to send a new version.',
  OTA_IN_ROLLOUT: 'The controller is in another firmware rollout. Wait until it ends and try again.',
  DEVICE_NOT_ONLINE: 'The controller is offline. It can only be sent while the controller is connected.',
  DEVICE_IN_SERVICE: 'The device is running on a farm. Remove it from its swiftlet house first, then try again.',
  DEVICE_RESERVED: 'The device is allocated to an open installation plan or replacement work order. Switch to another device or close that plan or work order first, then try again.',
};

export const errorCodeDict: Dictionary<ApiErrorCode> = { vi: viCodes, en: enCodes };
