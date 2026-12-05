// Lý do một lần cập nhật firmware không thành công: TIMEOUT do backend ghi, còn lại do bộ điều khiển báo (firmware từ 2.4.10)
export const OTA_FAILURE_KINDS = ['TIMEOUT', 'BAD_URL', 'CONNECT', 'HTTP', 'NO_LENGTH', 'NO_SPACE', 'INCOMPLETE', 'SHA_MISMATCH', 'WRITE_FAILED'] as const;
export type OtaFailureKind = (typeof OTA_FAILURE_KINDS)[number];

// HTTP_<mã> gộp một câu; bản ghi cũ không có lý do là quá hạn xác nhận
export function otaFailureKind(reason?: string | null): OtaFailureKind {
  if (reason?.startsWith('HTTP_')) return 'HTTP';
  return (OTA_FAILURE_KINDS as readonly string[]).includes(reason ?? '') ? (reason as OtaFailureKind) : 'TIMEOUT';
}

// Trang hỏi lại danh sách bộ điều khiển chừng này một lần khi còn máy đang cập nhật, để tiến độ chạy
export const OTA_PROGRESS_POLL_MS = 10_000;
export const hasPendingOta = (nodes: Array<{ ota_pending?: unknown }> | undefined): boolean =>
  (nodes ?? []).some(node => Boolean(node.ota_pending));
