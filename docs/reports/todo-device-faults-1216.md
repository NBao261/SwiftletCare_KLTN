# Hỏng hóc thiết bị chưa được báo (16/12/2026)

Rà firmware 2.4.12 ngày 16/12/2026 theo câu hỏi "một cảm biến hay một thiết bị hỏng thì hệ thống có báo không". Các lỗi "mất hẳn" đã được báo (cảm biến không trả lời, mất bus RS485, mất kết nối, bơm hay quạt không chạy theo relay, phun không tăng ẩm). Còn bốn chỗ thiết bị hỏng mà không ai được báo, hoặc báo sai. Một nhánh `fix/device-fault-gaps`, firmware 2.4.13.

## 1. Bốn chỗ hở

| # | Hỏng hóc | Hiện nay (2.4.12) | Yêu cầu |
|---|---|---|---|
| F-1 | Thẻ nhớ hoặc module loa ru (DFPlayer) không trả lời | Heartbeat `speakerReady: false`, màn Kiểm tra thiết bị ghi "Chưa thấy module loa". Không có cảnh báo: `SPEAKER_FAILURE` chỉ xét khi loa **đang phát**, mà mất thẻ thì `playing = false` | THREAT-FR-006 |
| F-2a | Lần học dòng đầu tiên gặp tải đã hỏng | Học được mức ~0 A (không có mức sàn), về sau không bao giờ báo `NO_CURRENT_WHILE_ON` | THREAT-FR-014, BR-32 |
| F-2b | Thay bơm hay quạt khác công suất | `ActuatorCurrentMonitor::relearn()` không ai gọi; mức đã học nằm mãi trong NVS. Report 3 THREAT-FR-014 đòi học lại "after a replacement, or on request" | THREAT-FR-014 |
| F-3 | Mạch đo dòng (ADS1115) hỏng hay mất | Không đọc được dòng thì monitor giữ nguyên, không báo gì; board khởi động không thấy ADS1115 thì bỏ qua cả phần đo dòng | THREAT-FR-014 |

## 2. Thiết kế

### F-1 Loa ru mất thẻ hoặc module

- Firmware ghi cờ NVS `spkSeen` lần đầu DFPlayer và thẻ trả lời (`AudioManager::isReady()`). Board chưa từng có loa (bo trong kho, Zone không lắp loa) không bao giờ báo.
- Đã từng thấy loa mà `isReady()` là false liền `SPEAKER_MISSING_CONFIRM_MS` (60 s, Report 3 §4.5) thì gửi `SPEAKER_FAILURE` với câu "Loa ru không phát được: không thấy thẻ nhớ hoặc module loa. Kiểm tra thẻ SD và dây module". 60 s để cắm lại thẻ không thành cảnh báo.
- Dùng lại loại `SPEAKER_FAILURE` (HIGH, mở phiếu công việc theo BR-39): không thêm enum, backend không đổi. Hai nguyên nhân (mất tiếng khi phát, mất thẻ hay module) cùng một sự cố của loa, backend gộp theo `incident_key`.
- Không phát hiện module chết giữa lúc chạy mà thẻ vẫn còn (module không gửi gì); lần khởi động sau sẽ thấy. Ghi vào giới hạn đã biết.
- Logic trong `system/PartMissing.h` (C++ thuần, dùng chung với F-3, test native `test_part_missing`).

### F-2a Mức sàn khi học dòng

- `MIN_LOAD_A` = 0,03 A (Report 3 §4.5, A-4): dưới một nửa dòng của tải nhỏ nhất đang dùng (quạt 12 V 120 mm khoảng 0,1–0,2 A, bơm 5 V lớn hơn), trên nhiễu đo nhiều lần (bước ADS1115 ≈ 0,16 mA).
- Học xong mà trung bình dưới `MIN_LOAD_A` thì không nhận, chờ lần BẬT sau.
- Lúc chưa học được: relay BẬT mà dòng dưới `MIN_LOAD_A` liền 30 s → `NO_CURRENT_WHILE_ON`; relay TẮT mà dòng trên `MIN_LOAD_A` liền 30 s → `CURRENT_WHILE_OFF`. Đã học thì giữ nguyên BR-32 (50 %, 20 % của mức bình thường).
- Cảnh báo khi chưa có mức bình thường gửi `normalCurrentA` âm (= không có) và câu "Bơm phun sương bật nhưng gần như không có dòng (0,00 A)".
- Test thêm trong `test_actuator_current`.

### F-2b Học lại dòng khi có yêu cầu

- Lệnh mới `RELEARN_CURRENT` trên topic `cmd` (không payload): firmware gọi `relearn()` cho cả bơm và quạt (dưới `dataMutex`), xoá `curNormMist`/`curNormFan` trong NVS và `actuatorBaseline` của heartbeat; mỗi tải học lại ở lần BẬT 30 s kế tiếp. Chỉ chặn lệnh trùng (`ANY_AGE`): học lại trễ vẫn vô hại. Firmware cũ không biết lệnh thì bỏ.
- Backend: `POST /devices/sensor-nodes/{id}/commands` nhận thêm `command: RELEARN_CURRENT`. Cùng vai trò với RESTART (Quản trị viên, Chủ nhà yến, Kỹ thuật viên của nhà; FARM-FR-013), thiết bị phải `ONLINE` (409), firmware dưới 2.4.13 → 501. Gửi được thì xoá `actuator_baseline` của node (giờ chạy BR-45 tạm tính theo relay tới khi học xong), ghi audit `DEVICE_COMMAND_SENT`, báo Chủ nhà yến như các lệnh khác.
- Web: trang thiết bị, khung chi tiết bộ điều khiển, menu thêm "Học lại dòng bơm và quạt" kèm hộp xác nhận. Mobile để sau (G-16).
- Cả bơm và quạt cùng học lại: thay một tải thì tải kia cũng tự học lại ở lần BẬT sau, không mất gì, nên không cần chọn tải.

### F-3 Mất mạch đo dòng

- Firmware ghi cờ NVS `curSeen` lần đầu thấy ADS1115 lúc khởi động. Đã từng thấy mà nay không đọc được (không có lúc khởi động, hoặc I2C không trả lời) liền 30 s (giữ của BR-32) → `ACTUATOR_FAULT` với `fault: NO_READING`, **không có `load`** (một mạch cho cả hai tải nên một cảnh báo), câu "Không đo được dòng bơm và quạt. Kiểm tra mạch đo dòng (ADS1115) và dây I2C". Đọc được trở lại thì thôi gửi; backend tự đóng sau 60 phút không gửi lại như các lỗi tải khác (BR-16).
- ADS1115 không trả lời lúc khởi động thì `sensorTask` thử lại mỗi 30 s (review PR #463), nên cắm lại dây là cảnh báo tự hết. Bo tháo hẳn mạch đo dòng: sau lệnh học lại dòng, `sensorTask` hỏi ADS1115 ngay; vẫn không trả lời thì xoá `curSeen` và thôi báo, cắm lại sau đó thì vòng thử lại 30 s nhận lại (review lần 2 của PR #463: chỉ dựa vào `present()` lúc nhận lệnh thì một mạch tạm mất lúc khởi động bị coi là đã tháo). Bo tháo hẳn loa: `spkSeen` chỉ xoá khi nạp lại firmware từ màn Kho thiết bị (ghi vào giới hạn đã biết).
- Cùng lớp `system/PartMissing.h` như F-1, giữ 30 s.
- Backend nhận thêm `NO_READING` trong `details.fault`. Web: cảnh báo này đánh dấu lỗi cả dòng Bơm và Quạt ở màn Kiểm tra thiết bị.

## 3. Việc cần làm

| Bước | Nội dung | Kiểm |
|---|---|---|
| 1 | Firmware: `PartMissing`, mức sàn trong `ActuatorCurrentMonitor`, lệnh `RELEARN_CURRENT` (`RemoteCommand`, `MQTTManager`), cờ NVS, 2.4.13 | `pio test -e native`, `pio run -e esp32dev`, `-e esp32prod` |
| 2 | Backend: lệnh `RELEARN_CURRENT`, `NO_READING`, `api-spec.yaml`, test | `npm run lint`, `build:check`, `npm test` |
| 3 | Web: kiểu lệnh, menu + xác nhận, `NO_READING` ở màn Kiểm tra thiết bị, test | `npm run lint`, `tsc --noEmit`, `vitest run` |
| 4 | Tài liệu: Report 3 (THREAT-FR-006, 014, FARM-FR-013, §2.4, BR-32, §4.5, giới hạn đã biết), Report 4 (§7.2, sơ đồ lỗi), Report 5 (test case), `firmware/README.md`, `firmware/CLAUDE.md`, `backend/CLAUDE.md` | đọc lại |

## 4. Còn phải thử trên board (2.4.13)

- Rút thẻ SD lúc đang chạy: sau 60 s có một `SPEAKER_FAILURE` "không thấy thẻ nhớ…"; cắm lại trong 60 s thì không có.
- Bo chưa từng gắn DFPlayer: không có `SPEAKER_FAILURE`.
- Lệnh "Học lại dòng" từ web: heartbeat mất `actuatorBaseline`, bật bơm 30 s thì có lại mức mới.
- Ngắt nguồn quạt rồi "Học lại dòng" và bật quạt: không học được mức, sau 30 s có `ACTUATOR_FAULT` "gần như không có dòng".
- Rút dây I2C của ADS1115 (bo đã từng đo được): sau 30 s có một `ACTUATOR_FAULT` "Không đo được dòng"; cắm lại thì thôi gửi.
