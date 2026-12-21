# SwiftletCare Firmware (ESP32)

> **Phạm vi sau Review 1 — firmware 1.4.0.** Yêu cầu: Report 3 ([`docs/reports/report3-srs.md`](../docs/reports/report3-srs.md)); thiết kế: Report 4 ([`docs/reports/report4-sdd.md`](../docs/reports/report4-sdd.md) §5.1). Firmware đã có: quạt chỉ theo nhiệt độ + độ ẩm (NH3/CO2 chỉ gửi telemetry), không còn sưởi, bơm khô thì tự ngừng phun, mất cảm biến nhiệt-ẩm thì relay về TẮT, cảnh báo ồn là `NOISE_ANOMALY`, năm tham số phát hiện chỉnh được qua MQTT; từ 1.4.0 nhận lệnh `RESTART`/`OTA` từ xa (kiểm SHA-256, tự quay về bản cũ nếu bản mới không kết nối được MQTT trong 10 phút) và gửi lý do khởi động lại + IP trong heartbeat. Công tắc bypass đã bỏ khỏi phạm vi (nhà yến thử nghiệm đi mượn, không đấu lại được — Report 3 §8). Còn lại: THREAT-FR-014 — đo dòng bơm và quạt trên mạch nhóm tự vẽ, chưa làm; ENV-FR-027 — từ 2.1.0 heartbeat báo phiên bản cấu hình đang chạy (`appliedConfigVersion`).
>
> **Thiết lập thiết bị (SF-01, FARM-FR-003c):** trang cài Wi-Fi (AP-mode) chỉ nhận Wi-Fi, không có farm/house/zone hay khoá; từ 2.1.0 bản `esp32prod` không còn ô địa chỉ broker (broker là tên miền trong `Secrets.h`, hoặc nạp lúc flash bằng `tools/flash_identity.py --broker`), bản dev vẫn có ô IP broker khi mDNS không tìm được. Thiết bị không lưu mã kích hoạt in trên nhãn — backend kiểm tra mã đó khi Farm Owner quét nhãn; từ 2.0.0 thiết bị chỉ biết device ID và broker secret (nạp vào NVS bằng `tools/flash_identity.py`); farm/house/zone nằm ở backend, thiết bị chỉ nhận cấu hình của tầng qua topic retained `swiftletcare/dev/{deviceId}/config`, nên dời tầng chỉ đổi trong DB (không còn `config/reassign`).
>
> **Thử trên thiết bị thật:** firmware đã chạy trên board ESP32 thật, nhưng chưa ghi lại bản nào và kịch bản nào đã thử. Ghi kết quả (ngày, bản firmware, đạt/không đạt) của từng kịch bản dưới đây vào đây trước khi báo cáo hoặc Report 5 dùng tới: rút cảm biến nhiệt-ẩm (relay phải TẮT), chạy bơm không có nước (phải báo `PUMP_DRY` và ngừng phun), đổi tham số từ web. Riêng 1.4.0: OTA từ trang OTA của Technician thành công (heartbeat báo bản mới); file sai SHA-256 và rút mạng giữa lúc tải (phải giữ bản cũ); bản mới không tới được broker (phải quay về bản cũ sau 10 phút); `RESTART` từ web; TLS bắt tay trong `mqttTask` (stack 12 KB) không tràn stack.
>
> **1.6.0 (hạn riêng từng relay BR-20, lọc lệnh BR-35) — chưa thử trên board.** Đã làm 09/11/2026: `pio run -e esp32dev` build được (`espressif32@6.9.0`, core 2.0.17; RAM 16,5 %, flash 58,3 %), test native `test_relay_override` 7/7, `test_command_filter` 10/10, `test_remote_command` 9/9. Còn phải thử trên board:
> - bật tay bơm rồi quạt với 2 thời hạn khác nhau: mỗi relay về tự động đúng hạn của nó, relay kia giữ nguyên, `relay/status` báo `relays.{tên}.remaining_ms` giảm dần;
> - `clear_override` kèm `relayName` (nút "Về tự động" của 1 relay) chỉ trả relay đó về tự động; không kèm `relayName` thì trả cả 3;
> - lệnh giao lại cùng `commandId` (gửi lại tay bằng MQTTX) chỉ áp 1 lần;
> - rút mạng, bấm bật relay trên web, cắm lại sau hơn 60 giây: lệnh bị bỏ và thiết bị gửi `relay/status` để web hiện đúng trạng thái;
> - bật relay ngay sau khi khởi động, trước khi có giờ NTP: lệnh vẫn áp (Report 3 §8.1);
> - board còn chạy 1.5.0 vẫn điều khiển tay được với backend mới (hết hạn hoặc huỷ 1 relay thì cả 3 relay về tự động như trước).
>
> **2.0.0 (MQTT theo thiết bị, G-07, Report 4 D3, §7.2) — chưa thử trên board.** Đã làm 08/11/2026: `pio run -e esp32dev` và `pio run -e esp32prod` build được (`espressif32@6.9.0`); test native chạy ở CI (gồm `test_alert_queue`, `test_command_filter`, `test_remote_command`); backend với EMQX thật trong Docker: mỗi thiết bị chỉ vào được cây topic của mình 8/8 (`npm run mqtt:isolation`, NFR-10 d), chạy thử đầu cuối 9/9 bằng client giả lập. Còn phải thử trên board (2 controller + AI node, trước khi lên staging):
> - nạp device ID + broker secret bằng `tools/flash_identity.py` rồi khởi động: thiết bị nối EMQX bằng tài khoản riêng, backend chuyển `ONLINE` và thiết bị nhận cấu hình retained của tầng;
> - bản `esp32prod`: TLS bắt tay với CA ISRG Root X1 ở cổng 8883 thành công, `mqttTask` không tràn stack; sai mật khẩu hoặc thiết bị đã thu hồi thì EMQX từ chối;
> - controller A không publish, không subscribe được vào topic của controller B (thử bằng MQTTX với tài khoản của A);
> - rút mạng 30 phút: điều khiển vẫn chạy, cảm biến lưu buffer, cảnh báo nằm trong hàng đợi NVS; cắm lại thì buffer và cảnh báo được gửi lại, chỉ xoá sau PUBACK, backend không lưu trùng (NFR-06);
> - khởi động lại khi còn cảnh báo chưa có PUBACK: cảnh báo vẫn được gửi lại sau khi nối lại;
> - lệnh `cmd` giao lại cùng `commandId` chỉ áp 1 lần; RESTART bị giao lại sau khi khởi động lại không gây khởi động lại lần 2 (mã lưu NVS);
> - dời controller sang tầng khác trên app (kể cả lúc thiết bị đang mất mạng): thiết bị nhận cấu hình của tầng mới khi nối lại, không cần cài lại;
> - OTA qua HTTPS dùng CA mới (không còn `setInsecure()`); bản mới không tới được broker thì quay về bản cũ sau 10 phút;
> - AI node: nối bằng tài khoản riêng, heartbeat có `fps` và `model_version`, nhận vòng đếm từ `config` retained.
>
> **2.1.1 (broker nạp lúc flash, FARM-FR-003c, BR-27) — chưa thử trên board.** Đã làm 12–13/11/2026: địa chỉ broker nạp cùng danh tính bằng `tools/flash_identity.py --broker` (NVS `identity`, key `broker`) thay mặc định `Secrets.h` ở cả hai bản; bản `esp32prod` không tìm broker qua mDNS, mDNS chỉ còn ở bản dev. Còn phải thử trên board: flash có `--broker` rồi kiểm thiết bị kết nối đúng broker đó.

> **2.1.0 (phiên bản cấu hình G-08, ENV-FR-027; trang AP-mode chỉ hỏi Wi-Fi ở bản production, FARM-FR-003c) — chưa thử trên board.** Đã làm 12/11/2026: `pio run -e esp32dev` và `pio run -e esp32prod` build được, `pio test -e native` 76/76. Còn phải thử trên board:
> - sửa ngưỡng trên web: thiết bị nhận `config` có `config_version` mới, heartbeat kế tiếp báo `appliedConfigVersion` bằng số đó, màn hình hiện "đã áp" (`config_sync` = `APPLIED`);
> - khởi động lại thiết bị: heartbeat đầu tiên vẫn báo đúng phiên bản (đọc lại từ NVS, khoá `cfgVersion`);
> - bản `esp32prod`: trang AP-mode chỉ có Wi-Fi; gửi tay `mqttBroker` vào `/save` cũng không đổi broker;
> - nạp bản `esp32prod` + `flash_identity.py --broker <tên miền>` (G-09): thiết bị nối đúng broker đã nạp (NVS `identity`, khoá `broker`), log không có dòng mDNS; không nạp `--broker` thì dùng tên miền trong `Secrets.h`; lưu Wi-Fi xong trang "Đã lưu" hiện rồi thiết bị khởi động lại;
> - bản `esp32dev` vẫn tìm được broker trên laptop qua `npm run mdns` và vẫn có ô broker; mạng Wi-Fi không tới được broker thì trang AP mở lại để đổi Wi-Fi;
> - board còn chạy 2.0.0 với backend mới: hiện `UNKNOWN`, không có cảnh báo `CONFIG_MISMATCH`.
>
> **2.4.15 (đóng ngay cảnh báo bơm, quạt khi đã chạy đúng lại, THREAT-FR-014, BR-16) — chưa thử trên board.** Đã làm 21/12/2026: `ActuatorCurrentMonitor` giữ bằng chứng `verifiedOn`/`verifiedOff` (tải được thấy chạy đúng đủ 30 s khi BẬT / TẮT kể từ lúc khởi động, học lại hay lần lỗi gần nhất); heartbeat gửi `actuatorOk {reading, misting{on,off}, ventilation{on,off}}` khi board có mạch đo dòng, và backend đóng ngay `ACTUATOR_FAULT` của tải đó thay vì chờ 60 phút. `pio test -e native` (`test_actuator_current` 17/17, thêm TC-F06-08). Kiểm trên board:
> - rút dây bơm khi relay bật: 30 s sau có `ACTUATOR_FAULT`; cắm lại, khoảng 30 s chạy đúng cộng một heartbeat thì cảnh báo trên web đã đóng;
> - khởi động lại bo khi bơm vẫn hỏng: cảnh báo không đóng.
>
> **2.4.14 (bơm, quạt đang bật chỉ báo lỗi khi gần như không có dòng, BR-32, THREAT-FR-014) — chưa thử trên board.** Đã làm 21/12/2026: relay BẬT chỉ báo `ACTUATOR_FAULT` `NO_CURRENT_WHILE_ON` khi dòng dưới `MIN_LOAD_A` (0,03 A) đủ 30 s; bỏ phép so dưới 50 % mức đã học (`ON_MIN_RATIO`), vì dòng của mô-đun phun sương dao động theo tải mà vẫn đang chạy (staging 21/12: bơm 0,10–0,11 A vẫn bị báo). Relay TẮT vẫn so trên 20 % mức đã học; giờ chạy (BR-45, backend) vẫn tính theo 50 %. `pio test -e native` (`test_actuator_current` 14/14, thêm TC-F06-07). Kiểm trên board:
> - bơm bật, dòng thấp hơn mức đã học nhưng vẫn có (khoảng 0,05–0,10 A): không có `ACTUATOR_FAULT`;
> - rút dây tải khi relay bật: sau 30 s có một `ACTUATOR_FAULT` của đúng tải đó; cắm lại, 30 s sau lỗi hết.
>
> **2.4.13 (báo loa ru mất thẻ hay module, THREAT-FR-006; mức sàn khi học dòng, lệnh học lại dòng, báo mất mạch đo dòng, THREAT-FR-014) — chưa thử trên board.** Đã làm 16/12/2026 (`docs/reports/todo-device-faults-1216.md`): `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 142/142 (thêm `test_part_missing`, 4 test trong `test_actuator_current`, 1 trong `test_remote_command`). Trước đây mất thẻ SD chỉ hiện "Chưa thấy module loa" ở màn Kiểm tra thiết bị, không có cảnh báo; lần học dòng đầu gặp tải đã hỏng thì học mức ~0 A và về sau không báo; mức đã học không bao giờ học lại; mất ADS1115 thì im lặng. Nay: loa ru đã từng trả lời (cờ NVS `spkSeen`) mà thẻ bị rút, hay lúc khởi động không thấy module hoặc thẻ, liền 1 phút thì gửi `SPEAKER_FAILURE` (module chết giữa chừng mà thẻ còn cắm thì không có thông báo nào từ module, chỉ thấy ở lần khởi động sau); mức dòng chỉ học từ mẫu ≥ 0,03 A và lúc chưa học được thì mức sàn đó thay cho 50 %/20 %; lệnh `RELEARN_CURRENT` xoá mức đã học của cả hai tải; board đã từng có ADS1115 (cờ `curSeen`) mà không đọc được dòng liền 30 s thì gửi `ACTUATOR_FAULT` với `fault: NO_READING`, không có `load`; ADS1115 không trả lời thì `sensorTask` thử lại mỗi 30 s, và ngay sau lệnh "Học lại dòng"; lúc đó vẫn không trả lời thì coi như mạch đã tháo (xoá cờ `curSeen`, thôi báo), cắm lại sau đó vẫn tự nhận trong 30 s. Tháo hẳn mạch đo dòng thì gửi "Học lại dòng" một lần; tháo hẳn loa thì cờ `spkSeen` chỉ xoá khi nạp lại firmware từ màn Kho thiết bị (xoá cài đặt trên bo). Còn phải thử trên board:
> - rút thẻ SD lúc đang chạy: sau 1 phút có một `SPEAKER_FAILURE` "không thấy thẻ nhớ…"; rút rồi cắm lại trong 1 phút thì không có;
> - bo chưa từng gắn DFPlayer: không có `SPEAKER_FAILURE`;
> - "Học lại dòng bơm và quạt" từ web: heartbeat mất `actuatorBaseline`, bật bơm 30 s thì có lại mức mới;
> - ngắt nguồn quạt, "Học lại dòng" rồi bật quạt: không học được mức, sau 30 s có `ACTUATOR_FAULT` "gần như không có dòng";
> - rút dây I2C của ADS1115: sau 30 s có một `ACTUATOR_FAULT` "Không đo được dòng"; cắm lại thì thôi gửi, backend tự đóng sau 60 phút;
> - khởi động khi đã rút dây I2C rồi cắm lại: trong 30 s có lại số đo dòng và thôi gửi cảnh báo;
> - bo đã tháo ADS1115, gửi "Học lại dòng": thôi gửi "Không đo được dòng", kể cả sau khi khởi động lại.
> - bo đang báo "Không đo được dòng" vì lỏng dây, gửi "Học lại dòng" rồi cắm lại dây: trong 30 s có lại số đo dòng.
> - bo không gắn ADS1115: mở serial vài phút, chỉ có một dòng "Không có ADS1115", không có log lặp hay lỗi bus I2C mỗi 30 s.
>
> **2.4.12 (`SENSOR_FAULT` chỉ khi cảm biến lỡ liền 10 chu kỳ, THREAT-FR-013) — chưa thử trên board.** Đã làm 08/12/2026: `pio run -e esp32dev` build được, `pio test -e native` 133/133 (thêm 2 test trong `test_failed_sensors`). Trên staging, ánh sáng và nhiệt ẩm (cuối bus) mỗi lúc lỡ một lần đọc Modbus là gửi `SENSOR_FAULT` (839 lần) dù vẫn báo số bình thường. Nay một cảm biến phải lỡ liền `SENSOR_FAULT_CONFIRM_CYCLES` (10, ≈10 s) mới tính là lỗi; một lần lỡ chỉ làm số đo chu kỳ đó rỗng. Còn phải thử trên board:
> - chạy bình thường vài giờ: không có `SENSOR_FAULT` mới khi cảm biến vẫn báo số;
> - rút dây A/B của một cảm biến: khoảng 10 s sau có `SENSOR_FAULT` nêu đúng cảm biến đó; cắm lại thì backend tự đóng cảnh báo sau 10 phút đọc đủ.
>
> **2.4.11 (báo tiến độ OTA, FARM-FR-013) — chưa thử trên board.** Đã làm 05/12/2026. Trước đây trong lúc tải bản mới web chỉ hiện "Đang cập nhật", không biết board đã nhận lệnh chưa, đang tải tới đâu hay đứng ở đâu. Nay board gửi tin QoS 0 lên `swiftletcare/dev/{deviceId}/ota/progress` (`version`, `issuedAt` của lệnh, `stage`, `percent`): `RECEIVED` khi nhận lệnh, `DOWNLOADING` lúc máy chủ bắt đầu gửi file (0 %) và mỗi khi qua một bậc 10 % (`otaProgressStep`, có test native), `REBOOTING` khi đã ghi xong và sắp khởi động lại. Backend ghi vào `ota_pending.progress`, trang Cập nhật firmware và thẻ thiết bị hiện %. Còn phải thử trên board:
> - tạo đợt cập nhật cho board: dòng của máy chuyển "Đã nhận lệnh", rồi "Đang tải 0 %… 100 %" (trang tự tải lại mỗi 10 giây), rồi "Đang khởi động lại", rồi "Đã xong";
> - rút Wi-Fi giữa lúc tải: % đứng lại, sau đó máy chuyển Lỗi với lý do `INCOMPLETE` (2.4.10);
> - Serial không có lỗi publish hay watchdog trong lúc tải.

> **2.4.10 (báo lý do OTA tải không được, FARM-FR-013) — chưa thử trên board.** Đã làm 05/12/2026. Đợt cập nhật 2.4.9 đầu tiên cho `real_1-2` treo "Đang cập nhật" tới khi hết 30 phút mà không ai biết vì sao: firmware tải lỗi thì chỉ in Serial và giữ bản cũ, backend chỉ biết khi hết hạn xác nhận. Nay `RemoteOta::download` trả về lý do (`BAD_URL`, `CONNECT` khi không kết nối được hay bắt tay TLS lỗi, `HTTP_<mã>`, `NO_LENGTH`, `NO_SPACE`, `INCOMPLETE`, `SHA_MISMATCH`, `WRITE_FAILED`) và heartbeat mang `otaError` (`version`, `reason`, `issuedAt` của lệnh OTA) tới khi có lệnh OTA mới hay khởi động lại; backend ghi lỗi ngay với lý do đó, thẻ thiết bị và đợt cập nhật trên web hiện lý do. Bản mới tải xong mà không tới được broker vẫn tự quay về bản cũ và chỉ biết khi hết 30 phút. Còn phải thử trên board:
> - gửi OTA với link hết hạn (gửi lại một lệnh cũ, hoặc tạo đợt rồi đợi quá 30 phút mới cho máy online): Serial ghi `[OTA] Tải thất bại: HTTP 404`, heartbeat kế tiếp có `otaError.reason` = `HTTP_404`, thẻ thiết bị trên web báo "Máy chủ tải firmware không cho tải" trong vòng một nhịp heartbeat;
> - rút Wi-Fi giữa lúc tải: `INCOMPLETE`; bấm "Cập nhật lại" trên web: lỗi cũ không còn trong heartbeat, lần này tải xong và lên bản mới;
> - một lần OTA thành công không còn `otaError` trong heartbeat sau khi khởi động lại.

> **2.4.9 (lấy giờ từ ba máy chủ NTP, BR-35, ENV-FR-016) — chưa thử trên board.** Đã làm 05/12/2026. Board `real_1-2` chạy 2.4.8 bỏ mọi lệnh bật tay: web báo đã gửi, lịch sử ghi "Đang điều khiển tay" nhưng relay vẫn TẮT, rồi lần bật trước kết thúc "Tắt sớm". Lệnh relay chỉ được áp khi biết tuổi của lệnh (`CommandFilter`, `FRESH_REQUIRED`), mà firmware chỉ hỏi giờ `pool.ntp.org`; trên mạng thử, máy chủ `pool.ntp.org` trả về không trả lời (laptop cùng nhà: `w32tm` hết thời gian với `pool.ntp.org`, trả lời được với `time.google.com` và `time.cloudflare.com`), nên đồng hồ không bao giờ có giờ. Lệnh RESTART vẫn chạy vì chỉ bị bỏ khi biết chắc là trễ, khớp với dấu hiệu này. Nay `configTime` nhận ba máy chủ và SNTP tự chuyển máy khi một máy không trả lời (core 2.0.17 build với `CONFIG_LWIP_SNTP_MAX_SERVERS=3`, giữ được cả ba); lúc có giờ, Serial ghi `[NTP] Đã có giờ: …`. Còn phải thử trên board:
> - vài giây sau khi vào Wi-Fi, Serial ghi `[NTP] Đã có giờ: …` đúng giờ Việt Nam;
> - chặn `time.google.com` ở router (hoặc DNS trỏ sai): vẫn có dòng `[NTP] Đã có giờ` từ máy chủ kế tiếp;
> - sau khi khởi động, Serial không còn ghi `[MQTT] Bỏ lệnh trễ hoặc chưa kiểm được tuổi` khi bấm Bật trên web; relay bật và thẻ trên web chuyển BẬT;
> - lịch loa ru chạy đúng giờ Việt Nam.

> **2.4.8 (bật tay relay loa ru thì có tiếng, ENV-FR-013b, ENV-FR-016) — chưa thử trên board.** Đã làm 02/12/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 130/130 (gồm `test_speaker_manual`). Trước đây bật tay relay loa chỉ cấp nguồn amply (relay kêu "tách") mà DFPlayer không phát, nên loa im. Nay `AudioManager::updateSchedule(manual)` nhận trạng thái điều khiển tay của relay loa (quyết định ở `audio/SpeakerManual`): bật tay thì phát lặp bài đang chọn, tắt tay thì dừng, lịch đứng ngoài; hết hạn điều khiển tay thì dừng bài phát tay và lịch quyết định lại ngay chu kỳ đó. Nghe thử vẫn ưu tiên hơn cả hai. Còn phải thử trên board:
> - bật tay relay loa trên web: đèn DFPlayer sáng, loa phát bài đang chọn, Serial ghi `[Audio] Bật tay relay loa → phát track N`;
> - tắt tay lúc đang trong khung giờ phát: loa dừng; bấm "Về tự động": loa phát lại theo lịch;
> - bật tay lúc chưa cắm DFPlayer: relay vẫn bật, Serial ghi "DFPlayer chưa sẵn sàng".

> **2.4.7 (âm lượng loa ru đổi ngay khi đang phát, ENV-FR-013c) — chưa thử trên board.** Đã làm 02/12/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 125/125 (gồm `test_speaker_volume`). Trước đây mức âm lượng chỉnh trên web chỉ gửi cho DFPlayer lúc bắt đầu phát, nên kéo âm lượng lúc đang phát không đổi gì. Nay `AudioManager::updateSchedule` (pidTask, chu kỳ điều khiển) so mức trong cấu hình với mức đã gửi (`audio/SpeakerVolume`) và gửi ngay khi đang phát; mức nhận từ `config` được kẹp 0–30 lúc nhận. Hàm `AudioManager::setVolume` không ai gọi nên bỏ. Còn phải thử trên board:
> - bấm Nghe thử trên web rồi kéo âm lượng: tiếng đổi trong vòng một chu kỳ điều khiển, Serial ghi `[Audio] Đổi âm lượng khi đang phát → N`;
> - đổi âm lượng lúc loa không phát: không có lệnh gửi, lần phát sau dùng mức mới.

> **2.4.6 (cảnh báo lỗi cảm biến nêu tên cảm biến, THREAT-FR-013) — chưa thử trên board.** Đã làm 01/12/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 121/121 (gồm `test_failed_sensors`). `SENSOR_FAULT` ghi "Cảm biến không phản hồi: CO2, NH3. Kiểm tra dây và nguồn của cảm biến đó" và gửi `sensors: ["co2","nh3"]`; `RS485_BUS_FAILURE` ghi các cảm biến mất kết nối. Ô `QueuedAlert` thêm `sensors` nên cảnh báo còn nằm chờ gửi lúc nâng cấp bị bỏ (khối NVS đổi kích thước). Còn phải thử trên board:
> - rút dây một cảm biến (VD NH3): cảnh báo "Lỗi cảm biến" ghi đúng "NH3", web hiện "Cảm biến không phản hồi: NH3";
> - rút dây chung RS485: cảnh báo "Lỗi đường truyền cảm biến" liệt kê các cảm biến mất kết nối.
>
> **2.4.5 (nội dung cảnh báo không bị cắt giữa chữ) — chưa thử trên board.** Đã làm 01/12/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 117/117. Ô `message` của cảnh báo chờ gửi giữ 159 byte; câu "phun sương không hiệu quả" khi tự ngừng phun dài 164 byte nên mất mấy chữ cuối ("…vị trí cảm b"). Nay mọi chuỗi chép vào cảnh báo cắt ở ranh giới chữ UTF-8 (`copyUtf8`), và hai câu phun sương được viết ngắn lại (146 và 156 byte), bỏ dấu " — ". Còn phải thử trên board:
> - cho bơm chạy mà độ ẩm không tăng: cảnh báo hiện đủ câu "…Kiểm tra nước, béc phun, cửa và vị trí cảm biến".
>
> **2.4.4 (đổi Wi-Fi từ xa, FARM-FR-003b) — chưa thử trên board.** Đã làm 30/11/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 116/116. Lệnh `cmd` loại `SET_WIFI` (`ssid` 1–32 byte, `password` trống hoặc 8–63 ký tự, `ota/RemoteCommand`) để `loop()` thử Wi-Fi mới tối đa 20 giây rồi mở kết nối tới broker trong 5 giây; được thì lưu Wi-Fi mới và khởi động lại, không được thì vào lại Wi-Fi cũ và heartbeat sau báo `wifiChange: {ssid, result: "FAILED"}`. Heartbeat có thêm `wifiSsid`. Mật khẩu không in ra log. Còn phải thử trên board:
> - bật 2 Wi-Fi 2,4 GHz, gửi Wi-Fi thứ hai từ menu "Cài lại Wi-Fi" của web: log `[WiFi] Thử Wi-Fi mới (đổi từ xa)` rồi `[WiFi] Wi-Fi mới dùng được`, khởi động lại, về `ONLINE`, web báo đã chuyển và hiện tên Wi-Fi mới;
> - gửi sai mật khẩu: sau khoảng 20 giây log `[WiFi] Không dùng được Wi-Fi mới`, thiết bị vào lại Wi-Fi cũ, web báo không vào được và vẫn dùng Wi-Fi cũ;
> - Wi-Fi mới vào được nhưng không ra Internet (broker không tới được): cũng quay lại Wi-Fi cũ;
> - trong lúc thử Wi-Fi mới watchdog không reset board, relay giữ trạng thái.
>
> **2.4.3 (mạng cài đặt thử lại Wi-Fi cũ, FARM-FR-003b) — chưa thử trên board.** Đã làm 30/11/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 115/115 (gồm `test_wifi_retry`). Trước đây mạng cài đặt mở vì mất Wi-Fi thì thiết bị bỏ Wi-Fi cũ (chế độ chỉ phát), router lên lại cũng không vào nữa. Nay `WiFiProvisioner::tickPortal` (quyết định ở `wifi/WifiRetry`) thử lại Wi-Fi đã lưu mỗi 5 phút, 15 giây mỗi lần, chỉ khi không có điện thoại nào trong mạng cài đặt; vào được Wi-Fi hay broker có lại thì khởi động lại về chế độ thường. Còn phải thử trên board:
> - tắt bộ phát Wi-Fi, cấp điện bộ điều khiển: sau khoảng 10 giây có mạng `SwiftletCare-Setup-<mã>`; bật bộ phát lại, trong vòng 5 phút log `[WiFi] Thử lại Wi-Fi đã lưu` rồi `[WiFi] Kết nối đã trở lại`, khởi động lại và về `ONLINE`;
> - đang có điện thoại vào mạng cài đặt thì không thử lại, và điện thoại vào giữa một lần thử thì lần thử dừng ngay (điện thoại không bị rớt mạng);
> - đổi Wi-Fi thật: tắt Wi-Fi cũ, vào mạng cài đặt nhập Wi-Fi mới, thiết bị khởi động lại và `ONLINE`, mã và Zone giữ nguyên;
> - Wi-Fi vẫn lên nhưng broker không tới được (mạng cài đặt mở vì broker): broker có lại thì thiết bị tự khởi động lại, không kẹt mạng cài đặt.
>
> **2.4.2 (heartbeat báo module loa ru, FARM-FR-006) — chưa thử trên board.** Đã làm 30/11/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 108/108. Heartbeat thêm `speakerReady` = `AudioManager::isReady()` (DFPlayer và thẻ nhớ đã trả lời lúc khởi động hoặc khi cắm thẻ sau); backend lưu `speaker_ready`, màn kiểm tra thiết bị ghi "Chưa thấy module loa" thay cho "Không có lỗi". Còn phải thử trên board:
> - không cắm DFPlayer: heartbeat có `"speakerReady":false`, bấm "Kiểm tra thiết bị" thì dòng Loa ru là "Chưa thấy module loa" (1 lỗi);
> - cắm DFPlayer có thẻ nhớ rồi khởi động lại: `"speakerReady":true`, dòng Loa ru về "Đang tắt"/"Đang phát".
>
> **2.4.1 (chạy trên board rev B2, G-13) — chưa thử trên board.** Board rev B2 dùng MAX3485 (U3) thay module RS485 V2 tự đổi chiều: GPIO4 lên cao trước mỗi lần hỏi Modbus và xuống thấp sau `Serial2.flush()` (`SensorManager`, cả tool `modbus_scan`); relay K4 dời sang GPIO23. Bo dev cũ không nối GPIO4 nên vẫn chạy như 2.4.0. Nguồn board đã đo đạt (TP1 12 V, TP2/TP3 5 V). Còn phải thử trên board rev B2:
> - log `[Sensors]` đọc đủ 5 cảm biến (ID 1–5, 4800 bps); nếu không đọc được cảm biến nào, chạy `pio run -e modbus_scan -t upload` để quét ID và baudrate;
> - relay K1–K4 đóng đúng kênh khi bật tay từ web (K4 chỉ đổi mức GPIO23, chưa có chức năng);
> - log `[CURRENT] ADS1115 OK` và các mục đo dòng của 2.3.0 bên dưới.
>
> **2.4.0 (nạp danh tính qua cổng USB từ màn Kho thiết bị, FARM-FR-010, Report 4 D9) — chưa thử trên board.** Đã làm 24/11/2026: `pio run -e esp32dev` và `-e esp32prod` build được, `pio test -e native` 108/108 (gồm `test_serial_provisioning`). Firmware đọc dòng serial trong `loop()`: `SC INFO` trả `SC> {"ok":true,"mac":…,"fw":…,"kind":"SENSOR","deviceId":…}`, `SC SET {json}` ghi NVS `identity` (cùng khoá với `flash_identity.py`), đọc lại, trả `SC> {"ok":true,…}` rồi khởi động lại; bo đã có mã thì cần `"force":true`. Giao thức: `docs/reports/todo-device-flashing-1124.md` §2. Từ 30/11/2026 màn Kho thiết bị không dùng `SC INFO`/`SC SET` nữa: trang đưa bo vào bootloader ROM bằng `esptool-js`, đọc MAC, rồi ghi một lần ảnh `factory.bin` mới nhất với vùng NVS (0x9000–0xE000) thay bằng namespace `identity` do trang dựng (giống từng byte `esp_idf_nvs_partition_gen`, Report 4 D9); Wi-Fi và cài đặt cũ trên bo bị xoá. Giao thức serial giữ lại để nạp tay. Còn phải thử trên board:
> - gửi tay `SC INFO`, `SC SET` qua `pio device monitor`: trả đúng dòng `SC>`, không có `force` thì `PROVISIONED`, log của task khác chen vào không làm hỏng dòng trả lời;
> - **màn Kho thiết bị → "Nạp qua USB" trên Chrome:** cắm ESP32 mới mua (chưa có firmware) và một bo đã có mã: trang đọc được MAC ngay (không chờ bo khởi động), thanh tiến độ chạy tới 100 %, bo khởi động lại với log `[Config] Thiết bị <mã> (tài khoản trong NVS)` và `Firmware v<bản trong kho>`, rồi bật AP-mode vì không còn Wi-Fi; bo đã có trong kho được đề xuất đúng mã cũ (nút "Nạp lại");
> - sau khi Farm Owner cài Wi-Fi và lắp: nối được EMQX bằng mã mới, backend chuyển `ONLINE`;
> - bo không tự vào chế độ nạp: trang báo giữ nút BOOT; giữ BOOT rồi kết nối lại thì nạp được;
> - rút cáp giữa lúc nạp: trang báo lỗi, cắm lại thì trang tìm lại mục kho vừa tạo theo MAC ("Nạp lại", cấp mật khẩu mới, vẫn in được nhãn), không tạo thêm mục; bootloader ROM không bị ghi nên bo không hỏng hẳn.
> - **đợt cập nhật từ xa (PR 3, FARM-FR-013b, plan §7.4), firmware không đổi:** trên staging, hai bộ điều khiển 2.4.0, tải lên bản 2.4.1; tạo đợt với hai máy, một máy đang online: máy đó tải qua `…/api/firmware/ota/<token>` (chứng chỉ Let's Encrypt của staging) và lên 2.4.1, máy thứ hai (đang tắt) vẫn chờ; bật máy thứ hai: nhận lệnh trong 1 phút và lên 2.4.1;
> - một bản cố tình không nối được broker: máy quay về bản cũ sau 10 phút, sau 30 phút máy ghi lỗi và đợt tự dừng.
>
> **2.3.2 (mức cảnh báo theo BR-15, G-32) — chưa thử trên board.** `SPEAKER_FAILURE` gửi mức `HIGH` thay vì `CRITICAL`. Backend từ G-32 tự đặt mức theo loại và bỏ qua trường `severity`, nên board còn chạy bản cũ vẫn ra cảnh báo `HIGH`; không cần kiểm gì thêm trên board ngoài các mục của 2.3.1.
>
> **2.3.1 (giờ chạy theo dòng, BR-45, G-22) — chưa thử trên board.** Heartbeat có `actuatorBaseline` `{misting, ventilation}` (A) của tải đã học xong; backend lưu vào `actuator_baseline` và chỉ cộng giờ chạy khi dòng trên 50 % mức đó. Thử trên board rev B2: sau lần học đầu, heartbeat có `actuatorBaseline`; rút dây bơm khi relay BẬT thì `relay_usage.misting.since_service_hours` không tăng.
>
> **2.3.0 (đo dòng tải G-13, THREAT-FR-014, BR-32) — chưa thử trên board, cần board rev B2 có ADS1115.** Đã làm 18/11/2026: `pio run -e esp32dev` và `pio run -e esp32prod` build được, `pio test -e native` 99/99 (`test_actuator_current`, `test_alert_queue`). Board không có ADS1115 (bo dev hiện tại) chạy như 2.2.0: log `[CURRENT] Không có ADS1115`, không gửi dòng. Còn phải thử trên board rev B2:
> - log `[CURRENT] ADS1115 OK`; telemetry có `pump_current_a`, `fan_current_a`; đo bằng đồng hồ vạn năng nối tiếp tải, lệch ≤ 5 %;
> - bơm bật liên tục 30 s lần đầu: mức học được lưu NVS (`curNormMist`), khởi động lại không học lại;
> - rút dây bơm khi relay BẬT: sau 30 s BẬT cộng dồn có `ACTUATOR_FAULT` `NO_CURRENT_WHILE_ON` với `load: misting`, gửi lại mỗi 15 phút; cắm lại 30 s thì không gửi nữa và backend tự đóng sau 60 phút;
> - bật tải bằng dây nối tắt khi relay TẮT: `CURRENT_WHILE_OFF`; lỗi của bơm và quạt cùng lúc là hai cảnh báo;
> - rút dây SDA khi đang chạy: log không còn số dòng, không có `ACTUATOR_FAULT` sai (đọc kiểm ACK của ADS1115 trước, không ACK thì bỏ qua lần đo);
> - chân relay K4 trên board rev B2 là GPIO23: từ 2.4.1 `PIN_RELAY_SPARE` = 23 (relay dự phòng, chưa dùng).
>
> Giới hạn đã biết của 2.3.0: mức dòng đã học lưu NVS và chưa có cách học lại (`relearn()` chưa có chỗ gọi). Lần BẬT đầu tiên mà tải đã hỏng (bơm rút dây, chỉ có nhiễu vài mA) vẫn được học thành mức bình thường, và từ đó tải này không bao giờ báo lỗi, kể cả sau khi khởi động lại; chỉ xoá NVS (`pio run -t erase` rồi nạp lại danh tính) mới học lại. Khi thử trên board: lần học đầu phải có tải chạy thật.

> **2.2.0 (bù phun sương theo thời tiết G-23, ENV-FR-029, BR-38) — chưa thử trên board.** Đã làm 12/11/2026: `pio run -e esp32dev` và `pio run -e esp32prod` build được, `pio test -e native` 98/98 (`test_weather_compensation`). Còn phải thử trên board:
> - publish tay retained `swiftletcare/dev/{deviceId}/compensation` với `{"offset_pct":5,"expires_at":<epoch ms + 10 phút>}`: log `[FUZZY] MISTING` có `weather=5.0%`, nhu cầu phun tăng 5 điểm; quá hạn thì về như cũ;
> - tin có `expires_at` đã qua (tin retained cũ khi kết nối lại) và tin trước khi có NTP: offset 0;
> - rút cảm biến nhiệt-ẩm khi đang có offset dương: bơm vẫn TẮT (THREAT-FR-013); đang bật tay hoặc đang chốt bơm khô: offset không đổi gì; quạt không đổi.
> - ẩm ≥ `humidity_max` với offset dương: bơm không chạy; khởi động lại thiết bị khi tin `compensation` còn hạn: offset được áp sau khi NTP xong, không chờ tới lần gửi kế của backend.

PlatformIO + Arduino framework, ESP32-WROOM-32D 38 chân. Hardware BOM & đấu nối: `docs/hardware/components-guide.md`. Việc lắp đặt và thử ngoài thực địa: `docs/reports/todo-review2.md` mục 3.

## Build / Nạp firmware

```bash
cd firmware
pio run                  # build
pio run -t upload        # nạp qua USB
pio run -e esp32prod -t factory   # ảnh cài đặt .pio/build/esp32prod/factory.bin: tải lên ở trang Cập nhật firmware ("Tải bản mới lên") hoặc thẻ "Kho firmware" ở màn Kho thiết bị
                                  # chỉ esp32prod; đừng ghi nguyên file bằng `esptool write_flash 0x0`: sẽ xoá NVS (mã, mật khẩu broker, Wi-Fi)
pio device monitor        # Serial monitor 115200
```

Cấu hình WiFi/MQTT: `src/config/Secrets.h` cho dev (mẫu `Secrets.h.example`), production nhập Wi-Fi ở trang AP-mode và nạp device ID + broker secret (và địa chỉ broker với `--broker`) vào NVS bằng `tools/flash_identity.py`. Thiết bị không lưu farm/house/zone. Tham số chạy (ngưỡng, hệ số mờ, tham số phát hiện, loa) nhận qua topic retained `…/{deviceId}/config` (ENV-FR-006).

## Kiến trúc (FreeRTOS, 3 task)

```
src/
  config/   Pin mapping, ngưỡng mặc định, lịch loa ru (Config.h/.cpp)
  sensors/  Đọc 5 cảm biến RS485 Modbus (SensorManager) — Guide §5; SignalFilter (lọc đầu vào
            bộ mờ), NoiseAnomalyDetector (NOISE_ANOMALY theo dB)
  pid/      Điều khiển relay + threat flags (PIDController); phun sương + quạt
            dùng logic mờ Sugeno + time-proportioning (FuzzyControl, C++ thuần);
            PumpDryMonitor (bơm khô → chốt ngừng phun, C++ thuần)
  audio/    DFPlayer Mini — loa ru dẫn dụ theo lịch (AudioManager) — Guide §10-12
  mqtt/     Publish telemetry/heartbeat/relay status, subscribe command (§9.2)
  storage/  NVS (config) + SPIFFS (buffer offline, ENV-FR-024)
  main.cpp  SensorTask / PIDTask / MQTTTask
```

## Phần cứng chủ chốt (Guide v3.3)

- Bus RS485: GPIO16 (RX) / GPIO17 (TX), 4800bps — 5 cảm biến Slave ID 1-5
- Relay 4 kênh kích mức CAO: GPIO25 (misting) / 26 (speaker) / 27 (ventilation) / 14 (dự phòng — luôn TẮT)
- DFPlayer Mini: GPIO33 (→ DFPlayer RX qua trở 1kΩ) / GPIO32 (← DFPlayer TX)
- 2× Buck LM2596 12V→5V (tách nguồn ESP32+RS485 / PAM8403+DFPlayer+relay)

## Công cụ hỗ trợ

`src/test_noise_rs485.cpp` — sketch quét Slave ID/baudrate RS485 độc lập (không build cùng `main.cpp`; đổi `src_filter` trong `platformio.ini` hoặc dùng `pio run -t upload --upload-port ... -e <env riêng>` khi cần chạy).

## Test

```bash
pio test -e native   # unit test host (không cần board thật) — test/test_fuzzy, test_filter, test_noise_anomaly, test_pump_dry, test_remote_command, test_relay_override, test_command_filter
```

Env `native` chỉ build các file C++ thuần (`pid/FuzzyControl`, `pid/PumpDryMonitor`, `pid/RelayOverride`, `mqtt/CommandFilter`, `sensors/SignalFilter`, `sensors/NoiseAnomalyDetector` — không phụ thuộc Arduino) và cần **g++ trên máy** — Windows: cài MinGW-w64 (vd `choco install mingw`) rồi thêm vào PATH.

## Điều khiển mờ (ENV-FR-010/011)

- **Phun sương** = f(độ ẩm, nhiệt độ), **quạt** = f(nhiệt độ, độ ẩm) → % công suất 0-100 (Sugeno bậc 0, luật xem `FuzzyControl.h`). Điểm gãy tập mờ suy ra từ ngưỡng `Config` nên chỉnh ngưỡng qua MQTT topic `config` vẫn có tác dụng.
- Relay chỉ bật/tắt nên % được áp bằng time-proportioning: BẬT `duty × cửa sổ` đầu mỗi cửa sổ (mặc định 120s); quạt lệch nửa cửa sổ so với phun sương.
- **4 hệ số chỉnh được lúc chạy** qua topic `config`, lưu NVS, kẹp vào khoảng hợp lệ (ENV-FR-021): `fuzzy_humidity_band` (2–20 %RH, mặc định 8), `fuzzy_temp_band` (1–10 °C, 4), `fuzzy_fan_dry_level` (0–100 %, 40), `fuzzy_window_sec` (60–600 s, 120). Mặc định cho ra đúng hàm thuộc gốc. Chỉnh trên web: trang Analytics → "Hiệu quả điều khiển" → "Chỉnh hệ số".
- **NH3/CO2 không điều khiển gì** (Report 3 C-2, ALERT-FR-012): chưa có giới hạn nào được xác lập cho nhà yến, nên firmware chỉ gửi hai chỉ số này lên telemetry; cảnh báo vượt ngưỡng do backend tính. Khóa `nh3_max`/`co2_max` trong topic `config` bị bỏ qua.
- **Trạng thái an toàn (THREAT-FR-013):** không có số đo nhiệt-ẩm hợp lệ nào trong 2 chu kỳ điều khiển gần nhất (`CONTROL_INPUT_MAX_AGE_CYCLES` — một lần đọc RS485 lỗi lẻ thì vẫn dùng số đo hợp lệ gần nhất, không tắt relay), hoặc số đo ngoài dải vật lý (độ ẩm tới 101 % vẫn tính là bão hoà hợp lệ) → nhu cầu phun và quạt = 0, relay TẮT cho tới khi có số đo hợp lệ. Vòng điều khiển vẫn chạy nên override vẫn hết hạn và cảnh báo `SENSOR_FAULT`/`RS485_BUS_FAILURE` vẫn được phát. Can thiệp tay vẫn bật được relay.
- % gửi lên trong telemetry `control_output {misting, ventilation}`; dashboard web hiển thị trên gauge relay.
- **MISTING_INEFFECTIVE (THREAT-FR-011, `pid/PumpDryMonitor`; tên `PUMP_DRY` trước bản 1.5.0, lớp và tham số `pump_dry_*` giữ tên cũ):** chỉ xét khi độ ẩm còn **dưới `humidity_min`** — quanh mục tiêu bộ mờ giữ độ ẩm đứng yên là bình thường, xét ở đó thì bơm tốt cũng bị báo khô. Dưới mục tiêu, relay phun BẬT **cộng dồn** `pump_dry_on_sec` (mặc định 300 s) mà độ ẩm không tăng quá `pump_dry_min_rise_pct` (mặc định 2 điểm %RH) → báo và **ngừng phun** để bảo vệ bơm (`control_output.misting` = 0). Chốt nhả khi nhu cầu phun về 0, khi có can thiệp tay, hoặc **tự thử lại sau 30 phút** (`PUMP_DRY_RETRY_MS` trong `Config.h` — hằng số kỹ thuật chọn tay, chưa chỉnh được qua MQTT). Lần đọc cảm biến lỗi không xoá phần đã cộng dồn và không nhả chốt. Chốt **không** ngắt bơm đang được bật tay: khi đó nội dung cảnh báo nói rõ bơm vẫn chạy. Cảnh báo `PUMP_DRY` và `NOISE_ANOMALY` được gửi lại mỗi 15 phút (`EPISODE_ALERT_RESEND_MS`) chừng nào sự cố còn tiếp diễn, để backend không tự đóng một đợt đang diễn ra.
- **Can thiệp tay (BR-20, BR-35):** mỗi relay một hạn (`pid/RelayOverride`), `CLEAR_OVERRIDE` có `relayName` thì chỉ huỷ relay đó; `mqtt/CommandFilter` áp mỗi `commandId` 1 lần (16 mã trong RAM, mã RESTART/OTA lưu NVS), bỏ lệnh relay trễ quá 60 giây hoặc chưa kiểm được tuổi vì chưa có NTP.
- **MQTT (từ bản 2.0.0):** `esp-mqtt`, topic và tài khoản riêng từng thiết bị. `pio run -e esp32prod` dùng cổng 8883 và TLS; nạp tài khoản bằng `python tools/flash_identity.py --port COM5 --device-id <id> --broker-secret <secret>`. **Không tương thích backend trước G-07:** backend và mọi thiết bị phải lên cùng lúc.

## Lọc đầu vào + phát hiện ồn bất thường

- `sensors/SignalFilter`: median 5 mẫu + Kalman vô hướng cho nhiệt độ và độ ẩm ở 1 Hz (sensorTask). **Chỉ bộ mờ dùng giá trị lọc**; telemetry vẫn gửi giá trị thô. Mẫu thô không hợp lệ (NaN hoặc ngoài dải vật lý) không được đưa vào bộ lọc; bộ mờ dùng giá trị lọc hợp lệ gần nhất tối đa `CONTROL_INPUT_MAX_AGE_CYCLES` chu kỳ (xem trạng thái an toàn). Tắt/bật qua topic `config` key `fuzzy_input_filter` (NVS `fzFilter`) để so sánh A/B (ENV-FR-022).
- `sensors/NoiseAnomalyDetector`: `NOISE_ANOMALY` theo mức dB (ES-NOISE-01 không có dạng sóng) — **24 mức nền, mỗi giờ trong ngày một mức** (phân vị 90 tự học khi loa tắt, nên giờ chim ra/vào tổ vốn ồn không bị báo nhầm); ồn > mức của giờ đó + `noise_margin_db` (mặc định 15 dB) trong ≥ `noise_min_sec` (mặc định 10) trên 15 giây → MEDIUM (THREAT-FR-007). Đây là tín hiệu tham khảo chờ Domain Expert kiểm chứng, không phải kết luận về hành vi chim. Bỏ qua khi loa đang phát (theo trạng thái loa thật: lịch đổi giờ, nghe thử, bật tay). Giờ chưa học đủ ~1 giờ dữ liệu hoặc chưa có NTP thì chưa đánh giá; mức nền nằm trong RAM nên khởi động lại phải học lại ~1 ngày. Hai ngưỡng chỉnh được theo Zone (bảng dưới), cần hiệu chỉnh bằng dữ liệu thật.

## Tham số phát hiện chỉnh theo Zone (EXPERT-FR-008, firmware 1.3.0)

Domain Expert chỉnh trên web → backend gửi cấu hình đầy đủ qua topic retained `…/{deviceId}/config` → firmware kẹp vào khoảng hợp lệ và lưu NVS. Mặc định là các hằng số dùng trước 1.3.0; khoảng hợp lệ là giới hạn kỹ thuật, không phải khuyến nghị nuôi yến.

| Khóa trong `config` | Mặc định | Khoảng | Khóa NVS | Dùng ở |
|---|---|---|---|---|
| `noise_margin_db` | 15 | 5–30 | `dtNoiseDb` | `NoiseAnomalyDetector` — dB trên mức nền của giờ đó |
| `noise_min_sec` | 10 | 5–15 | `dtNoiseSec` | `NoiseAnomalyDetector` — số giây ồn trong cửa sổ 15 s |
| `pump_dry_on_sec` | 300 | 120–900 | `dtPumpSec` | `PumpDryMonitor` — thời gian bơm BẬT cộng dồn |
| `pump_dry_min_rise_pct` | 2 | 0.5–10 | `dtPumpRise` | `PumpDryMonitor` — độ ẩm phải tăng |
| `speaker_drop_pct` | 70 | 30–90 | `dtSpkDrop` | `SPEAKER_FAILURE` — mức âm giảm so với nền |

`SPEAKER_FAILURE` hiện so mức dB đo được với `(100 − speaker_drop_pct)%` mức nền dB (nền 50 dB, mặc định 70 → báo khi dưới 15 dB). dB là thang logarit nên điều kiện này rất khó xảy ra trong thực tế; bản 1.3.0 chỉ đưa con số ra thành tham số, chưa đổi cách tính — cần đo ở nhà yến thật rồi mới quyết định sửa.
