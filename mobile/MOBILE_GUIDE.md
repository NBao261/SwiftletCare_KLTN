# SwiftletCare Mobile — Setup & UI Guide

> **Phạm vi sau Review 1 (Report 3).** Hội đồng đánh giá theo phiếu đăng ký bản sửa; yêu cầu là Report 3 ([`docs/reports/report3-srs.md`](../docs/reports/report3-srs.md)), thiết kế là Report 4 ([`docs/reports/report4-sdd.md`](../docs/reports/report4-sdd.md) §5.4). Việc phải làm ở mobile:
>
> - Đồng bộ enum với backend: đã xong `Role` (`DOMAIN_EXPERT`), `NOISE_ANOMALY`, `MAINTENANCE_DUE`, kênh `telegram` và các tên của SRS 3.1.0 (G-01): `MISTING_INEFFECTIVE`, `UNEXPECTED_RESTART`, `ACTUATOR_FAULT`, `CONFIG_MISMATCH`, `DISMISSED`; đã gỡ `PREDATOR_DETECTED`, Zalo/SMS, relay sưởi, trạng thái thiết bị `ERROR`/`DEGRADED`.
> - Thiết lập thiết bị (SF-01): quét nhãn QR của bộ điều khiển và mã QR tầng bằng `expo-camera`, hướng dẫn cài Wi-Fi qua AP-mode, hiện tiến trình setup (đã đăng ký → online → đã áp cấu hình).
> - Đăng ký FCM token sau khi đăng nhập, huỷ khi đăng xuất, nhận push (ALERT-FR-002) — **chỉ Farm Owner**: Domain Expert không nhận thông báo ngoài app (Report 3 §2.4), chỉ có thông báo trong app. Live stream HLS bằng `expo-video` theo camera của nhà yến (VISION-FR-013); Farm Owner đọc kết luận và lịch sử quyết định của chuyên gia (EXPERT-FR-009).
> - Domain Expert dùng **cùng màn hình** với Farm Owner, chỉ đọc vận hành; trên mobile có kiểm chứng cảnh báo suy luận, sửa ngưỡng/hệ số/tham số phát hiện, trạng thái sức khỏe ngày của **nhà yến** (chỉ xem — chuyên gia không chấm, SRS 4.2.0 BR-31), báo cáo và kết luận (Report 4 §5.4). Chuyên gia vẽ vòng đếm trên mobile và web (VISION-FR-018, Report 3 4.7.0). Cây luồng: mục 2.1.
> - Ticket, SLA, khu vực Technician đã ra ngoài phạm vi (Report 3 §8) và đã gỡ khỏi app.

App Expo Router (React Native) cho **Farm Owner, Kỹ thuật viên nhà yến (`FARM_TECHNICIAN`, G-20) và Domain Expert** (Report 4 §5.4) — Administrator làm việc trên web console; dùng chung backend với web. Report 4 §3.2 khai báo app React Native này (web vẫn là PWA riêng trong `frontend/`). Luật review PR mobile nằm ở `mobile/CLAUDE.md`; việc mobile còn thiếu ở `docs/reports/project-tracking.md` §6 (G-16).

**Phiên bản:** Expo SDK 58 · React Native 0.88 · React 19.3 · Expo Router 58 · Reanimated 4.7 · TypeScript 6 · New Architecture bắt buộc (không còn tuỳ chọn `newArchEnabled`). Đối chiếu docs đúng phiên bản: https://docs.expo.dev/versions/v58.0.0/

**Trạng thái màn hình:** luồng xác thực đã chạy với backend thật (đăng nhập, quên mật khẩu bằng mã 6 số, đổi mật khẩu tạm, tab theo role). Các màn của Farm Owner đã gọi API thật, phần còn thiếu ghi ở Known debt trong `mobile/CLAUDE.md`; màn riêng của Domain Expert làm tiếp theo Report 3. Live stream phát tại chỗ ở màn nhà (`HouseCameraPanel`, toàn màn `CameraFullscreenModal`) theo camera của nhà yến (VISION-FR-013, Report 3 §2.8), không có route riêng.

---

Skill thiết kế UI/UX mobile cho Claude Code:https://github.com/ceorkm/mobile-app-ui-design.git

## 1. Setup

### Yêu cầu

- Node.js + npm.
- JDK 17 trở lên — dùng luôn JDK đi kèm Android Studio (`jbr`, JDK 21).
- Android Studio: Android SDK + emulator (vd. Pixel 6). Lần build đầu Gradle tự tải platform, build-tools và NDK mà React Native 0.88 cần (có thể lâu, cần mạng).
- Backend chạy local: `docker compose up -d mongodb emqx` rồi `cd backend && npm run dev` (API ở `:3000`).
- **Không chạy được trên Expo Go**: app có module native (mmkv, maps) và chưa cài `expo-dev-client` — phải dùng bản build `npm run android`.

### Biến môi trường máy (Windows)

| Biến           | Giá trị                                       |
| -------------- | --------------------------------------------- |
| `JAVA_HOME`    | `C:\Program Files\Android\Android Studio\jbr` |
| `ANDROID_HOME` | `C:\Users\<user>\AppData\Local\Android\Sdk`   |

Đặt xong phải **đóng hẳn VS Code rồi mở lại** (terminal trong VS Code giữ biến cũ). Chạy tạm trong 1 terminal: `export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"`.

### Cài & chạy

```bash
cd mobile
npm ci                     # cài đúng theo package-lock.json
npm run android            # lần đầu / khi thêm-bớt thư viện native: build + cài app + chạy Metro
npx expo start             # các lần sau: chỉ chạy Metro, rồi bấm icon SwiftletCare trên emulator
npx expo start --clear     # Metro báo không tìm thấy module sau khi cài/gỡ gói
```

- Thêm thư viện: `npx expo install <gói>` để đúng phiên bản SDK 58; kiểm tra lệch phiên bản: `npx expo install --check`.
- Đừng bấm phím `a` ở Metro (mở Expo Go). Bấm `s` để chuyển sang development build trước, hoặc mở app bằng icon.
- Không chạy `npm audit fix --force` — kéo thư viện lệch khỏi bộ phiên bản của Expo SDK 58. Kiểm tra sức khoẻ dự án: `npx expo-doctor@latest`.
- Kiểm tra trước khi đẩy code: `npm run lint` · `npm run typecheck` · `npx jest --passWithNoTests`.

### Nâng cấp Expo SDK

Đã nâng 53 → 58 (React Native 0.79 → 0.88). Lần sau nâng tiếp, làm theo thứ tự:

1. Sửa phiên bản trong `package.json` theo `bundledNativeModules.json` của gói `expo` mới (hoặc `npx expo install expo@~<SDK>` rồi `npx expo install --fix`).
2. **Xoá `node_modules` và `package-lock.json` rồi `npm install` lại sạch.** Cài đè lên lock cũ làm npm đặt `expo-modules-core`, `babel-preset-expo`, `expo-asset`… lồng trong `node_modules/expo/` → autolinking không thấy module native ("Cannot find native module") và Metro không thấy babel preset.
3. `npx expo install --check` và `npx expo-doctor@latest` phải sạch.
4. Xoá `android/` và tạo lại: `npx expo prebuild --platform android --clean`, rồi `npm run android`. Khởi động lại Metro bằng `npx expo start --clear`.

Ghi chú các gói ngoài danh sách SDK 58:

| Gói                             | Phiên bản                             | Lý do                                                                                              |
| ------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `react-dom`                     | trùng `react` (19.3.0)                | `burnt` → `sonner` cần `react-dom`; không khai báo thì npm kéo bản mới hơn `react` và báo xung đột |
| `react-native-mmkv`             | ^4.3.2 + `react-native-nitro-modules` | mmkv 4 chạy trên Nitro Modules — chưa dùng: cần bản build có Nitro, Expo Go không có, nên lựa chọn trên máy lưu bằng `expo-file-system` |
| `@testing-library/react-native` | ~14.1.0 + `test-renderer`             | `expo-router` 58 cần bản ≥ 14; bản 14 thay `react-test-renderer` bằng `test-renderer`              |
| `jest` / `typescript`           | ~30.5.2 / ~6.0.3                      | theo `expo install --check` của SDK 58                                                             |
| `expo-av`                       | đã gỡ                                 | không còn trong SDK — phát video/âm thanh dùng `expo-video` / `expo-audio`                         |

Thay đổi code đi kèm: `runOnJS` → `scheduleOnRN` (`react-native-worklets`); bỏ `newArchEnabled` và khoá `splash` khỏi `app.json` (splash vào plugin `expo-splash-screen`); bỏ `baseUrl` khỏi `tsconfig.json`; `AndroidImportance` import thẳng từ `expo-notifications` (truy cập qua `Notifications.AndroidImportance` bị lint báo nhầm).

### Biến môi trường app (`.env`, mẫu ở `.env.example`)

| Biến                  | Mặc định                | Ghi chú                                                                                                                             |
| --------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:3000` | Route không có tiền tố (`/auth/login`, `/farms`…). Emulator Android: `http://10.0.2.2:3000`; máy thật: IP LAN của máy chạy backend. |
| `EXPO_PUBLIC_WS_URL`  | `ws://localhost:3000`   | Socket.io, đổi host giống dòng trên.                                                                                                |
| `EXPO_PUBLIC_STREAM_URL` | `http://localhost:8888` | Gốc HLS của MediaMTX cho live stream camera AI (`expo-video`, token 60 giây — VISION-FR-013). MediaMTX phải bật HLS; đổi host giống dòng trên. |
| `EXPO_PUBLIC_VIETMAP_API_KEY` | trống | Khoá Vietmap cho bản đồ vị trí trang trại, như `VITE_VIETMAP_API_KEY` của web; trống thì dùng OpenStreetMap. Bản đồ chạy trong WebView ở `https://localhost/`: khoá giới hạn theo tên miền phải cho phép `localhost`. |

App khoá chiều dọc (`app/_layout.tsx`, `expo-screen-orientation`); riêng nút toàn màn của camera ở tab Trang trại (`components/farm/CameraFullscreenModal.tsx`) khoá ngang rồi trả lại dọc khi đóng. `expo-network` cho biết đang dùng Wi-Fi hay dữ liệu di động để quyết camera có tự phát không. Thêm `expo-video`, `expo-screen-orientation`, `expo-network` là gói native: sau khi kéo code phải `npm ci` rồi `npm run android` để build lại app.

Mọi biến `EXPO_PUBLIC_*` bị đóng vào app — không đặt secret ở đây.

### Cấu hình chính

- `app.json`: `typedRoutes` bật; `orientation: default` (app tự khoá dọc trong `app/_layout.tsx`, chỉ trình phát camera xoay ngang); `userInterfaceStyle: light` (app chỉ có giao diện sáng, máy bật chế độ tối cũng không đổi; Android cần gói `expo-system-ui` để giữ đúng giao diện sáng); plugin `expo-router`, `expo-splash-screen`, `expo-secure-store`, `expo-notifications`, `expo-camera`, `expo-asset`, `expo-font`. Từ SDK 57 splash khai báo trong plugin `expo-splash-screen` (không còn khoá `splash` ở gốc): ảnh `splash-blank.png`, nền `#FFFFFF`; adaptive icon nền `#172008` trùng nền logo.
- `tsconfig.json`: `strict`; không dùng `baseUrl` (TypeScript 6 đã bỏ); alias `@/assets/*` → `./assets/*` (ảnh, font ở gốc `mobile/`) và `@/*` → `./src/*` (toàn bộ code). expo-router tự nhận route trong `src/app/`.
- `babel.config.js`: chỉ `babel-preset-expo` (tự đọc alias của tsconfig và tự thêm plugin Reanimated).
- Biểu đồ: `react-native-gifted-charts` (chạy trên `react-native-svg` và `expo-linear-gradient` đã có), chỉ import trong `src/components/charts/`. Đã gỡ `victory-native` và Skia (2026-11-01).
- `expo-location` (toạ độ farm, FARM-FR-001): chỉ xin quyền vị trí khi người dùng bấm "Lấy vị trí hiện tại"; câu xin quyền ở plugin `expo-location` và `ios.infoPlist` của `app.json` ("lấy vị trí để điền toạ độ trang trại", không dùng bản đồ — Report 4 §5.4). `expo-camera` quét nhãn QR khi thêm thiết bị (SF-01). Cả hai cần build lại app (`npm run android`) sau khi cài.

**Cấu hình còn thiếu so với Report 3/4** (làm cùng PR của tính năng cần nó):

| Thiếu                                                                                                                                                                                 | Cần cho                                                                    | Việc                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `react-native-maps` có trong `package.json` nhưng không dùng: bản đồ ghim toạ độ trang trại là Leaflet + ô bản đồ Vietmap trong `react-native-webview` (`components/farm/LocationMap.tsx`), như web, khoá `EXPO_PUBLIC_VIETMAP_API_KEY` (trống thì OpenStreetMap) | Report 4 §5.4 chưa ghi bản đồ trên mobile | gỡ `react-native-maps`; Bảo cập nhật Report 4 §5.4, §3.1 |
| FCM: chưa có `google-services.json` (`android.googleServicesFile`), backend chưa có endpoint nhận token trong `api-spec.yaml`                                                         | push (ALERT-FR-002)                                                        | chờ backend (G-10); không tự đặt endpoint                                                                                               |
| `ENDPOINTS` chưa có: `/notifications`, `/alerts/{id}/verdict`, `/devices/camera-nodes/{id}/stream-token`, `/devices/sensor-nodes/{id}/relay-override` | thông báo trong app, kiểm chứng, báo cáo, live stream, chế độ tay | thêm khi làm màn, đúng `api-spec.yaml`                                                                                                  |
| `.env.example` còn ghi "SRS §9.1"                                                                                                                                                     | —                                                                          | đổi thành `docs/api/api-spec.yaml`                                                                                                      |

- Enum và kiểu dữ liệu giữ tay trong `src/types/<module>.types.ts`, phải khớp `backend/src/types/domain.types.ts` (không có package dùng chung).

---

## 2. Cấu trúc thư mục

Toàn bộ code nằm trong `src/`; mỗi lớp (hooks, services, types, utils…) chia thư mục/file theo nghiệp vụ (`auth`, `farm`, `alert`, `telemetry`, `bird-count`…), mỗi file làm một việc. Không có file barrel `index.ts` — import thẳng file cần dùng; ngoại lệ duy nhất là `src/types/index.ts`.

```
mobile/
├─ app.json, eas.json, babel.config.js, metro.config.js, tsconfig.json, .env.example
├─ assets/                       # ở gốc vì app.json trỏ tới — import bằng @/assets/...
│  ├─ images/                    # icon, splash-icon, adaptive-icon, favicon;
│  │                             #   mobile-scare-icon (nhà yến, nền tối), mobile-scare-text (chữ, nền trong suốt, cắt sát chữ)
│  └─ fonts/                     # Plus Jakarta Sans .ttf 400/500/600/700 + OFL.txt
└─ src/
   ├─ app/                       # expo-router: file = route, chỉ đọc params + gọi hook + render
   │  ├─ _layout.tsx             # Root Stack: nạp font, đọc phiên đăng nhập, QueryClientProvider, splash
   │  ├─ index.tsx               # chuyển hướng: chưa đăng nhập → (auth)/login; mật khẩu tạm → reset-password; còn lại → tab đầu của role
   │  ├─ (auth)/                 # _layout · login · forgot-password · verify-code · reset-password (cả đổi mật khẩu tạm)
   │  │                          #   không có đăng ký công khai (Report 3 §1.2)
   │  ├─ (tabs)/                 # _layout (tab theo role từ constants/roleTabs.ts) · home/ (Trang chủ; kỹ thuật viên: TechnicianHome) · work/ (Công việc — chỉ kỹ thuật viên) ·
   │  │                          #   farms/ (Stack lồng trong tab: _layout · index = Màn A thẻ các farm · houses/[farmId] = nhà yến của một farm · [houseId]/index = Màn B một nhà ·
   │  │                          #   [houseId]/settings = Cài đặt nhà · [houseId]/info = Thông tin nhà (chủ trại; vai trò khác chuyển sang Cài đặt nhà) · farm-settings = Cài đặt farm · farm-create = Tạo farm) · alerts/ ·
   │  │                          #   analytics/ · profile/ (Tài khoản — Stack lồng: index = trang đầy đủ của Farm Owner theo ảnh mẫu, Domain Expert giữ trang cơ bản ·
   │  │                          #   members (thành viên, mời/gỡ — chỉ Primary Owner) · change-password · expert-activity · privacy (chính sách quyền riêng tư, nội dung chép từ web ở constants/privacyPolicy.ts); ngôn ngữ và phiên bản app nằm ngay trang chính) ·
   │  │                          #   menu-1/ (không role nào dùng) · menu-2/ (menu tạm của Domain Expert)
   │  ├─ farm/[farmId].tsx       # chuyển tiếp sang Màn A (thẻ các farm; giữ cho link cũ)
   │  ├─ zone/[zoneId].tsx       # chuyển tiếp sang Màn B của nhà chứa zone, đúng tab tầng (giữ cho link cũ)
   │  ├─ alert/[alertId].tsx     # chi tiết cảnh báo dạng trang, chỗ duy nhất xem chi tiết: hàng ở tab Cảnh báo, Trang chủ, chuông, push, phiếu công việc (AlertDetailContent, bố cục như khung chi tiết của web: tên loại, mức · trạng thái, dòng Mức độ / Tạo lúc / Vị trí / Thiết bị, Nội dung, Nguyên nhân tại nhà kèm ảnh)
   │  └─ notifications/          # chuông — màn riêng ở stack gốc, ngoài các tab (thanh tab ẩn, tab Tài khoản không giữ màn này): index (hai mục Thông báo | Cảnh báo) ·
   │                             #   [notificationId] (chi tiết thông báo; quyết định của chuyên gia kèm Hoạt động chuyên gia bên dưới). ‹ quay về màn đã mở (useGoBackOrHome)
   │  └─ health/                 # index = "Sức khoẻ và báo cáo" (hàng lọc Trang trại ▾ · Nhà ▾ có Tất cả nhà; ?houseId, ?tab) ·
   │                             #   report/[reportId] = chi tiết một báo cáo như trang chi tiết của web (tóm tắt, kết luận, các ngày có ghi ngày, theo Zone) · [dayId] = chấm ngày còn chờ: trạng thái + lý do của hệ thống ở trên, rồi xác nhận hoặc sửa (BR-31 Report 3 4.2.14, BR-37) · hoặc chi tiết ngày
   │  └─ harvests/               # index = "Thu hoạch" như web (hàng lọc Trang trại ▾ · Nhà ▾, có "Tất cả nhà"; ?houseId): dải số đợt gần nhất · quý · năm, ghi, sửa, xoá lần thu,
   │                             #   chủ trại xác nhận lần thu DRAFT trong HarvestRunSheet (SF-04, G-26); khối "Chu kỳ thu" (HARVEST-FR-007, chỉ đọc);
   │                             #   mở từ mục Thu hoạch ở Trang chủ, nút "Các lần thu" của tab Sản lượng và lời nhắc kết luận mùa vụ (cycleId: mở sẵn Chu kỳ thu);
   │                             #   biểu đồ sản lượng tháng / quý / năm ở cuối (HarvestTab của Phân tích)
   │  └─ work-orders/            # index như trang Phiếu công việc của web (Trang trại ▾ có Tất cả trang trại · Nhà ▾ có Tất cả nhà; ô ở Trang chủ mở ?allFarms=1; tab Chưa đóng · Chưa bắt đầu · Đang làm ·
   │                             #   Chờ duyệt (số) · Đã đóng · Tất cả; kỹ thuật viên "Chỉ phiếu giao cho tôi"; mỗi phiếu nút việc chính + ⋯; + tạo phiếu cho nhà đang lọc,
   │                             #   ẩn khi Tất cả nhà;
   │                             #   ?create=1&houseId&alertId&title mở sẵn sheet) · [workOrderId] (như khung chi tiết của web: người tạo, kết quả tại nhà,
   │                             #   diễn biến kèm người làm; thanh dưới việc chính, ⋮ giao lại, huỷ; ?action=done mở sẵn bảng báo xong — OPS-FR-001…004)
   │                             #   kỹ thuật viên: index = TechnicianWorkScreen (có nút ‹), [workOrderId] = TechnicianWorkOrderDetail
   │  └─ maintenance/            # "Bảo trì định kỳ" như web (G-22): Trang trại ▾ có Tất cả trang trại · Nhà ▾ có Tất cả nhà; ô ở Trang chủ mở ?allFarms=1; tab Cần bảo trì (số) · Đã lên lịch ·
   │                             #   Tất cả kế hoạch · Đã xoá; chủ trại + tạo kế hoạch cho nhà đang lọc (ẩn khi Tất cả nhà), ⋯ sửa, xoá; chuyên gia góp ý
   │                             #   kỹ thuật viên: TechnicianWorkScreen phần Bảo trì
   │  └─ camera-replay/          # "Xem lại phiên đếm" (VISION-FR-021), chủ trại: chip cửa, chip 15 ngày, tab phiên sáng · chiều; video phát nối các đoạn
   │                             #   10 phút (expo-video), thanh thời gian có hình / mất hình, chạm để tua; mở từ dòng dưới dải đàn chim của màn nhà
   │                             #   và nút "Xem lại video" ở bằng chứng cảnh báo (?houseId&cameraId&date&session&at)
   │  └─ installation/[houseId]  # "Kế hoạch lắp đặt" một nhà (MF-09, FARM-FR-016…021), chủ trại: lập / sửa nháp (Bộ điều khiển theo Zone, 0–2 camera,
   │                             #   checklist thêm), gửi Quản trị viên, quét nhãn nhận máy, báo thiếu hay hỏng, huỷ; thanh bước 5 bước, dòng thiết bị
   │                             #   mở phiếu lắp đặt; mở từ khối "Lắp đặt" ở tab Việc & cảnh báo và mục "Kế hoạch lắp đặt" ở Cài đặt nhà (tab Nhà)
   │  └─ relay-log/[zoneId]      # "Nhật ký relay" một Zone (ENV-FR-031, ANALYTICS-FR-018, 019), chủ trại: chip 7 ngày, thẻ rà soát đóng cắt, số lần
   │                             #   đóng cắt theo giờ, từng lần đổi kèm nguyên nhân; mở từ "Xem nhật ký relay" ở Phân tích › Điều khiển và phần relay màn nhà
   │  └─ alert-verdicts/         # "Kiểm chứng cảnh báo" như trang cùng tên của web (MF-04): Trang trại · Nhà · Khu vực; tab Tất cả · Chờ duyệt (số), chip
   │                             #   "Kết luận" (Đã xác nhận · Đã bác bỏ); lọc loại, mức độ; tỷ lệ xác nhận sự cố thật; chạm ─► alert/[alertId] (kết luận hoặc nhắc chuyên gia)
   │  └─ recommendations/        # khuyến nghị như web (MF-08): Trang trại ▾ · Nhà ▾ có Tất cả nhà; tab Chờ quyết định (số) · Đã chấp nhận ·
   │                             #   Đã đo hiệu quả · Đã từ chối · Hết hạn · Tất cả; chủ trại chấp nhận / từ chối kèm lý do (nút ở đáy bảng chi tiết)
   │                             #   kỹ thuật viên: TechnicianRecommendations (theo nhà được giao, chỉ xem)
   │                             # Chuyên gia mở bản riêng của các route trên (chọn ở gốc route bằng canPerform viewExpertQueue, §2.1 "Mỗi role một màn"):
   │                             #   tab Cảnh báo ─► ExpertAlertsScreen (trang kiểm chứng) · alert/[alertId] ─► ExpertAlertDetailContent · health/ ─►
   │                             #   ExpertHealthScreen · work-orders/ ─► ExpertWorkOrdersScreen (chỉ xem) · maintenance/ ─► ExpertMaintenanceScreen ·
   │                             #   recommendations/ ─► ExpertRecommendationsScreen (chỉ xem, mở Luật khuyến nghị) · báo cáo ─► report-detail/ (ExpertHouseReportDetail)
   ├─ components/
   │  ├─ ui/                     # text · button · pressable-scale · text-field · code-input · form-message · card · icon-button · bottom-sheet · skeleton · empty-state · loading-overlay · toast
   │  ├─ auth/                   # AuthScreenLayout.tsx (khung chung các màn xác thực, không cuộn; form nhích lên vừa đủ khi bàn phím mở) ·
   │  │                          #   CollapsesWithKeyboard.tsx (logo, mô tả, chân trang thu lại cùng nhịp bàn phím) ·
   │  │                          #   LogoutButton.tsx (đăng xuất có hỏi xác nhận — tab Tài khoản, màn mật khẩu tạm)
   │  ├─ layout/                 # AnimatedSplash.tsx · TextLogo.tsx (logo chữ của splash và màn đăng nhập) · BottomTabBar.tsx (thanh tab, nút nổi) · AppHeader.tsx (header dùng chung, tự chừa vùng an toàn) ·
   │  │                          #   StatusBarGlass.tsx (kính mờ vùng giờ/pin khi cuộn)
   │  ├─ charts/                 # bọc react-native-gifted-charts, chỉ ở đây import thư viện: ChartFrame (cao 220, 4 trạng thái — rỗng vẫn giữ khung: vạch ngang mờ, đường đáy, chữ xám giữa khung —, chú thích, câu cho trình đọc màn hình, tuỳ chọn số lớn `hero` — số mới nhất + mức đổi so với đầu kỳ) · ChartTimeAxis (nhãn trục thời gian tự vẽ, tối đa 4 nhãn đủ chữ — thư viện cắt nhãn thành "2...") ·
   │  │                          #   MetricLineChart (đường theo thời gian, vạch ngưỡng, điểm ngoài ngưỡng cam, chạm giữ xem giá trị, nhiều chuỗi, nét đứt dự báo, không kẻ lưới ngang, quá 48 điểm thì đường thẳng thay vì cong — cong trên số dày nhìn như mạng nhện —, chỉ tô vùng khi có một chuỗi liền, `showLastValue` chấm nổi kèm số mới nhất; không còn dòng ghi chú "Chạm giữ để xem…") ·
   │  │                          #   BirdBarChart (cột đôi Ra/Về + đường tỉ lệ về tổ) · ControlChart (độ ẩm + vùng phun sương, quạt, mốc đổi hệ số; chỉ trục trái in số %, công suất 0–100% không in số ở trục phải, vùng công suất vẽ đường thẳng) · BirdBarChart, ControlChart cũng dùng ChartTimeAxis · HarvestStackedChart (sản lượng xếp chồng theo loại tổ, như web) · EnergyBarChart (điện năng bơm, quạt xếp chồng theo tháng); không có chế độ phóng to xoay ngang (xem báo cáo, xuất file ở web)
   │  ├─ health/                 # trạng thái ngày (MF-06): HealthStatusBadge · HealthDayRow · HealthDayCard (thẻ "Trạng thái ngày" ở Màn B của chuyên gia) · HealthReportsPanel + DisagreementsPanel + DisagreementDayCard (nội dung "Sức khoẻ và báo cáo" của màn health/, chủ trại và kỹ thuật viên) · ExpertHealthScreen + ExpertHealthReportsPanel + DisagreementDayRow + HealthEvaluationCard (bản của chuyên gia) · HealthRatingForm (hướng dẫn BR-37, 3 mức, bỏ qua) · HealthDayDetail
   │  ├─ harvest/                # thu hoạch (SF-04): HarvestRunRow (một lần thu: ngày, loại yến, số tổ, kg, nhãn "Chờ xác nhận") ·
   │  │                          #   HarvestRunSheet (ghi / sửa một lần thu: ngày thu chọn bằng ô lịch `ui/date-field`, không quá hôm nay, bảng 3 loại yến số tổ + gram — khung SettingsTable +
   │  │                          #   SettingsEditActions như form tạo mới của trang cài đặt; lưu lỗi một phần thì giữ loại đã lưu như web; Xoá lần thu có hỏi lại)
   │  ├─ analytics/              # màn Phân tích của chủ trại và chuyên gia (một màn từ 09/12/2026): AnalyticsTabs (ba nhóm kiểu gạch chân UnderlineTabs + mục con là chip bo tròn kéo ngang ChoiceChips, dính khi cuộn) · AnalyticsScopeSheet (Farm › Nhà › Zone) · AnalyticsSectionContent (chọn khối theo mục) · SectionHeader + RangePickerButton (nút "24 giờ ▾" ở góc tiêu đề thẻ) · StatStrip (dải số 2×2 như web) · ChoiceChips · StatRow ·
   │  │                          #   TechnicianBirdTrendCard (đàn chim 7 ngày ở tab Lịch sử của màn nhà kỹ thuật viên)
   │  │                          #   Môi trường: CurrentWeatherStrip · EnvTrendCard (Theo thời gian, như thẻ web) · ForecastSection · ZoneCompareSection (+ ZoneCompareList) · CorrelationCard · BirdTab (BucketSheet) — Thiết bị: VerdictStatsTab · ReportsSection (WeeklyHealthCard như web + ReportTab gập: HouseReportDetail, CustomReportSheet) · ControlTab (Vận hành tự động: số tóm tắt, biểu đồ, mốc bảo trì, hệ số mờ, như web) · SuggestionCard · EnergyCard · OverrideHistoryCard — So sánh nhà: HouseComparisonTab (HouseComparisonCard) · HarvestTab
   │  ├─ alert/                  # tab Cảnh báo (chủ trại, kỹ thuật viên — gọn lại 05/12/2026): tab gạch chân trên một thanh kéo ngang (06/12/2026) Chưa xử lý · Chờ duyệt (số) · Đã xác nhận · Đã xử lý · Đã bác bỏ · Tất cả · SeveritySummary (4 viên mức một hàng = lọc nhanh) · dòng "Đang lọc … Xoá lọc" · AlertFilterSheet (nút phễu trên thanh tiêu đề, số bộ lọc đang bật; hai bước trong một bảng: danh sách tiêu chí Trang trại (chủ trại) · Nhà yến · Khu vực (khi đã chọn nhà) · Loại · Phán quyết, mỗi dòng ghi giá trị đang chọn; chạm mở danh sách lựa chọn, chữ hiện đủ) · SeverityLabel ·
   │  │                          #   AlertRow (vuốt trái để xác nhận) · AcknowledgeSheet (chip ghi chú nhanh) ·
   │  │                          #   AlertDetailContent · ExpertVerdictCard (kết luận của chuyên gia, đầu chi tiết) ·
   │  │                          #   AlertEvidence (bằng chứng ghép ±30 phút) · VerdictSheet · NotificationSettingsContent (nội dung trang app/notification-settings: kênh chung, giờ yên lặng, liên kết Telegram) · SeverityChannelTable (kênh theo mức, ALERT-FR-005; mỗi công tắc độc lập)
   │  ├─ notification/           # chuông: NotificationInboxList (mục Thông báo) · BellAlertList (mục Cảnh báo — tiêu đề "Chưa xác nhận" luôn ở đầu, cùng hàng bên phải là nút "Xem tất cả ›" sang tab Cảnh báo như bấm thanh tab, không kèm ‹ (tab chính; tab Cảnh báo có icon chuông ở tiêu đề để mở lại chuông); đã xác nhận còn hiệu lực ở dưới tiêu đề "Đã xác nhận" (user, 2026-11-20); bấm dòng mở trang chi tiết cảnh báo)
   │  ├─ common/                 # FormKeyboardToolbar (thanh ‹ › Xong trên bàn phím của các trang cài đặt) · ReasonSheet (nhập lý do bắt buộc: mở lại, huỷ phiếu, từ chối khuyến nghị) · ComingSoonAction (thao tác backend chưa có API, nhãn "Sắp có") · RelayIcon (icon theo loại relay — Trang chủ và tab Trang trại) · BellButton (chuông duy nhất của Trang chủ, tab Trang trại và tab Cảnh báo: số = thông báo chưa đọc + cảnh báo chưa xác nhận, mở màn chuông) · ZoomableView (zoom và chạm hiện/ẩn thanh điều khiển trên khung camera)
   │  ├─ farm/                   # tab Trang trại — Màn A: FarmCard (nền trắng, hai vòng Ink ở góc dưới phải — CardRings, bánh răng chỉ icon; một farm: số nhà, khu vực, thiết bị online, cảnh báo theo cấp; bấm mở FarmHouseList, bánh răng mở Cài đặt farm); FarmHouseList + HouseCard (nền trắng, hai vòng Lime quanh bánh răng ở góc trên phải, sao ghim trước tên nhà như ★ của web, bánh răng riêng ở góc — nhà ghim lên đầu, lưu ở backend theo tài khoản, chung web; một nhà: khu vực, thiết bị online, cảnh báo đang mở; bấm mở Màn B, bánh răng mở Thông tin nhà);
   │  │                          #   Nhà yến (kỹ thuật viên, nhà được giao): TechnicianHouseList · TechnicianHouseCard (tình trạng, thiết bị online, ca của tôi)
   │  │                          #   FarmHouseFilterBar (hàng lọc Trang trại ▾ · Nhà ▾ của màn health/, harvests/; phiếu công việc, bảo trì, khuyến nghị của chuyên gia lấy phạm vi từ hooks/farm/useFarmHouseFilter);
   │  │                          #   Màn B: HouseCameraPanel (ghim đầu, thu gọn 48 px) · CameraFullscreenModal · CameraControlColumn (cột nút dọc mép phải, nút 40 icon 24 nét rỗng — khung nhỏ và toàn màn dùng chung) · CellularPlaybackPrompt · HouseZoneFilterBar (hàng lọc Zone ▾ dưới thanh trên, không đổi nhà) · BirdCountStrip ·
   │  │                          #   ZoneAlertRow · SensorTileGrid · CollapsibleSection · ActuatorSection · RelayControlSheet ·
   │  │                          #   DeviceDetailSheet (chi tiết thiết bị, mở từ danh sách thiết bị của Cài đặt nhà) · ActionMenuSheet (bảng thao tác của nút ⋮)
   │  │                          #   settings/ (trang Cài đặt nhà, Thông tin nhà, Cài đặt farm, Tạo farm — khung theo ảnh mẫu dạng hoá đơn, xem 3.10; Thông tin nhà là trang riêng mở từ bánh răng của thẻ nhà, 05/12/2026): SettingsSection (khung một mục) · SettingsMetaGrid ·
   │  │                          #   SettingsTable · SettingsList/SettingsListRow (danh sách hai dòng) · SettingsInput · SettingsActionBar (thanh đen, một dòng căn giữa) · SettingsEditActions (Cập nhật hoặc Tạo mới/Huỷ) · SettingsTileButton · ComingSoonAction · LullabySection (loa ru của một bộ điều khiển trong
   │  │                          #   Cài đặt nhà: lịch phát, âm lượng, bài loa ru — ENV-FR-013b/c) ·
   │  │                          #   ThresholdSection · NumberTuningSection (dùng cho FuzzyTuningSection · DetectionTuningSection · BirdCountTuningSection · HealthLevelsSection) · HouseInfoSection ·
   │  │                          #   HouseStageSection · WeatherRulesSection + WeatherRuleSheet · CountingScheduleSection + CountingWindowSheet ·
   │  │                          #   ZoneInfoSection · DeviceListSection · ZoneSettingsTabs · AddDeviceSheet (SF-01: quét nhãn và mã tầng thứ tự nào cũng được, chọn khu vực, đăng ký, rồi DeviceWifiGuide + DeviceSetupProgress) + QrScanner · CreateItemSheet · FarmInfoSection (tên, địa chỉ, toạ độ kèm bản đồ ghim) ·
   │  │                          #   LocateRow
   │  ├─ work-order/             # WorkOrderRow · WorkOrderDoneSheet · ChecklistSection … · kỹ thuật viên: TechnicianWorkScreen (tab Công việc: Phiếu công việc |
   │  │                          #   Bảo trì định kỳ) · TechnicianWorkOrderList · TechnicianWorkOrderDetail; maintenance/TechnicianMaintenanceList ·
   │  │                          #   recommendation/TechnicianRecommendations (theo nhà được giao, chỉ xem)
   │  └─ home/                   # các khối của màn Trang chủ (chủ trại, chuyên gia) — khối chỉ một role thấy thì quyết ở màn bằng canPerform:
   │                             #   Chủ trại (thiết kế lại 05/12/2026): HomeGlowTop (dải loang Lime từ mép trên màn xuống ngang nửa khối đầu tiên, Lime đặc rồi hoà vào Paper; trên dải là HomeHeader isTransparent: ảnh, tên, chuông — Trang chủ chuyên gia (tới nửa khối ô số) và kỹ thuật viên (tới nửa khối ca trực) cũng dùng) ·
   │                             #   HomeOverviewCard (thẻ trắng đè nửa dưới dải loang, không vòng, khác thẻ farm / nhà: "{n} trang trại · {n} nhà yến"; dòng StatRow, số cam khi có vấn đề — DeviceStatRow, ZoneThresholdStatRow mở StatDetailSheet) ·
   │                             #   "Việc cần làm" HomeTaskGrid + HomeTaskTile (2 ô một hàng, số cam khi còn việc: phiếu công việc, bảo trì, khuyến nghị, kiểm chứng cảnh báo mọi farm — tổng + "Bạn kết luận" / "Chuyên gia kết luận", ngày chờ đánh giá, lần thu chờ xác nhận) · HomeExpertActivityCard (Hoạt động chuyên gia: thay đổi chờ duyệt + 3 quyết định mới nhất, dời từ trang Tài khoản) ·
   │                             #   RelayOverrideStrip · "Theo dõi" HomeFollowUpCard (HomeLinkRow trong một khung trắng kẻ ngăn: HealthReportsRow ─► health/, HarvestRow ─► harvests/) ·
   │                             #   dùng chung với chuyên gia / kỹ thuật viên: HomeHeader, HomeSection, WorkOrderTasksCard, RecommendationTasksCard; common/UserAvatar ·
   │                             #   CameraVideoSurface · PlayerControlButton (khung video và nút của camera ở màn nhà)
   │                             #   Kỹ thuật viên: TechnicianHome · TechnicianShiftCard (ca trực hôm nay) · TechnicianTaskTiles (4 ô việc) · TechnicianHousesToCheck
   ├─ config/                    # queryClient.ts
   ├─ constants/                 # theme.ts (Colors, Radius, BorderWidth, Spacing, FontFamily, Typography)
   │                             # apiEndpoints.ts (API_BASE_URL, WEBSOCKET_BASE_URL, ENDPOINTS)
   │                             # roleTabs.ts (tab của từng role, isMobileRole) · authTiming.ts (độ dài và hạn của mã đặt lại mật khẩu)
   │                             # relayOverride.ts (thời lượng điều khiển tay BR-08, cảnh báo phải xác nhận trước khi bật bơm ENV-FR-016) · homeSkeleton.ts · i18n.en.ts
   ├─ hooks/                     # một hook một file, chia theo nghiệp vụ
   │  ├─ auth/                   # useLogin · useLogout · useForgotPassword · useResetPassword · useChangePassword
   │  ├─ farm/                   # useFarms · useFarmDetail · useHouses · useAllHouses · useZonesOfHouses · useZoneDirectory · useFarmHouseScope (hàng lọc Trang trại · Nhà của màn health/, harvests/ và hai mục ở Trang chủ) ·
   │  │                          #   useTechnicianHouseRows (nhà được giao kèm cảnh báo đang mở, thiết bị online, ca — tab Nhà được giao, Trang chủ kỹ thuật viên)
   │  │                          #   useFarmPrefs · useCurrentFarm · useOrderedHouses · useFarmSummary · useHouseZones · useHouseDetail · useCurrentWeather (trời ngoài nhà lúc này) · useHouseComparison (So sánh nhà, kỳ 7/30/90 ngày) ·
   │  │                          #   useCreateFarm · useUpdateFarm · useDeleteFarm · useCreateHouse · useCreateZone · useUpdateThresholds · useResetThresholds ·
   │  │                          #   useUpdateFuzzyTuning · useUpdateDetectionTuning · useUpdateBirdCountTuning · useCurrentLocation (expo-location) ·
   │  │                          #   useSingleSectionEdit (trang cài đặt sửa từng mục, hỏi trước khi bỏ thay đổi chưa lưu)
   │  ├─ alert/                  # useAcknowledgeAlert ·
   │  │                          #   useOpenAlertCountsOfHouses (số cảnh báo còn hiệu lực từng nhà, meta.total) · useAlertBadgeCount (cùng khoá số của chuông) ·
   │  │                          #   useActiveAlertsOfScopes (cảnh báo theo nhà/zone) · useActiveAlertCountsBySeverity · useAllAlertRooms (phòng socket của mọi nhà/tầng cho cả phiên)
   │  │                          #   useAlertsScope (farm, nhà, tầng, tab trạng thái, mức, loại, phán quyết; chỉ giữ trong lúc mở app) · useAlertsListData (phân trang ở server, kể cả lọc nhà) ·
   │  │                          #   useAlertDetail · useSetAlertVerdict · useAlertEvidence · useAlertLocations · useAlertRooms · useNewAlertIds · useSyncAlertBadge
   │  ├─ telemetry/              # useLatestTelemetryOfZones · useZoneTelemetryStream · useSocketConnection
   │  ├─ bird-count/             # useLiveHouseBirdCount
   │  ├─ device/                 # useSensorNodes · useCameraNodes · useActiveRelayOverrides · useClearRelayOverride · useCameraStreamUrl ·
   │  │                          #   useControlRelay · useUpdateSpeakerSchedule · useAudioTracks · useSelectAudioTrack · useSetAudioTrackSynced · usePlayAudioTrack · useStopAudio · useDeleteAudioTrack (loa ru, ENV-FR-013b/c) ·
   │  │                          #   useDeviceStream (RELAY_UPDATE, DEVICE_STATUS_CHANGE) · useCameraAutoplay (Wi-Fi / dữ liệu di động, app chạy nền) ·
   │  │                          #   useVideoZoom (chụm hai ngón zoom 1–4 lần, kéo khi đang phóng to, chạm đúp bật/tắt, nút +/-) ·
   │  │                          #   useAutoHideControls (thanh điều khiển trên video kiểu YouTube: chạm video hiện/ẩn, tự ẩn 3 giây khi đang phát) ·
   │  │                          #   useRegisterSensorNode · useRegisterCameraNode (đăng ký bằng mã trên nhãn; gcTime 0 để không giữ mã kích hoạt) · useSetupDeviceStatus (tiến trình setup: hỏi lại 5 giây tới khi thiết bị kết nối)
   │  ├─ analytics/              # useAnalyticsScope (Farm › Nhà › Zone, nhóm và mục con, khoảng, chỉ số, kỳ và cách sắp của So sánh nhà: tham số route → đã nhớ → mặc định) ·
   │  │                          #   useBirdDaily · useBirdBuckets · useCorrelations · useEnvSummaries · useForecast · useControlPerformances · useAutonomies · useEnvCompare (số trung bình các Zone) · useEnergy (điện năng ước tính 90 ngày) ·
   │  │                          #   useControlSuggestion · useZoneRelayOverrides · useHealthReports (theo nhà, theo loại kỳ) · useHouseHealthReport · useCreateHealthReport · useUpdateConclusion
   │  ├─ harvest/                # useFarmHarvests (đợt thu của farm) · useSaveHarvestRun (tạo / sửa / xoá từng loại yến song song, trả kết quả từng loại) ·
   │  │                          #   useDeleteHarvestRun (xoá mọi đợt của một lần thu) · useConfirmHarvestRun (chủ trại xác nhận lô DRAFT) · useHarvestCycles
   │  ├─ work-order/             # useWorkOrders (phân trang theo meta) · useWorkOrderDetail · useOpenWorkOrderCount (khối Trang chủ) · useStartWorkOrder · useRecordChecklistItem (mục checklist của Work Order phòng ngừa, G-22) · useCompleteWorkOrder (nguyên nhân, việc đã làm, ảnh multipart) — G-21 ·
   │  │                          #   useCreateWorkOrder · useApproveWorkOrder · useReopenWorkOrder · useCancelWorkOrder · useReassignWorkOrder (chủ trại, OPS-FR-001, 004) ·
   │  │                          #   useWorkOrderCount (số phiếu chờ duyệt trên tab) · useWorkOrderActor (chủ trại / kỹ thuật viên / chỉ đọc) ·
   │  │                          #   useWorkOrderActionFlow (bắt đầu, duyệt hỏi lại; các bảng ở components/work-order/WorkOrderActionSheets — danh sách và chi tiết dùng chung)
   │  ├─ recommendation/         # useRecommendations (farm hoặc nhà, một trạng thái hoặc tất cả) · useRecommendationCount (số trên tab) ·
   │  │                          #   useOpenRecommendationCount (khối Trang chủ) · useAcceptRecommendation · useRejectRecommendation (MF-08) · useScopedRecommendations (theo nhà hoặc farm — kỹ thuật viên)
   │  ├─ maintenance/            # useDueMaintenance (kế hoạch đến hạn, quá hạn) · useMaintenancePlans (phân trang theo meta) · useMaintenancePlanContext (tên nhà, mức đã dùng từ bộ đếm của controller) — G-22
   │  ├─ health/                 # useHealthDays · useHealthDay · useRateHealthDay · useSkipHealthDay · useUpdateRatingNote · usePendingHealthDays (mọi farm, trong hạn 7 ngày) ·
   │  │                          #   useHealthDisagreements · useFarmHealthDisagreements (ngày lệch của một nhà / cả farm, EXPERT-FR-022) ·
   │  │                          #   useHealthEvaluation (độ khớp người đánh giá ⇄ hệ thống, ANALYTICS-FR-014)
   │  ├─ notification/           # useUnreadNotificationCount · useNotifications (phân trang) · useNotificationDetail · useMarkNotificationRead · useMarkAllNotificationsRead (cả hai trừ số ngay, lỗi thì trả lại) ·
   │  │                          #   useBellCounts (số chuông = thông báo chưa đọc + cảnh báo chưa xác nhận) · useBellRealtime (NOTIFICATION_NEW, ALERT_NEW, nối lại socket) · useOpenNotification
   │  ├─ expert-activity/        # hoạt động chuyên gia (API thật /expert-activity*): useExpertActivityList · useParameterReviewList · useProposalList · usePendingExpertReviewCount · useSubmitProposal
   │  ├─ profile/                # hook của trang Tài khoản: usePendingInvitations (GET /farms/{id}/invitations, chỉ Primary Owner) · usePushRegistration
   │  │                          #   (yêu cầu xoá và huỷ: hooks/auth/useRequestAccountDeletion, useCancelAccountDeletion; kênh: hooks/auth/useUpdateNotificationPreferences)
   │  ├─ time/                   # useNow (mốc thời gian tự cập nhật cho chữ đếm ngược)
   │  ├─ ui/                     # useToastMessage (câu toast tự ẩn sau 3 giây)
   │  └─ theme/                  # usePalette
   ├─ services/
   │  ├─ api/                    # apiClient.ts (axios + làm mới token) · <resource>.api.ts:
   │  │                          #   auth · farm · device · telemetry · alert · analytics · notification · healthReport · harvest · workOrder · maintenance · recommendation · invitation
   │  ├─ socket/                 # socketClient.ts (Socket.io realtime)
   │  ├─ notification/           # pushNotification.ts (quyền, FCM device token, kênh Android alerts)
   │  ├─ share/                  # shareFile.ts: ghi tệp PDF, CSV vào bộ nhớ đệm rồi mở bảng chia sẻ của máy
   │  ├─ storage/                # preferenceStorage.ts: lựa chọn trên máy (không bí mật) lưu file JSON bằng expo-file-system, làm storage của Zustand persist
   │  └─ session/                # localSession.ts: startRealtimeIfReady (mở realtime khi có phiên) · clearLocalSession (đăng xuất / hết phiên: ngắt socket, xoá cache, badge, token)
   ├─ stores/                    # authStore.ts · alertStore.ts · connectionStore.ts · languageStore.ts · farmPrefsStore.ts (zustand; farmPrefs lưu file trên máy theo tài khoản:
   │                             #   farm/nhà/tầng xem gần nhất, nhà đã ghim, thu gọn camera, tự phát khi dùng dữ liệu di động)
   ├─ types/                     # <module>.types.ts: api · auth · farm · device · telemetry · alert ·
   │                             #   birdCount · socket · navigation · notification · healthReport · harvest — index.ts gom lại
   └─ utils/                     # <chủ đề>.utils.ts: date · number · label · validation · apiError · name · permission (canPerform) ·
                                 #   threshold · device · speakerSchedule (khung giờ, âm lượng, tên file thẻ SD của loa ru) · alert · severity · relay · healthDay · camera ·
                                 #   pagination · harvest (sản lượng tháng của nhà, gộp theo tháng / quý / năm và loại tổ, chỉ lô đã xác nhận — BR-43, cách tính như web; gom lần thu, kiểm dòng loại yến, lập thao tác lưu, canEditHarvestRun) · houseOrder (nhà ghim lên đầu) · houseComparison (kỳ, cách sắp, định dạng số của So sánh nhà, như web) · weather (câu tình trạng trời như web) · sort (farm, zone tạo trước đứng đầu theo _id, như web) · sensorTile · farm ·
                                 #   alertList (sắp xếp, lọc, đếm theo mức, nhắc lại) · alertDetail (tự đóng, nội dung riêng theo loại) · qrCode (nhãn thiết bị, mã tầng) · settingsSection (khoá mục cài đặt, quyền sửa từng mục) · settingsValidation (khoảng hợp lệ của ngưỡng, hệ số, tham số phát hiện, toạ độ — lấy từ api-spec và backend)
```

**Menu theo role:** sửa duy nhất `src/constants/roleTabs.ts` (`ROLE_TABS`): mỗi mục gồm `name` (thư mục route trong `(tabs)/`), `title`, `icon` (Phosphor). Farm Owner và Domain Expert giữ 5 tab Trang chủ · Trang trại · Cảnh báo · Phân tích · Tài khoản; kỹ thuật viên cùng mẫu thanh tab, menu riêng Trang chủ · Nhà yến · Cảnh báo · Công việc · Tài khoản (M-15, 03/12/2026; backend chỉ trả nhà được giao). Role không có trong `ROLE_TABS` thì không vào được app (Admin dùng web). Route không thuộc role bị ẩn (`hidden`); Expo Router 58 đưa route tab bị ẩn về tab đầu, nên không mở tab mà role không có — kỹ thuật viên không có tab Phân tích: số liệu hằng ngày ở tab Lịch sử của màn nhà, phân tích một nhà mở thành trang `house-analytics` ở stack gốc (13/12/2026), lối vào xu hướng đàn chim lấy đích ở `getBirdTrendTarget` (`utils/navigation.utils.ts`). Thanh tab không hiện số trên tab nào: số cảnh báo chưa xác nhận chỉ ở chuông và trong tab Cảnh báo (user, 2026-11-20).

### 2.1 Luồng theo role trên mobile

Nguồn: Report 3 §2.2 (luồng MF), §2.4 (quyền), Report 4 §5.4 (phạm vi mobile). **Farm Owner**, **kỹ thuật viên nhà yến** và **Domain Expert** vào app. Kỹ thuật viên có menu và màn làm việc riêng trên nhà được giao (04/12/2026: Trang chủ, Nhà yến, màn nhà 3 tab, Công việc, chi tiết phiếu, Khuyến nghị; không có màn Phân tích), chỉ Cảnh báo, Tài khoản và thông báo dùng chung màn: điều khiển tay, xác nhận cảnh báo kèm nguyên nhân tại chỗ, làm phiếu công việc, cài kênh thông báo, nhận push, chấm ngày và xem báo cáo của nhà được giao (G-11, G-21; bằng chứng, gợi ý hệ số tạm ẩn vì backend chưa mở — Known debt trong `mobile/CLAUDE.md`); chưa được giao nhà thì danh sách ghi "Bạn chưa được giao nhà nào"; chỉ xem ngưỡng môi trường; thiết lập, dời, gỡ thiết bị và camera của nhà được giao (G-34, `setupDevice`, `registerCamera`; route thiết bị của backend đã mở cho kỹ thuật viên, chỉ trả 403 ở nhà không được giao), không tạo nhà/tầng, trang Tài khoản cơ bản (thêm dòng nhận push). Domain Expert cũng dùng cùng cây màn và cùng thanh tab với Farm Owner (từ 27/11/2026, bỏ ba tab riêng Hàng đợi, Thẩm định, Tham số): việc riêng của chuyên gia nằm ở khối "Việc chờ chuyên gia" và các nút theo `canPerform`. Administrator đăng nhập đúng vẫn bị đăng xuất, kèm câu "Tài khoản này chỉ dùng được trên bản web".

```
Splash
└─ (auth) — dùng chung mọi role, một bộ màn
   login ─► forgot-password ─► verify-code ─► reset-password (mode=reset) ─► login
     ├─ must_change_password ─► reset-password (mode=temporary) ─► tab đầu của role
     ├─ role không có trong ROLE_TABS ─► đăng xuất, báo dùng bản web
     └─ đăng nhập xong ─► (tabs) theo ROLE_TABS; Farm Owner đăng ký FCM token

Farm Owner — (tabs)
├─ Trang chủ   home        tổng quan (thiết bị online, Zone ngoài ngưỡng); Phiếu công việc, Bảo trì đến hạn, Khuyến nghị ─►
│                          recommendations/; relay đang chạy tay; rồi các mục như khối Khuyến nghị (Sức khoẻ và báo cáo, Thu hoạch, Kiểm chứng cảnh báo ─► alert-verdicts/), tóm tắt theo nhà đang xem (nhớ chung
│                          với tab Trang trại): Sức khoẻ và báo cáo ─► health/ (trạng thái ngày gần nhất) | Thu hoạch ─► harvests/ (sản lượng
│                          năm nay); hàng lọc Trang trại ▾ · Nhà ▾ nằm ở hai màn đó. Không còn thẻ farm,
│                          thẻ nhà, camera, băng cảnh báo: camera và cảm biến ở tab Trang trại, cảnh báo ở tab Cảnh báo
├─ Trang trại  farms (Màn A: mỗi farm một thẻ nền trắng hai vòng Ink ở góc dưới phải — số nhà, khu vực, thiết bị online, cảnh báo theo cấp; + tạo farm ở tiêu đề;
│                bánh răng của thẻ (chủ trại) ─► farm-settings; bấm thẻ ─► farms/houses/[farmId]; farm có cảnh báo thì thẻ viền cam chạy)
│                Nhà yến của farm (houses/[farmId], 05/12/2026): mỗi nhà một thẻ nền trắng hai vòng Lime — tên nhà, khu vực, thiết bị online,
│                       cảnh báo đang mở; + thêm nhà ở tiêu đề; bấm thẻ ─► farms/[houseId] (Màn B); bánh răng ─► [houseId]/info (Thông tin nhà); ★ ghim nhà lên đầu
│                Màn B: tiêu đề là tên nhà, ‹ về danh sách nhà của farm, hai tab gạch chân (05/12/2026): Việc & cảnh báo — HouseWorkPanel, xếp theo ưu tiên của chủ trại: một dòng tổng cảnh báo đang hiệu lực của nhà (chạm mở tab Cảnh báo lọc nhà), một dòng tổng cảnh báo chờ kiểm chứng (farm chưa có chuyên gia), khuyến nghị chờ quyết định, phiếu đang mở + nút Tạo phiếu công việc, bảo trì đến hạn, ngày chờ đánh giá, lần thu nháp chờ xác nhận — mỗi khối 3 dòng, số cam trên tab là tổng; Giám sát — camera ghim đầu, đàn chim hôm nay, khối "Môi trường" có chọn Zone ▾ ngay trên 6 ô cảm biến, rồi relay (không đổi nhà ở đây; Zone có cảnh báo có chấm cam trên chip);
│                       camera ghim đầu (live stream, số chim; nút vòng đếm — chủ trại chỉ xem vòng và lịch sử, các nút khoá kèm ghi chú, ở mọi farm, BR-22, Report 3 4.10.0),
│                       đàn chim hôm nay, 6 ô cảm biến và relay chế độ tay (MF-01) của Zone đang chọn — camera và cảm biến cùng trong màn đầu;
│                       ⚙ ─► [houseId]/settings?zoneId=<Zone đang chọn>
│                Thông tin nhà ([houseId]/info, bánh răng của thẻ nhà, 05/12/2026): một khung mở sẵn ba phần cách nhau bằng đường kẻ — nhà (kỹ thuật viên phụ trách, chỉ xem), khu vực (+ thêm khu vực), vị trí nhà yến; "Sửa" sửa tên, số tầng nhà và tên, tầng từng khu vực trong một form, xoá khu vực ngay trong form, bản đồ chỉ xem; xoá nhà ở cuối khung
│                Cài đặt nhà (⚙ của Màn B; hai tab gạch chân Nhà · Khu vực, 05/12/2026): tab Nhà — giai đoạn nhà; camera AI (+ thêm), mức giảm tỷ lệ về tổ, lịch đếm chim (như web: hôm nay / từ mai kèm nguồn, khung mặc định của nhà, tab Hồ sơ theo mùa · Khung tạm, lịch sử), bù phun sương theo thời tiết, mức chỉ số sức khỏe
│                       (chủ trại chỉ xem mọi mục tham số ở mọi farm — Report 3 4.10.0: chân mục ghi "Chuyên gia của farm chỉnh mục này", farm chưa có
│                       chuyên gia thì "Chỉ chuyên gia chỉnh mục này. Farm chưa có chuyên gia nên giá trị giữ nguyên" — BR-22, G-42, 10/12/2026; có nút "Thêm…" ngay khi xem; tham số phát hiện, mức giảm
│                       có ô "Khôi phục mặc định"); tab Khu vực — hàng chọn khu vực dính trên khi cuộn (mở sẵn Zone đang chọn ở hàng lọc Màn B) và các mục của khu vực đó: ngưỡng (+ đặt lại mặc định),
│                       hệ số mờ (tên, đơn vị, giá trị mặc định như thẻ Hệ số mờ của web), tham số phát hiện, bộ điều khiển (+ thêm; dòng ghi bước áp cấu hình ENV-FR-027), loa ru của từng bộ điều khiển
│                       (lịch phát bật/tắt, 1–2 khung giờ tròn, âm lượng 0–30; bài loa ru: bài mặc định, đã chép thẻ SD, phát thử, dừng, xoá — chủ
│                       trại sửa, kỹ thuật viên xem; tải bài lên và nghe bản gốc làm trên web) — mỗi mục "Sửa" / "Lưu" riêng
│                       bấm một thiết bị ─► chi tiết: chẩn đoán, bước áp cấu hình, "Khởi động lại" khi trực tuyến (FARM-FR-013); chủ trại thấy
│                       "Xem chi tiết" đầu bảng thao tác, cùng dời / thay / gỡ
│                       cuối khu vực: thông tin khu vực (sửa tên, tầng; xoá khu vực)
│                Cài đặt farm (farm-settings, bánh răng của thẻ farm), chỉ việc của farm: thông tin, toạ độ (lấy vị trí hiện tại), hồ sơ cấu hình
│                       và luật khuyến nghị, xoá farm (chủ chính); farm-create: tạo farm
│                thêm thiết bị (SF-01): quét nhãn QR hoặc nhập tay ─► đăng ký vào nhà / tầng ─► hướng dẫn Wi-Fi AP-mode ─► tiến trình setup (FARM-FR-012)
│                Mục "Sức khoẻ và báo cáo" ở Trang chủ (hoặc Tài khoản) ─► health — trang
│                       "Sức khoẻ và báo cáo" như web, theo hàng lọc Trang trại ▾ · Nhà ▾ đầu màn, 3 tab: Trạng
│                       thái ngày (lọc Cần đánh giá / 7 / 14 / 30 ngày, nút "Mức chỉ số của nhà"), Báo cáo (như web: lọc loại kỳ và kết luận, mỗi dòng kỳ · nhà · loại · lúc tạo · kết luận ─► health/report/[reportId] — ReportTab),
│                       Ngày lệch (như web; chủ trại dù farm có chuyên gia hay không, chuyên gia: phạm vi Tất cả nhà / nhà đang chọn, 7 / 14 / 30 / 90
│                       ngày, dải độ khớp — số lượt, mức khớp, κ / AC1, báo nặng nhầm theo nguồn; từng ngày lệch ─► "Mức chỉ số của <nhà>")
│                       ─► health/[dayId]: ngày còn chờ chấm = form chấm (hướng dẫn quan sát BR-37, 3 mức, ghi chú, "Bỏ qua" có xác nhận); chấm xong = chi tiết
│                       (trạng thái, lý do, 4 chỉ số, thời tiết, các đánh giá, thêm ghi chú); "Đánh giá ngày" ở Trang chủ mở màn `pending-tasks/` (ngày chờ chấm chia theo nhà, mới nhất trước; chủ trại thêm cảnh báo chờ quyết định);
│                       kỹ thuật viên chấm như chủ trại trên nhà được giao (BR-31)
│                còn thiếu: sửa tên, xoá nhà và tầng (backend chưa có API)
│                ô "Sản lượng tháng" ─► harvests?houseId (SF-04, G-26): các lần thu của nhà (mới nhất trước, lần thu còn lô DRAFT có nhãn "Chờ xác nhận"),
│                       "Ghi lần thu" ─► sheet: ngày thu (không quá hôm nay), số tổ + gram của yến trắng / hồng / huyết — mỗi loại có số là một đợt,
│                       gắn vào zone tạo sớm nhất của nhà như web; chủ trại ghi là CONFIRMED ngay, kỹ thuật viên ghi là DRAFT, chủ trại "Xác nhận lần thu" trong sheet;
│                       chạm lần thu ─► sửa số / xoá lần thu (chủ trại mọi lần thu, kỹ thuật viên chỉ lần thu còn DRAFT do mình ghi; ngày không đổi được);
│                       khối "Chu kỳ thu" (so kỳ trước, cùng kỳ năm trước, sức khỏe của kỳ, kết luận mùa vụ; mùa đã đóng chưa có kết luận thì "Nhắc chuyên gia"); nút biểu đồ ─► Phân tích › Sản lượng
│                phiếu công việc: work-orders (+ mở tay; cảnh báo chưa có phiếu có nút "Mở phiếu công việc") ─► [workOrderId] (Duyệt / Mở lại khi chờ duyệt,
│                       nhắc kiểm tại nhà khi chưa xác minh — BR-41; ⋮ Giao lại, Huỷ phiếu); MTTA/MTTR, kế hoạch bảo trì, áp profile, giao kỹ thuật viên, so sánh nhà ở web
├─ Cảnh báo    alerts: phạm vi ▾ riêng của tab, mặc định tất cả: Tất cả trang trại ─► một farm (Tất cả nhà) ─► một nhà (chip Tầng) — một
│                bảng chọn dùng chung với Phân tích (components/common/FarmHousePickerSheet, 03/12/2026): chip farm có "Tất cả" ở đầu, nhà của
│                farm bên dưới có dòng "Tất cả nhà", nhà ghim lên đầu;
│                không theo farm/nhà của tab Farm, Phân tích; ⚙ cài đặt thông báo (kênh chung, kênh theo mức, giờ yên lặng, Telegram); dải mức = lọc nhanh; Đang hiệu lực · Đã đóng;
│                Tầng · Loại · Phán quyết (lọc loại không suy luận thì ẩn và không áp Phán quyết); vuốt trái để xác nhận (chip ghi chú nhanh); chạm hàng ─► trang chi tiết alert/[alertId] (chuyển trang, không có sheet chi tiết — user, 2026-11-20)
│                chi tiết theo thứ tự web (03/12/2026): tên loại → Mức · Trạng thái (chữ như web: Chờ xác nhận / Đã xác nhận / Bác bỏ / Đã xử lý) ·
│                Tạo lúc · Vị trí · Thiết bị (+ Lặp lại, Đóng lúc, Đã báo chủ trại) → Nội dung (tiêu đề, câu mô tả, dòng chi tiết, cách tự đóng) →
│                kiểm tra tại chỗ → bằng chứng (suy luận) → Nguyên nhân tìm thấy tại chỗ (ảnh) → Xác nhận (ai, lúc, ghi chú) → Đóng cảnh báo →
│                kết luận / Chờ quyết định → phiếu công việc; không còn khối "Lịch sử xử lý"
│                (bằng chứng ±30 phút cho cảnh báo suy luận, Đi tới tầng, Điều khiển tay); nhắc lại sau 15 phút / 1 giờ (ALERT-FR-015)
│                "Đã đóng" gồm đã hết (RESOLVED) và bị bác bỏ (DISMISSED, đổi lại "Đúng" được); chủ trại phán quyết khi farm chưa có
│                chuyên gia, có thì "Nhắc chuyên gia" một lần (BR-22); bằng chứng đọc GET /alerts/{id}/evidence; bấm push mở trang chi tiết của cảnh báo đó
├─ Phân tích   analytics   một màn như trang Phân tích của web: tiêu đề là tên nhà ▾, dòng nhỏ phía trên là farm (thuộc từ 2 farm) · Zone; chạm mở sheet phạm vi Farm › Nhà › Zone
│                          (chip farm, danh sách nhà — nhà ghim lên đầu, chip Zone; đổi nhà là đổi luôn farm của tab Trang trại); luôn xem một Zone như web, không còn "Tất cả tầng" và 4 ô KPI
│                          chỉ hai tầng lọc (cùng dính khi cuộn): ba nhóm kiểu gạch chân (vạch Lime trượt theo nhóm, 09/12/2026) Môi trường · Thiết bị · So sánh nhà, dưới là mục con dạng chip bo tròn kéo ngang; mỗi lần chỉ hiện một mục:
│                          Môi trường (dải trời ngoài nhà Open-Meteo ở đầu nhóm) › Theo thời gian (như thẻ web: chip khí NH3, CO2 gần nhất, dải 2×2 trong nhà / ngoài trời, biểu đồ nhiệt độ và độ ẩm có ngưỡng và nét đứt ngoài trời) · Dự báo · So sánh Zone (đường chồng + bảng số trung bình, GET /analytics/env/compare) · Tương quan · Đàn chim
│                          Thiết bị › (Kiểm chứng — chuyên gia) · Báo cáo sức khoẻ (thẻ tuần như web, danh sách mọi báo cáo gập bên dưới) · Vận hành tự động (như thẻ web: 4 số, biểu đồ, mốc bảo trì, hệ số mờ + "Chỉnh hệ số mờ") · Gợi ý hệ số (chủ trại, chuyên gia) · Điện năng (GET /analytics/energy) · Điều khiển tay
│                          So sánh nhà › So sánh nhà (chủ trại, chuyên gia: thanh trên chỉ còn tên trang trại ▾ — sheet chỉ chọn farm, không chọn nhà và Zone vì so mọi nhà của farm, như web khoá ô nhà; dưới tiêu đề là hàng chip kỳ 7 · 30 · 90 ngày và nút "Sắp xếp: Tên nhà (A → Z) ▾" (chiều ghi bằng chữ: A → Z / Z → A, Cao → thấp / Thấp → cao; user 09/12/2026) mở sheet chọn thứ tự và tiêu chí, mỗi nhà một thẻ dọc, chạm thẻ mở nhà đó ở Theo thời gian,
│                          GET /farms/{id}/comparison) · Sản lượng (cả nhà); kỹ thuật viên không có So sánh nhà nên nhóm thứ ba tên là "Sản lượng"
│                          khoảng thời gian là nút "24 giờ ▾" ở góc tiêu đề thẻ (như chip khoảng trong khung web), bộ khoảng riêng từng mục (1 giờ…30 ngày ở biểu đồ môi trường, 24 giờ…30 ngày ở vận hành, 7 / 30 ngày ở đàn chim, tương quan); nhớ mục của từng nhóm khi tắt app
│                          cùng giao diện các màn khác: nền Paper, card trắng, chip kiểu tab tầng
│                          trang con reports/ (nút ‹; lối tắt "Báo cáo sức khỏe" ở Tài khoản, thẻ báo cáo mới — nhiều báo cáo — ở Trang chủ):
│                          ReportsPageContent — "Tạo báo cáo", nhật ký "Báo cáo đã xuất", tab Chưa kết luận cho người viết kết luận; một báo cáo mở thẳng report-detail/[reportId]
│                          mục Báo cáo sức khoẻ theo nhà: chip Ngày · Tuần · Tháng · Theo yêu cầu, mở rộng tại chỗ (trạng thái các ngày — ngày chưa chấm bị che, đàn chim,
│                          thời tiết, các ngày, từng Zone, kết luận); "Tạo báo cáo" = theo yêu cầu tối đa 31 ngày; chỉ xem, PDF/CSV ở web
│                          lối vào: ô cảm biến / dải chim ở Màn B (tham số houseId, zoneId, tab, metric, reportId)
│                          còn thiếu: phiên thiếu (VISION-FR-020), mốc cảnh báo tỉ lệ về tổ thấp theo ngày — "Sắp có"
└─ Tài khoản   profile     hồ sơ, đổi mật khẩu, kênh thông báo (push, Telegram) và kênh theo mức cảnh báo, thành viên + lời mời đang chờ (chủ chính),
                           hoạt động chuyên gia, thông báo trong app, đăng xuất

Kỹ thuật viên — (tabs)   cùng mẫu thanh tab, menu riêng (M-15, 03/12/2026); màn riêng chọn ở gốc route bằng canPerform(user, 'viewTechnicianWork');
                         Cảnh báo, Tài khoản, chuông dùng chung màn; Màn B, Cài đặt nhà, Thu hoạch, Sức khoẻ, Khuyến nghị, phiếu có bản riêng
├─ Trang chủ   home        components/home/TechnicianHome: Ca trực hôm nay (đang trong ca: nhà, giờ, trực chính / phụ, giờ hết ca; ngoài ca: ca kế
│                          tiếp; chủ trại chưa xếp ca — AUTH-FR-014) · Việc cần làm 2×2: cảnh báo chờ xác nhận ─► Cảnh báo, phiếu giao cho tôi và
│                          bảo trì đến hạn ─► Công việc, ngày chờ đánh giá ─► pending-tasks · relay đang chạy tay · Nhà cần xử lý (tối đa 3) ─► Màn B
│                          (không còn hàng Lối tắt, 03/12/2026: chỉ việc hôm nay)
├─ Nhà yến       farms    components/farm/TechnicianHouseList (nhà được giao; tiêu đề + chip ghim khi cuộn): chip Tất cả / Cần xử lý / Bình thường / Chưa có thiết bị (kèm số), ô tìm khi quá
│                          6 nhà, nhà cần xử lý lên đầu; thẻ nhà cùng mẫu thẻ nhà chuyên gia (04/12/2026): tên nhà + viên trạng thái
│                          kết nối (Trực tuyến · Mất kết nối · Chưa có thiết bị) ›; dòng cam "n cảnh báo · n mất kết nối · n phiếu đang
│                          mở" (xám "Không có việc"); dòng farm · ca của tôi (GET /farms/{id}/houses chỉ trả ca của chính kỹ thuật viên;
│                          đậm "Đang trong ca"); nhà có cảnh báo: viền cam loang chạy quanh thẻ, không đổ bóng ─► Màn B
│                Màn B (components/farm/HouseTechnicianView, 03/12/2026): không có hàng lọc đầu màn (không đổi nhà: đổi ở Nhà được giao),
│                  ⚙, 3 tab gạch chân Việc · Thiết bị · Lịch sử (?tab=work|devices|history); không có tham số thì mở tab đầu
│                  Việc như mọi hàng tab (06/12/2026); ô cam trên tab: Việc = cảnh báo chờ xác nhận + phiếu đang mở, Thiết bị = số
│                  thiết bị mất kết nối; tab tầng (TechnicianZoneTabs) nằm ngay trên phần đổi theo tầng. Mọi khối của Màn B là bản
│                  riêng Technician… (04/12/2026, review PR: chép từ khối của chủ trại, sửa bên này không đổi bên kia)
│                  Việc: dòng "n cảnh báo chờ xác nhận" nền cam loang như màn nhà chuyên gia ─► Cảnh báo (tab Chờ xác nhận, lọc sẵn
│                  nhà) · TechnicianHouseWork (ca của tôi, phiếu đang mở)
│                  Thiết bị: camera mở sẵn mỗi lần vào nhà (04/12/2026; thu gọn được thành thanh 48 px) + dải chim hôm nay (chạm ─►
│                  tab Lịch sử) · "Môi trường · tầng": tab tầng, cảnh báo tầng, cảm biến, relay điều khiển tay ·
│                  TechnicianDeviceSection "Thiết bị của nhà":
│                  mọi camera, bộ điều khiển của nhà (trạng thái, tín hiệu gần nhất; chạm ─► TechnicianDeviceDetailSheet: Khởi động lại khi trực
│                  tuyến, Cài lại Wi-Fi, phiếu đang mở của thiết bị — GET /work-orders?nodeId, chạm ─► chi tiết phiếu), "Quản lý" ─► ⚙;
│                  ngay dưới danh sách, trong cùng khung: Tải lại trạng thái (kết quả 3 ô cố định Trực tuyến · Mất kết
│                  nối · Kiểm lúc + hướng dẫn tại chỗ) và Tải lại số đo (số đo mới nhất từng tầng — số hiện ở mục Môi trường
│                  phía trên, không lặp lại; ghi giờ tải, giờ đo của số mới nhất và tầng chưa có số mới trong 30 giây, BR-10/BR-34 —
│                  backend chưa có lệnh bắt đo ngay)
│                  Lịch sử: TechnicianHouseHistory — trạng thái ngày + đánh giá ngày (BR-31) · Đàn chim 7 ngày (ANALYTICS-FR-002, chạm cột ─►
│                  số đếm 5 phút) · Điều khiển tay của tầng (tab tầng ngay trong mục): % chạy tự động 24 giờ + lịch sử (ENV-FR-019; Xem tất
│                  cả ─► trang override-history/[zoneId], không mở sheet) · Khuyến nghị của nhà (3 dòng, chỉ
│                  xem, Xem tất cả ─► recommendations) · Thu hoạch (sản lượng tháng ─► harvests); không có biểu đồ môi trường (FR-001)
│                ⚙ Thiết bị và tham số (components/farm/HouseTechnicianSettings): chỉ khối riêng Technician… (04/12/2026, review PR) —
│                  camera và bộ điều khiển (thêm bằng QR, dời, thay, gỡ, địa chỉ camera IP: G-34), loa ru chỉ xem; tham số chỉ xem:
│                  ngưỡng, hệ số mờ, tham số phát hiện, mức giảm tỷ lệ về tổ, lịch đếm chim, luật bù thời tiết
├─ Cảnh báo    alerts      dùng chung với chủ trại: xác nhận kèm nguyên nhân tại chỗ, trả lời kiểm tra tại chỗ; bảng Bộ lọc không có nhóm Trang trại
│                          (Nhà: mọi nhà được giao · Khu vực · trạng thái khác · loại · phán quyết), như chủ trại
├─ Công việc   work        components/work-order/TechnicianWorkScreen: hàng lọc Nhà (TechnicianHouseFilterBar, mọi nhà được giao, ✕ bỏ lọc;
│                          dùng chung cho hai phần) · Phiếu công việc (chip "Giao cho tôi" bật sẵn; Chưa đóng / Chưa bắt đầu / Đang làm /
│                          Chờ duyệt / Đã đóng / Tất cả) | Bảo trì định kỳ (chỉ xem: Cần bảo trì ở trên, Kế hoạch theo lịch bên dưới, chạm mở
│                          sheet kế hoạch; ?planId mở sẵn một kế hoạch)
│                          ─► work-orders/[id] = TechnicianWorkOrderDetail: bước tiếp theo, nhà, người được giao, người tạo, cảnh báo gốc, mốc,
│                          checklist, kết quả tại chỗ (nguyên nhân, kết quả, lý do huỷ, ảnh — common/PhotoThumbnails, chạm ─► popup PhotoViewerModal, chạm ra ngoài là đóng; chủ trại và checklist cũng vậy),
│                          lịch sử có tên người làm; Bắt đầu làm / Báo đã làm xong; không duyệt, mở lại, huỷ, giao lại. "Mở nhà yến" và "Xem kế
│                          hoạch bảo trì" dùng router.dismissTo: về bộ tab đã có, không chồng thêm bản tab. Route work-orders/ và maintenance/ của
│                          kỹ thuật viên mở cùng màn này (có nút ‹)
└─ Tài khoản   profile     trang cơ bản dùng chung, thêm dòng nhận push
   Không có tab Phân tích: số liệu hằng ngày nằm ở tab Lịch sử của Màn B; phân tích đầy đủ của một nhà là trang house-analytics (TechnicianAnalyticsScreen,
   user 13/12/2026) mở từ icon biểu đồ của màn nhà; cảnh báo LOW_RETURN_RATE "Đi tới" mở mục đàn chim của trang đó (getBirdTrendTarget), thông báo báo cáo mở health/report/[reportId]. Ngoài tab: recommendations (TechnicianRecommendations: mọi nhà được giao hoặc một nhà, chỉ xem, mở phiếu đã tạo)

Domain Expert — (tabs)   cùng 5 tab và thanh tab với Farm Owner (nút tròn lime Cảnh báo ở giữa); Trang chủ, Trang trại, Phân tích dựng riêng
                         cho người chủ trại giao kiểm và chỉnh nhà yến (27/11/2026), Cảnh báo và Tài khoản dùng chung màn
├─ Trang chủ   home        Trang chủ chuyên gia (components/home/TaskWorkbench), không có thẻ farm, carousel nhà, camera, số đo — đọc một lần là biết
│                          hôm nay có gì (user, 02/12/2026, theo ảnh mẫu), từ trên xuống:
│                          1 đầu trang: avatar, tên, chuông (không còn nút / sheet "Theo dõi chung" — nội dung chuyển vào khối 6)
│                          2 không có hàng chọn farm / nhà (user bỏ, 02/12/2026): mọi khối gộp mọi farm chuyên gia thuộc về; thuộc từ 2 farm
│                            thì nơi của mỗi lịch, mỗi thẻ ghi kèm tên farm; xem riêng một farm, một nhà ở tab Trang trại
│                          3 khối "Tổng quan" (HomeSection caption: "n trang trại · n nhà yến bạn đang quản lý", một farm thì tên farm)
│                            với 4 ô số 2×2 (QuickStatTile, cao bằng nhau, bố cục như ô việc chủ trại — số trên trái, icon góc phải, tên đậm dưới; số > 0 cam, 0 Ink, lỗi "_"): Cảnh báo đang mở ─► tab Cảnh báo phần đang hiệu
│                            lực, bỏ lọc · Chờ kết luận ─► tab Cảnh báo lọc "Chờ quyết định" · Cần duyệt (duyệt cấu hình + tinh chỉnh thuật toán)
│                            ─► pending-tasks?group=approve · Cần chốt số liệu (báo cáo, ngày lệch, mùa vụ) ─► pending-tasks?group=closing
│                          4 Lịch (ExpertCalendar, utils/expertCalendar.utils.ts; dòng phụ "Hôm nay, …"): một thẻ trắng liền — tháng, hàng ô
│                            (03/12/2026: lùi được 7 ngày trước, hoặc tới việc quá hạn cũ nhất; mở sẵn ở hôm nay; bảo trì quá hạn nằm ở ngày
│                            bắt đầu quá hạn, lịch hôm nay có lối tắt "Còn việc quá hạn chưa xong ở ngày trước: …")
│                            ngày cuộn ngang (CalendarDayTile nền Paper: thứ + số ngày, chấm khi có lịch; ngày chọn nền Ink, chấm Lime; hôm nay
│                            viền Ink) từ hôm nay tới việc xa nhất backend có, ít nhất 14 ngày; dưới đường kẻ mảnh là
│                            lịch của ngày chọn (CalendarEventRow: tên việc, tình trạng cam, nơi, giờ — mỗi thứ một dòng, xuống hàng không
│                            cắt): hạn bảo trì (next_due_at; DUE / OVERDUE ở hôm nay, "Quá hạn từ …" cam) ─► maintenance (?tab=all khi chưa
│                            đến hạn), khung đếm tạm và ngày bắt đầu hồ sơ đếm theo mùa ─► Cài đặt nhà mục Lịch đếm; ngày trống có "Lịch gần
│                            nhất: …" nhảy tới ngày đó
│                          5 Duyệt nhanh (QuickApprovalCarousel): thẻ cuộn ngang (QuickApprovalCard, tối đa 10, thẻ sau ló ra): dải nơi, "Chờ
│                            duyệt" viền cam, lúc gửi, tên thay đổi, cũ → mới; đáy hai nút — thay đổi của chủ trại: Hoàn nguyên (hỏi lại) |
│                            Chấp thuận; gợi ý hệ số: Từ chối (kèm lý do) | Duyệt (useReviewDecisions, cùng sheet chi tiết); chạm thân thẻ mở
│                            sheet chi tiết; "Xem tất cả" ─► pending-tasks?group=approve. Cảnh báo chờ kết luận không có thẻ (bác bỏ cần ghi
│                            chú, xác nhận chọn "cần tới nhà") — kết luận ở chi tiết cảnh báo
│                          6 Theo dõi vận hành (chỉ xem, dòng phụ "Phiếu công việc và khuyến nghị của mọi nhà, chỉ xem"): WorkOrderTasksCard
│                            ─► work-orders, RecommendationTasksCard ─► recommendations; bảo trì không lặp lại vì đã ở Lịch
│                          pending-tasks: danh sách việc chờ đầy đủ gom 3 nhóm (ExpertQueueSections); nhóm trống vẫn hiện kèm khung trắng
│                            báo không có, đường kẻ mảnh giữa các nhóm, không có khung "Các mục đã hết việc" (web không có); ?group= chỉ nhóm của ô số, ?allFarms / ?farmId mở với mọi farm như Trang chủ (đổi farm ở tiêu đề)
├─ Trang trại  farms       danh sách nhà yến (components/farm/HouseCheckBoard), không tạo farm / nhà, không ghim: mỗi nhà một thẻ gọn một
│                          hàng, mọi thẻ cao bằng nhau (01/12/2026; thẻ trắng viền mảnh `border`, không icon) — tên nhà + on/off (viên thuốc nền Paper) ở góc phải cùng hàng, dòng "n cảnh báo · n việc chờ" (cam
│                          khi còn cảnh báo hoặc việc); on/off (chấm xanh "Trực tuyến" khi còn ít nhất một thiết bị trực tuyến, chấm xám "Mất kết nối", "Chưa có thiết
│                          bị") · mũi tên › xám cỡ 24 bên phải ─► Màn B; chip farm ghi số nhà cần xử lý (còn cảnh báo hoặc việc chờ,
│                          countHousesNeedingAction); nhà còn việc chờ chuyên gia lên đầu (số việc, tham số ở Màn B); nút mũ tốt nghiệp
│                          (GraduationCapIcon) trên thanh tiêu đề mở sheet (tiêu đề lớn) "Chuyên môn của trang trại" ─► profiles/, recommendation-rules/
│                Màn B (components/farm/HouseExpertView, 01/12/2026): 2 tab kiểu gạch chân (hai ô rộng bằng nhau, đường kẻ mảnh, tab chọn chữ Ink đậm, vạch Lime dày 3px trượt qua lại theo tab đang chọn), cố định dưới thanh tiêu đề (?tab=tasks mở tab 2) —
│                       "Giám sát": camera (live stream, số chim, vòng đếm — mở ở chế độ xem, bấm "Sửa vòng đếm" mới chỉnh, user 09/12/2026), đàn chim hôm nay (không còn bảng so sánh Zone — 03/12/2026),
│                       tab tầng, 6 ô cảm biến (không có dòng "n cảnh báo đang hiệu lực" — trùng tab 2, 03/12/2026), trạng thái ngày, sản lượng, thiết bị chấp hành (chỉ xem), thiết bị,
│                       cài đặt zone xem nhanh;
│                       "Cảnh báo & việc chờ (n)": mục "Cảnh báo" = một dòng tóm tắt nền cam loang (ZoneAlertRow isGradient, cùng màu banner khẩn): "n cảnh báo chờ kiểm chứng" — đúng số tab Chờ kiểm chứng của tab Cảnh báo lọc nhà này, không đếm cảnh báo khác, nên cộng với việc chờ khác bằng số trên tab; bấm mở tab Cảnh báo ở tab Chờ kiểm chứng của nhà này (03/12/2026), không còn danh sách ở màn nhà;, mới nhất trước, tối đa 5 dòng, hàng như tab Cảnh báo (03/12/2026; "Xem tất cả" ─► tab Cảnh báo lọc nhà); chi tiết mở từ đây không có nút "Đi tới khu vực", "Cảnh báo
│                       chờ kết luận" (đủ danh sách, kể cả cảnh báo đã đóng chưa kết luận — số trên tab khớp nội dung) và việc chờ chuyên
│                       gia của nhà gom 3 nhóm như màn Việc chờ; mục trống có khung trắng, đường kẻ mảnh giữa các khung; ⚙ có số việc
│                Cài đặt nhà (components/farm/settings/HouseExpertSettings, 01/12/2026): 2 tab lớn, nhóm accordion (SettingsGroup) —
│                       Nhà: Vận hành & Thuật toán (giai đoạn, mức giảm tỷ lệ về tổ + khôi phục, luật thời tiết — đề xuất của chủ trại:
│                       Duyệt / Từ chối kèm lý do —, mức chỉ số sức khỏe) · Lịch & Phần cứng (lịch đếm: khung mặc định, "Từ mai", lịch sử;
│                       camera chỉ xem) · Hồ sơ cơ bản (thông tin nhà, vị trí); mọi nhóm mở sẵn; Khu vực (chip khu vực dính khi cuộn):
│                       Điều khiển tự động (ngưỡng + đặt lại, hệ số) · AI & Phần cứng vùng (tham số phát hiện + khôi phục, ghi chú độ nhạy;
│                       controller chỉ xem; thông tin khu vực); ?section= mở đúng tab, mở nhóm rồi cuộn tới mục (getExpertSettingsPlace);
│                       mục còn việc có "● n chờ duyệt" dưới tên; không thêm camera, controller, tầng; không relay, không ghi thu hoạch
├─ Cảnh báo    alerts = trang kiểm chứng như "Kiểm chứng cảnh báo" của web (02/12/2026; web không có trang Cảnh báo cho chuyên gia):
│                tab Tất cả có mọi cảnh báo (cả cảnh báo thiết bị, vượt ngưỡng — Report 3 §2.4 "View devices… device alerts: read", 03/12/2026; hàng ghi trạng thái, không nút), tab theo kết luận chỉ cảnh báo suy luận, mọi trạng thái, phân trang ở server; tab Tất cả chia còn hoạt động ở trên và mục "Đã xử lý" ở dưới (isAlertHandled: suy luận đã kết luận, loại khác không còn "Chờ xác nhận" — hàng xám mờ 50%, 03/12/2026) (useVerdictListData, GET /alerts?verdict, houseId gồm
│                cả Zone của nhà); phạm vi ▾ như chủ trại (mọi farm ─► một farm ─► một nhà); gọn lại 02/12/2026 (user: ba hàng chip rối):
│                hai tab kết luận gạch chân (VerdictFilterBar, 06/12/2026): Tất cả · Chờ duyệt (ô số cam), Đã xác nhận / Đã bác bỏ ở dòng "Kết luận" của sheet Bộ lọc; nút
│                phễu trên thanh tiêu đề (số = bộ lọc đang bật) mở sheet Bộ lọc (VerdictFilterSheet, bảng hai bước FilterListSheet như màn Cảnh báo của chủ trại — mỗi tiêu chí một dòng kèm giá trị, chạm mở danh sách lựa chọn), tiêu đề như web: Zone (mọi phạm vi — chưa chọn nhà thì "Nhà › Tầng"),
│                Loại cảnh báo (4 loại suy luận), Mức độ (Trung bình · Thấp) — mỗi lựa chọn loại và mức ghi số cảnh báo sẽ thấy khi chọn nó, đếm theo các bộ lọc còn lại (useVerdictFilterCounts, meta.total, chỉ khi bảng mở; 06/12/2026), tỷ lệ xác nhận đúng theo loại (GET /alerts/verdict-stats), Xoá lọc
│                · Xong; đang lọc thì dưới tab một dòng "Đang lọc: …  Xoá lọc" (giữ tab); bộ lọc chỉ giữ trong lúc mở app.
│                Hàng gọn 2 dòng (VerdictAlertRow): mức + loại, "4 giờ trước" bên phải; farm (khi xem mọi farm) › nhà › tầng, nhãn kết
│                luận bên phải chỉ ở tab Tất cả; cảnh báo chờ quyết định thay nhãn bằng 2 nút Bác bỏ · Xác nhận (03/12/2026) mở trang chi tiết
│                với sheet kết luận đó mở sẵn (`alert/[alertId]?verdict=`), cảnh báo đã kết luận giữ hàng như cũ; trạng thái vận hành, số lần lặp, mã thiết bị, câu bằng chứng xem ở chi tiết; đã kết luận
│                thì nhãn mức xám, tên chữ xám. Chi tiết đặt kết quả kiểm tại chỗ ngay dưới tiêu đề,
│                bằng chứng ±30 phút, thanh đáy chỉ còn hai nút Bác bỏ (bắt buộc lý do) / Xác nhận (tuỳ chọn "Cần thợ tới nhà" mở
│                phiếu công việc, BR-39) — kết luận được cả cảnh báo đã tự hết như web; mở lại cùng kết luận thì ghi chú cũ có sẵn, đổi
│                bác bỏ sang đúng thì sheet báo cảnh báo trở lại trạng thái cũ; nút "Đi tới khu vực" lên dưới tiêu đề; không vuốt, không ⚙
├─ Phân tích   analytics   cùng màn theo nhóm của Farm Owner (user, 09/12/2026 — bỏ màn riêng ExpertAnalyticsView với 4 ô KPI và hàng 5 tab):
│                          ba nhóm gạch chân Môi trường · Thiết bị · So sánh nhà, mục con là chip bo tròn kéo ngang; mở đầu ở mục
│                          "Kiểm chứng" (nhóm Thiết bị, VerdictStatsTab: mỗi loại cảnh báo suy luận số đúng / bác bỏ / chờ và tỷ lệ đúng,
│                          GET /alerts/verdict-stats, EXPERT-FR-003); nút Báo cáo ở thanh trên mở trang con reports/ (viết kết luận,
│                          "Tất cả báo cáo | Chưa kết luận" chia đôi kiểu gạch chân cố định dưới thanh tiêu đề (chỉ người viết kết luận; ô số cam); tab Tất cả: nút "Tạo báo cáo" → popup chọn loại Ngày / Tuần / Tháng / Theo yêu cầu → popup riêng của loại (ô lịch; Tháng là ‹ năm › + 12 ô) → bản xem trước; dưới là nhật ký "Báo cáo đã xuất" (kỳ, PDF/CSV, lúc xuất, nút "Xem lại"); tab Chưa kết luận: báo cáo mọi loại kỳ còn thiếu kết luận (nhãn loại kỳ, kỳ, lúc tạo, ›), bấm mở trang con report-detail/[reportId], cùng bố cục và trường trang báo cáo của web (02/12/2026): đầu báo cáo (tên nhà; "Báo cáo tuần · kỳ · Tạo lúc <giờ> <ngày>" — luôn ghi đủ ngày, 02/12/2026), Trạng thái các ngày (4 huy hiệu kèm số), Đàn chim (tỷ lệ về tổ trung bình, ngày thiếu phiên đếm), Thời tiết (nhiệt độ, độ ẩm trung bình, lượng mưa, số ngày mưa + nguồn Open-Meteo), câu chỉ báo, Kết luận (trước các ngày), Các ngày (mọi ngày của kỳ: ngày đã đánh giá có hệ thống, "Trạng thái cập nhật lúc …", tỷ lệ về tổ, lý do, đánh giá tại nhà yến; ngày chưa có trạng thái ghi "Hệ thống chưa đánh giá ngày này", đầu mục có câu giải thích giờ cập nhật chung và vì sao thiếu ngày — 02/12/2026), Theo Zone (bảng 9 chỉ số × Zone cuộn ngang); số liệu chung với PDF (utils/healthReportFacts.utils.ts); đáy [Chia sẻ CSV] · [Xem trước PDF]; thông báo, việc chờ, thẻ báo cáo mới (một báo cáo) cũng mở thẳng trang này, "Xem trước PDF" / "Chia sẻ CSV" — "Tạo báo cáo" chọn ngày xong và nút PDF đều mở trang report-preview/[reportId]: bản xem trước đúng như file PDF (cùng HTML, tờ A4 trong WebView, phóng to được), đáy [Huỷ] · [Xuất báo cáo]; PDF cùng khung và tên tệp bản web: "bao-cao-suc-khoe-<từ>_<đến>.pdf", A4, font Plus Jakarta Sans nhúng, bảng các ngày và bảng theo Zone, số trang; ngày của "Tạo báo cáo" chọn bằng ô lịch); health/ › Ngày lệch: chip 7 / 14 / 30 / 90 ngày và thẻ "Độ khớp với người chấm"
└─ Tài khoản   profile     trang cơ bản: hồ sơ, ngay dưới là thẻ nổi bật "Hoạt động chuyên gia" (nền Ink, ô icon Lime, số quyết định đã làm ở farm đang xem, ↗ — 02/12/2026; quyết định của chính mình), thông báo trong app (chuông, chỉ mục
                           Thông báo), đổi mật khẩu, ngôn ngữ, đăng xuất (không có push, Telegram, giờ yên lặng)
```

**Thao tác theo role trên mobile** (rút từ Report 3 §2.4; bảng đầy đủ ở đó):

| Thao tác                                                                    |                        Farm Owner                        |    Domain Expert     |
| --------------------------------------------------------------------------- | :------------------------------------------------------: | :------------------: |
| Xem dashboard, phân tích, đếm chim, live stream, báo cáo, trạng thái ngày   |                            ✓                             |      ✓ chỉ đọc       |
| Chấm điểm trạng thái ngày của nhà (BR-31)                                   |                            ✓                             |  – (xem ngày lệch)   |
| Xác nhận đã xử lý cảnh báo                                                  |                            ✓                             |          –           |
| Work Order: bắt đầu, báo xong kèm nguyên nhân và ảnh (G-21; kỹ thuật viên: nhà được giao, cũng trả lời kiểm tra tại chỗ) |                            ✓                             |         đọc          |
| Work Order: mở bằng tay, duyệt, mở lại, huỷ, giao lại (OPS-FR-001, 004)     |                            ✓                             |         đọc          |
| Chấp nhận / từ chối khuyến nghị (EXPERT-FR-018)                             |                            ✓                             |         đọc          |
| Xác nhận lô thu hoạch DRAFT (HARVEST-FR-006), đặt giai đoạn nhà (FARM-FR-014: chuyên gia cũng đặt được) |                            ✓                             |  giai đoạn: ✓        |
| Khởi động lại controller (FARM-FR-013; kỹ thuật viên: nhà được giao)        |                            ✓                             |          –           |
| Bảo trì: xem kế hoạch, làm checklist kèm ảnh trong Work Order phòng ngừa (G-22; tạo, sửa kế hoạch và duyệt ở web) |                            ✓                             |   đọc, góp ý kế hoạch   |
| Nhận push, cài kênh Telegram                                                |                            ✓                             |          –           |
| Vẽ, chỉnh, xoá vòng đếm của camera (VISION-FR-018, BR-22 nhóm A; kỹ thuật viên không thấy nút vòng đếm) | chỉ xem, ở mọi farm (Report 3 4.10.0) | ✓ |
| Sửa ngưỡng, hệ số, tham số phát hiện, mức giảm tỷ lệ về tổ, lịch đếm, mức sức khỏe, hồ sơ, luật khuyến nghị (BR-22, G-42) | chỉ xem, ở mọi farm (Report 3 4.10.0) |          ✓           |
| Đặt luật bù thời tiết (BR-22)                                               | chỉ xem, ở mọi farm (Report 3 4.10.0)                    |          ✓           |
| Duyệt / từ chối đề xuất luật thời tiết cũ của chủ trại còn chờ (gửi trước G-42) |                            –                             |          ✓           |
| Duyệt thay đổi của chủ trại (7 nhóm), duyệt / từ chối gợi ý hệ số và đề xuất sửa thông số (farm chưa có chuyên gia thì đề xuất chờ) | – (chỉ xem) |          ✓           |
| Kiểm chứng kèm "Cần thợ tới nhà" (mở phiếu công việc, BR-39)                | farm chưa có chuyên gia                                  |          ✓           |
| Chuông (thông báo trong app), đổi mật khẩu                                  |                            ✓                             |          ✓           |
| Kiểm chứng cảnh báo suy luận, kết luận báo cáo / mùa vụ (nhóm C; ngày lệch thì chủ trại luôn xem được, như web) | farm chưa có chuyên gia; có thì "Nhắc chuyên gia" một lần |          ✓           |
| Viết kết luận, duyệt thay đổi của Farm Owner                                |                           đọc                            |          ✓           |
| Sửa ngưỡng, hệ số fuzzy của Zone                                            |                 đọc (Report 3 4.10.0)                    |          ✓           |
| Relay chế độ tay, lịch loa                                                  |                            ✓                             |          –           |
| Thiết lập / chuyển / gỡ thiết bị bằng QR (SF-01)                            |                            ✓                             | – (chỉ xem thiết bị) |
| Ghi, sửa harvest                                                            |                            ✓                             |         đọc          |

**Quy tắc luồng:**

- **Mỗi role một màn, chỉ dùng chung khung và bộ lọc** (người dùng, 03/12/2026, thay quy tắc "một màn cho mọi role"). Chủ trại, kỹ thuật viên và chuyên gia làm ba nghiệp vụ khác nhau nên mỗi role có màn riêng, file riêng: sửa màn của role này không được làm đổi màn của role khác. Chỉ dùng chung:
  - khung điều hướng: `components/layout/AppHeader`, thanh tab `components/layout/BottomTabBar` (menu từng role ở `constants/roleTabs.ts`);
  - bảng / danh sách, bộ lọc, sắp xếp, tìm kiếm: hàng danh sách (ví dụ `WorkOrderRow`, `RecommendationRow`, `AlertRow`), hàng lọc (ví dụ `ChoiceChips`, `OptionSheet`, `HeaderPicker`);
  - primitive `components/ui/`, hook, util, type, service (logic và dữ liệu không phải màn).

  Route vẫn chung một file (Expo Router), màn chọn ở gốc route bằng `canPerform` (`viewExpertQueue` cho chuyên gia, một quyền của kỹ thuật viên cho kỹ thuật viên); màn của chuyên gia đặt tên `Expert…` hoặc theo việc của nó (`components/home/TaskWorkbench`, `components/farm/HouseCheckBoard`), của kỹ thuật viên `Technician…` / `HouseTechnician…`; màn của chủ trại giữ tên gốc. Không dùng `user.role === …` trong màn; quyền thao tác vẫn đi qua `utils/permission.utils.ts`.
- **Quyền lấy từ một chỗ:** `src/utils/permission.utils.ts` (tạo khi màn đầu tiên cần), hàm `canPerform(user, action, { farmHasExpert })` theo bảng trên, có test. Màn hình không tự so `user.role === '…'`. Ngoại lệ duy nhất: menu trong `constants/roleTabs.ts`.
- Ẩn nút không phải bảo mật (backend chặn), nhưng app không đưa ra thao tác mà backend sẽ từ chối.
- **Role nào cũng phải có tab Tài khoản** (`profile`) để đăng xuất và đổi mật khẩu — `roleTabs.test.ts` kiểm tra điều này. Nút đăng xuất là `components/auth/LogoutButton.tsx`: hỏi xác nhận, khoá nút khi request chạy; không viết lại ở màn khác.

**Dấu việc cần làm (user, 01/12/2026):** một nguồn đếm `hooks/expert-activity/usePendingWork` (chuyên gia) cho mọi nơi, nên số luôn khớp: ô số cam trên chip farm và chip nhà ở Trang chủ (tab Trang trại của chuyên gia: chip farm ghi số nhà cần xử lý, không phải tổng việc — 01/12/2026); Trang chủ: 4 ô số, lịch, duyệt nhanh, theo dõi vận hành — gộp mọi farm (02/12/2026); màn Việc chờ: nhóm trống hiện khung trắng báo không có; "Chờ bạn" trên thẻ nhà; "● n chờ duyệt" trên tiêu đề mục Cài đặt nhà (`SettingsSection` prop `pendingText`); số trên ⚙ của Màn B; nhãn "Cần xử lý ›" / "Đã xử lý" ở chuông (`usePendingNotificationState`, không ghi "Đã xử lý" khi danh sách chưa tải đủ). Màu cam (`palette.alert`) dùng cho cảnh báo, sự cố và việc chờ bạn (user, 01/12/2026).

**Vòng đếm theo khung đôi (user, 01/12/2026):** "Thêm vòng" tạo một khung 6 điểm gồm 2 ô liền nhau (ô lime vòng chim ra, ô xanh vòng chim về), lưu thành 2 vòng; kéo điểm của cạnh giữa thì cả hai ô cùng đổi; mỗi camera chỉ một khung (1 vòng chim ra + 1 vòng chim về), còn vòng nào thì nút "Thêm vòng" khoá, bỏ hết vòng mới vẽ khung mới (`canAddRingFrame`); vòng lẻ vẽ trên web kéo độc lập (`utils/countingRing.utils.ts`).

### 2.1.1 Tên gọi trên mobile và web

Mobile giữ cách gọi riêng (user, 01/12/2026), không đổi theo web; web ghi lại điều này ở `frontend/FE_Design_Claude.md` §6.2. Khi viết chữ mới trên mobile, dùng cột Mobile:

| Mobile | Web |
|---|---|
| chủ trại | Chủ nhà yến |
| Gợi ý hệ số (chờ duyệt) | Đề xuất hệ số mờ |
| Chấp thuận / Hoàn nguyên | Giữ thay đổi / Hoàn tác về giá trị cũ |
| Tự điều khiển phun sương và quạt | Hệ số mờ |
| Mức giảm tỷ lệ về tổ | Mức giảm tỷ lệ chim về |
| Bù phun sương theo thời tiết | Phun sương theo thời tiết |
| Xác nhận đúng / Bác bỏ | Xác nhận sự cố thật / Bác bỏ: báo động giả |
| Tất cả · Chờ duyệt (tab trang kiểm chứng, 06/12/2026 — Đã xác nhận / Đã bác bỏ nằm ở bộ lọc "Kết luận"); nơi khác vẫn "Chờ quyết định" | Chờ kiểm chứng · Đã xác nhận · Đã bác bỏ · Tất cả |
| Cảnh báo chờ kết luận · Thay đổi của chủ trại chờ duyệt · Gợi ý hệ số chờ duyệt · Ngày lệch đánh giá · Đề xuất luật bù thời tiết | Cảnh báo chờ kiểm chứng · Thay đổi tham số chờ duyệt · Đề xuất hệ số mờ · Ngày đánh giá khác hệ thống · Đề xuất luật phun sương theo thời tiết |
| Đặt lại ngưỡng mặc định | Khôi phục mặc định |
| Duyệt / Từ chối (gợi ý hệ số) | Duyệt và áp dụng / Từ chối đề xuất |

### 2.1.2 Tiêu đề mobile đã đổi — để web đồng bộ (05–06/12/2026)

Mobile đổi các tiêu đề dưới đây cho cả 3 role (chủ trại, kỹ thuật viên, chuyên gia). Web đọc bảng này để sửa chữ của mình cho khớp; chữ tiếng Anh ở `src/constants/i18n.en.ts`. Chỉ đổi chữ hiển thị — enum, tham số API và trạng thái backend giữ nguyên.

**"Đang mở" → "Chưa xử lý" (06/12/2026).** "Đang mở" nghe như phiếu hay mục đang mở trên màn; cảnh báo còn hiệu lực (`ACTIVE` + `ACKNOWLEDGED` — chưa ai nhận, hoặc đã nhận mà chưa xong) nay gọi là "Chưa xử lý". Chỉ đổi chữ của **cảnh báo**; phiếu công việc, khuyến nghị, chu kỳ thu hoạch vẫn "Đang mở".

| Chỗ | Cũ | Mới | EN mới | Web hiện tại (file) |
|---|---|---|---|---|
| Tab đầu của tab Cảnh báo (chủ trại, kỹ thuật viên) | Đang mở | Chưa xử lý | Unresolved | `tab.open: 'Đang mở'` — `constants/alerts.i18n.ts` |
| Tiêu đề khối, ô số ở Trang chủ chuyên gia, mục Việc & cảnh báo của màn nhà | Cảnh báo đang mở | Cảnh báo chưa xử lý | Unresolved alerts | |
| Dòng trên thẻ nhà, ô số | {n} cảnh báo đang mở · Không có cảnh báo đang mở | {n} cảnh báo chưa xử lý · Không có cảnh báo chưa xử lý | {n} unresolved alerts · No unresolved alerts | |
| Trống ở màn nhà | Không có cảnh báo đang mở ở nhà này · Nhà không có cảnh báo đang mở | Không có cảnh báo chưa xử lý ở nhà này · Nhà không có cảnh báo chưa xử lý | | |
| Bằng chứng trong chi tiết cảnh báo | Cảnh báo thiết bị đang mở của khu vực · Không có cảnh báo thiết bị nào đang mở | Cảnh báo thiết bị chưa xử lý của khu vực · Không có cảnh báo thiết bị nào chưa xử lý | | |
| Ô KPI cảnh báo (Phân tích) | {n} đang mở | {n} chưa xử lý | {n} unresolved | |
| Cột / chip sắp xếp So sánh nhà (`alerts_open`) | Đang mở · Cảnh báo đang mở | Chưa xử lý · Cảnh báo chưa xử lý | | `short.alerts_open: 'Đang mở'` — `constants/farmOverview.i18n.ts` |
| Hộp xác nhận xoá farm, nhà, khu vực | Cảnh báo đang mở … sẽ được đóng / được đóng | Cảnh báo chưa xử lý … sẽ được đóng / được đóng | Unresolved alerts … | |

**Tab và bộ lọc cảnh báo (05/12/2026).**

| Chỗ | Cũ | Mới | Web hiện tại (file) |
|---|---|---|---|
| Tab thứ hai của tab Cảnh báo (chủ trại, kỹ thuật viên; trạng thái `ACTIVE`) | Chờ xác nhận | Chờ duyệt | `tab.ACTIVE: 'Chờ xác nhận'` — `constants/alerts.i18n.ts` |
| Hàng tab của tab Cảnh báo | Đang mở · Chờ xác nhận · Đã xác nhận · Đã xử lý · Bác bỏ · Tất cả | Chưa xử lý · Chờ duyệt · Đã xác nhận · Đã xử lý · Đã bác bỏ · Tất cả — đủ 6 trạng thái trên một thanh gạch chân kéo ngang (06/12/2026; bản 05/12 từng để 3 trạng thái sau trong bảng lọc, nay bỏ) | cùng 6 tab |
| Tab trạng thái `DISMISSED` | Bác bỏ | Đã bác bỏ (06/12/2026, cùng kiểu "Đã xử lý") | `DISMISSED: 'Bác bỏ'` — `constants/enumLabels.i18n.ts`, tab của `FarmOwnerAlertsPage` |
| Tab kết luận (tab Cảnh báo của chuyên gia, màn Kiểm chứng cảnh báo của chủ trại) | Chờ kiểm chứng · Đã xác nhận · Đã bác bỏ · Tất cả | Tất cả · Chờ duyệt; Đã xác nhận / Đã bác bỏ chuyển vào bộ lọc "Kết luận" | `verdict.pending: 'Chờ kiểm chứng'` — `constants/alerts.i18n.ts`; `PENDING: 'Chờ kiểm chứng'` — `components/features/domain-expert/alerts/alertFilters.ts` |
| Hàng lọc phạm vi (mọi màn có Trang trại ▾ · Nhà ▾) | nhãn "Trang trại đang xem" / "Nhà đang xem" trên ô | bỏ nhãn, ô chỉ ghi tên đang chọn và ▾ (nhãn còn cho trình đọc màn hình) | |

Nhãn trạng thái trên từng dòng cảnh báo vẫn "Chờ xác nhận / Đã xác nhận / Bác bỏ / Đã xử lý"; dòng chưa có kết luận vẫn ghi "Chờ kiểm chứng" — chỉ tên tab đổi.

**Tab của các màn khác (05/12/2026).**

| Màn | Cũ | Mới | Web tương ứng |
|---|---|---|---|
| Hoạt động chuyên gia (chủ trại) | Quyết định của chuyên gia · Thay đổi tham số · Gợi ý hệ số | Quyết định · Tham số · Hệ số | trang Lịch sử quyết định và Duyệt & đề xuất |
| Màn nhà của chủ trại (Màn B) | Thiết bị · Việc & cảnh báo | Giám sát · Việc & cảnh báo | |
| Cài đặt nhà (chủ trại, chuyên gia) | Toàn nhà · Theo khu vực | Nhà · Khu vực | |

### 2.2 Đồ dùng chung đặt ở đâu

**Trước khi làm màn mới:** đọc file này và `mobile/CLAUDE.md`, tìm trong `components/ui/`, `components/layout/`, `components/common/` trước. Có rồi thì dùng; thiếu kiểu thì thêm `variant`/`size` vào chính component đó; chỉ tạo mới khi chưa có loại đó, và đặt đúng chỗ theo bảng dưới. Cấm mỗi role, mỗi màn tự viết một kiểu nút, ô nhập, header, thẻ hay badge.

| Thứ dùng chung                                                                                | Đặt ở                                                                   | Quy định                                                                                              |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Nút, chữ, ô nhập, ô mã, dòng báo lỗi, badge, toggle, chip, hộp xác nhận, skeleton, khung rỗng | `components/ui/` (kebab-case)                                           | Một component cho một loại; khác nhau bằng `variant`/`size`, không bằng role                          |
| Header, khung màn auth, nút đăng xuất                                                          | `components/layout/` · `components/auth/`                               | Mọi màn bắt đầu bằng `AppHeader`; màn auth dùng `AuthScreenLayout`; đăng xuất luôn qua `LogoutButton` |
| Mảnh nghiệp vụ ≥ 2 màn dùng                                                                   | `components/common/`                                                    | `StatusDot`, `SeverityBadge`, `AlertStatusBadge`, `MetricTile`, `card/`; `SimulatedBadge` ("Giả lập" cạnh mã thiết bị của bộ giả lập, SYSTEM-FR-004 — chỗ chỉ có chữ thì nối bằng `withSimulatedLabel` ở `utils/device.utils.ts`) |
| Mảnh của một luồng                                                                            | `components/<nghiệp vụ>/`                                               | `home/`, `device-setup/`, `alert/`, `zone/`, `vision/`, `health/`, `harvest/`, `report/` — chia theo nghiệp vụ, **không** theo role (không có `farmowner/`, `expert/`); khối chỉ một role thấy thì màn quyết bằng `canPerform`; màn riêng đã chốt của một role nằm trong thư mục nghiệp vụ, tên có role (`TechnicianWorkScreen`, `TaskWorkbench`) |
| Trang hồ sơ / tài khoản                                                                       | `src/app/(tabs)/profile/` + `components/profile/` (avatar dùng chung `common/UserAvatar size="large"`, cùng kiểu với Trang chủ; `ProfileRow`, `ProfileShortcutCard`, `LanguageFlag`, `InviteMemberSheet`, `ProfileBasicContent`, `ExpertDecisionList` (lịch sử quyết định của chuyên gia — màn Hoạt động chuyên gia và dưới chi tiết thông báo)) | Một route; trang đầy đủ theo `canPerform(user, 'viewOwnerProfile')` (Farm Owner), Domain Expert giữ trang cơ bản; mời/gỡ thành viên theo `manageFarmMembers` (Primary Owner) |
| Form đổi mật khẩu                                                                             | `components/auth/ChangePasswordForm.tsx`                                | Đã tách: `(auth)/reset-password` (mật khẩu tạm) và `profile/change-password` dùng chung một form      |
| Mục SRS chưa có route backend                                                                 | `components/common/ComingSoonAction.tsx`                                | Hiện "Sắp có", không dùng dữ liệu mẫu (Report 4 §5.4); ghi vào Known debt                          |
| Menu theo role                                                                                | `constants/roleTabs.ts`                                                 | Chỗ duy nhất đổi tên, icon, thứ tự tab                                                                |
| Quyền thao tác                                                                                | `utils/permission.utils.ts`                                             | Chỗ duy nhất quyết định nút nào hiện                                                                  |
| Nhãn tiếng Việt của enum                                                                      | `utils/label.utils.ts`                                                  | Không viết lại nhãn trong màn                                                                         |
| Màu, chữ, bo góc, khoảng cách                                                                 | `constants/theme.ts`                                                    | Xem 3.2 — cấm thêm màu                                                                                |

**Sẽ thêm khi làm màn hình** (tạo khi màn thứ hai cần dùng chung, không tạo sẵn):

- `components/ui/` — primitive không biết nghiệp vụ: `text`, `button`, `input`, `chip`, `badge`, `icon`, `pressable-scale`, `skeleton`, `empty-state` (mục 3.5).
- `components/common/` — biết nghiệp vụ, ≥ 2 màn dùng: `StatusDot`, `SeverityBadge`, `AlertStatusBadge`, `MetricTile`, `card/` (`FarmCard`, `HouseCard`, `ZoneCard`).
- `components/<nghiệp vụ>/` — component riêng một luồng: `device-setup/` (quét QR, AP-mode — SF-01), `home/`, `zone/`, `alert/`, `vision/`, `analytics/`, `harvest/`, `report/`.
- Route theo Report 3: thiết lập thiết bị bằng QR (SF-01), live stream theo camera nhà yến (Màn B đã phát tại chỗ), `reports/`, `harvests/`, `notifications`; tab theo role (Report 3 §2.4, menu ở `constants/roleTabs.ts`), `settings` đã đổi tên `profile`.
- `hooks/` và `services/api/` cho thiết lập thiết bị, harvest, health report, notification, FCM token theo `docs/api/api-spec.yaml`.

### Luồng dữ liệu

Màn hình (`src/app/`) → hook (`src/hooks/<nghiệp vụ>/`) → API (`src/services/api/<resource>.api.ts`) → `apiClient.ts` → backend. Màn hình không gọi axios hay `services/api` trực tiếp.

- **HTTP**: `services/api/apiClient.ts` — axios instance `apiClient`, `baseURL` = `EXPO_PUBLIC_API_URL` (route không có tiền tố, theo `docs/api/api-spec.yaml`), header `X-Client: mobile` (backend trả `refreshToken` trong body thay vì chỉ cookie), timeout 15s.
  - Interceptor gắn `Bearer accessToken` đọc từ bộ nhớ (`authStore.accessToken`), không đọc SecureStore mỗi request vì giải mã Keystore/Keychain chậm — SecureStore chỉ giữ token qua lần mở app sau; gặp 401 thì gọi `POST /auth/refresh` 1 lần (các request đồng thời xếp hàng chờ chung 1 lần refresh) rồi gửi lại; request mang token cũ hơn token hiện tại (lần làm mới khác vừa xong) thì gửi lại ngay, không làm mới thêm. Lời gọi refresh dùng axios instance riêng không interceptor, cùng `baseURL`, `X-Client` và timeout 15s — refresh treo thì hết giờ, không giữ các request chờ mãi.
  - Route xác thực (đăng nhập, quên/đặt lại mật khẩu, OTP) không làm mới token: 401 ở đó là sai thông tin. Đăng xuất **có** làm mới: backend đòi access token còn hạn cho `/auth/logout`, không làm mới thì refresh token không bị thu hồi (AUTH-FR-006).
  - Backend từ chối refresh (401) thì xoá phiên (`authStore.clearAuth`) và về `(auth)/login`; mất mạng thì giữ phiên.
  - Gặp 403 `PASSWORD_CHANGE_REQUIRED` thì mở `(auth)/reset-password` chế độ `temporary` (AUTH-FR-005c).
- **Token**: `accessToken`, `refreshToken`, `user` luôn lưu trong SecureStore (Keychain/Keystore) qua `authStore.setAuth`; không lưu vào MMKV, AsyncStorage hay log.
- **API**: mỗi resource 1 file `services/api/<resource>.api.ts` (`farm.api.ts`, `alert.api.ts`…), export object `<resource>Api` (`farmApi.list`, `farmApi.getDetail`…); đường dẫn lấy từ `ENDPOINTS` (`constants/apiEndpoints.ts`), kiểu `ApiResponse<Data>` từ `@/types`.
- **Server state**: TanStack Query, cấu hình chung ở `config/queryClient.ts` (`staleTime` 5 phút, `gcTime` 10 phút, query retry 2; mutation `retry: 0` và `networkMode: 'always'` — lệnh ghi không tự gửi lại, không xếp hàng chờ có mạng rồi gửi muộn, mất mạng thì báo lỗi ngay).
  - `connectQueryToDeviceState()` (gọi một lần ở `app/_layout.tsx`): `onlineManager` theo `expo-network` (mất mạng thì query tạm dừng, có lại thì tự tải lại), `focusManager` theo `AppState` (app chạy nền thì ngừng `refetchInterval`).
  - Polling chỉ chạy khi màn đang hiện (`useIsFocused`); số đo mới nhất (`useLatestTelemetryOfZones`) chỉ tải lại 30 giây khi mất socket — có socket thì `TELEMETRY_UPDATE` ghi thẳng vào cache.
  - Mỗi hook 1 file trong thư mục nghiệp vụ (`hooks/farm/useFarms.ts`, `hooks/alert/useAcknowledgeAlert.ts`) bọc `useQuery` / `useMutation`; `queryKey` bắt đầu bằng tên resource (`['alerts', params]`); mutation tự `invalidateQueries` key mà nó thay đổi.
  - Danh sách trả `{ data, meta: { page, limit, total } }`, màn hình phân trang theo `meta`.
  - Dữ liệu server chỉ nằm trong cache React Query, không chép sang zustand hay `useState`.
- **Realtime**: `services/socket/socketClient.ts` — `connectSocket()` sau khi đăng nhập (`useLogin`), mỗi lần kết nối lại đọc lại token, tự kết nối lại 1–5s; vào/ra phòng `JOIN_ZONE` / `LEAVE_ZONE`; sự kiện `TELEMETRY_UPDATE`, `RELAY_UPDATE`, `ALERT_NEW`, `BIRD_COUNT_UPDATE`.
  - Màn hình đăng ký sự kiện trong effect phải huỷ trong cleanup bằng `off*` cùng handler (`offTelemetryUpdate`, `offAlertNew`, `offBirdCountUpdate`, `offRelayUpdate`); mẫu: `hooks/telemetry/useZoneTelemetryStream.ts`.
- **Mất kết nối**: `components/layout/ConnectionBanner.tsx` (gắn ở `app/_layout.tsx`) là chỗ duy nhất báo mạng: viên Ink nổi dưới thanh trạng thái, không chặn chạm — "Mất kết nối mạng…" (`expo-network`), "Mất kết nối máy chủ, đang kết nối lại…" (socket rớt quá 5 giây khi đã đăng nhập, hoặc request HTTP không nhận được phản hồi nào — `stores/connectionStore.ts` do `apiClient` ghi — nên màn đăng nhập cũng báo được; `hooks/network/useConnectionStatus.ts`), rồi "Đã kết nối lại" 2 giây. Màn không tự vẽ banner mất kết nối riêng.
- **Client state**: zustand trong `stores/` — `authStore.ts` (`user`, `accessToken`, `isAuthenticated`, `isLoading`; `setAuth` / `clearAuth` / `loadStoredAuth`), `alertStore.ts` (`unreadCount` = số cảnh báo chưa xác nhận cho chuông, `latestAlert`; thanh tab không hiện số).
- **Push** (ALERT-FR-002, G-10): quyền thông báo chỉ xin khi người dùng bấm hàng "Nhận push trên máy này" ở tab Tài khoản (`hooks/profile/usePushRegistration.ts`). Đã có quyền thì sau mỗi lần đăng nhập `usePushTokenStatus` (gắn trong `RealtimeSync`, Farm Owner và Farm Technician — quyền `editNotificationSettings`) lấy FCM device token (`getDevicePushTokenAsync`, chỉ Android) và gửi `POST /notifications/push-tokens`; đăng xuất (`useLogout`) gửi `DELETE` trước khi thu hồi phiên. Token không vào cache, không ghi log. Bấm thông báo đẩy: `usePushNotificationOpen` đọc `data { kind, id }` — cảnh báo mở trang chi tiết alert/[alertId], báo cáo mở Phân tích › Báo cáo, còn lại mở chuông. Route theo api-spec của nhánh `feat/g10-fcm-push` (chưa merge); bản build cần `google-services.json`: `app.config.js` lấy từ biến môi trường kiểu file `GOOGLE_SERVICES_JSON` của EAS, hoặc `mobile/google-services.json` trên máy (gitignored), không có thì bỏ qua; Expo Go không lấy được token FCM. Push FCM vào kênh Android `alerts` (`defaultChannel` của plugin `expo-notifications`) vì backend không gửi kênh.
- **Lỗi**: hiện 1 câu tiếng Việt ngắn theo nhóm (phiên đăng nhập/quyền, không tìm thấy, dữ liệu không hợp lệ, lỗi hệ thống, mất mạng); câu đầy đủ, có hướng dẫn "Vui lòng …" khi người dùng làm được gì đó; không hiện mã HTTP hay nguyên văn thông báo backend. Mất mạng (`NETWORK_ERROR_MESSAGE`) và lỗi máy chủ 5xx (`SERVER_ERROR_MESSAGE`) là hai câu khác nhau.
  - Xác thực: `utils/apiError.utils.ts` (`getAuthErrorMessage`) đổi `error.code` + status thành câu theo từng thao tác; sai email hay sai mật khẩu chung một câu; 429 lấy `retryAfterSec` của backend. Nút "Gửi lại mã" không có thời gian chờ đặt ở máy (không có nguồn) — giới hạn là của backend. Mutation xác thực đặt `retry: false` vì mỗi lần sai đều bị backend tính vào giới hạn 10 lần / 15 phút.
- **Nút ‹ cho màn mở từ lối tắt** (`returnTo`): nguồn truyền `params.returnTo` = đường dẫn màn gốc (`utils/navigation.utils.ts`: `RETURN_TO_HOME`, `RETURN_TO_ANALYTICS`, `RETURN_TO_ALERTS`, `RETURN_TO_PROFILE`, `RETURN_TO_NOTIFICATIONS`, `buildHouseReturnTo(houseId)`, `buildAlertReturnTo(alertId)`); màn đích gọi `useReturnBack()` và truyền vào `AppHeader onBack` (màn trong stack: `returnBack ?? <back mặc định>`). Hook chỉ nhận đường dẫn trong app (`isSafeReturnTo`), back cứng Android và vuốt quay lại của iOS cũng về `returnTo` (không lộ ra danh sách nhà nằm dưới Màn B), và xoá `returnTo` khi đã quay lại hoặc rời tab bằng thanh tab. Màn con trong stack của tab (Màn B, Cài đặt nhà mở từ Trang chủ) bấm ‹ xong thì tự gỡ khỏi stack khi tab bị ẩn, lần sau bấm tab thấy màn gốc. Đi qua lại giữa hai màn của stack gốc (chi tiết phiếu ↔ cảnh báo gốc) dùng `usePushOrBack`: màn đích đúng là màn ngay dưới thì quay lại, không mở chồng. Không dùng cho avatar + tên ở Trang chủ → Tài khoản, cho bấm thanh tab, hay cho đường về Trang chủ (Trang chủ là gốc).
- **Route params**: id đi qua route động của expo-router (`(tabs)/farms/[houseId]` kèm `?zoneId`, `(tabs)/farms/[houseId]/settings` kèm `?section&zoneId&edit`, `(tabs)/farms/[houseId]/info`, `(tabs)/farms/farm-settings?farmId`, `alert/[alertId]`), đọc bằng `useLocalSearchParams`; không hiện id lên giao diện.
- **Thứ tự danh sách giống web**: farm và zone tạo trước đứng đầu (so `_id`, `utils/sort.utils.ts` — như `FarmOwnerFarmsPage`, `deviceInventory` của web); nhà yến giữ thứ tự backend trả (mới nhất trước), nhà đã ghim ★ lên đầu (`sortPinnedFirst`, lưu trên máy theo tài khoản như `pinnedHouseStore` của web); carousel nhà ở Trang chủ xếp theo trạng thái nặng nhất rồi theo tên như dashboard web. Web đổi cách sắp thì mobile đổi theo.
- **Hook điều hướng** (`useIsFocused`, `useFocusEffect`, `useNavigation`…) import từ `expo-router`, không từ `@react-navigation/native`: expo-router 58 mang bản React Navigation riêng, import từ gói ngoài thì báo "Couldn't find a navigation object". Stack lồng trong tab dùng `unstable_settings.anchor` (không còn `initialRouteName`).

---

## 3. Style UI

Phong cách: **tối giản, phẳng** theo ảnh mẫu — nền Paper `#F3F3EE`, card và ô nhập trắng, chữ Ink `#0B0B0C`, thanh tab trắng, khối tối (card nổi bật) nền Ink, một màu nhấn duy nhất là Lime `#C3FD47`; cam `#FF7426` chỉ dành cho cảnh báo. Card và khối bo góc lớn (`Radius.lg`), ô nhỏ bo vừa, nút/ô nhập/badge bo tròn hết cỡ — không còn khung vuông góc; không đổ bóng.

### 3.1 Nguyên tắc

- Chỉ dùng `StyleSheet.create` + token trong `@/constants/theme`. **Không** hard-code màu/font/radius/khoảng cách trong màn hình.
- Không dùng thư viện UI ngoài (không Tailwind/NativeWind, không UI kit). Ghép từ primitive trong `components/ui`.
- Chữ luôn đi qua `<Text variant=…>`; icon luôn qua `<Icon …>`; nút bấm có hiệu ứng dùng `<PressableScale>` / `<Button>`.
- **Chỉ có giao diện sáng** — không làm chế độ tối, không đọc `useColorScheme()`. Lấy màu qua `const palette = usePalette()` (`hooks/theme/usePalette.ts`), không dùng thẳng `Colors.light`, để mọi màn lấy màu từ một chỗ.
- Chữ trên giao diện viết bằng tiếng Việt (giữ "Zone", "Farm" giống web) và luôn qua `t('…')` (`utils/i18n.utils.ts`): khoá là chính câu tiếng Việt, biến viết `{name}`, bản tiếng Anh là một dòng trong `constants/i18n.en.ts` (thiếu thì hiện tiếng Việt). Bảng nhãn (`label.utils`…) giữ câu tiếng Việt và dịch lúc trả về. Ngôn ngữ chọn ở tab Tài khoản, lưu theo từng tài khoản (`stores/languageStore.ts`); gốc mỗi màn đặt `key={language}` (`useLanguage()`) để dựng lại khi đổi ngôn ngữ.
- Không hiện thanh cuộn: mọi `ScrollView`/`FlatList` dọc đặt `showsVerticalScrollIndicator={false}`, danh sách ngang đặt `showsHorizontalScrollIndicator={false}` (người dùng yêu cầu 2026-10-31).
- **Không có nút "Xem thêm" / "Thu gọn"** (user, 02/12/2026): danh sách luôn hiện đủ. Danh sách nằm trong một khung dài quá 5 dòng thì khung cố định chiều cao và cuộn bên trong (`components/common/CappedList`); danh sách phân trang tự tải tiếp tới hết (`hooks/ui/useLoadAllPages`), hoặc với danh sách rất dài cả màn (tab Cảnh báo, chuông) cuộn gần cuối thì tự tải trang kế, có vòng quay ở cuối khi đang tải.

### 3.2 Màu (`Colors`)

Nguồn: `constants/theme.ts`. Lấy bộ màu bằng `usePalette()`; `Colors.raw` là mã hex gốc cho chỗ cần màu cố định ngoài bảng (khung video nền tối, màu đèn kênh thông báo). Không viết hex trực tiếp trong màn hình.

**Bảng màu đã chốt (2026-10-30) — không tự ý sửa.** Mọi giá trị trong `Colors` (`constants/theme.ts`) và hai bảng dưới giữ nguyên; chỉ đổi khi người dùng yêu cầu rõ token nào, mã màu nào. Không "chỉnh cho đẹp", không đổi màu khi làm màn hình mới, không đổi kèm theo khi sửa việc khác.

**Cấm tuyệt đối tự phối màu mới.** Chỉ dùng token có trong hai bảng dưới. Không viết mã hex, không pha độ trong suốt mới (`palette.primary + '33'`), không lấy màu mặc định của thư viện, không làm bảng màu riêng cho một role hay một màn. Chỉ được thêm màu khi prompt yêu cầu **và ghi rõ mã `#RRGGBB`**. Khi đó:

1. thêm token vào `Colors.light` trong `theme.ts`, comment ghi "thêm theo yêu cầu";
2. thêm dòng vào bảng ở mục này;
3. cuối câu trả lời ghi rõ: "Đã thêm mã màu ngoài bảng màu hệ thống: `<token>` = `#…`".

Quy tắc màu: **lime `primary` là điểm nhấn duy nhất** và **chỉ làm nền** (nút chính, nút tròn giữa, badge số) hoặc làm chữ/icon **trên nền Ink** (tab đang chọn) — lime trên nền sáng không đọc được, chữ/viền nhấn trên nền sáng dùng `text`; **cam `alert` chỉ dùng cho cảnh báo, lỗi, khẩn cấp**, không dùng cho nút; số liệu tĩnh để xám/trắng.

| Nhóm     | Token              | Hex         | Dùng cho                                          |
| -------- | ------------------ | ----------- | ------------------------------------------------- |
| Nền      | `background`       | `#F3F3EE`   | nền màn hình — Paper (Stack/Tabs `contentStyle`)  |
|          | `surface`          | `#FFFFFF`   | nền card, ô nhập, nút phụ, nút quay lại           |
|          | `surfaceStrong`    | `#F3F3EE`   | khối nền bên trong card trắng                     |
|          | `border`           | `#0B0B0C1A` | viền mảnh (Ink 10%)                               |
|          | `divider`          | `#0B0B0C14` | đường kẻ mảnh chia dòng, chia khối (Ink 8%)       |
| Khối tối | `inverse`          | `#0B0B0C`   | card nổi bật (Ink)                                |
|          | `onInverse`        | `#FFFFFF`   | chữ trên khối tối                                 |
|          | `onInverseSecondary` | `#FFFFFF8C` | chữ phụ trên khối tối (trắng 55%)                 |
| Chữ      | `text`             | `#0B0B0C`   | chữ chính (Ink), viền ô đang nhập                 |
|          | `textSecondary`    | `#0B0B0C8C` | chữ giải thích, label nhỏ (Ink 55%)               |
|          | `secondary`        | `#0B0B0C8C` | icon/phần tử trung tính                           |
| Primary  | `primary` / `tint` | `#C3FD47`   | nền nút chính, nút tròn giữa, badge (Lime)        |
|          | `onPrimary`        | `#0B0B0C`   | chữ/icon trên nền `primary`                       |
| Tab bar  | `tabIconSelected`  | `#0B0B0C`   | icon và chữ tab đang chọn (Ink)                   |
|          | `tabIconDefault`   | `#0B0B0C8C` | tab chưa chọn (Ink 55%)                           |
| Cảnh báo | `alert`            | `#FF7426`   | cảnh báo, lỗi thiết bị, khẩn cấp                  |
|          | `onAlertTint`      | `#FFFFFF33` | nền vòng icon, nhãn trên khung cảnh báo khẩn (trắng 20%) |

Màu trạng thái — **chép đúng từ web** (`frontend/tailwind.config.ts`):

| Nhóm                     | Token                                  | Hex                               | Dùng cho                       |
| ------------------------ | -------------------------------------- | --------------------------------- | ------------------------------ |
| Mức độ (nền / chữ badge) | `severityCritical` / `severityCriticalText` | `#D53F35` / `#FFFFFF`        | P1 Khẩn cấp (CRITICAL)         |
|                          | `severityP1` / `severityP1Text`        | `#FF7426` / `#FFFFFF`             | P2 Cao (HIGH)                  |
|                          | `severityP2` / `severityP2Text`        | `#FAE1D1` / `#8B400E`             | P3 Trung bình (MEDIUM)         |
|                          | `severityP3` / `severityP3Text`        | `#87838026` / `#878380`           | P4 Thấp (LOW), việc đã kết thúc |
| Trạng thái xử lý         | `statusNew`                            | `#4A89EB`                         | Mới                            |
|                          | `statusInProgress`                     | `#B5D32C`                         | Đang xử lý                     |
|                          | `statusResolved`                       | `#878380`                         | Đã xử lý / đã đóng             |
|                          | `statusWait`                           | `#FFE033`                         | Chờ kết nối PLC (chữ charcoal) |
| Thiết bị (chấm màu)      | `deviceOnline`                         | `#B5D32C`                         | Online                         |
|                          | `deviceOffline`                        | `#A5A3A1`                         | Offline                        |
|                          | `deviceError`                          | `#D53F35`                         | Lỗi                            |
|                          | `deviceDegraded`                       | `#ED8F50`                         | Suy giảm                       |
|                          | `devicePending`                        | `#F3B287`                         | Chờ kết nối                    |
| Nhà yến (thẻ Trang chủ)  | `houseHealthy`                         | `#446401`                         | Nhà ổn (thêm theo yêu cầu); cũng là chữ nút Đăng xuất (`components/auth/LogoutButton`, theo yêu cầu 2026-12-06) |
| Thẻ tab Trang trại (thay `farmRing…` / `houseRing…` của Trang chủ cũ, 2026-12-05) | `farmCardRingOuter` / `farmCardRingInner` | `#0B0B0C24` / `#0B0B0C47` | Hai vòng trang trí trên thẻ farm nền trắng (Ink 14% / 28%) |
|                          | `houseCardRingOuter` / `houseCardRingInner` | `#C3FD4780` / `#C3FD47D9`  | Hai vòng trang trí trên thẻ nhà nền trắng (Lime 50% / 85%) |
|                          | `cardShade` / `cardShadeClear`         | `#0B0B0C2E` / `#0B0B0C00`         | Loang tối nhẹ ở góc dưới phải của hai thẻ đó (Ink 18% → 0%) |
|                          | `reportLabel`                          | `#414C10`                         | Icon và nhãn "BÁO CÁO MỚI"     |
|                          | `notificationBadge`                    | `#D53F35`                         | Badge số trên chuông thông báo |
|                          | `urgentAlertGradientEnd`               | `#D53F35`                         | Cuối dải loang khung cảnh báo khẩn (đầu dải là `alert`) |
|                          | `videoControlBackdrop`                 | `#0B0B0C8C`                       | Nền nút tròn trên video (Ink 55%) |
|                          | `videoFlashBackdrop` / `videoInfoBackdrop` | `#0B0B0C99` / `#0B0B0CCC`     | Nền chữ chạm đúp / bảng thông tin trên video (Ink 60% / 80%) |
|                          | `videoDim`                             | `#0B0B0C59`                       | Lớp tối phủ video khi hiện điều khiển (Ink 35%) |
| Vòng đếm (thêm theo yêu cầu 2026-11-27) | `ringEntry`             | `#1E90FF`                         | Nét vòng chim về trên video (vòng chim ra dùng `primary`) |
| Nền tiêu đề tab (thêm theo yêu cầu 2026-12-05) | `headerGlow` / `headerGlowSoft` / `headerGlowClear` | `#C3FD478C` / `#C3FD4742` / `#C3FD4700` | Dải loang Lime 55% → 26% → 0% sau tiêu đề Trang trại, Cảnh báo, Nhà yến, Công việc (`components/layout/HeaderBackdrop`) |
|                          | `headerSwirl` / `headerHighlight`      | `#0B0B0C17` / `#FFFFFF66`         | Vệt cong tối (Ink 9%) / sáng (trắng 40%) trên dải loang |
|                          | `backgroundClear`                      | `#F3F3EE00`                       | Paper 0%: mép dưới nền tiêu đề hoà vào nền màn |
| Avatar chữ cái đầu (thêm theo yêu cầu 2026-12-06) | `avatarHighlight` / `avatarHighlightClear` | `#FFFFFF4D` / `#FFFFFF00` | Dải loang trắng 30% → 0% ở góc trên trái của nền Ink (`components/common/UserAvatar`, Trang chủ và trang Tài khoản) |
|                          | `avatarShadow`                         | `#0B0B0C`                         | Bóng đổ Ink dưới avatar (ngoại lệ đổ bóng ở §3.4) |
| Loại yến                 | `nestWhite` / `nestPink` / `nestBlood` | `#B5D32C` / `#89A022` / `#414C10` | Yến trắng / hồng / huyết       |

`Colors.raw`: `lime #C3FD47`, `ink #0B0B0C`, `paper #F3F3EE`, `pureWhite #FFFFFF`, `safetyOrange #FF7426`, `successLime #B5D32C`, `alertRed #D53F35`.

### 3.3 Typography

Font **Plus Jakarta Sans** (cùng web), file `.ttf` tĩnh trong `assets/fonts/` (kèm `OFL.txt`), nạp bằng `useFonts` ở `app/_layout.tsx` — splash giữ tới khi font nạp xong; nạp lỗi thì app vẫn mở bằng font hệ thống.

`FontFamily`: `regular` 400 · `medium` 500 · `semiBold` 600 · `bold` 700. Chọn nét bằng `fontFamily`, không dùng `fontWeight` — Android không tự chọn file theo độ đậm.

`Typography` (`constants/theme.ts`) — tiêu đề nét vừa, giãn chữ -2% theo ảnh mẫu:

| Variant           | Size / line-height | Nét     | Giãn chữ | Dùng cho                             |
| ----------------- | ------------------ | ------- | -------- | ------------------------------------ |
| `display`         | 48 / 52            | medium  | -0.96    | tiêu đề rất lớn đầu màn              |
| `title`           | 28 / 34            | medium  | -0.56    | tiêu đề màn, số lớn                  |
| `heading`         | 20 / 26            | medium  | -0.4     | tên mục, tên khối                    |
| `body` (mặc định) | 15 / 22            | regular | —        | nội dung                             |
| `small`           | 13 / 18            | regular | —        | mô tả, giá trị phụ (`textSecondary`) |
| `label`           | 13 / 18            | medium  | —        | nhãn nhỏ (`text`; lime chỉ trên Ink) |
| `button`          | 15 / 22            | bold    | —        | chữ trên nút                         |

Không in hoa nhãn nhỏ: dấu tiếng Việt (Ế, Ữ, Ặ) chồng nhau ở cỡ 12 (cùng quy tắc web).

**Cỡ chữ theo vai trò của chữ** (người dùng chốt 2026-11-28: tiêu đề mục trong báo cáo cỡ 12 quá nhỏ, khó nhìn). Chọn variant theo việc chữ đó làm, không theo chỗ trống còn lại; chỉ dùng các cỡ trong `Typography`, không đặt `fontSize` riêng:

| Vai trò | Variant + nét | Cỡ | Ví dụ |
| --- | --- | --- | --- |
| Tên màn | `AppHeader` (`heading`) | 20 | "Cài đặt nhà", "Chi tiết cảnh báo" |
| Tên khối trên Trang chủ, ngoài card | `HomeSection` (`heading` semiBold; `isCompact` → `body` semiBold) | 20 / 15 | "Cảnh báo chờ kết luận", "Theo dõi" |
| Tiêu đề card, **tiêu đề mục bên trong card, báo cáo, sheet chi tiết** | `body` + `weight="semiBold"` | 15 | "Gợi ý hệ số", "Trạng thái các ngày", "Cảnh báo theo loại", "Kết luận của chuyên gia", "Bằng chứng" |
| Số lớn của ô KPI, tỷ lệ nổi bật | `heading` semiBold | 20 | ô KPI ở Phân tích, % đúng ở tab Kiểm chứng |
| Nội dung, dòng số liệu (`StatRow`), mô tả | `body` (nội dung chính) hoặc `small` | 15 / 13 | dòng "Nhiệt độ trong ngưỡng 92 %" |
| Nhãn ô nhập, nhãn nhóm trường trong form, tiêu đề cố định của `TextField showsTitle` | `small` semiBold, màu `textSecondary` | 13 | "Khi dự báo 2 giờ tới", "Ngày thu", "Nhà yến" |
| Huy hiệu, chip, nhãn trạng thái, chữ trên nút nhỏ, nhãn HOA phạm vi của mục cài đặt | `small` / `label` semiBold | 13 | "Chờ quyết định", "Giả lập", "TẦNG 2" |

Quy tắc ngắn: chữ nào **mở đầu một nhóm nội dung** (người đọc dò tìm theo nó) thì là tiêu đề, dùng `body` semiBold 15; `small` semiBold 13 chỉ dành cho nhãn ô, huy hiệu, chip. Tiêu đề và nội dung bên dưới không cùng cỡ 13. Cỡ chữ nội dung (body, small, label, button) tăng 1 pt ngày 02/12/2026 cho dễ đọc; các cỡ tiêu đề giữ nguyên.

**Còn lệch, người làm màn Farm Owner sửa sau** (rà 28/11/2026; tiêu đề mục đang `small` semiBold, đổi thành `body` semiBold và bỏ màu `textSecondary` nếu có):

| File | Tiêu đề |
| --- | --- |
| `components/recommendation/RecommendationSheet.tsx` | "Đề xuất khi chấp nhận", "Bằng chứng", "Lý do từ chối" |
| `components/harvest/HarvestCycleCard.tsx` | "Kết luận mùa vụ ({role})" |
| `components/harvest/HarvestRunDetailSheet.tsx` | "Ảnh lần thu" |
| `components/health/HealthStatusSummary.tsx` | "Lý do" |
| `components/profile/ActivityDetailSheet.tsx` | "Chi tiết" |
| `components/farm/settings/CountingScheduleSection.tsx` | "Khung mặc định của nhà", "Lịch sử" (tiêu đề nhóm trong mục cài đặt — giữ khung §3.10, chỉ đổi cỡ) |

Đã theo chuẩn: tab Báo cáo của Phân tích (`HouseReportDetail`), sheet duyệt thay đổi và gợi ý hệ số của chuyên gia (`components/review/`). Nhãn form ("Ngày thu", "Sản lượng theo loại yến" ở `HarvestRunSheet`, "Khi dự báo 2 giờ tới" ở `WeatherRuleSheet`…) và huy hiệu giữ cỡ 12 là đúng.

**Không dùng `fontVariant: ['tabular-nums']`** (người dùng yêu cầu 2026-11-19): Plus Jakarta Sans có hai glyph số 1 — `one` không chân (chữ thường) và `one.tf` có chân (chữ số đều bề rộng) — nên bật `tabular-nums` làm số 1 có chân ở chỗ này, không chân ở chỗ khác. Số và chữ dùng cùng chữ số thường; cần giữ bề rộng cho số đổi liên tục thì dùng chuỗi giữ chỗ ẩn bằng chữ số rộng nhất (8, 9) như `components/farm/BirdCountStrip.tsx`. Ô nhập, nhãn trục biểu đồ cũng phải đặt `fontFamily` của Plus Jakarta (qua `Typography`), không để font hệ thống.

`<Text variant>` (`components/ui/text.tsx`) — props thêm: `weight` (ghi đè `FontFamily`), `color`, `center`.

```tsx
<Text variant="label">Thông số Zone</Text>
<Text variant="title">Zone A1</Text>
<Text variant="small" color={palette.textSecondary}>Cập nhật 2 phút trước</Text>
```

### 3.4 Bo góc, viền & khoảng cách

- Giao diện phẳng: không dùng đổ bóng; tách khối bằng nền `surface` và đường kẻ `divider`. Ngoại lệ duy nhất: thanh tab (`components/layout/BottomTabBar.tsx`) bo 2 góc trên `Radius.lg`, mép có bóng đổ nhoè (bộ lọc `FeGaussianBlur` của `react-native-svg`, màu token `divider`), viền mép trùng nền thanh (`BORDER_COLOR_TOKEN`). Ngoại lệ thứ hai (user, 06/12/2026): avatar chữ cái đầu (`components/common/UserAvatar.tsx`, Trang chủ và trang Tài khoản) có bóng đổ Ink (`avatarShadow`; Android `elevation`) cho nổi trên nền — chỉ avatar này, không cho card hay nút.
- `Radius` (theo ảnh mẫu, không còn `none`): `sm 8` (khối nhỏ bên trong card như dòng tiêu đề bảng, checkbox) · `md 16` (ô hành động nhanh, dòng danh sách, khối nhấn trong card, ô mã số) · `lg 24` (card, card tối nổi bật, sheet, hộp thoại, khối logo icon, góc thanh tab) · `full` (nút bấm, ô nhập, nút tròn icon, avatar, badge, chip).
- `BorderWidth`: `hairline 0.5` (đường kẻ chia dòng) · `regular 1` (ô nhập) · `strong 1.5` (nút outline).
- `Spacing`: `xs 4` · `sm 8` · `md 12` · `lg 16` (lề màn hình) · `xl 24` · `xxl 32`.

```tsx
tile:   { backgroundColor: palette.surface, borderRadius: Radius.lg },
button: { backgroundColor: palette.primary, borderRadius: Radius.full, paddingHorizontal: Spacing.xl },
row:    { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider },
```

### 3.5 Component primitive (`components/ui`)

Đã có: `text`, `button` (`variant` `primary` · `secondary` · `outline` (nền trắng viền `border` dày `BorderWidth.strong`, cho nút phụ đặt trên nền trắng của sheet hoặc card) · `inverse` (nền Ink chữ trắng, dùng trên khối màu như khung cảnh báo khẩn) · `link`; `size` `sm` 36 · `md` 44 · `lg` 52 (mặc định); `trailingIcon` cho mũi tên sau chữ), `card` (`tone` `default`/`inverse`; truyền `onPress` thì cả card là nút co lại khi nhấn; `style` để đổi lề, hướng hàng), `skeleton` (khối trắng đúng hình nội dung, nhấp nháy nhẹ, đứng yên khi bật Giảm chuyển động), `empty-state` (`variant` `message`: card trắng một câu xám + nút chữ tuỳ chọn, cho trạng thái rỗng và lỗi · `create`: ô "Tạo …" viền nét đứt xám, dấu + trong vòng nền `surfaceStrong`, bấm cả ô — chỉ hiện khi `canPerform` cho phép tạo), `loading-overlay` (màn chờ phủ toàn màn hình, chặn thao tác: nền Paper, vòng tải và một câu ở giữa), `toast` (thông báo nổi ngắn ở đáy: nền Paper viền `border`, chữ Ink, dấu tích Ink trong vòng nền lime; màn tự bỏ render sau vài giây), `icon-button`, `bottom-sheet` (đóng bằng chạm nền mờ, nút Back hoặc kéo thanh nắm xuống; nội dung cuộn trong bảng cao tối đa tới dưới thanh trạng thái; bàn phím mở thì `KeyboardAwareScrollView` (react-native-keyboard-controller, `mode="layout"`) thêm một khoảng đúng bằng bàn phím ở cuối nội dung nên bảng nâng lên, ô đang nhập và nút gửi nằm trên bàn phím kể cả bảng ngắn — sheet có ô nhập không tự bọc `ScrollView` riêng và đặt nút gửi ngay dưới ô; `footer` cho nút luôn thấy ở đáy bảng, chỉ dùng ở bảng không có ô nhập; ô `text-field` nhiều dòng cao tối đa 144 rồi cuộn trong ô), `pressable-scale`, `text-field` (nền `surface` bo `Radius.full` trên màn nền Paper, `isOnSurface` cho nền `surfaceStrong` khi ô nằm trong sheet hoặc card trắng — thiếu thì ô trắng trên nền trắng, không thấy khung; `showsTitle` đặt nhãn thành tiêu đề cố định trên ô; icon trái, chữ gợi ý thay nhãn, không viền — viền `text` khi đang nhập, `alert` khi lỗi; lỗi/gợi ý dưới ô, nút mắt cho mật khẩu), `code-input` (ô mã số nền `surface` bo `Radius.md`, dán và tự điền mã, rung khi mã bị từ chối), `form-message` (dòng lỗi màu `alert` / dòng thành công màu `text`), `choice-chip` (chip chọn một cao 36, `hitSlop` đủ 44; chọn nền Ink chữ trắng, chưa chọn nền `surface` trên Paper hoặc `surfaceStrong` trong card — dùng cho lọc, BẬT/TẮT, thời lượng; `analytics/ChoiceChips` là hàng cuộn ngang của nó), `switch` (nút gạt tự vẽ 52×32 `Radius.full`: bật nền `primary` lime núm Ink, tắt nền `surfaceStrong` núm trắng; `isPending` hiện vòng xoay và khoá chạm; không dùng `Switch` gốc vì mang màu hệ điều hành). `icon-button` nhận `color` (token của palette, ví dụ `palette.alert` cho nút gỡ). Dòng lỗi trong card kèm "Thử lại" dùng `components/common/RetryLine.tsx`, không viết chữ "Chạm để thử lại" bấm được. Còn lại trong bảng là quy ước khi viết. Giá trị animated (reanimated) đọc/ghi bằng `.get()` / `.set()`, không gán `.value` trong handler (luật React Compiler của eslint).

**Tab chọn sẵn khi mở màn (user, 06/12/2026):** mọi hàng tab và chip lọc (`UnderlineTabs`, `ChoiceChips`) mở ở tab đầu tiên bên trái; muốn mặc định khác thì đổi thứ tự tab cho tab đó đứng đầu. Chỉ link có `?tab=` (thông báo, lối tắt) mới mở tab khác. Tab gốc Cảnh báo, Phân tích giữ lựa chọn trong lúc mở app, không lưu xuống máy (`farmPrefsStore`). Chip khoảng thời gian (24 giờ · 7 ngày · 30 ngày, kỳ So sánh nhà) không theo luật này: mặc định là khoảng hay dùng.

| Component                   | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                    | Bo tròn hết cỡ (`Radius.full`). `variant`: `primary` (nền `primary`, chữ `onPrimary`) · `secondary` (nền `surface` trắng, không viền, chữ `text`) · `outline` (nền `surface`, viền `border` `BorderWidth.strong`, chữ `text` — nút phụ trên nền trắng) · `danger` (thao tác phá huỷ: tắt relay, xoá, đăng xuất) · `icon` (nút tròn chỉ có icon, nền `primary`) · `link` (chữ `textSecondary` gạch chân); `size`: `sm` 36 / `md` 44 / `lg` 52; `loading` → khoá nút; `disabled` → opacity 0.5. |
| `Text`                      | Xem 3.3.                                                                                                                                                                                                                                                                                                                                                                                                |
| `Icon`                      | Chỉ dùng **`phosphor-react-native`** (cùng bộ Phosphor với web Farm Owner, chạy trên `react-native-svg`). Cỡ theo thang 12 / 14 / 16 / 20 / 24 / 32, mặc định 20; `weight` mặc định `regular`, tab đang chọn `fill`; màu theo `Colors` (`text`, `textSecondary`, `primary`, `alert`), không truyền mã hex. Nút quay lại trên mọi màn là **`CaretLeftIcon`** cỡ 20, `weight="bold"`, trong nút tròn 44 của `AppHeader` — không dùng `ArrowLeftIcon`; màn mới chỉ truyền `onBack`, không tự vẽ nút quay lại.                                                                                              |
| `PressableScale`            | Pressable co lại (`scaleTo` mặc định 0.96) và bật về bằng spring (reanimated); tắt khi bật "Giảm chuyển động".                                                                                                                                                                                                                                                                                          |
| `Input`, `Checkbox`, `Chip` | Form & bộ lọc.                                                                                                                                                                                                                                                                                                                                                                                          |
| `Switch`                    | Công tắc bật/tắt (`components/ui/switch.tsx`): relay ở Màn B (`components/farm/RelayRow.tsx`) gạt là gửi lệnh ngay với thời lượng mặc định 30 phút (bơm tối đa 30 phút, BR-08), TẮT hỏi lại một lần, bật bơm khi có cảnh báo chặn thì hỏi theo 409 của backend (ENV-FR-016); controller không ONLINE thì nút vẫn hiện nhưng mờ và khoá.                                                                                                                                  |
| `Badge`                     | Nhãn mức độ / trạng thái, màu `severity*` · `status*` · `device*` từ `theme.ts`, luôn có chữ.                                                                                                                                                                                                                                                                                                           |
| `Skeleton`                  | Placeholder khi chờ dữ liệu; ẩn khỏi screen reader.                                                                                                                                                                                                                                                                                                                                                     |
| `EmptyState`                | Khung rỗng khi chưa có dữ liệu; giá trị thiếu hiện `_`.                                                                                                                                                                                                                                                                                                                                                 |
| `ConfirmDialog`             | Xác nhận trước thao tác phá huỷ; nút xác nhận khoá trong lúc request chạy.                                                                                                                                                                                                                                                                                                                              |

**Vùng an toàn (tai thỏ, Dynamic Island, thanh Home):** không viết `paddingTop`/`marginTop` cứng và không dùng header gốc của router (Stack và Tabs đều `headerShown: false`). Mọi màn bắt đầu bằng `AppHeader` (`components/layout/AppHeader.tsx`): tự cộng `useSafeAreaInsets().top`, thanh cao 52 dưới vùng an toàn, lề ngang 16; `title` căn trái ở tab, có `onBack` thì nút tròn trắng (`surface`) bên trái (`accessibilityLabel="Quay lại"`) và tiêu đề căn giữa; `right` cho nút thao tác; màn nền tối truyền `backgroundColor`/`foregroundColor`. Màn chi tiết cộng `insets.bottom` vào nội dung cuối; thanh tab cao 60 + `insets.bottom`.

Layout: `AppHeader` (đã có), `BottomTabBar` (đã có, `components/layout/BottomTabBar.tsx`) — thanh tab tự vẽ dùng chung mọi role, truyền vào `Tabs` qua `tabBar`. Thanh tab không có số (user, 01/12/2026): số việc nằm trên chip farm, chip nhà (`ChoiceChip` prop `count`, ô cam) và trong chuông.

**Thanh tab đã chốt (2026-10-30) — không tự ý sửa.** Không đổi màu, hình dạng hay bố cục thanh tab: nền trắng dính đáy, có bướu quanh nút tròn giữa lime, tab chọn chỉ icon đặc và chữ màu Ink (không vòng nền, đổi 2026-10-31), bấm chuyển ngay không hiệu ứng, cùng các số trong "bảng chỉnh" đầu file. Chỉ sửa khi người dùng yêu cầu rõ thay đổi thanh tab. Thanh tab hiện tại:

- Tab dựng từ `ROLE_TABS`; route không thuộc role bị ẩn bằng `hidden`.
- Nền trắng (`surface`) vẽ bằng `react-native-svg`: bo 2 góc trên, bóng đổ nhoè (`SHADOW_BLUR`, `SHADOW_OFFSET_Y`, màu `divider`), viền mép `BORDER_COLOR_TOKEN`, có bướu nhô quanh nút nổi.
- Tab có `isFeatured: true` (mỗi role tối đa một; hiện mọi role đều là tab Cảnh báo) thành nút tròn 60 nổi lên, nền `primary` (lime), icon `onPrimary` 32; nhãn thẳng hàng các tab khác. Role không có tab nổi thì mép thẳng.
- Tab đang chọn: icon `fill` + icon và chữ màu `tabIconSelected` (Ink), không vòng nền (đổi 2026-10-31); mọi role dùng chung một mẫu này — Domain Expert có cùng 5 tab và nút nổi Cảnh báo như Farm Owner, bỏ kiểu "không nút nổi, vòng nền lime" của 14/11 (người dùng yêu cầu 2026-11-27); tab chưa chọn màu `tabIconDefault` (riêng nút nổi luôn icon `fill`, không đổi khi chọn); badge số nền `primary` viền `surface`.
- Chỉ bốn màn ẩn thanh tab để nội dung chiếm cả màn: chi tiết nhà yến `(tabs)/farms/[houseId]`, Cài đặt nhà `(tabs)/farms/[houseId]/settings`, Thông tin nhà `(tabs)/farms/[houseId]/info` (yêu cầu của Len — chủ phần mobile Farm Owner — 2026-11-03) và Hoạt động chuyên gia `(tabs)/profile/expert-activity` (06/12/2026); danh sách `ROUTES_WITHOUT_TAB_BAR` trong `BottomTabBar.tsx`, so cả đường dẫn từ `useSegments()`. Bốn màn đó chừa đáy bằng vùng an toàn (`insets.bottom`), không cộng `TAB_BAR_OVERLAP`; màn khác (kể cả Cài đặt farm, Tạo farm) giữ thanh tab. Badge tab Cảnh báo đồng bộ ở `(tabs)/_layout.tsx` (`useSyncAlertBadge`), không trong thanh tab.
- Tab dùng `Pressable` thường, **không** `PressableScale`: bấm là chuyển ngay, không có hiệu ứng nhấn.
- Thanh kéo lên đè đáy màn một khoảng `TAB_BAR_OVERLAP` (đủ chứa nút nổi, bướu và phần nhoè của bóng): màn tab có nội dung cuộn phải chừa thêm `TAB_BAR_OVERLAP` ở đáy.
- Màn con như `profile/members` nằm trong thư mục của tab cha nên tab cha vẫn sáng. Màn không thuộc tab nào (chuông `notifications/`, `alert/[alertId]`) đặt ở stack gốc `app/`: thanh tab tự ẩn và không tab nào giữ lại màn đó khi chuyển tab.

### 3.6 Animation & tương tác

- `react-native-reanimated` 4 + `react-native-worklets` (đi kèm Expo SDK 58): gọi hàm JS từ worklet bằng `scheduleOnRN` (không dùng `runOnJS` đã bị bỏ); vào màn dùng `FadeInDown` / `FadeInUp`; nhấn dùng spring qua `PressableScale` (`components/ui/pressable-scale.tsx`).
- Stack chuyển màn `slide_from_right`; Tabs `shift`.
- Không vuốt từ mép màn để quay lại (user, 02/12/2026): mọi Stack (`app/_layout.tsx`, `(auth)`, `(tabs)/farms`, `(tabs)/profile`) đặt `gestureEnabled: false`, chỉ nút ‹ của `AppHeader` quay lại. Nút / cử chỉ back hệ thống của Android vẫn quay lại như cũ (`useReturnBack` xử lý `returnTo`).
- Tôn trọng "Giảm chuyển động" của hệ điều hành: animation dùng `.reduceMotion(ReduceMotion.System)` hoặc kiểm tra `useReducedMotion()`.
- Số đo realtime (nhiệt độ, độ ẩm, NH3/CO2) cập nhật tại chỗ, không chạy animation mỗi lần có giá trị mới.
- Rung nhẹ (`expo-haptics`) chỉ cho hành động có hậu quả: bật/tắt relay, xác nhận cảnh báo.
- Ảnh dùng `expo-image`.
- **Splash** (`components/layout/AnimatedSplash.tsx`, gắn ở `app/_layout.tsx`): splash gốc chỉ là màn trắng (ảnh `splash-blank.png` trong suốt — Android 12+ luôn cắt icon splash gốc thành hình tròn nên không dùng icon ở đây) → splash JS: cụm icon khối vuông 88 (bo `Radius.lg` 24) + logo chữ rộng 200, cách nhau `Spacing.lg` 16, căn giữa tuyệt đối trên nền loang từ trên xuống (lime `primary` `#C3FD47` ở mép trên nhạt dần thành trắng `surface` `#FFFFFF` ở khoảng giữa màn, `expo-linear-gradient`), không có dòng chữ phụ → nạp xong font/phiên đăng nhập, giữ tối thiểu 0.5s rồi mờ dần 0.6s để lộ màn auth. Splash gốc vẫn trắng (Android/iOS không vẽ được nền loang ở splash gốc) nên lớp loang hiện khi splash JS lên; app dựng bên dưới ngay khi nạp xong; "Giảm chuyển động" bật thì bỏ qua hiệu ứng mờ.

### 3.7 Accessibility

- Nút icon-only phải có `accessibilityLabel` (tiếng Việt) và vùng chạm tối thiểu 44×44 pt / 48×48 dp (thêm `hitSlop` nếu icon nhỏ hơn).
- `Button` set `accessibilityRole="button"` + `accessibilityState={{ disabled, busy }}` (`busy` khi đang gửi request); tab bar tự viết dùng `accessibilityRole="tab"` + `selected`.
- Trạng thái không chỉ báo bằng màu: badge mức độ, chấm trạng thái thiết bị, trạng thái cảnh báo luôn kèm chữ.
- Số đo đọc kèm tên và đơn vị qua `accessibilityLabel` ("Nhiệt độ 28 độ C").
- Phần trang trí (skeleton, icon minh hoạ) ẩn khỏi screen reader bằng `accessibilityElementsHidden` + `importantForAccessibility="no-hide-descendants"`; khối đang tải có `accessibilityLabel="Đang tải"`.
- Không tắt `allowFontScaling`; bố cục phải chịu được cỡ chữ hệ thống lớn.
- Tương phản chữ mục tiêu 4.5:1 (chữ ≥ 18pt hoặc đậm ≥ 14pt: 3:1). `textSecondary` là Ink mờ 55% (`#0B0B0C8C`), trên nền Paper trông như `#737372` (khoảng 4.2:1), trên card trắng như `#797979` (khoảng 4.4:1) — chỉ dùng cho chữ phụ, không dùng cho nội dung chính.

### 3.8 Quy ước code

**Đặt tên file và thư mục** (cùng quy ước với web, `frontend/FE_Design_Claude.md` 12.9):

| Loại          | Đặt ở                                                 | Tên file                                           | Ví dụ                                                                  |
| ------------- | ----------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------- |
| Route         | `src/app/`                                            | theo URL, chữ thường; export default `<Tên>Screen` | `login.tsx` → `LoginScreen` · `zone/[zoneId].tsx` → `ZoneDetailScreen` |
| Component     | `src/components/<layout\|common\|nghiệp vụ>/`         | PascalCase, trùng tên hàm export                   | `ZoneCard.tsx` · `BottomTabBar.tsx` · `AnimatedSplash.tsx`             |
| Primitive     | `src/components/ui/`                                  | kebab-case                                         | `pressable-scale.tsx` · `status-badge.tsx`                             |
| Hook          | `src/hooks/<nghiệp vụ>/`                              | `use<Việc>.ts`, một hook một file                  | `hooks/farm/useFarmDetail.ts` · `hooks/auth/useLogin.ts`               |
| API           | `src/services/api/`                                   | `<resource>.api.ts`, export `<resource>Api`        | `farm.api.ts` → `farmApi`                                              |
| Socket / push | `src/services/socket/` · `src/services/notification/` | camelCase theo vai trò                             | `socketClient.ts` · `pushNotification.ts`                              |
| Store         | `src/stores/`                                         | `<tên>Store.ts`, export `use<Tên>Store`            | `authStore.ts` → `useAuthStore`                                        |
| Kiểu dữ liệu  | `src/types/`                                          | `<module>.types.ts`, gom ở `index.ts`              | `alert.types.ts` · `birdCount.types.ts`                                |
| Hằng số       | `src/constants/`                                      | camelCase theo nội dung                            | `theme.ts` · `apiEndpoints.ts`                                         |
| Hàm thuần     | `src/utils/`                                          | `<chủ đề>.utils.ts`                                | `date.utils.ts` · `validation.utils.ts`                                |
| Thư mục       | —                                                     | kebab-case khi nhiều từ                            | `bird-count/`                                                          |

- **Không viết tắt**: tên biến, tham số, hàm viết đủ (`response`, `state`, `alert`, `accessToken` — không `res`, `s`, `a`, `tk`). Tên trường trùng backend (`temp_min`, `full_name`) giữ nguyên vì là hợp đồng API.
- Không tạo barrel `index.ts` (trừ `src/types/index.ts`) — import thẳng file: `@/hooks/farm/useFarms`, `@/stores/authStore`.
- Import qua alias `@/…` (code trong `src/`) và `@/assets/…` (ảnh, font), không dùng `../`.
- Màu lấy từ `Colors` trong `constants/theme.ts`, không viết mã hex trong màn hình.
- Comment ngắn, tiếng Việt, chỉ giải thích "tại sao".
- Đường tắt có giới hạn ghi `// shortcut: <giới hạn>, <khi nào nâng cấp>`.

### 3.9 Mẫu màn hình tối giản

Dùng hook có sẵn `useFarms`; `Text`, `Button` đã có, `Skeleton`, `EmptyState` sẽ viết theo 3.5.

```tsx
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { useFarms } from "@/hooks/farm/useFarms";
import { usePalette } from "@/hooks/theme/usePalette";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import { BorderWidth, Radius, Spacing } from "@/constants/theme";

export default function FarmsScreen() {
  const palette = usePalette();
  const { data, isLoading, isError, refetch } = useFarms();
  const farms = data?.data ?? [];

  if (isLoading) return <Skeleton height={64} />;
  if (isError)
    return (
      <EmptyState
        title="Không tải được danh sách trang trại"
        actionLabel="Thử lại"
        onAction={refetch}
      />
    );

  return (
    <FlatList
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      data={farms}
      keyExtractor={(farm) => farm._id}
      ListHeaderComponent={<Text variant="title">Trang trại</Text>}
      ListEmptyComponent={<EmptyState title="Chưa có trang trại" />}
      renderItem={({ item: farm }) => (
        <Pressable
          style={[styles.row, { borderBottomColor: palette.divider }]}
          onPress={() => router.push(`/farm/${farm._id}`)}
        >
          <Text variant="heading">{farm.name}</Text>
          <Text variant="small" color={palette.textSecondary}>
            {farm.address}
          </Text>
        </Pressable>
      )}
      ListFooterComponent={
        <View style={[styles.footer, { backgroundColor: palette.surface }]}>
          <Button
            variant="primary"
            label="Xem cảnh báo"
            onPress={() => router.push("/alerts")}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.md },
  row: {
    paddingVertical: Spacing.md,
    gap: Spacing.xs,
    borderBottomWidth: BorderWidth.hairline,
  },
  footer: { padding: Spacing.lg, borderRadius: Radius.lg },
});
```

### 3.10 Trang cài đặt: sửa từng mục, khung theo ảnh mẫu

Áp dụng cho Cài đặt nhà, Thông tin nhà, Cài đặt farm và Tạo farm (Len chốt 2026-11-01, kèm ảnh mẫu dạng hoá đơn):

- **Sửa từng mục, không sửa hàng loạt.** Trang gồm các mục thu gọn; bấm mục thì sổ ra **chỉ để xem**. Nút **"Sửa"** ở góc trên phải của mục đang mở (chỉ hiện khi `canPerform` cho phép). Bấm "Sửa" thì riêng mục đó nhập được; ngay dưới là thanh đen **Cập nhật** (một chữ lime căn giữa; chỉ gửi đúng mục đó, một request) và nút chữ **Huỷ**. Nút khoá khi chưa đổi gì, đang gửi, hoặc có ô lỗi (lỗi hiện ngay dưới dòng).
- **Mỗi lúc chỉ một mục được sửa** (`hooks/farm/useSingleSectionEdit.ts`). Sửa dở mà bấm "Sửa" mục khác, thu mục, đổi tab tầng hay rời trang (`usePreventRemove`) thì hỏi "Bỏ thay đổi chưa lưu?". Lưu xong: mục về chế độ xem, toast "Đã lưu…". Mục đang sửa không thu lại khi chạm đầu mục (thoát bằng "Huỷ"): chạm ra ngoài để đóng bàn phím từng trúng đầu mục, tắt chế độ sửa và mất nút "Cập nhật".
- **Bàn phím:** trang có ô nhập đặt `components/common/FormKeyboardToolbar` sau `KeyboardAwareScrollView` và truyền `bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}`: thanh ‹ › chuyển ô và "Xong" đóng bàn phím (bàn phím số của iOS không có phím đóng), ô đang nhập luôn nằm trên thanh.
- **Khung một mục** (`components/farm/settings/SettingsSection.tsx`), từ trên xuống: ô icon nền lime + tên mục và dòng phụ · nhãn phạm vi viết HOA giãn chữ ở góc phải (TẦNG 2, NHÀ, TRANG TRẠI) và nút "Sửa" dưới nhãn · đường kẻ · lưới thông tin 2 cột (`SettingsMetaGrid`) · bảng có dòng tiêu đề nền Paper, cột số căn phải (`SettingsTable`); mục mà bảng nhiều cột quá chật (lịch đếm, luật bù thời tiết) dùng danh sách hai dòng `SettingsList` + `SettingsListRow` (dòng chính: tên và chữ đậm bên phải; dòng phụ xám) · thanh đen nền Ink chữ lime (`SettingsActionBar`: **luôn một dòng chữ căn giữa, không chia hai bên** — người dùng yêu cầu 2026-11-19; chế độ xem là "nhãn trắng + giá trị lime" liền nhau, nút là một chữ lime như "Cập nhật", "Đăng ký thiết bị"; form tạo farm / nhà / tầng dùng cùng khung đó với chữ "Tạo mới" kèm Huỷ, qua `SettingsEditActions`) · chân card: câu ai sửa được bên trái, ô vuông icon 32 bên phải (`SettingsTileButton`: quét QR, lấy vị trí, đặt lại mặc định).
- **Chỉ trường có thật** trong api-spec; khoảng hợp lệ lấy từ schema api-spec và `THRESHOLD_LIMITS` của backend (`utils/settingsValidation.utils.ts`), không tự đặt. Thao tác chưa có API thì hiện `ComingSoonAction` ("Sắp có"), không giả lập.
- **Tên và số tầng** (Len chốt 10/11/2026 — backend chưa kiểm, mobile chặn phía app, đề xuất cho Kiệt ở `todo-review2` G-16): tên farm / nhà / khu vực tối đa `NAME_MAX_LENGTH` = 50 ký tự (ô nhập dừng ở ký tự 50); tên nhà không trùng trong cùng farm, tên khu vực không trùng trong cùng nhà (khác farm, khác nhà thì được) — so sau khi bỏ khoảng trắng thừa và hoa thường, dấu tiếng Việt vẫn tính (`validateName`, `normalizeName`); số tầng của nhà 1–10 (`HOUSE_FLOOR_RULE`), tầng của khu vực từ 1 tới số tầng của nhà (`getZoneFloorRule`). Chip chọn khu vực / nhà hiện tối đa 30 ký tự rồi "…" (`CHIP_LABEL_MAX_LENGTH` trong `ui/choice-chip`), trình đọc màn hình vẫn đọc đủ tên.
- **Mở thẳng một mục:** các nút "Chỉnh…" ở màn khác (Phân tích, ngày lệch, thông báo luật thời tiết, Việc chờ chuyên gia) mở `[houseId]/settings?section=<thresholds|fuzzy|detection|bird-count|stage|weather|counting-schedule|health-levels>&zoneId=…&edit=1` (mục của cả nhà bỏ `zoneId`; loại mục ở `utils/settingsSection.utils.ts`). Trang mở đúng Zone (không có `zoneId` thì Zone xem lần trước), sổ sẵn mục đó, cuộn tới mục; `edit=1` chỉ mở chế độ sửa khi `canPerform` cho phép. Mục giai đoạn nhà nằm ở Thông tin nhà (`[houseId]/info`: thông tin, giai đoạn, vị trí, khu vực), không có link mở thẳng.
- **Không bịa:** mọi số ở khối xem nhanh và trang cài đặt lấy đúng từ backend (`formatStoredNumber` giữ phần lẻ); thứ backend chưa có (sửa tên / xoá nhà và tầng) hiện "Sắp có". Mục người xem không được sửa ghi "Bạn chỉ xem mục này"; chủ trại trên farm có chuyên gia chỉ xem, chân mục ghi "Chuyên gia của farm chỉnh mục này" (`useParameterEditAccess` — BR-22, G-42).
- **Mã kích hoạt** trên nhãn thiết bị chỉ nằm trong ô nhập và đi một lần tới API: không lưu store, không ghi log; mutation đăng ký đặt `gcTime: 0`; sheet dựng lại (key mới) mỗi lần mở.
- Chỉ dùng token sẵn có (`surface`, `surfaceStrong`, `divider`, `inverse`, `onInverse`, `primary`, `text`, `textSecondary`, `alert`); nhãn HOA là `small` + `textTransform: 'uppercase'` + `letterSpacing` trong style của component, không thêm variant.
