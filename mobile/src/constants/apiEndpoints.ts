// Địa chỉ backend — route không có tiền tố, theo docs/api/api-spec.yaml
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'
export const WEBSOCKET_BASE_URL = process.env.EXPO_PUBLIC_WS_URL ?? 'ws://localhost:3000'
// Gốc HLS của MediaMTX — video không đi qua backend (Report 4 D8)
export const STREAM_BASE_URL = process.env.EXPO_PUBLIC_STREAM_URL ?? 'http://localhost:8888'
// Khoá Vietmap của ô bản đồ vị trí trang trại (như VITE_VIETMAP_API_KEY của web); để trống thì dùng OpenStreetMap
export const VIETMAP_API_KEY = process.env.EXPO_PUBLIC_VIETMAP_API_KEY

// Mọi đường dẫn API của app — không viết URL cứng trong hook hay màn hình
export const ENDPOINTS = {
  // Xác thực (AUTH-FR-*)
  AUTH_LOGIN: '/auth/login',
  AUTH_REFRESH: '/auth/refresh',
  AUTH_LOGOUT: '/auth/logout',
  // Tài khoản đang đăng nhập, cùng dạng user của đăng nhập: đọc lại sau khi liên kết Telegram hay yêu cầu xoá (ALERT-FR-013,
  // AUTH-FR-012)
  AUTH_ME: '/auth/me',
  AUTH_FORGOT_PASSWORD: '/auth/forgot-password',
  AUTH_RESET_PASSWORD: '/auth/reset-password',
  AUTH_CHANGE_PASSWORD: '/auth/password',
  AUTH_NOTIFICATION_PREFERENCES: '/auth/notification-preferences',
  AUTH_TELEGRAM_LINK: '/auth/telegram/link',
  // Yêu cầu xoá tài khoản và dữ liệu cá nhân (AUTH-FR-012)
  AUTH_DELETE_REQUEST: '/auth/delete-request',

  // Trang trại (FARM-FR-*)
  FARMS: '/farms',
  FARM_DETAIL: (farmId: string) => `/farms/${farmId}`,
  FARM_HOUSES: (farmId: string) => `/farms/${farmId}/houses`,
  // Mời và gỡ thành viên farm — chỉ Primary Owner (AUTH-FR-005, EXPERT-FR-001)
  FARM_MEMBERS: (farmId: string) => `/farms/${farmId}/members`,
  FARM_MEMBER: (farmId: string, userId: string) => `/farms/${farmId}/members/${userId}`,
  // Lời mời của farm (AUTH-FR-010): chỉ Primary Owner, lọc theo status (api-spec GET /farms/{id}/invitations)
  FARM_INVITATIONS: (farmId: string) => `/farms/${farmId}/invitations`,
  // Lời mời đang chờ gửi tới email của người đăng nhập, mở từ thông báo ref.kind = invitation; trả lời bằng token (AUTH-FR-010)
  INVITATIONS_RECEIVED: '/invitations/received',
  INVITATION_ACCEPT: (token: string) => `/invitations/${token}/accept`,
  INVITATION_DECLINE: (token: string) => `/invitations/${token}/decline`,
  // Tổng quan farm (ANALYTICS-FR-015): Farm Owner, Domain Expert
  FARM_OVERVIEW: (farmId: string) => `/farms/${farmId}/overview`,
  // So sánh các nhà của farm trong kỳ 7–90 ngày (ANALYTICS-FR-016): Farm Owner, Domain Expert
  FARM_COMPARISON: (farmId: string) => `/farms/${farmId}/comparison`,
  // Trời hiện tại ở toạ độ farm (Open-Meteo): Farm Owner, Domain Expert, Farm Technician của nhà
  HOUSE_WEATHER_CURRENT: (houseId: string) => `/farms/houses/${houseId}/weather/current`,
  // Sửa (PUT) hoặc xoá mềm (DELETE) một nhà; Zone dùng ZONE_DETAIL (FARM-FR-002): chỉ Farm Owner
  HOUSE_DETAIL: (houseId: string) => `/farms/houses/${houseId}`,
  // Nhà đã ghim (★) theo tài khoản, chung web và mobile: đọc danh sách, ghim (PUT), bỏ ghim (DELETE) — Farm Owner, Domain Expert,
  // Farm Technician (nhà được giao)
  PINNED_HOUSES: '/farms/houses/pinned',
  HOUSE_PIN: (houseId: string) => `/farms/houses/${houseId}/pin`,
  HOUSE_ZONES: (houseId: string) => `/farms/houses/${houseId}/zones`,
  ZONE_DETAIL: (zoneId: string) => `/farms/zones/${zoneId}`,
  ZONE_THRESHOLDS: (zoneId: string) => `/farms/zones/${zoneId}/thresholds`,
  ZONE_THRESHOLDS_RESET: (zoneId: string) => `/farms/zones/${zoneId}/thresholds/reset`,
  ZONE_FUZZY_TUNING: (zoneId: string) => `/farms/zones/${zoneId}/fuzzy-tuning`,
  // Áp gợi ý hệ số hiện tại do server tính (EXPERT-FR-011): chỉ chuyên gia (Report 3 4.10.0)
  ZONE_APPLY_SUGGESTION: (zoneId: string) => `/farms/zones/${zoneId}/fuzzy-tuning/apply-suggestion`,
  ZONE_DETECTION_TUNING: (zoneId: string) => `/farms/zones/${zoneId}/detection-tuning`,
  // Về bộ mặc định của backend (EXPERT-FR-008); chủ trại trên farm có chuyên gia thì mở mục duyệt (BR-22)
  ZONE_DETECTION_TUNING_RESET: (zoneId: string) => `/farms/zones/${zoneId}/detection-tuning/reset`,
  HOUSE_BIRD_COUNT_TUNING: (houseId: string) => `/farms/houses/${houseId}/bird-count-tuning`,
  HOUSE_BIRD_COUNT_TUNING_RESET: (houseId: string) => `/farms/houses/${houseId}/bird-count-tuning/reset`,
  // Giai đoạn nhà (FARM-FR-014, BR-46): Farm Owner, Domain Expert
  HOUSE_STAGE: (houseId: string) => `/farms/houses/${houseId}/stage`,
  // Giao kỹ thuật viên vào nhà, đặt thợ chính (AUTH-FR-013) và lịch trực của nhà (AUTH-FR-014): chủ trại
  HOUSE_TECHNICIAN: (houseId: string, userId: string) => `/farms/houses/${houseId}/technicians/${userId}`,
  HOUSE_ROSTER: (houseId: string) => `/farms/houses/${houseId}/roster`,
  // Luật bù thời tiết (ENV-FR-030): chỉ chuyên gia đặt; Farm Owner, kỹ thuật viên đọc (Report 3 4.10.0)
  // (BR-22). Lịch đếm (VISION-FR-019), mức chỉ số sức khỏe (BR-28): chuyên gia và Farm Owner
  HOUSE_WEATHER_RULES: (houseId: string) => `/farms/houses/${houseId}/weather-rules`,
  HOUSE_WEATHER_RULES_PROPOSAL_APPROVE: (houseId: string) => `/farms/houses/${houseId}/weather-rules/proposal/approve`,
  HOUSE_WEATHER_RULES_PROPOSAL_REJECT: (houseId: string) => `/farms/houses/${houseId}/weather-rules/proposal/reject`,
  HOUSE_COUNTING_SCHEDULE: (houseId: string) => `/farms/houses/${houseId}/counting-schedule`,
  HOUSE_HEALTH_LEVELS: (houseId: string) => `/farms/houses/${houseId}/health-levels`,

  // Thiết bị
  SENSOR_NODES: '/devices/sensor-nodes',
  CAMERA_NODES: '/devices/camera-nodes',
  SENSOR_NODE_REGISTER: '/devices/sensor-nodes/register',
  CAMERA_NODE_REGISTER: '/devices/camera-nodes/register',
  // Dời controller sang khu vực khác (FARM-FR-007b); gỡ, khôi phục trong 24 giờ, thay thiết bị (FARM-FR-008)
  SENSOR_NODE_REASSIGN_ZONE: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/reassign-zone`,
  SENSOR_NODE_DECOMMISSION: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/decommission`,
  SENSOR_NODE_RESTORE: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/restore`,
  SENSOR_NODE_REPLACE: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/replace`,
  // Lệnh từ xa (FARM-FR-013): Farm Owner, Farm Technician chỉ gửi được RESTART, thiết bị phải ONLINE
  SENSOR_NODE_COMMANDS: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/commands`,
  SENSOR_NODE_WIFI: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/wifi`,
  SENSOR_NODE_OTA_RETRY: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/ota/retry`,
  CAMERA_NODE_DECOMMISSION: (cameraId: string) => `/devices/camera-nodes/${cameraId}/decommission`,
  CAMERA_NODE_RESTORE: (cameraId: string) => `/devices/camera-nodes/${cameraId}/restore`,
  RELAY_CONTROL: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/relay`,
  RELAY_OVERRIDE: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/relay-override`,
  RELAY_OVERRIDES: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/relay-overrides`,
  // Loa ru (ENV-FR-013b/c): lịch phát và âm lượng, danh mục bài, chọn bài, đánh dấu đã chép thẻ SD, phát thử, dừng — chỉ Farm Owner
  // sửa; danh mục đọc được với mọi role có quyền Zone
  SPEAKER_SCHEDULE: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/speaker-schedule`,
  AUDIO_TRACKS: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/audio-tracks`,
  AUDIO_TRACK: (sensorNodeId: string, trackId: string) => `/devices/sensor-nodes/${sensorNodeId}/audio-tracks/${trackId}`,
  AUDIO_TRACK_SYNC_STATUS: (sensorNodeId: string, trackId: string) =>
    `/devices/sensor-nodes/${sensorNodeId}/audio-tracks/${trackId}/sync-status`,
  AUDIO_TRACK_SELECT: (sensorNodeId: string, trackId: string) =>
    `/devices/sensor-nodes/${sensorNodeId}/audio-tracks/${trackId}/select`,
  AUDIO_TRACK_PLAY_NOW: (sensorNodeId: string, trackId: string) =>
    `/devices/sensor-nodes/${sensorNodeId}/audio-tracks/${trackId}/play-now`,
  AUDIO_STOP: (sensorNodeId: string) => `/devices/sensor-nodes/${sensorNodeId}/audio/stop`,
  CAMERA_STREAM_TOKEN: (cameraId: string) => `/devices/camera-nodes/${cameraId}/stream-token`,
  // Các phiên đếm đã ghi hình của 1 camera trong một ngày (VISION-FR-021), ?date=YYYY-MM-DD giờ Việt Nam
  CAMERA_RECORDINGS: (cameraId: string) => `/devices/camera-nodes/${cameraId}/recordings`,
  // Vẽ vòng đếm của camera (VISION-FR-018): chỉ Domain Expert (Report 3 4.10.0); Farm Owner đọc
  CAMERA_COUNTING_RING: (cameraId: string) => `/devices/camera-nodes/${cameraId}/counting-ring`,
  // Địa chỉ camera IP của camera đếm chim và tình trạng camera (FARM-FR-004b): chỉ Farm Owner, không bao giờ trả mật khẩu
  CAMERA_SOURCE: (cameraId: string) => `/devices/camera-nodes/${cameraId}/source`,

  // Dữ liệu cảm biến (ENV-FR-*)
  TELEMETRY_LATEST: (zoneId: string) => `/telemetry/zones/${zoneId}/latest`,

  // Cảnh báo (ALERT-FR-*)
  ALERTS: '/alerts',
  ALERT_DETAIL: (alertId: string) => `/alerts/${alertId}`,
  ALERT_ACKNOWLEDGE: (alertId: string) => `/alerts/${alertId}/acknowledge`,
  ALERT_VERDICT: (alertId: string) => `/alerts/${alertId}/verdict`,
  // Bằng chứng ±30 phút của cảnh báo suy luận (ALERT-FR-014)
  ALERT_EVIDENCE: (alertId: string) => `/alerts/${alertId}/evidence`,
  // Thợ của nhà trả lời yêu cầu kiểm tra tại chỗ cảnh báo suy luận (EXPERT-FR-021)
  ALERT_ONSITE_CHECK: (alertId: string) => `/alerts/${alertId}/onsite-check`,

  // Work Order sửa chữa (OPS-FR-001…004, G-21): danh sách, chi tiết, bắt đầu, báo xong
  WORK_ORDERS: '/work-orders',
  // MTTA, MTTR, bảo trì đúng hạn của farm hoặc một nhà trong một khoảng (OPS-FR-009): Farm Owner, Domain Expert
  WORK_ORDER_METRICS: '/work-orders/metrics',
  // Nhận máy thay bằng nhãn quét được (OPS-FR-011): WAITING_PARTS → IN_PROGRESS
  WORK_ORDER_REPLACEMENT_RECEIVE: (workOrderId: string) => `/work-orders/${workOrderId}/replacement/receive`,
  // Kế hoạch lắp đặt một nhà (FARM-FR-016…021): lập, sửa nháp, gửi, huỷ (chủ trại); nhận máy, báo thiếu hay hỏng (chủ trại, thợ)
  INSTALLATION_PLANS: '/installation-plans',
  INSTALLATION_PLAN: (planId: string) => `/installation-plans/${planId}`,
  INSTALLATION_PLAN_SUBMIT: (planId: string) => `/installation-plans/${planId}/submit`,
  INSTALLATION_PLAN_CANCEL: (planId: string) => `/installation-plans/${planId}/cancel`,
  INSTALLATION_PLAN_RECEIVE: (planId: string) => `/installation-plans/${planId}/receive`,
  INSTALLATION_PLAN_REPORT: (planId: string) => `/installation-plans/${planId}/report`,
  WORK_ORDER_DETAIL: (workOrderId: string) => `/work-orders/${workOrderId}`,
  WORK_ORDER_START: (workOrderId: string) => `/work-orders/${workOrderId}/start`,
  WORK_ORDER_DONE: (workOrderId: string) => `/work-orders/${workOrderId}/done`,
  // Farm Owner duyệt, mở lại, huỷ, giao lại (OPS-FR-004)
  WORK_ORDER_APPROVE: (workOrderId: string) => `/work-orders/${workOrderId}/approve`,
  WORK_ORDER_REOPEN: (workOrderId: string) => `/work-orders/${workOrderId}/reopen`,
  WORK_ORDER_CANCEL: (workOrderId: string) => `/work-orders/${workOrderId}/cancel`,
  WORK_ORDER_REASSIGN: (workOrderId: string) => `/work-orders/${workOrderId}/reassign`,
  // Ghi một mục checklist của Work Order phòng ngừa (OPS-FR-007, G-22)
  WORK_ORDER_CHECKLIST: (workOrderId: string) => `/work-orders/${workOrderId}/checklist`,

  // Bảo trì phòng ngừa (OPS-FR-005…008, G-22): kế hoạch, kế hoạch đến hạn hoặc quá hạn
  MAINTENANCE_PLANS: '/maintenance/plans',
  MAINTENANCE_DUE: '/maintenance/due',
  MAINTENANCE_PLAN: (planId: string) => `/maintenance/plans/${planId}`,
  MAINTENANCE_PLAN_COMMENTS: (planId: string) => `/maintenance/plans/${planId}/comments`,

  // Hoạt động chuyên gia (EXPERT-FR-009/010/011)
  EXPERT_ACTIVITY: '/expert-activity',
  EXPERT_REVIEWS: '/expert-activity/reviews',
  EXPERT_REVIEW_ACCEPT: (itemId: string) => `/expert-activity/reviews/${itemId}/accept`,
  EXPERT_REVIEW_REVERT: (itemId: string) => `/expert-activity/reviews/${itemId}/revert`,
  // Áp hoặc bác đề xuất sửa thông số từ hiện trường (OPS-FR-010)
  EXPERT_REVIEW_APPLY: (itemId: string) => `/expert-activity/reviews/${itemId}/apply`,
  EXPERT_REVIEW_REJECT: (itemId: string) => `/expert-activity/reviews/${itemId}/reject`,
  EXPERT_PROPOSALS: '/expert-activity/proposals',
  // Farm Owner nhắc chuyên gia việc chỉ chuyên gia làm, mỗi việc một lần (BR-22)
  EXPERT_REMINDERS: '/expert-activity/reminders',
  EXPERT_QUEUE: '/expert-activity/queue',
  // Tỷ lệ cảnh báo suy luận được xác nhận theo loại (EXPERT-FR-003)
  ALERT_VERDICT_STATS: '/alerts/verdict-stats',
  EXPERT_PROPOSAL_APPROVE: (proposalId: string) => `/expert-activity/proposals/${proposalId}/approve`,
  EXPERT_PROPOSAL_REJECT: (proposalId: string) => `/expert-activity/proposals/${proposalId}/reject`,

  // Phân tích (ANALYTICS-FR-*)
  BIRD_COUNT_DAILY: '/analytics/bird-count/daily',
  BIRD_COUNT_TRENDS: '/analytics/bird-count/trends',
  BIRD_COUNT_CURRENT: '/analytics/bird-count/current',
  BIRD_COUNT_BUCKETS: '/analytics/bird-count/buckets',
  ENV_SUMMARY: '/analytics/env/summary',
  CONTROL_PERFORMANCE: '/analytics/control/performance',
  CONTROL_SUGGESTION: '/analytics/control/suggestion',
  AUTONOMY: '/analytics/autonomy',
  FORECAST: '/analytics/forecast',
  ENVIRONMENT_CORRELATION: '/analytics/correlation',
  // Số đo trung bình của nhiều Zone (tối đa 6, `zoneIds` nối bằng dấu phẩy) trong một khoảng
  ENV_COMPARE: '/analytics/env/compare',
  // Điện năng ước tính của bơm và quạt theo tháng, 90 ngày gần nhất (BR-45)
  ENERGY: '/analytics/energy',
  // Nhật ký relay của Zone kèm nguyên nhân, số lần đóng cắt theo giờ, rà soát đóng cắt một ngày (ENV-FR-031, ANALYTICS-FR-018, 019)
  RELAY_LOG: '/analytics/relay-log',
  RELAY_LOG_HOURLY: '/analytics/relay-log/hourly',
  SWITCHING_REVIEW: '/analytics/switching-review',

  // Thông báo trong ứng dụng (EXPERT-FR-006/007)
  NOTIFICATIONS: '/notifications',
  NOTIFICATION_READ: (notificationId: string) => `/notifications/${notificationId}/read`,
  NOTIFICATIONS_READ_ALL: '/notifications/read-all',
  // DELETE: xoá mọi thông báo đã đọc của người gọi (DELETE /notifications với body { ids } xoá các thông báo đã chọn, chỉ cái đã đọc)
  NOTIFICATIONS_READ: '/notifications/read',
  // FCM device token của máy (ALERT-FR-002, G-10): POST đăng ký, DELETE gỡ — theo api-spec của nhánh feat/g10-fcm-push,
  // chưa merge vào develop
  PUSH_TOKENS: '/notifications/push-tokens',

  // Báo cáo sức khoẻ theo nhà (EXPERT-FR-005/006/013)
  HEALTH_REPORTS: '/health-reports',
  // Trạng thái ngày và chấm điểm (ANALYTICS-FR-012, EXPERT-FR-012, BR-31)
  HEALTH_DAYS: '/health-reports/days',
  // Ngày có đánh giá lệch với trạng thái hệ thống (EXPERT-FR-022): Farm Owner, Domain Expert
  HEALTH_DISAGREEMENTS: '/health-reports/disagreements',
  // Độ khớp giữa trạng thái hệ thống và người chấm (ANALYTICS-FR-014, NFR-14): Farm Owner, Domain Expert
  HEALTH_EVALUATION: '/health-reports/evaluation',
  // CSV chỉ số theo ngày của một nhà (EXPERT-FR-013): Farm Owner, Domain Expert, Farm Technician ở nhà được giao
  HEALTH_DAYS_CSV: '/health-reports/days.csv',
  HEALTH_DAY_DETAIL: (dayId: string) => `/health-reports/days/${dayId}`,
  HEALTH_DAY_RATING: (dayId: string) => `/health-reports/days/${dayId}/rating`,
  HEALTH_DAY_SKIP: (dayId: string) => `/health-reports/days/${dayId}/skip`,
  HEALTH_DAY_RATING_NOTE: (dayId: string) => `/health-reports/days/${dayId}/rating/note`,
  HEALTH_REPORT_DETAIL: (reportId: string) => `/health-reports/${reportId}`,
  HEALTH_REPORT_CONCLUSION: (reportId: string) => `/health-reports/${reportId}/conclusion`,

  // Thu hoạch (HARVEST-FR-001…005) — danh sách (GET) và tạo (POST) đợt thu; sửa (PUT), xoá mềm (DELETE) một đợt
  HARVESTS: '/harvests',
  HARVEST_DETAIL: (harvestId: string) => `/harvests/${harvestId}`,
  // Chủ trại xác nhận lô DRAFT của kỹ thuật viên (HARVEST-FR-006)
  HARVEST_CONFIRM: (harvestId: string) => `/harvests/${harvestId}/confirm`,
  // Một ảnh của lô (HARVEST-FR-001): multipart trường photo, ảnh mới thay ảnh cũ
  HARVEST_PHOTO: (harvestId: string) => `/harvests/${harvestId}/photo`,
  // Chu kỳ thu hoạch của zone (HARVEST-FR-007): đọc như lô thu hoạch
  HARVEST_CYCLES: '/harvests/cycles',
  HARVEST_CYCLE_DETAIL: (cycleId: string) => `/harvests/cycles/${cycleId}`,
  // Chuyên gia viết / sửa kết luận mùa đã đóng (EXPERT-FR-020)
  HARVEST_CYCLE_CONCLUSION: (cycleId: string) => `/harvests/cycles/${cycleId}/conclusion`,

  // Khuyến nghị của nhà (EXPERT-FR-017, 018): Farm Owner chấp nhận hoặc từ chối kèm lý do
  RECOMMENDATIONS: '/recommendations',
  // Một khuyến nghị kèm bằng chứng (GET /recommendations/{id}): mở thẳng một khuyến nghị từ màn nhà
  RECOMMENDATION_DETAIL: (recommendationId: string) => `/recommendations/${recommendationId}`,
  // Luật khuyến nghị và hiệu quả theo luật (EXPERT-FR-016, 019): Farm Owner, Domain Expert
  RECOMMENDATION_RULES: '/recommendations/rules',
  RECOMMENDATION_RULE_EFFECTS: '/recommendations/rules/effects',
  RECOMMENDATION_RULE_DETAIL: (ruleId: string) => `/recommendations/rules/${ruleId}`,
  // Hồ sơ cấu hình (EXPERT-FR-014, 015): xem, soạn (Farm Owner, Domain Expert), duyệt và lưu trữ (Domain Expert), áp (Farm Owner)
  PROFILES: '/profiles',
  PROFILE_DETAIL: (profileId: string) => `/profiles/${profileId}`,
  PROFILE_APPROVE: (profileId: string) => `/profiles/${profileId}/approve`,
  PROFILE_ARCHIVE: (profileId: string) => `/profiles/${profileId}/archive`,
  PROFILE_APPLY: (profileId: string) => `/profiles/${profileId}/apply`,
  RECOMMENDATION_ACCEPT: (recommendationId: string) => `/recommendations/${recommendationId}/accept`,
  RECOMMENDATION_REJECT: (recommendationId: string) => `/recommendations/${recommendationId}/reject`,
} as const
