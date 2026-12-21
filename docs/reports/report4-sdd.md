# Report 4 – Software Design Description (SDD)

**SwiftletCare: An Automated Environmental Control and Multi-Modal Health Monitoring System for Swiftlet Farming**

| Field | Value |
| --- | --- |
| Project code | FA26SE158 |
| Course | SEP490 – Capstone Project, FA26 |
| Team | Nguyễn Chí Bảo (Leader), Trần Minh Kiệt, Nguyễn Vũ Len, Nguyễn Thị Yến Nhi, Thái Minh Tuấn |
| Supervisor | Nguyễn Văn Chiến, Trương Long |
| Document version | 2.7.13 (Review 2, final scope) |
| Date | 19/12/2026 |
| Requirements baseline | Report 3 – SRS 4.7.0 (`docs/reports/report3-srs.md`) |
| Repository | `https://github.com/NBao261/SwiftletCare_KLTN/tree/review-2` |

All diagrams in this document are written in Mermaid and kept in the repository with the text. The API contract is `docs/api/api-spec.yaml` (OpenAPI 3.0, served at `/api-docs`); the database script is `docs/database/init.mongo.js`.

---

## Contents

1. Introduction
2. System Overview
3. Technology Declaration
4. Key Design Decisions
5. Component Design
6. Data Design
7. Interface Design
8. State Machine Diagrams
9. Activity Diagrams
10. Security Design
11. Deployment and Operations
12. Revision History

---

## 1. Introduction

### 1.1 Purpose

This document describes how SwiftletCare realises the requirements of Report 3: the components and the data flows between them, the technologies and environments, the database design and script, the lifecycles of the main entities and the business flows of every main workflow. Requirement IDs (`ENV-FR-010`, `BR-19`, `MF-01`…) refer to Report 3.

It describes the design that the system is built to, not the progress of the code. Where the code of the tagged repository still differs from this design, the difference is listed once, in Project Tracking (Section 6, "Gaps"), with its owner and plan.

### 1.2 Scope

The design covers the five modules of the repository:

| Module | Folder | Role |
| --- | --- | --- |
| Firmware | `firmware/` | ESP32 edge controller of one zone: sensing, filtering, fuzzy control, self-diagnosis, offline buffer, MQTT |
| AI pipeline | `ai-pipeline/` | Bird counting at the entrance of a house: detection, tracking, ring counting, annotated stream |
| Backend | `backend/` | REST API, MQTT ingestion, alert engine, background jobs, WebSocket, notifications |
| Web | `frontend/` | Dashboard and web console for all roles (PWA) |
| Mobile | `mobile/` | Mobile application for the Farm Owner, the Farm Technician (main client of the technician) and the Domain Expert |
| Device simulator | `simulator/` | Test tool: many simulated controllers and cameras over MQTT for the load tests and the demonstration of several houses (SYSTEM-FR-004) |

---

## 2. System Overview

### 2.1 Architecture

```mermaid
flowchart LR
  subgraph HOUSE[Swiftlet house]
    direction TB
    subgraph ZONE[Zone - one floor]
      S[5 RS485 sensors<br/>temp-humidity, light,<br/>NH3, CO2, noise]
      ESP[ESP32 controller<br/>firmware]
      R[4-channel relay<br/>misting, speaker, fan]
      SPK[DFPlayer + amplifier<br/>+ speaker]
      CT[Shunt resistors<br/>misting, fan]
      S -- Modbus RTU --> ESP
      ESP -- GPIO --> R
      ESP -- UART --> SPK
      R --- CT
      CT -- ADS1115 I2C --> ESP
    end
    CAM[IP camera at entrance<br/>IR night vision, RTSP]
  end
  AINODE[AI node - spare PC at a<br/>member's home<br/>motion tracking + YOLO, ring counter]
  subgraph CLOUD[Cloud server - Docker]
    direction TB
    EMQX[(EMQX<br/>MQTT broker)]
    API[Backend<br/>Express API + MQTT client<br/>+ Socket.io + jobs]
    DB[(MongoDB)]
    MINIO[(MinIO<br/>object storage)]
    MTX[MediaMTX<br/>video server]
  end
  WEB[Web app / PWA<br/>React]
  MOB[Mobile app<br/>Expo / React Native]
  TG[[Telegram Bot API]]
  FCM[[Firebase Cloud<br/>Messaging]]
  NTP[[NTP pool]]
  WX[[Open-Meteo<br/>weather API]]
  MAIL[[SMTP e-mail<br/>provider]]
  SIM[Device simulator<br/>test tool]

  ESP <-- MQTT over TLS<br/>own device topics --> EMQX
  CAM -- RTSP over the Internet<br/>static IP, forwarded port --> AINODE
  AINODE -- counts, heartbeat<br/>own device topics --> EMQX
  EMQX -- counting ring --> AINODE
  AINODE -- annotated + raw video --> MTX
  EMQX <--> API
  API <--> DB
  API <--> MINIO
  MTX -- auth request --> API
  API <-- REST + WebSocket --> WEB
  API <-- REST + WebSocket --> MOB
  MTX -- WebRTC / HLS --> WEB
  MTX -- WebRTC / HLS --> MOB
  API -- alert messages --> TG
  API -- push --> FCM
  API -- invitations, reset codes,<br/>temporary passwords --> MAIL
  ESP -- time sync --> NTP
  API -- hourly, farm coordinates --> WX
  WX -- weather and forecast --> API
  SIM -. simulated telemetry, heartbeats, counts .-> EMQX
  MOB -. scans label and floor QR codes,<br/>Wi-Fi setup in AP mode .-> ESP
```

Redis is started by `docker-compose.yml` but no module uses it yet (reserved); it is therefore not part of the architecture.

### 2.2 Main Data Flows

| # | Flow | Path | Notes |
| --- | --- | --- | --- |
| DF-1 | Telemetry | Sensors → ESP32 (1 Hz, filtered) → MQTT `swiftletcare/dev/{deviceId}/telemetry` (QoS 0) → backend → MongoDB (1 sample / 10 s) and Socket.io `TELEMETRY_UPDATE` | While the broker is unreachable the ESP32 buffers 1 sample / 10 s in flash and uploads it on `…/telemetry/buffered` (QoS 1); a sample leaves the flash only after its PUBACK (ENV-FR-024) |
| DF-2 | Control | ESP32 decides every 10 s locally (fuzzy) → relays → `…/relay/status` → backend → `RELAY_UPDATE` | The cloud never closes the control loop (C-1) |
| DF-3 | Configuration | User changes thresholds / coefficients / detection parameters → backend validates, stores with history and raises the zone's configuration version → full configuration published retained on `…/{deviceId}/config` of every controller of the zone → ESP32 clamps, stores in NVS, reports the applied version in its heartbeat | A controller that reconnects receives the retained configuration at once (ENV-FR-027) |
| DF-4 | Device alerts | ESP32 detects misting without humidity rise, speaker failure, sensor/bus fault, noise anomaly, unexpected restart → MQTT `…/alert` (QoS 1, event ID) → `createAlert()` → `ALERT_NEW`, Telegram, push, in-app inbox | An alert raised offline waits in NVS until its PUBACK; the backend counts an event ID once (ALERT-FR-008) |
| DF-5 | Backend-raised alerts | Telemetry ingestion with dwell time (`THRESHOLD_BREACH`, BR-34); jobs: offline (10 s), sensor anomaly and forecast (10 min), return rate (daily) → `createAlert()` | Inferred types stay MEDIUM/LOW and go to the expert's queue |
| DF-6 | Bird counts | Camera RTSP → AI node → MQTT `swiftletcare/dev/{deviceId}/vision/bird-count` (session every 30 s, 5-minute buckets, QoS 1) → backend resolves the camera's house → `BIRD_COUNT_UPDATE` | Counts belong to the house (Report 3 §2.8) |
| DF-7 | Live video | AI node publishes annotated stream to MediaMTX → viewer gets a 60-second token from the API → MediaMTX asks `POST /internal/stream-auth` → WebRTC (web) or HLS (mobile) | Video never passes through the backend; the same stream is recorded for replay (DF-20) |
| DF-8 | Expert loop | Daily, weekly and monthly house health reports and inferred alerts → expert verdict, tuning, conclusion → notifications to the Farm Owner | EXPERT-FR-003…011 |
| DF-9 | Device setup | Administrator adds the device to the stock (label and broker credential issued) → device flashed with its ID and credential → Farm Owner, or the Farm Technician of the house, scans the label and the floor code in the mobile app → `POST /devices/sensor-nodes/register` (device `PENDING`) → Wi-Fi entered in AP mode → first heartbeat on the device's own topics → backend sets `ONLINE` and publishes the zone's configuration retained → heartbeat reports the configuration version → app shows "configuration applied" | Nothing about the farm is typed on or stored in the device (FARM-FR-003c); a move only changes the zone in the database and republishes the configuration, online or offline |
| DF-10 | Daily health assessment (MF-06) | After the evening return-rate check: per house, environment in range (telemetry of each zone), air-quality hours and noise episodes (alerts, dismissed ones excluded), return-rate drop (counts), completeness per source and the day's rain → levels of the house (BR-28) → status with reasons (BR-29, 30) → `househealthdays` (current status) → daily report → in-app notification → each assessor rates the day before seeing the status; the status shown is stored with the rating (BR-31) | Late data and later verdicts recompute the current status only; weekly and monthly reports aggregate the stored days; the field evaluation reads the snapshots (ANALYTICS-FR-014) |
| DF-11 | Weather | Hourly job → Open-Meteo by farm coordinates → `weatherobservations` → charts and DF-10 | Only coordinates leave the system; used only by BR-30 and for display (C-6). The current sky (sunny or rainy, ANALYTICS-FR-013) is read on request from the same API and kept for 10 minutes per place; it is shown, never stored or used to decide |
| DF-12 | Weather compensation | Hourly job (minute 10, its own Open-Meteo request) → forecast of the next 2 h × active rules of the house (ENV-FR-030) → offset and expiry (BR-38) → retained `…/{deviceId}/compensation` of every controller of the house → controller adds it to the misting demand | 0 after the expiry or 2 h offline; never ventilation (C-6) |
| DF-13 | Routing, escalation and Work Orders | `createAlert()` → recipients by the house's technician on duty (ALERT-FR-017) → escalation check every 15 s → Farm Owners after `escalation_min`; an alert of BR-39 opens a Work Order → technician's record → recovery check every 15 s (BR-41) → `AWAITING_APPROVAL` → Farm Owner closes | An escalation reaches the Farm Owners by push and Telegram; a new, reopened, reassigned, unstarted or awaiting-approval Work Order reaches its people as an in-app notification (`NOTIFICATION_NEW` to `user:<id>`); MTTA/MTTR from the timestamps |
| DF-14 | Preventive maintenance | Relay state, confirmed by the load current where measured → run hours and switch counts per load (BR-45) → hourly due check of the plans → `MAINTENANCE_DUE` + preventive Work Order → technician's checklist → counter reset | Calendar plans checked daily at 07:00 |
| DF-15 | Recommendations | Daily job after the daily assessment → active rules per house (BR-42) → recommendation with its evidence → Farm Owner accepts (Work Order or review item) or rejects → effect job 7 days after acceptance | Rule statistics for the Domain Expert |
| DF-16 | Harvest cycles | Farm Technician enters a harvest (`DRAFT`) → Farm Owner confirms → cycle of the zone closed with yield, comparisons and the health of the cycle (BR-43) → expert's season conclusion | Cycles opened at the first controller of a zone |
| DF-17 | Simulator | `simulator/` registers N devices in the stock and publishes like real devices on their own topics | Flag `simulated` on the device record, shown on every screen |
| DF-18 | Installation (MF-09) | Farm Owner's plan → `installationplans` `SUBMITTED` → Administrator allocates stock entries, reserved for the house → receipt by label scan in the mobile app → one installation Work Order per device → registration from the Work Order (DF-9) → commissioning check every 15 s: online, configuration applied, every reading for 10 min (BR-47) → `AWAITING_APPROVAL` → Farm Owner approves → device commissioned, plan `COMMISSIONED` with its last device | A missing, defective or damaged device goes back to the Administrator as a replacement request (OPS-FR-011) |
| DF-19 | Relay log and switching review | `…/relay/status` → `relayStatus.handler` → `relayEvent.service`: one `relayevents` row per relay change, its cause from the latest telemetry sample, the open override and the open alerts (ENV-FR-031) → relay log of the zone; daily job → switches, short cycles and causes per relay (BR-48) → over the budget: `tuningSuggestion` with the switch count (BR-06) → `coefficientproposals`; verdicts, on-site checks and Work Order outcomes → false-alert count (BR-49) → `parameterreviews` proposal | Nothing is applied without the expert (EXPERT-FR-011, 023); a change made while the controller is offline is not logged |
| DF-20 | Session recordings | MediaMTX records each `cam-{deviceId}` stream as it arrives, in 10-minute fMP4 segments on the recordings volume → `sessionRecording` job every 10 min removes the closed segments that overlap no session window of the house and moves the others to the object storage (`recordings/cam-{deviceId}/{Vietnam date}/{start ms}-{end ms}.mp4`, the true end read from the MediaMTX playback server `/list` with action `playback`), then deletes them from the volume; the oldest left on the volume are removed while it has less than 10 GB free → the storage removes pieces after 16 days by a lifecycle rule → `GET /devices/camera-nodes/{id}/recordings` lists the sessions of a day with their gaps and the pieces with links signed for 1 h → fMP4 from the storage to the web and mobile players | No second encoding and nothing new on the AI node; video never passes through the backend, and viewers download from the storage, not the VPS (VISION-FR-021, BR-36) |

---

## 3. Technology Declaration

### 3.1 Third-Party Services

| Service | Purpose | Data sent |
| --- | --- | --- |
| Telegram Bot API | Out-of-app alert channel (ALERT-FR-013) | Chat ID of the linked user, alert title, message, farm and zone names |
| Firebase Cloud Messaging | Mobile push notifications (ALERT-FR-002) | Device token, alert title and message |
| Open-Meteo | Weather context: hourly outdoor temperature, humidity, rainfall and the current sky, sunny or rainy (ANALYTICS-FR-013), and the forecast of the next hours for the weather compensation (ENV-FR-028, BR-38) | Latitude and longitude of the farm only. Free API for non-commercial use, no key; data under CC BY 4.0, credited on the screens that show weather |
| Vietmap (map tiles, OpenStreetMap tiles when the web build has no Vietmap key) and Photon (komoot, address suggestions on OpenStreetMap data) | Map on the farm form, where the Farm Owner clicks or drags a pin onto the farm to set its coordinates (FARM-FR-001), and address suggestions while typing; picking one fills the address and places the pin near it | From the browser only: the tiles of the area in view, and the typed address (from 3 characters, 400 ms after the last key); tiles credited on the map (© VIETMAP, or © OpenStreetMap contributors, ODbL); suggestion data © OpenStreetMap contributors. Nominatim is not used: its policy forbids suggestions while typing |
| NTP (`time.google.com`, `time.cloudflare.com`, `pool.ntp.org`, the next one asked when one does not answer) | Clock of the ESP32 for the speaker schedule, the hourly noise baseline and command freshness (BR-35) | Time request only, no user data, to every server |
| SMTP e-mail provider | Invitation links, temporary passwords and password-reset codes | E-mail address, link or one-time code |
| Roboflow | Annotation of the training images: draft labels from motion tracks are uploaded and corrected by hand | Frames extracted from the team's own entrance clips (masked, no people, no personal data) |
| Google Colab | Training the detection model (Ultralytics) and exporting it to ONNX | The labelled dataset |

Self-hosted components (no data leaves the installation's servers): EMQX, MongoDB, MinIO, MediaMTX. Staging is the one exception: MinIO images are no longer published, so uploaded files (audio tracks, Work Order and harvest photos, firmware images) are kept in a private Cloudflare R2 bucket reached through the same S3 client, and the database is a MongoDB Atlas cluster (AWS Singapore, daily snapshots, access list limited to the VPS address, one user with `readWrite` on the application database) instead of a container (Section 3.4).

### 3.2 Development Technologies

| Layer | Technology | Version (from the repository) |
| --- | --- | --- |
| Firmware | ESP32 (ESP32-WROOM-32D), Arduino framework on FreeRTOS, PlatformIO `espressif32` | Arduino-ESP32 core 2.0.17; firmware 2.0.0 |
| Firmware libraries | ESP-IDF MQTT client `esp-mqtt` (`mqtt_client.h`, shipped with the Arduino-ESP32 core: QoS 1 publish, TLS with a CA certificate, persistent session), ArduinoJson, ModbusMaster, DFRobotDFPlayerMini, ElegantOTA, Adafruit ADS1X15 for the load-current shunts | core 2.0.17, ^7.0, ^2.0.1, ^1.0.6, ^3.1; ADS1X15 pinned when it is added |
| Controller board | Team-designed PCB: ESP32, RS485 transceiver, relay drivers, ADS1115 16-bit ADC reading two 0.1 Ω low-side shunt resistors on the 5 V misting and 12 V fan outputs, which the board switches for the team's DC demo loads (no mains on the board) | Not built yet (gap G-13, Iteration 3); the prototype uses an ESP32-WROOM-32D with a 4-channel relay module (`docs/hardware/BOM.md`) |
| AI pipeline | Python, OpenCV (motion tracking), NumPy, ONNX Runtime, supervision (ByteTrack, fallback mode), paho-mqtt, PyYAML, loguru; detection model YOLOv8n or YOLO11n, whichever has the lower counting error at the camera's frame rate on the team's own test days, exported to ONNX (one class, trained on Colab; `torch`/`ultralytics` are not runtime dependencies) | Python 3.11–3.12; opencv-python ≥ 4.14 < 5; numpy ≥ 1.26 < 3; onnxruntime 1.30; supervision 0.30; paho-mqtt 2.x |
| Backend | Node.js, TypeScript, Express, Mongoose, mqtt.js, Socket.io, node-cron, jsonwebtoken, bcryptjs, firebase-admin (FCM) | Node 22, TypeScript ^5.4, Express ^4.19, Mongoose ^8.3, mqtt ^5.6, Socket.io ^4.7, node-cron ^3.0 |
| Web | React, Vite, TailwindCSS, TanStack Query, Zustand, axios, socket.io-client, React Router; `qrcode` (device labels, floor codes), `jspdf` + `jspdf-autotable` (health report PDF), `leaflet` (farm location map, Vietmap tiles) | React ^18.3, Vite ^5.3, Tailwind ^3.4, TanStack Query ^5.40, Zustand ^4.5, React Router ^6.23, qrcode ^1.5.4, jspdf ^2.5.1, jspdf-autotable ^3.8.2 |
| Mobile | Expo (Router), React Native; `expo-camera` (device labels, floor codes), `expo-notifications` (FCM device token), `expo-video` (HLS live stream), `react-native-mmkv`, `react-native-gifted-charts` | Expo ~58.0, React Native 0.88.0, React 19.3.0, expo-router ~58.0, expo-camera ~58.0, expo-notifications ~58.1, expo-video ~58.0, react-native-mmkv ^4.3, react-native-gifted-charts ^1.4 |
| Database and infrastructure | MongoDB, EMQX (HTTP authentication against the backend, file-based authorisation), MinIO, MediaMTX, Nginx with Certbot (reverse proxy and TLS) (Docker images) | mongo 7.0, emqx 5.7.0, minio latest (development only), mediamtx 1.21.1, nginx 1.27, certbot v3.1.0 |
| Testing | Jest + mongodb-memory-server (backend), Jest (mobile), Vitest (web), Playwright (web end to end against the seeded backend, CI job `e2e`), Unity on host `pio test -e native` (firmware), pytest (AI pipeline), k6 (NFR-03 load test, `simulator/load/nfr03.k6.js`, Docker image) | Jest ^29.7 (backend), ~30.5 (mobile), Vitest ^1.6, Playwright 1.64.1, k6 1.3.0 |

### 3.3 Source Code and DevOps

| Item | Choice |
| --- | --- |
| Repository hosting | GitHub, repository `NBao261/SwiftletCare_KLTN` |
| Branches | `develop` is the integration branch (default); `main` receives releases for production. Work branches `feat/…`, `fix/…`, `docs/…`, `chore/…`, `hotfix/…` (`docs/github-setup.md`) |
| Branch rules | `develop`: pull request with 1 approval, stale reviews dismissed, no force push, no deletion. `main`: pull request with code-owner approval, required status checks, linear history, push restricted to the owner |
| Commits | Conventional Commits with a project `type`/`scope` list, checked by commitlint in CI (`.commitlintrc.json`) |
| CI (`.github/workflows/ci.yml`) | On every pull request: commitlint, gitleaks secret scan, then only for the modules the PR touches: backend `lint`, `build:check`, `npm test` (unit + integration on mongodb-memory-server, 80 % line coverage); web `lint`, `tsc`, `vitest`, `build`; firmware `pio test -e native`; mobile `lint`, `typecheck`, `jest`; AI pipeline `pytest` |
| Code review | Every PR is reviewed against the module's own rules (`*/CLAUDE.md`), with an automated review routine (`.claude/commands/review-pr.md`) plus one human approval |
| CD | No automated deployment: staging and production are deployed by hand from a tag (Section 11) |

### 3.4 Deployment Environments

| Environment | Where | How it is deployed | Rollback |
| --- | --- | --- | --- |
| Development | Each member's machine | `docker compose up -d` (MongoDB, EMQX, MinIO, MediaMTX), `npm run dev` for backend and web, Expo for mobile, ESP32 flashed over USB or LAN OTA. Development aid only: `npm run mdns` announces the laptop broker as `swiftletcare-broker.local` and a development build of the firmware finds it by mDNS, so a changed laptop IP needs no reflash; staging and production firmware use the broker domain set at flashing (FARM-FR-003c) | — |
| Staging | One rented VPS (2 vCPU, 4 GB RAM, 50 GB SSD, Ubuntu 24.04 LTS) in Singapore or Vietnam, with one domain name: the web at `/`, the API at `/api`, Socket.io at `/socket.io`, WHEP at `/stream`, MQTT over TLS on port 8883 and the RTSPS publish on port 8322 of the same name. The AI node is the team's spare PC at a member's home, reading the camera over the Internet (Section 11) | From the tag being demonstrated: `docker compose -f deploy/docker-compose.staging.yml --env-file deploy/.env.staging up -d --build` (backend and web built into images by `backend/Dockerfile` and `deploy/nginx/Dockerfile`, Nginx with a Let's Encrypt certificate obtained by `deploy/staging-cert.sh` and renewed by Certbot, serving HTTPS and the TLS ports of MQTT and the video publish, EMQX, MongoDB, MediaMTX; files and session recordings are kept in a private Cloudflare R2 bucket, S3-compatible, `STORAGE_DRIVER=s3` and the `MINIO_*` variables, because the MinIO images are no longer published; with `STORAGE_DRIVER` empty they stay on a volume of the backend; the backend connects to a MongoDB Atlas cluster when `MONGODB_URI` is set, else to the MongoDB container); pending `npm run migrate:*` scripts run once; demo data loaded by the seed script. Procedure: `docs/deploy/staging.md` | Re-deploy the previous tag with the same command; restore the `mongodump` taken just before the deployment |
| Production | Not operated commercially (Report 3, Section 8) | Same procedure as staging from `main` | Same as staging. Controller firmware rolls back by itself when a new image does not reach the broker within 10 min (FARM-FR-013) |

Defense 1.1 demonstrations run on staging with seeded data (guideline §9.2).

### 3.5 AI Tools

| Tool | Model | Used in |
| --- | --- | --- |
| Claude Code | Claude Opus 5.5 | Specification (SRS restructuring, English reports), design (this SDD, Mermaid diagrams), code with the members (backend, firmware, pipeline, web, mobile), tests, generators of the Word forms and Report 5 |
| Claude Code, `/review-pr` command and the PR auto-review routine (`.claude/commands/review-pr.md`) | Claude Sonnet 5.5 | Pull-request review against the module rules and Report 3; COMMENT-only reviews, the merge decision stays with the team |

Every AI output merged into `develop` passes code review and CI first (guideline §10).

---

## 4. Key Design Decisions

| ID | Decision | Options considered | Chosen and rationale | Related |
| --- | --- | --- | --- | --- |
| D1 | Where the control loop runs | Cloud decides and sends commands; ESP32 decides locally | **ESP32 decides locally** every 10 s; the cloud only configures. Control keeps working without the Internet, which the registration commits to | ENV-FR-010, 011, 014, C-1 |
| D2 | Control method | On/off thresholds; PID; fuzzy logic | **Zero-order Sugeno fuzzy logic with time-proportioning** on relays: smooth power levels with plain relays, parameters a domain expert can read and tune; mirrored in the backend for simulation and suggestions | ENV-FR-010, 011, 021, ANALYTICS-FR-010 |
| D3 | Device–cloud protocol and device identity | HTTP polling; WebSocket; MQTT with topics per farm/house/zone and a shared credential; **MQTT with topics per device and a credential per device** | **MQTT (EMQX) over TLS, one topic tree per device `swiftletcare/dev/{deviceId}/…`, one broker credential per device.** The device knows only its ID and credential; its farm, house and zone live in the backend, so a move needs no message to the device and no topic correction. The broker authorises with one static rule (a device reaches only `swiftletcare/dev/${username}/#`), so a leaked credential exposes one device, and revoking the stock entry cuts it off. Delivery: live telemetry and heartbeat QoS 0 (the next sample replaces a lost one); buffered telemetry, device alerts, relay status, counts and every command QoS 1, with an event ID or command ID so a redelivery is applied once (BR-35); configuration retained per device and applied by version. The ESP32 uses ESP-IDF `esp-mqtt` because PubSubClient cannot publish with QoS 1 | Section 7.2, FARM-FR-003c, BR-27, BR-35, NFR-10 |
| D4 | Database | Relational (PostgreSQL); time-series DB; MongoDB | **MongoDB** with Mongoose: telemetry as documents with TTL (90 days), flexible embedded histories (thresholds, tuning), one store for the whole system; schema enforced by `$jsonSchema` validators generated from the models | Section 6 |
| D5 | Where bird counting runs | Raspberry Pi at the house; cloud GPU server fed by the camera stream; desktop PC at the house; **the team's spare PC at a member's home** | **Spare PC at a member's home, reading the camera over the Internet**: no new hardware and more compute than a Raspberry Pi, no paid GPU server, and the machine stays dry and is maintained where the team lives instead of in a humid house nobody visits. The house's VNPT line has a static public IP, so the camera's RTSP feed (1080p, about 2 Mbps) is pulled over TCP through one forwarded port. Costs: the house's uplink carries the feed during the sessions; an outage of either line can lower the counts of a session, and a session without birds counted leaves the day without a return rate (VISION-FR-020); the forwarded port answers only the AI node's static public IP (source-IP rule on the house modem, NFR-10 e) and the camera has a strong password, entered by the Farm Owner on the web and fetched by the AI node (D22). Checked by a 24-hour pull test and by counting the same clip read locally and over the Internet; throughput is measured on this PC (NFR-04). One camera per entrance, counts per house | VISION-FR-002, 020, THREAT-FR-010, NFR-04 |
| D6 | Counting geometry | Straight virtual line; ring around the hole with tracking only near it; ring with whole-frame tracking | **Whole-frame tracking and a closed ring around the hole, with extrapolation of fast tracks**: birds leave the hole in every direction, so a line misses some; at the hole a bird is a 1–2-frame blur moving 150–200 px/frame (clip of 22/10/2026), so tracking near the hole alone never gives it an identity — tracked over the whole room it already has one, and a fast track lost just outside the ring is counted by its last velocity. Each track counts once, from where it appeared and where it was lost, so birds circling at the hole do not add counts now that the morning counts only exits and the evening only entries (BR-12) | VISION-FR-004, 005, 009, 018, BR-25 |
| D7 | Expert in the loop | Expert approval blocks every change; changes apply at once with no review; the owner's parameter changes apply at once and open a review item (until 09/12/2026) | **Three groups (BR-22): the expert sets the parameters (thresholds, coefficients, detection parameters, return-rate drop, health levels, counting schedule and ring) and the rules and profiles (weather rules, configuration profiles, recommendation rules, system suggestions), and the owner reads them on every farm, also one without an expert, where the values wait for an expert and the owner records only the inferred-alert verdicts; a recommendation the owner accepts that changes parameters applies at once and opens a review item; inferred-alert verdicts and conclusions stay the expert's, with a one-time reminder from the owner** — one person answers for the parameters of a farm, so the owner and the expert never undo each other's values; safety on site is never blocked (overrides, acknowledgements and Work Orders stay the owner's), and every parameter is still validated | EXPERT-FR-010, 011, 014, 016, ENV-FR-030, BR-22 |
| D8 | Live video path | Through the backend; dedicated video server | **MediaMTX** with short-lived viewing tokens checked by the backend: the API never carries video, raw feed only for the pipeline | VISION-FR-013 |
| D9 | Device identity and setup | Technician types device ID and key on a web console; QR code shown on the controller's AP-mode page; small display on the board; Bluetooth (BLE) provisioning; **printed label QR code plus a code on each floor** | **Printed label with device ID and activation key, and a floor code**: the ESP32 has no display or code of its own, and a label needs no hardware or firmware change because the key is checked only by the backend and never stored on the controller. Floors share one Wi-Fi network, so the floor cannot be told by radio; scanning its code replaces choosing from a list. Farm, house and zone are kept only by the backend (D3), so they are never entered on the device and a move, online or offline, needs no visit. A display or BLE would add hardware or much more firmware for the same two steps. **Flashing firmware and identity:** the stock screen opens a controller plugged in over USB (Web Serial in Chrome or Edge on a computer) with `esptool-js`, Espressif's JavaScript flasher, which puts the chip in the ROM bootloader and reads its MAC, so the board needs no firmware and does not have to boot; the page proposes an ID from the MAC (a chip already in stock keeps its ID) and the stock entry keeps the MAC. It then writes, in one pass, the latest factory image (bootloader, partition table, `boot_app0` and application merged by `pio run -e esp32prod -t factory`) with its NVS partition (0x9000–0xE000) replaced by one the page builds holding namespace `identity` (device ID, broker credential, broker address; byte for byte what `esp_idf_nvs_partition_gen` makes from the CSV of `tools/flash_identity.py`, which stays as a fallback), and restarts the board. The credential is never copied and the label is printed while the board is in hand; Wi-Fi and settings stored before are erased, since the Farm Owner enters Wi-Fi in AP mode at installation. Rejected: asking the running firmware over serial (`SC INFO` / `SC SET`, firmware 2.4.0, still in the firmware for manual use), because the board must first finish booting, Wi-Fi attempts included, and a blank board needs a separate firmware step before it can answer. The Administrator uploads the image into a private catalog (collection `firmware_images`, object storage) that the backend checks (size within the partition table, image header, version string) and serves only through an authenticated route with its SHA-256, which the page checks before writing. Rejected: GitHub Releases, because the repository is public and the build embeds the values of `Secrets.h`. USB access already allows reflashing the whole chip (no secure boot), so the command opens no new path; an ID already held is replaced only with `force` | FARM-FR-003, 003c, 007, 007b, 010, 011, 012, BR-26, 27 |
| D10 | How the sources are combined into a house's health | Weighted health score; classifier trained on labelled days; **transparent rules with agreement between sources** | **Rules with agreement**: no source gives weights, and there are no labelled days to train on yet; each source is compared with the house's own past or with sourced ranges, a status needs two sources to reach `ACTION`, every status lists the indicators behind it, and the levels are set by the expert. The rules are judged by agreement with practitioners' on-site ratings (NFR-14); a learned model can be tried later on the rated days | ANALYTICS-FR-012, 014, BR-28…31 |
| D11 | Actuator current sensing | None (infer from humidity); Hall-effect IC (ACS712); clamp-on current transformer with an external ADC; **low-side shunt with an external ADC** | **Shunt + ADS1115**: the test house is borrowed and cannot be rewired, so the controller drives the team's own 5 V misting unit and 12 V fan, and a current transformer senses only alternating current; on its ±0.256 V range the ADS1115 reads the 0.09 A fan across 0.1 Ω (about 9 mV) without an amplifier, while the ESP32's own ADC is not linear enough. A house with mains loads would use clamp-on current transformers on the same ADC. Normal current is learned per load, so no threshold is invented for an unknown pump or fan | THREAT-FR-014, BR-32 |
| D12 | Outdoor conditions | Outdoor sensor node; **weather API**; none | **Weather API (Open-Meteo)** by farm coordinates: no hardware, includes rainfall, which a node does not measure easily and which explains low return rates; it is a regional estimate, so it is context only. An outdoor node stays optional | ANALYTICS-FR-013, BR-30, C-6 |
| D13 | Report files | Server-side PDF; **PDF in the web client, CSV from the API** | **`jspdf` in the web client** (already a dependency) renders the report the API returns, so the file shows the same figures as the screen; the CSV of daily indicators is produced by the API so every client gets the same columns | EXPERT-FR-013 |
| D14 | Who works on the houses | Maintenance tickets with routing by region, SLA and KPIs for a service company; Technician on every farm, devices only; no technician: the Farm Owner does everything; **Farm Technician of the owner, assigned to houses** | **A Farm Technician employed by the owner and assigned to houses** (BM03 rows 9 and 13): the owner visits only every few days, so alerts, repairs, inspections and daily ratings need someone on site; the technician acts only on the assigned houses and never edits parameters or invites members. Device setup, move and removal (SF-01) are done by the Farm Owner or by the Farm Technician of the house, because the person who holds the device on site is the technician (BM03 row 21; the camera address, floor codes and houses and zones stay with the Farm Owner); remote commands stay with the Administrator, who is not a farm member, sees no environmental data and whose every command is audited and notified. Regions, queues, chat and external providers stay out (Report 3, Section 8) | Report 3 Sections 2.3, 2.4; AUTH-FR-013, FARM-FR-009, 013 |
| D15 | Manual override against the controller's checks | Manual override above everything; protections above manual; **manual above the software checks, with limits** | **Manual override passes the fuzzy output, the misting latch and the sensor safe state, within limits:** these checks infer a fault from humidity or from a missing reading, so they must not lock out the owner who sees the house; the electrical protection stays in the house's panel (C-7). A remote pump ON lasts at most 30 min and needs a confirmation while a sensor or misting alert is open, so a forgotten command cannot run the pump for hours on a faulty sensor; each relay has its own expiry | ENV-FR-016…018, BR-08, BR-19, BR-20, C-7 |
| D16 | Daily status when data arrives late | Freeze the day at the first rating; recompute and overwrite; **keep both** | **A current status that follows the data and an evaluation snapshot per rating that never changes:** operations see the best status, while the agreement measure (NFR-14) compares each rating with exactly what the assessor saw | ANALYTICS-FR-012, 014, EXPERT-FR-012, BR-31 |
| D17 | How an incident ends | Alert acknowledged and closed by hand; ticket with an SLA contract; **Work Order closed by the data** | **A Work Order closed only after the data stay recovered for 10 min (BR-41) and the Farm Owner approves**: a repair is judged by the house, not by the person who did it; a recurrence during verification reopens it; response targets are internal goals that drive the escalation (BR-40), not contracts | OPS-FR-001…004, ALERT-FR-017 |
| D18 | Use of the weather forecast in control | None (context only); weather-driven fan; outdoor sensor node; **bounded feed-forward on misting** | **An offset of the misting demand from expert-approved rules, at most ±10 points for at most 2 h, 0 offline** (BR-38): the forecast lets misting start before the humidity drops, while the fuzzy loop on the measured values stays in charge; the fan never follows the weather and NH3/CO2 never drive it (C-2); the effect is measured on days with and without it (NFR-16) | ENV-FR-028…030, C-6 |
| D19 | How the expert's knowledge acts on the houses | Free-text conclusions only; a trained model that recommends; **rules written by the expert, with measured effect** | **Recommendation rules** (BR-42): a condition on a house indicator over a window and an action; the Farm Owner decides and the effect is measured 7 days after acceptance; there is not enough labelled data for a trained model, and a rule can be read and argued with | EXPERT-FR-016…019 |
| D22 | Bird-counting camera setup | Camera RTSP address and broker credential typed into the AI node's `.env`; address in the retained MQTT configuration; **address entered on the web, AI node enrolled with a setup code** | **Address entered on the web, fetched by the AI node; identity from a one-time setup code**, as cloud-managed camera systems do. The Farm Owner enters host, port, user name, password and stream path (`cameranodes.camera_source`); the password is sealed with AES-256-GCM (`CAMERA_SOURCE_KEY`) and never returned. Each change bumps a version sent in the AI node's retained `config` without the password; the node then reads the URL from `GET /agent/camera-source` with Basic device ID + broker secret, keeps it in memory and reopens the stream, and reports `cameraStatus` (`OK`, `NO_SOURCE`, `AUTH_FAILED` from `ffprobe`'s 401, `UNREACHABLE`, `NO_FRAMES`) from a heartbeat thread that runs without frames. The Administrator issues a setup code from the stock screen; `tools/setup_node.py` swaps it at `POST /agent/enroll` for the identity, the broker address and a video publish URL with the node's own login, which `/internal/stream-auth` accepts only for `cam-<id>` and `cam-<id>-raw`. Rejected: the address in the retained configuration (the broker stores retained messages and resends them at each connection, so the password would sit on the broker); `.env` only (every password change needs a visit to the AI node's machine, and the broker credential was copied by hand); the shared `STREAM_PUBLISH_SECRET`, kept until every AI node is enrolled | FARM-FR-004, 004b, 010, VISION-FR-013, NFR-10 |
| D21 | Remote firmware update of many controllers | One OTA command per controller typed by hand, online only; image on a public release page; **rollout from the private firmware catalog** | **Rollout from the firmware catalog** (`firmwarerollouts`): the Administrator picks a version uploaded for the flashing station (D9) and the controllers; the backend keeps each controller `QUEUED` → `SENT` → `SUCCEEDED`/`FAILED`, sends the OTA command to every chosen controller that is online, at once (a build is tested in the development environment before upload, never on a farm controller), and an offline controller gets it at its first heartbeat after reconnecting, the minute job catching what a heartbeat missed. The command keeps the payload of FARM-FR-013, so firmware from 1.4.0 needs no change: `sha256` is the one of the application part of the factory image (from 0x10000, the same bytes as `firmware.bin`), and `url` is a link of the backend valid only for that controller, a random token stored hashed, expiring with the 30-min confirmation, on the HTTPS domain of the API (`OTA_DOWNLOAD_BASE_URL`, Let's Encrypt as the controller expects), not logged by the backend or Nginx. The first controller that fails pauses the rollout, so the controllers still waiting do not get a broken image. Rejected: test controllers chosen among the farms' controllers (a real farm would carry an untested build). Rejected: a public release page (the build embeds `Secrets.h`); retained OTA messages on the broker (a controller would install an old command at any reconnect, and the backend could not pace or stop it) | FARM-FR-013, 013b, BR-35 |
| D20 | Showing several houses with one borrowed house | Seeded database rows; **device simulator on the real topics** | **A simulator that publishes like real devices** (`simulator/`): it exercises MQTT ingestion, routing and the farm overview end to end and loads the system for NFR-03; simulated devices carry a flag shown on every screen | SYSTEM-FR-004, NFR-03 |
| D23 | How a house starts operating | Device setup alone (SF-01), one device at a time; a Work Order per device without a plan; **an installation plan per house, filled by the Administrator from the stock, with one installation Work Order per device closed by the first complete data** | **Installation plan with installation Work Orders** (`installationplans`, Work Order kind `INSTALLATION`): the supervisor found the flows disjointed (05/12/2026); the plan gives the start (the Farm Owner's counts), the hand-over (allocation, receipt by label) and an end measured by the data (BR-47), and reuses the stock, the label scan of SF-01, the checklist and photos of Work Orders and the recovery check of BR-41 instead of new mechanisms; a planned device's state is derived from its stock entry, Work Order and registered device, so it cannot drift from them | FARM-FR-016…021, OPS-FR-011, BR-47 |
| D24 | How a visit ends | "Done" for every visit, verified by the data; a free-text note; **one outcome per visit with its evidence and its own next state** | **Four outcomes (OPS-FR-010)**: a fix is verified by the data (BR-41); a false alert cannot be shown by the data, so it goes to the Farm Owner marked not verified and becomes a threshold proposal (`parameterreviews` kind `PROPOSAL`) that only the expert applies (BR-22); a damaged device waits in `WAITING_PARTS` for a replacement from the stock; an unresolved visit goes to the Farm Owner at once | OPS-FR-010, 011, BR-22, 39 |
| D25 | Fewer relay switches and fewer false alerts | A hard limit of switches in the firmware; a trained model (reinforcement learning, neural network) that tunes the coefficients; **a daily review with the fuzzy model and simulation already mirrored in the backend, the switch count added to the objective, proposals only** | **Daily switching review with the BR-06 model**: one house gives too few days for a trained model, and the mirrored fuzzy model (D2) already predicts the in-range time of a coefficient set, so it also counts its switches; `fuzzy_window_sec` sets how often a time-proportioned relay switches, so it is among the candidates; the relay log is built from `relay/status`, which the controller already sends on every change, so no firmware change is needed; proposals reach the expert like any coefficient suggestion (EXPERT-FR-011); false alerts are counted from verdicts and on-site findings and only name the parameter (BR-49) | ENV-FR-031, ANALYTICS-FR-018, 019, EXPERT-FR-023, BR-06, 48, 49 |
| D26 | Replay of the counting sessions | Record on the AI node (its own disk, viewers reach it over the member's home line); record through the backend; **record on the video server, which already receives the annotated stream** | **MediaMTX records the stream it already receives, the whole day in 10-minute segments, and a backend job keeps only the segments that overlap a session window**: no second encoding and no change on the AI node, and viewers never load the home line of the AI node. Recording the whole day and deleting outside the windows, rather than switching the recording on and off at each window edge, leaves the publisher's path untouched and keeps a temporary window added during the day; the cost is that each segment outside a window is written and then deleted. While the backend is stopped nothing removes segments and the disk fills by about 1 GB an hour (the 32 GB free last more than a day); this is accepted, because a stopped backend already stops the whole service, Docker restarts it (`restart: unless-stopped`) and the free disk is checked with the deployment (Section 11). The kept segments then move to the object storage, which holds 15 days of the test house's 4-hour windows (about 135 GB a camera, VISION-FR-019) that the 50 GB VPS cannot, for about 2 USD a month, and serves the viewers instead of the VPS; the VPS keeps only the segments not moved yet. 15 days and a 10 GB free-disk floor (Report 3, Section 4.5) | VISION-FR-021, BR-36 |

The Design Brief (BM01, section 3) proposes five of these.

---

## 5. Component Design

### 5.1 Firmware (ESP32 controller)

FreeRTOS tasks pinned to core 1:

| Task | Priority | Does |
| --- | --- | --- |
| `SensorTask` | 2 | Every 1 s: read the five Modbus sensors (`sensors/SensorManager`), mark stale readings, filter temperature and humidity (`sensors/SignalFilter`: median 5 + scalar Kalman), read the pump and fan currents from the ADS1115, update the hourly noise baseline and detect abnormal noise (`sensors/NoiseAnomalyDetector`); while the broker is unreachable, append the sample to the offline buffer (`storage/StorageManager`, SPIFFS, 1 sample / 10 s, 256 KB) |
| `PIDTask` | 3 | Every 10 s: speaker schedule (`audio/AudioManager`), the expiry of each overridden relay (BR-20), fuzzy misting and fan demand (`pid/FuzzyControl`) with time-proportioning, misting check (`pid/PumpDryMonitor`, raises `MISTING_INEFFECTIVE`), safe state on missing inputs, actuator current check against the learned normal current (BR-32); applies relays in the precedence of BR-19 and queues device alerts with an event ID |
| `MQTTTask` | 1 | Wi-Fi and the `esp-mqtt` session over TLS (CA certificate of the broker's issuer, device ID as user name, device credential as password, persistent session); publishes telemetry and heartbeat (QoS 0, heartbeat with diagnostics and the applied configuration version), relay status, device alerts and the offline buffer (QoS 1), deleting an alert or a buffered sample from NVS or flash only on its PUBACK; after an unexpected restart queues one `UNEXPECTED_RESTART` with the reset reason; receives the retained configuration (`…/config`) and commands (`…/cmd`), skipping a command ID already applied and relay, audio, restart or Wi-Fi commands older than BR-35 (the last RESTART and OTA command IDs are kept in NVS so a redelivery after the restart is ignored); remote RESTART / OTA with SHA-256 check and rollback (`ota/RemoteCommand`, `ota/RemoteOta`, OTA over HTTPS with the CA certificate) |
| `loop()` | — | Feeds the task watchdog (30 s); serves the Wi-Fi captive portal (`wifi/WiFiProvisioner`) while it is open, and reopens it when the broker stays unreachable so the Wi-Fi network can be changed (the broker address is flashed, FARM-FR-003c); while the portal is open because the Wi-Fi was down, tries the saved Wi-Fi again every 5 min when no phone is joined, and restarts once the Wi-Fi or the broker is back (`wifi/WifiRetry`, FARM-FR-003b); applies a remote `SET_WIFI`: joins the new Wi-Fi for up to 20 s and opens a connection to the broker within 5 s, then saves it and restarts, else rejoins the old Wi-Fi and reports the failure in the next heartbeat |

Configuration (`config/Config`) is stored in NVS with its version, and every received value is clamped to the same ranges as the backend validator. Pure C++ parts (fuzzy, filter, noise detector, misting check, current check, command de-duplication, remote command) are unit-tested on the host.

**Additions of the final scope.** The controller subscribes to its retained `compensation` topic and adds the offset to the misting demand of the fuzzy output until the expiry, or until 2 h without a broker connection (ENV-FR-029, BR-38); it publishes the relay state and the pump and fan current in every telemetry message, from which the backend counts run hours (BR-45; relay ON time alone on a controller without current sensing).

### 5.2 AI Pipeline (AI node)

`stream.py` (RTSP or clip loop) runs `pipeline.py` (`FramePipeline`) on every frame. `frame_prep.py` masks the camera's date overlay; then, in the default `tracking.mode: motion`, `motion.py` finds every moving object (the difference of 3 consecutive frames keeps the 1–2-frame blur of a bird crossing the hole, MOG2 the slow ones; fragments of a bird close to the lens are merged, and split again per bird when YOLO sees several swiftlets in them), links them into tracks on their predicted position with a wide gate (a fast bird's boxes in consecutive frames never overlap; a much smaller box, the ghost MOG2 leaves where the bird just was, is matched last) and drops still or crawling objects; while a track is unconfirmed, `inference.py` runs YOLO (ONNX) on the 2 overlapping tiles of that frame, and a track with a YOLO box on it is confirmed. The results lag one frame (the 3-frame difference needs the next frame), so the boxes are drawn on the frame they belong to. In `tracking.mode: yolo`, YOLO runs on every frame and `sv.ByteTrack` tracks the detections (boxes enlarged before matching). Then `counting.py` (`RingCounter`) counts ring crossings, extrapolates fast tracks at the hole, continues a track broken at the hole with the track born across the ring right after, counts a track counted at two rings once, in the direction of the session (`MultiRingCounter`, BR-12), and keeps ambiguous tracks apart (in motion mode only confirmed tracks are counted, when they end) → the frame is drawn with green boxes and track IDs, in motion mode for confirmed tracks only, so the fragments a bright bird leaves at the hole edge for 1–3 frames are not shown (the ring only counts and is not drawn on the stream the viewers watch). `remote_config.py` reads the node's retained `swiftletcare/dev/{deviceId}/config` and swaps in a new ring without restart. The same `FramePipeline` is used by `tools/track_clip.py`, so a recorded clip is processed exactly like the live stream. Dataset tools: `tools/pick_roi.py` (ring calibration), `tools/extract_frames.py` (masked tile images and draft labels from motion tracks for Roboflow), `tools/split_by_day.py` (train/val/test split by recording day).

`stream.py` reads the latest frame in its own thread and reconnects with back-off, publishes 5-minute buckets (`BucketClock`) and cumulative session counts (its session windows are defaults; the backend computes the sessions from the buckets, VISION-FR-008, 019) and a heartbeat every 30 s with the processed frames per second and the model version, all on the node's own device topics with its broker credential; serves an MJPEG preview on localhost and pushes the annotated stream to MediaMTX with ffmpeg (`stream_pusher.py`).

### 5.3 Backend

```mermaid
flowchart TB
  subgraph HTTP[REST API]
    RT[routes<br/>express-validator + requireRole] --> CT[controllers<br/>one service call] --> SV[services<br/>permissions, DB, MQTT, sockets]
  end
  subgraph IO[Device side]
    MQ[mqtt.client<br/>subscriptions] --> HD[mqtt/handlers<br/>thin adapters] --> SV
  end
  JOBS[jobs - node-cron] --> SV
  SV --> MD[models - Mongoose] --> DB[(MongoDB)]
  SV --> EMIT[socket emit helpers] --> WS[Socket.io rooms<br/>zone, house, user]
  SV --> NOTI[notification.service<br/>in-app, Telegram, push]
  SV --> PUB[MQTT publish<br/>config/update, relay/command]
```

Layer rules: only services query the database, check permissions, publish MQTT and emit socket events; controllers hold no logic; every route validates input and declares its roles (`backend/CLAUDE.md`).

| Service group | Services | Requirements |
| --- | --- | --- |
| Identity and access | `auth`, `admin`, `farmAccess.util`, `mqttAuth` (broker authentication of devices) | AUTH-FR-002…012, NFR-10, Section 2.4 of Report 3 |
| Structure and devices | `farm`, `device`, `deviceConfig` (full configuration of a device), `provisionedDevice`, `configSync`, `audioTrack`, `stream`, `sessionRecording` (move of the recordings to the object storage, clean-up of the volume), `relayOverrideLog` (override history) | FARM-FR-001…013, ENV-FR-016…021, 027, VISION-FR-013, 018, 021 |
| Telemetry and control | `telemetry` (with the breach dwell of BR-34), `fuzzyModel.util` | ENV-FR-001…005, ALERT-FR-012, ANALYTICS-FR-008, 010 |
| Alerts and notifications | `alert`, `sensorAnomaly`, `forecast`, `notification`, `telegram`, `push` (FCM), `relayUsage` | ALERT-FR-001…016, THREAT-FR-009, 010 |
| Flock | `birdCount` | VISION-FR-006…012, 017 |
| Analytics and expert | `analytics`, `healthAssessment`, `houseHealthReport`, `healthReport` (zone figures of the house report), `weather`, `expertActivity`, `expertReview` (verdicts and detection tuning), `alertEvidence` (evidence of an inferred alert), `tuningSuggestion` (coefficient suggestion), `parameterReview`, `coefficientProposal` | ANALYTICS-FR-001…014, ALERT-FR-014, EXPERT-FR-001…013 |
| Supporting | `system`, `auditLog`, `harvest` | SYSTEM-FR-001…003, HARVEST-FR-001…005 |

Background jobs:

| Job | Schedule | Does |
| --- | --- | --- |
| `deviceOffline` | every 10 s | Controller silent > 30 s → `OFFLINE` + `NODE_OFFLINE`; AI node silent > 90 s → `OFFLINE` + `EDGE_AI_DEGRADED` |
| `overrideExpiry` | every 1 min | Expired overrides back to `AUTO` |
| `alertEscalation` | every 1 min | Escalation to the Farm Owners after `escalation_min` (ALERT-FR-017, BR-40); unacknowledged CRITICAL/HIGH after 15 min, `NODE_OFFLINE` after 1 h → sent once more (ALERT-FR-015); automatic resolution of breaches, episodic alerts and sensor or bus faults whose readings came back (BR-16) |
| `configSync` | every 1 min | Controllers still reporting an old configuration version: republish; 3 heartbeats behind while online → `CONFIG_MISMATCH` (BR-24) |
| `sensorAnomaly` | every 10 min | Stuck and jumping sensors → `SENSOR_ANOMALY` |
| `forecast` | every 10 min | 60-minute forecast → `FORECAST_BREACH`; an open one resolves itself as `REACHED` (reading beyond the threshold) or `NOT_REACHED` (forecast no longer crosses), with no on-site check or verdict (ALERT-FR-011) |
| `returnRate` | every 5 min; each house once a day, 15 min after its evening window (BR-21), claimed through `last_session_check` | For each house claimed, in order: sessions from the 5-minute buckets of that day's windows, return rate of a counted day (VISION-FR-020) vs previous days → `LOW_RETURN_RATE` |
| (in `returnRate`) | right after the return-rate check of each house; again when late data or a verdict touches a day of the last 7 | Daily assessment: current daily status of the house (ANALYTICS-FR-012, BR-28…30), then its daily report (BR-33) and its recommendation rules (EXPERT-FR-017) |
| `houseHealthReport` | Monday 06:00 and the 1st of the month 06:00 (BR-33) | Weekly and monthly reports per house with a section per zone; notifications |
| `weather` | hourly | Weather of every farm with coordinates (ANALYTICS-FR-013) |
| `activationOverdue` | every 1 min | Devices not activated in 15 min; OTA unconfirmed after 30 min |
| `relayUsage` | hourly | Pump and fan run hours (relay ON time, confirmed by the measured current where known, BR-45) and switch count since the last service; past the service limits without a plan → `MAINTENANCE_DUE` (ALERT-FR-016) |
| `cameraConfig` | daily 00:05 | Retained `config` of every AI node again, with the session windows of the next 7 days of its house's counting schedule (VISION-FR-019, BR-13) |
| `sessionRecording` | every 10 min | Recordings volume: segments that overlap no session window of the house of their camera (temporary windows included) removed, the others moved to the object storage and then removed; a segment whose upload fails stays for the next run; then the oldest left while less than 10 GB is free; the newest segment is moved only once nothing has been written to it for 1 min (the AI node stopped), a run never starts while the previous one is still uploading, nothing is moved while files are served from the backend's own volume in production (those links need no sign-in), and MediaMTX itself removes the segments of a camera no longer in service (VISION-FR-021, BR-36) |
| `invitationExpiry` | hourly | Invitations older than 7 days → `EXPIRED` |
| `deletionRequestReminder` | daily 08:00 | Deletion requests still open 7 days before their 30-day deadline → one reminder to the Administrator (AUTH-FR-012) |

**Operations and knowledge modules (final scope).** Same layering as above:

| Module | Services and jobs | Requirements |
| --- | --- | --- |
| Routing | `alertRouting.service` (recipients by house assignment and duty roster); `alertEscalation.job`: escalation after `escalation_min` checked every 15 s, repeat of ALERT-FR-015 every minute | ALERT-FR-015, 017 |
| Work Orders | `workOrder.service` (open, start, done with its outcome, approve, reopen, cancel, replacement requests and `WAITING_PARTS`; cause and photos in MinIO); `recoveryCheck.job`: recovery check of BR-41 and commissioning check of BR-47 every 15 s | OPS-FR-001…004, 010, 011, ALERT-FR-018 |
| Installation | `installationPlan.service` (plan, submission, allocation from the stock, receipt by label, progress; the reservation check is called by `device.service` at registration); installation Work Orders through `workOrder.service` | FARM-FR-016…021, BR-47 |
| Relay log and switching review | `relayEvent.service` (rows written from `relayStatus.handler`); `switchingReview.job` daily at 00:20 Asia/Ho_Chi_Minh: switching per relay (BR-48), suggestion through `tuningSuggestion` and `fuzzyModel.util` (BR-06), then the false-alert count (BR-49) | ENV-FR-031, ANALYTICS-FR-018, 019, EXPERT-FR-023 |
| Maintenance | `maintenance.service` (plans, checklists, records, calibration); run hours counted by `relayUsage.job` (above); `maintenanceDue.job` hourly and at 07:00 for calendar plans | OPS-FR-005…008, ALERT-FR-016 |
| Operational indicators | `opsMetrics.service` (MTTA, MTTR, on-time maintenance); `houseComparison.service` (BR-44, energy BR-45); `farmOverview.service` | OPS-FR-009, ANALYTICS-FR-015…017 |
| Weather compensation | `weatherCompensation.job` hourly after `weather.job`; rules embedded in the house | ENV-FR-028, 030 |
| Knowledge | `configProfile.service` (draft, approve, apply as one change per zone); `recommendation.service`, rules evaluated at the end of `returnRate.job` right after the daily assessment; `recommendationEffect.job` daily at 06:30 | EXPERT-FR-014…019 |
| Harvest cycles | `harvestCycle.service` (close on confirmation, comparisons, completeness) | HARVEST-FR-006, 007, EXPERT-FR-020 |
| House stage and assignment | `house.service` (stage with history, technicians and roster) | FARM-FR-014, AUTH-FR-013, 014 |

`requireRole` and `farmAccess` add the check of the assigned houses for `FARM_TECHNICIAN` (AUTH-FR-004). The simulator (`simulator/`, Node.js + mqtt.js) is outside the backend: it registers devices through the Administrator API and publishes on their own topics.

### 5.4 Web and Mobile

Both clients follow the same pattern: TanStack Query for server state, Zustand for session state, axios for REST, socket.io-client for real-time events, one route group per role, data from the API only (no mock data). The web application is a PWA with the Farm Owner, Farm Technician, Domain Expert and Administrator screens; the mobile application uses Expo Router and serves the Farm Owner, the Farm Technician and the Domain Expert with the scope of the registration form (3.2 b): monitoring, count analytics and the live stream, alerts with push, manual override, device setup by QR code, daily health status, reports and ratings, harvest logging, and expert validation and tuning.

Domain Expert on the web: the expert reads the Farm Owner's operational pages (dashboard, analytics, vision, devices, harvests) in read-only mode, without a copy of them, and works in its own area for its decisions (work queue, alert verdicts, detection parameters, counting ring and schedule, thresholds and coefficients, reports and conclusions, activity history); those decision pages open to a Farm Owner, who reads them and reminds the expert (BR-22), the backend deciding who may act.

Live stream (VISION-FR-013): the web plays WebRTC (WHEP) and the mobile app plays HLS with `expo-video`, both from MediaMTX with the same 60-second token. Session replay (VISION-FR-021): the vision page of the web and the camera screen of the mobile app list the recorded sessions of a day (morning, evening, temporary windows) with the gaps when the AI node was offline, and play its 10-minute pieces one after another as fMP4 straight from the object storage, with links signed for 1 h that the page fetches again when they expire; the evidence of an inferred alert opens the recording at the alert time (ALERT-FR-014). The counting-ring editor draws the ring over a frame of the stream (web and mobile, used by the Domain Expert, VISION-FR-018).

Push (ALERT-FR-002): after sign-in the mobile app gets the FCM device token with `expo-notifications` and registers it with the API; sign-out removes it; the backend deletes a token that FCM reports invalid.

Health (MF-06): web and mobile show each house's daily status with its reasons and the rating screen, which shows the system's status and reasons and asks the assessor to confirm or correct it (BR-31). The day, report, CSV and notification endpoints return the status, reasons and other ratings to every member who may read the day, rated or not; `POST …/rating` stores the rating and its snapshot in one atomic update; `POST …/skip` records a day the assessor does not rate; the web exports a report as PDF with `jspdf` and downloads the daily indicators as CSV from the API.

Manual override (MF-01): before a pump ON, the client reads the zone's open alerts; when a `SENSOR_FAULT`, `RS485_BUS_FAILURE` or `MISTING_INEFFECTIVE` is open it shows them and sends the command with the confirmation (ENV-FR-016).

Farm location (FARM-FR-001): the web farm form shows a Vietmap map (`leaflet` with Vietmap raster tiles and the browser key `VITE_VIETMAP_API_KEY`, OpenStreetMap tiles when no key is set, loaded with the form) where a click or a dragged pin sets the latitude and longitude, suggests addresses while typing (Photon) and keeps the button that takes the device's current position; the mobile form takes the phone's position or typed latitude and longitude (Section 3.1). The farm list marks a farm still without coordinates, because it gets no weather (A-5).

Device setup (SF-01): the mobile app scans the device label and the floor code with `expo-camera`, fills in the registration, guides Wi-Fi provisioning in AP mode and shows the setup progress (FARM-FR-012) from the device status and the configuration sync state (SM-12). The Administrator's stock screen prints the label right after a device is added, because the API returns the activation key (and, for flashing, the broker credential) only then; the zone screen prints floor codes. Both QR codes are generated in the client with `qrcode` from values the API already returns, so there is no QR endpoint. Formats: `swiftletcare://claim?d=<device ID>&k=<activation key>` and `swiftletcare://zone?z=<zone ID>`; the web setup screen does not scan: it takes the label's QR text pasted or the device ID and activation key typed (FARM-FR-003), and shows the same three setup steps as the mobile app (registered, online, zone configuration applied).

Installation (MF-09): on the web the Farm Owner writes the plan on the house page (counts per zone and AI nodes, extra checklist items) and follows its progress; the Administrator has an "Installation plans" page beside the stock, to allocate entries and return plans. The mobile app receives the devices by scanning their labels with `expo-camera`, reports missing or defective ones with a photo, and opens the registration of each device (SF-01 screens) from its installation Work Order; the web offers the same receipt as a confirmation, on the plan line, that the ID shown is the one on the label.

Work Order outcome (OPS-FR-010): the done step of a repair Work Order, on the web and in the mobile app, asks for one outcome and only the fields it needs (cause and photo; measured reading, photo and proposed threshold; damaged part, photo and replacement request; what was tried).

Relay log (ENV-FR-031, ANALYTICS-FR-018, 019): the zone page of the web and the zone screen of the mobile app get a relay log for the Farm Owner, the Farm Technician of the house and the Domain Expert: switches per hour of each relay against its daily budget, offline hours marked, the list of changes with their cause and the readings behind it, and the latest daily review with a link to its proposal.

**Farm Technician client.** The web application and the mobile application both carry every task of the Farm Technician in Report 3, Section 2.4, on its assigned houses: the dashboard, analytics, bird counts and live stream, alerts with acknowledgement, on-site cause and on-site checks, Work Orders with checklists and up to five photos, maintenance plans and recommendations to read, the daily rating, harvest entry, manual override and restart, the devices with the open alerts and Work Orders of each, the speaker schedule and lullaby tracks to read, the setup, move and removal of the devices of its houses, the zone parameters, counting schedule and weather rules to read, its duty shifts, the in-app notifications and its settings; actions the API refuses to the technician are not shown. The mobile application adds what the house needs on the spot: the camera for photos and QR codes, and push notifications. The web application adds for the Farm Owner the farm overview, the house comparison, Work Order approval, maintenance plans, recommendations, profile application and harvest cycles, and for the Domain Expert the profiles, weather compensation rules, recommendation rules and season conclusions.

### 5.5 Engineering Constants in the Code

Each constant of Report 3, Section 4.5 has one home in the code. A change of value is made there and in Report 3 in the same pull request.

| Constant (Report 3 §4.5) | Where |
| --- | --- |
| Misting retry after a misting latch | firmware `PUMP_DRY_RETRY_MIN` |
| Highest humidity still valid | firmware `HUMIDITY_SATURATION_MAX`, backend `fuzzyModel.util.ts` |
| Last valid temperature/humidity reused | firmware `CONTROL_INPUT_MAX_AGE_CYCLES` |
| Repeat of an ongoing episodic alert | firmware `EPISODE_ALERT_RESEND_MS` |
| Automatic resolution of an episodic alert | backend `EPISODE_CLEAR_MS` |
| AUTO status ignored after a manual command | backend `DEVICE_CONFIRM_GRACE_MS` |
| Override duration limits | backend `MIN_OVERRIDE_MS`, `MAX_OVERRIDE_MS`, `MAX_PUMP_ON_OVERRIDE_MS` |
| Command freshness | firmware `COMMAND_MAX_AGE_MS` |
| Command IDs remembered | firmware `COMMAND_ID_MEMORY` |
| Alerts waiting for a broker acknowledgement | firmware `ALERT_QUEUE_SIZE` |
| Wait for the acknowledgement of a buffered sample | firmware `PUBACK_WAIT_MS` |
| Broker reconnection and keepalive | firmware `MQTT_RECONNECT_MS`, `MQTT_KEEPALIVE_SEC` |
| Threshold-breach dwell time | backend `BREACH_DWELL_MS` |
| AI node silent before it is offline | backend `CAMERA_OFFLINE_THRESHOLD_MS` |
| AI node frame rate that raises `EDGE_AI_DEGRADED` | AI node `config.yaml`, backend `CAMERA_MIN_FPS` |
| Default session windows | AI node `config.yaml`, backend `DEFAULT_SESSION_WINDOWS` |
| Return-rate check | backend `jobs/returnRate.job.ts`, `MIN_BASELINE_DAYS` |
| Counting schedule | backend `DEFAULT_WINDOWS`, `RETURN_RATE_CHECK_DELAY_MIN`, `MAX_SCHEDULE_PROFILES`, `MAX_TEMPORARY_WINDOWS`, `PROFILE_NAME_MAX_LENGTH` (`utils/countingSchedule.util.ts`) |
| One read of 5-minute counts | backend `MAX_BUCKET_RANGE_MS`, `DEFAULT_BUCKET_RANGE_MS` |
| Points of a telemetry chart | backend `MAX_BUCKETS` (`analytics.service.ts`) |
| Noise baseline learned | firmware `NoiseAnomalyDetector::READY_SAMPLES` |
| Restore of a removed device | backend `RESTORE_WINDOW_MS` (`device.service.ts`) |
| Earlier verdicts shown with an inferred alert | backend `EARLIER_VERDICTS_LIMIT` (`alertEvidence.service.ts`) |
| Proposal retry on concurrent submission | backend `SUBMIT_ATTEMPTS` (`coefficientProposal.service.ts`) |
| Live-stream viewing token | backend `STREAM_TOKEN_TTL_SEC` |
| Session recordings | MediaMTX `recordSegmentDuration`, `recordDeleteAfter` (`deploy/mediamtx.yml`); backend `RECORDING_MIN_FREE_BYTES` (`sessionRecording.service.ts`), `RECORDING_URL_TTL_SEC` (`stream.service.ts`); web `REPLAY_DAYS` (`sessionReplay.ts`); the lifecycle rule of the storage bucket (`docs/deploy/staging.md`) |
| Counting ring vertices | backend `devices.route.ts`, AI node `remote_config.MAX_POINTS` |
| Ring margin, tile overlap, extrapolation | AI node `config.yaml` (`tracking.ring`, tile overlap, `extrapolate_min_speed_px`, `extrapolate_frames`) |
| OTA timeouts | firmware `OTA_VERIFY_TIMEOUT_MS`, `OTA_READ_TIMEOUT_MS`; backend `OTA_CONFIRM_TIMEOUT_MS` |
| Configuration mismatch | backend `CONFIG_MISMATCH_HEARTBEATS` |
| Device not connected after registration | backend `ACTIVATION_TIMEOUT_MS` |
| Sign-in and password-reset limits | backend `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS` |
| Account deletion reminder | backend `DELETION_REMIND_DAYS_BEFORE` |
| Repeat of an unacknowledged alert | backend `jobs/alertEscalation.job.ts` |
| Service limits of the pump and the fan | backend `RELAY_SERVICE_LIMITS` |
| Temporary password | backend `TEMPORARY_PASSWORD_LENGTH` (`utils/password.util.ts`), used by `admin.service#createFarmOwner` (AUTH-FR-005c) |
| SMTP time-outs of account mails | backend `SMTP_TIMEOUT_MS` (`mail.service.ts`) |
| Live-data label, zone balance bands | web `LIVE_MAX_AGE_MS`, `STALE_TIMEOUT_MS`, `ZoneBalanceCard` |
| Health-indicator level defaults | backend `DEFAULT_HEALTH_LEVELS` (`detectionTuning.util.ts`), `MAX_MISSING_DATA_MS` (`utils/dataGap.util.ts`) |
| Rain confounder, rating window | backend `RAIN_MM_PER_HOUR`, `RATING_WINDOW_DAYS` (`healthAssessment.service.ts`) |
| Actuator current check | firmware `ActuatorCurrentMonitor::LEARN_MS`, `HOLD_MS`, `MIN_LOAD_A`, `OFF_MAX_RATIO` (`pid/ActuatorCurrentMonitor.h`) |
| Weather fetch | backend `jobs/weather.job.ts`, `WEATHER_FETCH_TIMEOUT_MS` (`weather.service.ts`) |
| Evaluation range | backend `MAX_EVALUATION_RANGE` (`healthDay.service.ts`) |
| Size of one installation | staging sizing (Section 3.4) and the NFR-03 load script |
| Retention (BR-36) | TTL indexes of Section 6.3 |
| Escalation time, recovery verification | backend `ESCALATION_MIN` (`alertRouting.service.ts`), `RECOVERY_VERIFY_MIN` (`workOrder.service.ts`); the same for every farm, not set per farm |
| Weather compensation limits and rule inputs | backend `WEATHER_COMP_MAX_PCT`, `WEATHER_COMP_MAX_MS`, `MAX_WEATHER_RULES`, `WEATHER_METRIC_LIMITS` (`utils/weatherCompensation.util.ts`); firmware `WEATHER_COMP_MAX_PCT`, `WEATHER_COMP_MAX_MS`, `WEATHER_COMP_OFFLINE_MS` (`pid/WeatherCompensation.h`) |
| Automatic Work Order for offline devices | backend `WORK_ORDER_OFFLINE_DELAY_MIN` |
| Threshold breach that calls for a visit | backend `BREACH_VISIT_MIN` (`workOrder.service.ts`), checked each minute by `recoveryCheck.job.ts` |
| On-site photos | backend `MAX_PHOTO_BYTES`, `MAX_WORK_ORDER_PHOTOS` (`workOrder.service.ts`) |
| Target service life of a relay, safe-state age in the relay log | backend `RELAY_TARGET_LIFE_DAYS`, `SAFE_STATE_AFTER_MS` (`relayEvent.service.ts`); the budget divides `RELAY_SERVICE_LIMITS` |
| Short relay cycle, switching trade-off, candidate grid | backend `SHORT_CYCLE_SEC`, `GRID` (`utils/fuzzyModel.util.ts`), `SWITCHING_TRADEOFF_PTS` (`tuningSuggestion.service.ts`); daily 00:20 job `switchingReview.job.ts` |
| False-alert suggestion | backend `FALSE_ALERT_WINDOW_DAYS`, `FALSE_ALERT_MIN_COUNT`, `FALSE_ALERT_MIN_SHARE` (`switchingReview.service.ts`), run by the same 00:20 job |
| Lullaby track upload | backend `MAX_AUDIO_BYTES` (`audioTrack.service.ts`), web `MAX_AUDIO_BYTES` (`audioTrack.validation.ts`), nginx `client_max_body_size` (`deploy/nginx/nginx.conf`) |
| Supply voltage of the demo loads (A-9) | backend `LOAD_SUPPLY_VOLTAGE` (`energy.service.ts`): 5 V misting, 12 V fan, as the controller board of Section 3 |
| Recommendation expiry and effect window, rule inputs | backend `RECOMMENDATION_EXPIRY_DAYS`, `RECOMMENDATION_EFFECT_DAYS`, `RULE_VALUE_LIMITS`, `RULE_WINDOW_MIN_DAYS`, `RULE_WINDOW_MAX_DAYS`, `RULE_WORK_ORDER_TITLE_MAX` (`utils/recommendationRule.util.ts`); daily 06:30 job `recommendationEffect.job.ts` |
| Grace before an overdue plan escalates | backend `MAINTENANCE_GRACE_DAYS` |
| Reminder of a due or overdue plan, every 1 day at 07:00 | backend `maintenance.service` (`remindDuePlans`, `last_reminder_at` on the plan) |
| Photos required to report a preventive Work Order done | backend `MIN_PREVENTIVE_PHOTOS` in `workOrder.service` |
| Installation plan limits, default checklists of installation Work Orders | backend `MAX_CONTROLLERS_PER_ZONE`, `MAX_AI_NODES_PER_HOUSE`, `MAX_EXTRA_CHECKLIST`, `EXTRA_CHECKLIST_ITEM_MAX`, `PLAN_NOTE_MAX` (`installationPlan.service.ts`), `INSTALLATION_CHECKLIST` (`workOrder.service.ts`); an installation Work Order needs `MIN_PREVENTIVE_PHOTOS` too, and its commissioning check runs each minute in `recoveryCheck.job.ts` |
| Same period of the previous year, complete cycle | backend `HARVEST_SAME_PERIOD_DAYS`, `HARVEST_CYCLE_MIN_COMPLETENESS` |
| Gap between two telemetry samples | backend `MAX_GAP_MS` (`relayUsage.service.ts`), shared by the run hours and the energy estimate |
| Farm overview and house comparison | backend `LATEST_RETURN_RATE_DAYS` (`farmOverview.service.ts`), `DEFAULT_COMPARISON_DAYS` (`farms.controller.ts`), `DEFAULT_ENERGY_DAYS` (`analytics.controller.ts`), `MAX_PERIOD_DAYS` (`utils/period.util.ts`) |

---

## 6. Data Design

### 6.1 Conceptual Model and Logical ERD

**Conceptual model (level 1).** The business entities of SwiftletCare and how they relate, with no attribute, key or storage choice. `User` stands for every account; its role (Farm Owner, Farm Technician, Domain Expert, Administrator) decides which relationships it may take part in (Report 3, Section 2.4). Every lifecycle of Section 8 belongs to one of these entities, and every entity with a lifecycle has one.

```mermaid
erDiagram
  User ||--o{ Farm : "owns"
  User ||--o{ DeviceStockItem : "adds to stock"
  User ||--o{ ManualOverride : "performs"
  User |o--o{ Alert : "acknowledges"
  User ||--o{ ExpertVerdict : "gives"
  User ||--o{ DailyRating : "gives"
  User |o--o{ HealthReport : "concludes"
  User ||--o{ HarvestBatch : "records"
  User |o--o{ ReviewItem : "decides"
  User |o--o{ CoefficientProposal : "approves"
  User ||--o{ Notification : "receives"
  User }o--o{ House : "is assigned to"
  User ||--o{ WorkOrder : "carries out"
  User ||--o{ RecommendationRule : "writes"
  User ||--o{ ConfigurationProfile : "prepares"
  User |o--o{ HarvestCycle : "concludes"
  User ||--o{ ActivityRecord : "performs"
  Farm }o--o{ User : "has as member"
  Farm ||--o{ Invitation : "sends"
  Farm ||--o{ WeatherObservation : "has weather"
  Farm ||--o{ House : "contains"
  House ||--|{ Zone : "has"
  House ||--o{ CameraNode : "is watched by"
  House ||--o{ Alert : "raises"
  House ||--o{ DailyHealthStatus : "is assessed by"
  House ||--o{ HealthReport : "is summarised in"
  Zone ||--o{ Controller : "is regulated by"
  Zone ||--o{ Alert : "raises"
  Zone ||--o{ HarvestBatch : "yields"
  Zone ||--o{ ReviewItem : "opens"
  Zone ||--o{ CoefficientProposal : "receives"
  Controller ||--o{ SensorReading : "publishes"
  Controller ||--o{ ManualOverride : "is switched by"
  Controller ||--o{ AttractantTrack : "plays"
  CameraNode ||--o{ BirdCountSession : "records"
  CameraNode ||--o{ FiveMinuteCount : "counts"
  DeviceStockItem ||--o| Controller : "is registered as"
  DeviceStockItem ||--o| CameraNode : "is registered as"
  DefaultThreshold ||--o{ Zone : "seeds"
  Alert ||--o| ExpertVerdict : "is validated by"
  BirdCountSession ||--o{ FiveMinuteCount : "is computed from"
  DailyHealthStatus ||--o{ DailyRating : "is rated by"
  House ||--o{ WorkOrder : "has"
  Alert ||--o| WorkOrder : "opens"
  House ||--o{ MaintenancePlan : "is maintained by"
  MaintenancePlan ||--o{ WorkOrder : "makes due"
  RecommendationRule ||--o{ Recommendation : "raises"
  House ||--o{ Recommendation : "receives"
  Recommendation |o--o| WorkOrder : "becomes"
  ConfigurationProfile }o--o{ House : "is applied to"
  Zone ||--o{ HarvestCycle : "has"
  HarvestCycle ||--o| HarvestBatch : "is closed by"
  User ||--o{ InstallationPlan : "plans"
  House ||--o{ InstallationPlan : "is installed by"
  InstallationPlan ||--|{ PlannedDevice : "lists"
  DeviceStockItem |o--o{ PlannedDevice : "fills"
  PlannedDevice ||--o| WorkOrder : "is installed by"
  Controller ||--o{ RelayChange : "logs"
```

Each conceptual entity maps to one logical entity below; three are embedded in another logical entity, and one logical entity is purely technical.

| Conceptual entity | Logical entity | Note |
| --- | --- | --- |
| `User` | `USER` | Roles Farm Owner, Farm Technician, Domain Expert, Administrator; the assignment of technicians to houses is embedded in `HOUSE.technicians` |
| `Farm` | `FARM` |  |
| `Invitation` | `INVITATION` |  |
| `WeatherObservation` | `WEATHER_OBSERVATION` |  |
| `House` | `HOUSE` |  |
| `Zone` | `ZONE` | One floor of a house |
| `Controller` | `SENSOR_NODE` | ESP32 controller; relays embedded |
| `CameraNode` | `CAMERA_NODE` | AI node at an entrance |
| `DeviceStockItem` | `PROVISIONED_DEVICE` | Device label state (SM-16) derived from it |
| `DefaultThreshold` | `SYSTEM_SETTING` | `default_thresholds` of the singleton |
| `SensorReading` | `TELEMETRY` |  |
| `ManualOverride` | `RELAY_OVERRIDE_LOG` |  |
| `AttractantTrack` | `AUDIO_TRACK` |  |
| `Alert` | `ALERT` |  |
| `ExpertVerdict` | `ALERT` | Embedded as `expert_verdict` |
| `BirdCountSession` | `BIRD_COUNT_RECORD` |  |
| `FiveMinuteCount` | `BIRD_COUNT_BUCKET` |  |
| `DailyHealthStatus` | `HOUSE_HEALTH_DAY` |  |
| `DailyRating` | `HOUSE_HEALTH_DAY` | Embedded in `ratings` |
| `HealthReport` | `HOUSE_HEALTH_REPORT` |  |
| `HarvestBatch` | `HARVEST_BATCH` |  |
| `ReviewItem` | `PARAMETER_REVIEW` |  |
| `CoefficientProposal` | `COEFFICIENT_PROPOSAL` |  |
| `Notification` | `NOTIFICATION` |  |
| `ActivityRecord` | `AUDIT_LOG` | Source of the expert activity history |
| `WorkOrder` | `WORK_ORDER` | Checklist results, cause and photos embedded |
| `MaintenancePlan` | `MAINTENANCE_PLAN` | Checklist template embedded; counters on `SENSOR_NODE` |
| `RecommendationRule` | `RECOMMENDATION_RULE` |  |
| `Recommendation` | `RECOMMENDATION` | Evidence and measured effect embedded |
| `ConfigurationProfile` | `CONFIG_PROFILE` |  |
| `HarvestCycle` | `HARVEST_CYCLE` |  |
| `InstallationPlan` | `INSTALLATION_PLAN` |  |
| `PlannedDevice` | `INSTALLATION_PLAN` | Embedded in `devices`; its state (Report 3, Section 6.26) is derived |
| `RelayChange` | `RELAY_EVENT` |  |
| — | `PUSH_TOKEN` | Technical only: FCM token of a device |

**Logical ERD.** Entities with their attributes and keys, as stored.

```mermaid
erDiagram
  USER {
    ObjectId _id PK
    string email UK
    string role "ADMIN | FARM_OWNER | FARM_TECHNICIAN | DOMAIN_EXPERT"
    string full_name
    string status "ACTIVE | LOCKED | DELETION_REQUESTED | DELETED"
    string locked_reason
    date locked_at
    date deletion_requested_at
    date deleted_at
    bool must_change_password
    string telegram_chat_id
  }
  PUSH_TOKEN {
    ObjectId _id PK
    ObjectId user_id FK
    string token UK
    string platform "android | ios"
    date last_seen_at
  }
  FARM {
    ObjectId _id PK
    ObjectId owner_id FK
    string name
    string address
    object coordinates "lat, lng"
    array members "embedded: user_id, role, is_primary"
    bool is_deleted
  }
  INVITATION {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId invited_by FK
    string invited_email
    string invited_role
    array house_ids "Farm Technician: houses assigned on acceptance"
    string status "PENDING | ACCEPTED | DECLINED | EXPIRED"
    date expires_at
  }
  HOUSE {
    ObjectId _id PK
    ObjectId farm_id FK
    string name
    object bird_count_tuning "return_rate_drop_pct"
    object counting_schedule "seasonal profiles, temporary windows"
    array counting_schedule_history "schedule, effective_from (next day), changed_by, role"
    string last_session_check "VN date of the last evening check"
    object health_levels "BR-28 level boundaries"
    string stage "ATTRACTING | OCCUPIED"
    array stage_history
    array technicians "user_id, primary, roster shifts"
    array weather_rules "condition, offset, max duration"
    object weather_rules_proposal "rules a Farm Owner proposed before 09/12/2026, proposed_by, proposed_at (BR-22)"
    array tuning_history
    bool is_deleted
    date deleted_at
    ObjectId deleted_by FK
  }
  ZONE {
    ObjectId _id PK
    ObjectId house_id FK
    ObjectId farm_id FK
    string name
    object thresholds
    object fuzzy_tuning
    object detection_tuning
    number config_version
    array threshold_history
    array fuzzy_tuning_history
    array detection_tuning_history
    bool is_deleted
    date deleted_at
    ObjectId deleted_by FK
  }
  SENSOR_NODE {
    ObjectId _id PK
    string device_id UK
    ObjectId zone_id FK
    string status "PENDING | ONLINE | OFFLINE"
    date decommissioned_at
    object relays "per relay: state, mode AUTO|MANUAL, override_expiry, override_by"
    string firmware_version
    date last_heartbeat
    string last_reset_reason
    number applied_config_version
    string config_sync "PENDING | APPLIED | MISMATCH | UNKNOWN"
    object actuator_baseline "learned normal current per load"
    bool speaker_ready "speaker module answers, firmware 2.4.2 or later"
    string wifi_ssid "Wi-Fi in use, from the heartbeat"
    object wifi_change "ssid, status PENDING | APPLIED | FAILED, requested_at; never the password"
    object run_hours "pump, fan since last service"
    object switch_counts "pump, fan since last service"
    object weather_offset "value, expires_at"
    bool simulated
    object ota_pending "version, requested_at, sha256 or rollout_id, progress (stage, percent)"
    object ota_failed "version, failed_at, reason (TIMEOUT or the reason the controller reported), url and sha256 or rollout_id (to send it again)"
  }
  CAMERA_NODE {
    ObjectId _id PK
    string device_id UK
    ObjectId house_id FK
    string status "PENDING | ONLINE | OFFLINE"
    date decommissioned_at
    date last_heartbeat
    number fps
    string model_version
    array counting_rings
    array default_rings
    object counting_ring
    array counting_ring_history
  }
  PROVISIONED_DEVICE {
    ObjectId _id PK
    string device_id UK
    string kind "SENSOR | CAMERA"
    string activation_key_hash
    string broker_secret_hash
    date claimed_at
    date key_reissued_at
    date revoked_at
  }
  TELEMETRY {
    ObjectId node_id FK
    ObjectId zone_id FK
    date timestamp
    number temperature
    number humidity
    number nh3_ppm
    number co2_ppm
    number light_lux
    number sound_db
    array stale_fields "sensors reported stale"
    bool is_anomaly
    array anomaly_fields
    number misting_pct
    number ventilation_pct
    number pump_current_a
    number fan_current_a
    bool buffered
  }
  RELAY_OVERRIDE_LOG {
    ObjectId _id PK
    ObjectId node_id FK
    ObjectId zone_id FK
    ObjectId started_by FK
    string relay
    bool state
    bool alert_confirmed
    date started_at
    date expires_at
    date ended_at
    string end_reason "EXPIRED | CLEARED_EARLY | REPLACED"
  }
  RELAY_EVENT {
    ObjectId node_id FK
    ObjectId zone_id FK
    date at
    string relay "misting | ventilation | speaker"
    bool state
    string mode "AUTO | MANUAL"
    string cause "AUTO | MANUAL | OVERRIDE_END | SAFE_STATE | MISTING_LATCH"
    number temperature
    number humidity
    number demand_pct
    number compensation_pct
    ObjectId override_log_id FK
  }
  INSTALLATION_PLAN {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId house_id FK
    ObjectId created_by FK
    string status "DRAFT | SUBMITTED | ALLOCATED | INSTALLING | COMMISSIONED | CANCELLED"
    string note
    string return_reason
    array extra_checklist
    array devices "kind, zone_id, provisioned_device_id, work_order_id, received_at, commissioned_at"
    date submitted_at
    date allocated_at
    date commissioned_at
  }
  AUDIO_TRACK {
    ObjectId _id PK
    ObjectId node_id FK
    number track_number
    bool synced_to_sd
  }
  ALERT {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId zone_id FK "zone alerts"
    ObjectId house_id FK "house alerts"
    ObjectId node_id FK
    string event_id "device event, unique per node"
    string incident_key "type, farm, zone or house, device (load, plan); one open alert per key"
    string type
    string severity "from the type (BR-15)"
    string status "ACTIVE | ACKNOWLEDGED | DISMISSED | RESOLVED"
    string previous_status "status before DISMISSED"
    object details "metric, observed, threshold, direction, started_at, reset_reason"
    object metadata "FORECAST_BREACH: predicted breach, outcome REACHED | NOT_REACHED when it resolves (ALERT-FR-011)"
    object expert_verdict "result, note, by, role, at"
    array onsite_checks "technician, requested_at, observation, note, photo, answered_by, answered_at"
    object routing "technician on duty, owners notified (ALERT-FR-017)"
    object site_cause "cause, photos, by, at (ALERT-FR-018)"
    number occurrence_count
    date renotified_at
    date escalated_at
    date resolved_at
  }
  BIRD_COUNT_RECORD {
    ObjectId _id PK
    ObjectId camera_node_id FK
    ObjectId house_id FK
    string session_date
    string session_type "MORNING_EXIT | EVENING_ENTRY"
    string window_start
    string window_end
    number entry_count
    number exit_count
    date computed_at
  }
  BIRD_COUNT_BUCKET {
    ObjectId camera_node_id FK
    ObjectId house_id FK
    date bucket_start
    number entry_count
    number exit_count
  }
  HOUSE_HEALTH_DAY {
    ObjectId _id PK
    ObjectId house_id FK
    ObjectId farm_id FK
    string date "Vietnam day"
    object indicators "environment, air, flock, noise: value and level"
    object completeness "per source"
    string current_status "GOOD | WATCH | ACTION | INSUFFICIENT_DATA"
    array current_reasons "code, source, level, values"
    date computed_at
    array ratings "by, role, outcome RATED | SKIPPED, rating, note, at, snapshot status and reasons"
  }
  HOUSE_HEALTH_REPORT {
    ObjectId _id PK
    ObjectId house_id FK
    ObjectId farm_id FK
    string kind "DAILY | WEEKLY | MONTHLY | CUSTOM"
    date period_start
    date period_end
    object house_metrics
    array zone_sections
    object expert_conclusion "text, by, at, edited_at"
  }
  WEATHER_OBSERVATION {
    ObjectId _id PK
    ObjectId farm_id FK
    date hour
    number temperature
    number humidity
    number precipitation_mm
  }
  NOTIFICATION {
    ObjectId _id PK
    ObjectId user_id FK
    string title
    object ref "kind: alert | health_report | health_day | expert_decision | parameter_review | coefficient_proposal | work_order | device_action | weather_rules | config_profile | recommendation_rule | harvest_cycle | invitation; id"
    ObjectId farm_id FK "place of a notification without ref, to remove it with the place; GET /notifications also returns the place found from ref"
    ObjectId house_id FK
    ObjectId zone_id FK
    date read_at
    date created_at
  }
  HARVEST_BATCH {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId zone_id FK
    ObjectId created_by FK
    string trace_code UK
    date harvest_date
    number nest_count
    number weight_grams
    string nest_type
    string photo_object_key
    object env_snapshot
    object flock_snapshot "of the zone's house"
    string status "DRAFT | CONFIRMED"
    ObjectId confirmed_by FK
    date confirmed_at
    ObjectId cycle_id FK
    bool is_deleted
  }
  WORK_ORDER {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId house_id FK
    ObjectId alert_id FK "repair from an alert"
    ObjectId plan_id FK "preventive"
    ObjectId recommendation_id FK
    ObjectId installation_plan_id FK
    string kind "REPAIR | PREVENTIVE | INSTALLATION"
    string status "OPEN | IN_PROGRESS | WAITING_PARTS | VERIFYING | AWAITING_APPROVAL | CLOSED | CANCELLED"
    string outcome "FIXED | FALSE_ALERT | DEVICE_DAMAGED | NOT_RESOLVED"
    object replacement "provisioned_device_id, requested_at, allocated_at, received_at"
    ObjectId assignee_id FK
    string cause "WATER | NOZZLE | PUMP | FAN | DOOR | SENSOR | SPEAKER | OTHER"
    array photos "object keys"
    array checklist "item, result, photo"
    string result "REPAIRED | SELF_RECOVERED | DONE | FALSE_ALERT | COMMISSIONED"
    date opened_at
    date started_at
    date done_at
    date verified_at
    date closed_at
    date escalated_at
    object device_left "kind REMOVED | REPLACED | MOVED, at"
  }
  MAINTENANCE_PLAN {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId house_id FK
    string equipment "PUMP | FAN | SENSOR | NOZZLE | CALIBRATION"
    string basis "RUN_HOURS | SWITCHES | CALENDAR"
    number interval
    array checklist_template
    string state "SCHEDULED | DUE | OVERDUE | RETIRED"
    date next_due_at
  }
  RECOMMENDATION_RULE {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId author_id FK
    string name
    string indicator
    string comparison
    number value
    number window_days
    object action "work order type or parameter change"
    string source "where the rule comes from"
    bool active
  }
  RECOMMENDATION {
    ObjectId _id PK
    ObjectId rule_id FK
    ObjectId house_id FK
    object rule_snapshot "the rule when raised"
    string status "OPEN | ACCEPTED | REJECTED | EXPIRED | MEASURED"
    object evidence
    string reject_reason
    ObjectId work_order_id FK
    array review_ids "one review item per zone"
    object effect "before, after, change"
    date raised_at
    date decided_at
    date expired_at
  }
  CONFIG_PROFILE {
    ObjectId _id PK
    ObjectId farm_id FK
    ObjectId author_id FK
    string name
    string stage "ATTRACTING | OCCUPIED | any"
    object thresholds
    object fuzzy_tuning
    object detection_tuning
    object speaker_schedule
    string status "DRAFT | APPROVED | ARCHIVED"
    array applications "house_id, by, at"
  }
  HARVEST_CYCLE {
    ObjectId _id PK
    ObjectId zone_id FK
    ObjectId house_id FK
    date start_date
    date end_date
    ObjectId closing_batch_id FK
    object yield "nest count, weight"
    object comparison "previous cycle, same period last year"
    object health "GOOD share, mean return rate, time in range"
    number completeness
    string status "OPEN | CLOSED | CONCLUDED"
    object conclusion "author, text, at"
  }
  AUDIT_LOG {
    ObjectId _id PK
    ObjectId actor_id FK
    string actor_role
    ObjectId farm_id FK
    string action
    string target_type
    string target_id
    object before
    object after
    string source_ip
    string client
    string correlation_id
    date created_at
  }
  PARAMETER_REVIEW {
    ObjectId _id PK
    ObjectId target_id "zone, house or camera of the group"
    ObjectId zone_id FK
    ObjectId house_id FK
    ObjectId camera_node_id FK
    ObjectId changed_by FK
    string group "thresholds | fuzzy | detection | return_rate_drop | health_levels | counting_schedule | counting_ring"
    string kind "CHANGE | PROPOSAL"
    string source "OWNER | TECHNICIAN | FALSE_ALERT_REVIEW"
    ObjectId work_order_id FK "threshold proposal"
    object old_values
    object new_values
    string status "PENDING_REVIEW | ACCEPTED | REVERTED | ADJUSTED | PROPOSED | REJECTED"
    ObjectId reviewed_by FK
  }
  COEFFICIENT_PROPOSAL {
    ObjectId _id PK
    ObjectId zone_id FK
    ObjectId submitted_by FK "none when the daily review opened it"
    string source "OWNER | SWITCHING_REVIEW"
    string review_date "day reviewed, SWITCHING_REVIEW only"
    object suggested_values
    object current_values
    object predicted "in-range time, switches per relay"
    string status "PROPOSED | APPROVED | REJECTED | SUPERSEDED"
    string note
  }
  SYSTEM_SETTING {
    bool _singleton UK
    object default_thresholds
    array default_threshold_history "values, source, by, at"
  }

  USER ||--o{ FARM : "owns"
  FARM }o--o{ USER : "members"
  USER ||--o{ PUSH_TOKEN : "registers"
  FARM ||--o{ INVITATION : "invites"
  FARM ||--o{ HOUSE : "has"
  HOUSE ||--o{ ZONE : "has floors"
  ZONE ||--o{ SENSOR_NODE : "controlled by"
  HOUSE ||--o{ CAMERA_NODE : "entrances"
  PROVISIONED_DEVICE ||--o| SENSOR_NODE : "registered as"
  PROVISIONED_DEVICE ||--o| CAMERA_NODE : "registered as"
  SENSOR_NODE ||--o{ TELEMETRY : "publishes"
  SENSOR_NODE ||--o{ RELAY_OVERRIDE_LOG : "overridden"
  SENSOR_NODE ||--o{ AUDIO_TRACK : "plays"
  ZONE ||--o{ ALERT : "zone alerts"
  HOUSE ||--o{ ALERT : "house alerts"
  CAMERA_NODE ||--o{ BIRD_COUNT_RECORD : "sessions"
  CAMERA_NODE ||--o{ BIRD_COUNT_BUCKET : "5-minute counts"
  HOUSE ||--o{ HOUSE_HEALTH_DAY : "assessed daily"
  HOUSE ||--o{ HOUSE_HEALTH_REPORT : "reported"
  FARM ||--o{ WEATHER_OBSERVATION : "weather"
  USER ||--o{ NOTIFICATION : "receives"
  ZONE ||--o{ HARVEST_BATCH : "harvested"
  USER ||--o{ AUDIT_LOG : "acts"
  ZONE ||--o{ PARAMETER_REVIEW : "owner changes"
  HOUSE ||--o{ PARAMETER_REVIEW : "owner changes"
  ZONE ||--o{ COEFFICIENT_PROPOSAL : "suggestions"
  HOUSE ||--o{ WORK_ORDER : "work orders"
  ALERT ||--o| WORK_ORDER : "repair"
  MAINTENANCE_PLAN ||--o{ WORK_ORDER : "preventive"
  USER ||--o{ WORK_ORDER : "assignee"
  HOUSE ||--o{ MAINTENANCE_PLAN : "plans"
  FARM ||--o{ RECOMMENDATION_RULE : "rules"
  RECOMMENDATION_RULE ||--o{ RECOMMENDATION : "raises"
  HOUSE ||--o{ RECOMMENDATION : "receives"
  FARM ||--o{ CONFIG_PROFILE : "profiles"
  ZONE ||--o{ HARVEST_CYCLE : "cycles"
  HARVEST_CYCLE ||--o| HARVEST_BATCH : "closed by"
  HOUSE ||--o{ INSTALLATION_PLAN : "installation"
  INSTALLATION_PLAN ||--o{ WORK_ORDER : "installation"
  PROVISIONED_DEVICE |o--o{ INSTALLATION_PLAN : "allocated to"
  SENSOR_NODE ||--o{ RELAY_EVENT : "relay changes"
```

The expert activity history of a farm (EXPERT-FR-009) is read from `AUDIT_LOG` by `farm_id` and actor role; it is not a separate entity. The device label state (SM-16) is derived from `PROVISIONED_DEVICE` and the node registered with its device ID.

### 6.2 Collections

| Collection | Entity | Key indexes | Notes |
| --- | --- | --- | --- |
| `users` | User | `email` unique; `status` | Password hash and reset-code hashes never returned by the API |
| `pushtokens` | Push token | `token` unique; `user_id` | Removed at sign-out and when FCM reports it invalid |
| `farms` | Farm | `owner_id`, `members.user_id` | Members embedded with role |
| `invitations` | Invitation | `token` unique; `farm_id + invited_email + status` | 7-day expiry by job |
| `houses` | House | `farm_id`; `technicians.user_id` | Counting schedule, health levels, return-rate drop, stage with history, technicians and roster, weather compensation rules; soft-deleted (`is_deleted`), name unique among the farm's houses not deleted (FARM-FR-002) |
| `zones` | Zone | `house_id`, `farm_id` | `farm_id` immutable; histories embedded; `config_version` raised by every change; soft-deleted with its house or alone, name unique among the house's zones not deleted (FARM-FR-002) |
| `sensornodes` | Controller | `device_id` unique; `zone_id`; `status + last_heartbeat` | Relays embedded, one expiry per relay; run hours, switch counts, weather offset; `simulated` flag |
| `cameranodes` | AI node / camera | `device_id` unique; `house_id` | Counting ring and its history; IP camera address with the password sealed (`camera_source`, D22) and the camera status reported by the AI node |
| `provisioneddevices` | Device stock | `device_id` unique; `chip_mac` unique when set; `setup_code_hash` unique when set | Hashes of the activation key, the broker secret and the AI node setup code (D22); MAC of the chip flashed over USB |
| `firmwarerollouts` | Firmware rollout (D21) | `targets.node_id + status`; `targets.token_hash` | Controllers embedded with their state, attempts and the hash of their download token, never returned |
| `firmwareimages` | Firmware for the flashing station | `version` unique | SHA-256 and storage key of the factory image (D9); the file is served only to the Administrator |
| `telemetries` | Telemetry | `node_id + timestamp` unique; `zone_id + timestamp`; TTL on `timestamp` | One stored sample per 10 s per device; the unique index drops a re-sent buffered sample |
| `relayoverridelogs` | Override | `node_id + started_at`; `zone_id + started_at` | Source of the autonomy ratio |
| `relayevents` | Relay change (ENV-FR-031) | `node_id + relay + at` unique; `zone_id + at`; TTL on `at` | Cause and the readings behind it; the unique index drops a change received twice |
| `audiotracks` | Attractant track | `node_id + track_number` unique | |
| `alerts` | Alert | `farm_id + zone_id + node_id + type + status`; partial `house_id + type + status`; partial unique `node_id + event_id`; partial unique `incident_key` while `ACTIVE`, `ACKNOWLEDGED` or `DISMISSED` (ALERT-FR-008); TTL on `resolved_at` | Expert verdict embedded |
| `birdcountrecords` | Session count | `camera_node_id + session_type + session_date` unique; `house_id + session_date` | Computed from the buckets of the day's windows |
| `birdcountbuckets` | 5-minute count | `camera_node_id + bucket_start` unique; TTL | |
| `househealthdays` | Daily health status | `house_id + date` unique; `farm_id + date` | Ratings with their snapshots embedded |
| `househealthreports` | Health report | `house_id + kind + period_start + period_end` unique | Zone sections and conclusion embedded |
| `weatherobservations` | Weather hour | `farm_id + hour` unique; TTL | |
| `weathercompensations` | Weather compensation sent | `house_id + sent_at` | One row per non-zero offset sent to a house, with the rule and the forecast used, so that NFR-16 compares the hours with and without it |
| `notifications` | In-app notification | `user_id + created_at`; TTL | |
| `harvestbatches` | Harvest | `trace_code` unique; `farm_id + harvest_date`; `zone_id + status` | `DRAFT` until confirmed; soft delete; photo in MinIO |
| `auditlogs` | Audit entry | `actor_id + created_at`, `farm_id + created_at`, `target_type + target_id`, `action + created_at` | Source of the expert activity history |
| `parameterreviews` | Review item | `target_id + group` (unique while `PENDING_REVIEW`), `zone_id + group + status` | One open item per zone, house or camera and group (`npm run migrate:review-targets`) |
| `coefficientproposals` | Proposal | `zone_id + status`; `zone_id` unique while `PROPOSED` | One open proposal per zone |
| `systemsettings` | Singleton settings | `_singleton` unique | Default thresholds and their sourced history |
| `workorders` | Work Order | `house_id + status`; `assignee_id + status`; partial unique `alert_id` while not closed; `installation_plan_id` | One open Work Order per alert; photos in MinIO; outcome and replacement request embedded |
| `installationplans` | Installation plan (D23) | `house_id` unique while not `COMMISSIONED` or `CANCELLED`; `devices.provisioned_device_id`; `status` | Planned devices embedded with their stock entry and Work Order (BR-47) |
| `maintenanceplans` | Maintenance plan | `house_id + equipment`; `state + next_due_at` | Checklist template embedded |
| `recommendationrules` | Recommendation rule | `farm_id + active` | |
| `recommendations` | Recommendation | `rule_id + house_id` unique while `OPEN`; `house_id + status` | Evidence and effect embedded |
| `configprofiles` | Configuration profile | `farm_id + status` | Applications embedded |
| `harvestcycles` | Harvest cycle | `zone_id + start_date` unique; `house_id + end_date` | Conclusion embedded |

The exact field list, types and indexes of every collection are those of the database script (6.5).

### 6.3 Data Retention

Report 3, BR-36 sets the retention periods; this table is how they are enforced.

| Data | Period (BR-36) | Mechanism |
| --- | --- | --- |
| Telemetry | 90 days | TTL index on `telemetries.timestamp` |
| Relay changes | 90 days | TTL index on `relayevents.at` |
| 5-minute bird counts | 90 days | TTL index on `birdcountbuckets.bucket_start` |
| Hourly weather | 90 days | TTL index on `weatherobservations.hour` |
| In-app notifications | 90 days | TTL index on `notifications.created_at` |
| Resolved alerts | 180 days after resolution | TTL index on `alerts.resolved_at` |
| Session recordings of the cameras | 15 days | A lifecycle rule of the storage bucket removes the objects under `recordings/` after 16 days; on the VPS the `sessionRecording` job removes the oldest segments not moved yet while the disk is short (no database record) |
| Session counts, daily statuses and ratings, reports, harvests and harvest cycles, override logs, histories, weather compensations sent, installation plans, Work Orders, maintenance plans and records, recommendations and rules, configuration profiles, audit log | Life of the installation | No TTL; soft delete where a requirement asks for it |

### 6.4 Schema Migrations

The Iteration 1 database is carried into this design by idempotent scripts (`npm run migrate:*`), run once at deployment (Section 11).

| Migration | Collections | Requirement |
| --- | --- | --- |
| Alert types renamed (`PUMP_DRY` → `MISTING_INEFFECTIVE`, `POWER_OUTAGE` → `UNEXPECTED_RESTART`), `PREDATOR_DETECTED` alerts removed, `DISMISSED` and `previous_status` added | `alerts` | THREAT-FR-011, 012, EXPERT-FR-003 |
| `is_active` replaced by `status` with the lock and deletion dates | `users` | Report 3 §6.14 |
| Zalo and SMS notification preferences removed | `users` | Report 3 §8 |
| One `control_mode` and one `override_expiry` per controller replaced by the embedded `relays` object; `heating` relay field removed; unused device states `ERROR`, `DEGRADED` mapped to `ONLINE` | `sensornodes`, `cameranodes` | BR-20, Report 3 §6.6 |
| Broker secret issued for every device in the stock (to be flashed), `claimed_at`, `revoked_at` | `provisioneddevices` | FARM-FR-010, BR-27 |
| `config_version` on zones, `applied_config_version` on controllers | `zones`, `sensornodes` | ENV-FR-027 |
| Severity of open alerts set from the type (BR-15) and `incident_key` filled, open duplicates of one incident merged into the first, then the unique index built (`npm run migrate:alert-incidents`) | `alerts` | ALERT-FR-001, 008 |
| Weekly zone reports moved into the house report `WEEKLY` of the same period, the expert's conclusion kept and prefixed with the zone name, the old figures kept for a zone whose telemetry has expired (90 days), then the old collection dropped (`npm run migrate:zone-reports`; no code reads zone reports any more) | `zonehealthreports` → `househealthreports` | EXPERT-FR-005, 006, BR-36 |
| Unused harvest state `ARCHIVED` removed; `nest_type`, `photo_object_key` | `harvestbatches` | HARVEST-FR-001 |
| `ip_address` renamed `source_ip`; `before` and `after` copied out of `metadata` (`npm run migrate:erd-fields`, with the `users.status` row above) | `auditlogs` | AUTH-FR-007 |
| `sla_hours` removed from the settings | `systemsettings` | Report 3 §8 |
| New collections created empty | `pushtokens`, `househealthdays`, `weatherobservations`, `weathercompensations`, `parameterreviews`, `coefficientproposals` | ALERT-FR-002, ANALYTICS-FR-012, 013, ENV-FR-028, EXPERT-FR-010, 011 |

### 6.5 Database Script

`docs/database/init.mongo.js` creates every collection with a `$jsonSchema` validator (types, required fields, enumerations, nested objects and arrays) and all indexes, including unique, partial and TTL indexes. It is **generated from the Mongoose models** by `npm run db:script` (`backend/src/utils/dbScript.util.ts`), so the script and the models always describe the same data, and every model change that brings the code closer to the ERD above regenerates it:

- `tests/unit/utils/dbScript.util.test.ts` fails if the committed script differs from what the models produce, so a model change cannot be merged without regenerating it;
- `tests/integration/databaseScript.test.ts` enforces the validators (`validationLevel: strict`, `validationAction: error`) on a MongoDB instance and writes real documents through the models, and checks that a document missing a required field is rejected.

Run: `mongosh "<MONGODB_URI>" docs/database/init.mongo.js` (safe to run twice). Seed data for demonstrations: `npm run seed`.

---

## 7. Interface Design

### 7.1 REST API

The full contract (paths, parameters, bodies, responses, roles) is `docs/api/api-spec.yaml`. Every response uses `{ success, data?, meta?, error? }`; lists paginate (default 20, max 100); routes are unprefixed.

| Router | Main resources |
| --- | --- |
| `/auth` | Login, refresh, logout, first-sign-in password change, password reset, account creation from an invitation link, notification preferences, Telegram link, deletion request (no public sign-up) |
| `/farms` | Farms, members, houses (edit, soft delete, stage, technicians and roster, weather compensation rules), zones (edit, soft delete), thresholds and reset, fuzzy tuning, detection tuning, bird-count tuning |
| `/invitations` | Accept, decline |
| `/devices` | Sensor nodes (register, move and remove, by the Farm Owner or the Farm Technician of the house for SF-01; relay override, speaker schedule, audio tracks, remote commands, history), camera nodes (register, counting ring, stream token, recorded sessions of a day) |
| `/telemetry` | Latest and history |
| `/alerts` | List (by farm, house, zone, device `nodeId`), detail, acknowledge, verdict, verdict statistics, evidence of an inferred alert, on-site check request and answer (EXPERT-FR-021) |
| `/analytics` | Charts (with the farm's hourly outdoor weather on the same buckets, ANALYTICS-FR-013), comparison, control performance, forecast, coefficient suggestion, autonomy, relay log and daily switching review (ANALYTICS-FR-018, 019), bird counts (current, daily, trends, buckets, correlation) |
| `/health-reports` | Daily, weekly and monthly reports per house and conclusions; disagreeing days and house levels (EXPERT-FR-022); daily health statuses of a house; rating and skipping of a day; CSV of daily indicators (with the status, whether or not the caller has rated the day, BR-31) |
| `/expert-activity` | Expert activity history of a farm (EXPERT-FR-009), review items, threshold and false-alert proposals and coefficient proposals (EXPERT-FR-010, 011, 023, OPS-FR-010), the Farm Owner's reminders to the expert (BR-22) |
| `/notifications` | Inbox, mark read; push-token registration and removal (ALERT-FR-002) |
| `/harvests` | Harvest batches (entry, confirmation), harvest cycles of a zone and the season conclusion |
| `/work-orders` | Work Orders: list per house, device `nodeId` or assignee, open, start, done with its outcome, cause, photos and checklist, replacement request, approve, reopen, cancel, reassign |
| `/installation-plans` | Installation plans of a house: create, edit, submit, cancel (Farm Owner); submitted plans, allocate, return (Administrator); receive by label, report missing or defective (Farm Owner, Farm Technician of the house); progress of each planned device |
| `/maintenance` | Maintenance plans and checklist templates, maintenance and calibration records, due list |
| `/recommendations` | Recommendation rules (expert; the Farm Owner's wait inactive on a farm with an expert, BR-22), recommendations of a house, accept, reject, effect per rule |
| `/profiles` | Configuration profiles: draft (expert or Farm Owner), approve and archive (expert), apply to houses (Farm Owner) |
| `/farms/{id}/overview`, `/farms/{id}/comparison` | Farm overview and house comparison with MTTA, MTTR and energy (ANALYTICS-FR-015…017, OPS-FR-009) |
| `/admin`, `/system` | Provisioned-device stock (add and return the activation key and the broker secret once, revoke, re-issue key, flash over USB, firmware catalog used by the flashing station and by rollouts), firmware rollouts (`/ota`: upload a new version to the catalog, its version read from the file, then a new rollout opens on it; rollouts with their progress, a new rollout with version and controllers, pause, resume, cancel, retry a controller), Farm Owner's account, lock, deletion requests, default thresholds, audit log, technical overview with every device and its device alerts |
| `/internal/stream-auth`, `/internal/mqtt-auth` | MediaMTX authorisation (publish, read, playback) and EMQX device authentication (no user token, reachable only inside the Docker network) |

### 7.2 MQTT

Every device has its own topic tree `swiftletcare/dev/{deviceId}/…` and its own broker credential (D3). EMQX authenticates a device through `POST /internal/mqtt-auth` (device ID and secret checked against the stock, refused once revoked) and authorises it with one static rule: a device publishes and subscribes only under `swiftletcare/dev/${username}/#`; the backend's service account subscribes to `swiftletcare/dev/+/…` with a persistent session and QoS 1. The backend resolves the farm, house and zone from the device record; a payload whose `deviceId` differs from the topic is dropped.

| Topic (under `swiftletcare/dev/{deviceId}/`) | Direction | Payload (main fields) | QoS |
| --- | --- | --- | --- |
| `telemetry` | controller → cloud | `deviceId`, six readings, stale sensors, `control_output`, `pump_current_a`, `fan_current_a`, timestamp | 0 |
| `telemetry/buffered` | controller → cloud | Samples from the offline buffer, each with its own timestamp; deleted from flash on PUBACK | 1 |
| `heartbeat` | controller → cloud | `deviceId`, firmware version, RSSI, free heap, uptime, reset reason, IP, `appliedConfigVersion` (the `config_version` last applied; absent from firmware before 2.1.0), `actuatorBaseline` (learned normal current of the pump and the fan, A, for the loads learned so far; firmware 2.3.1 or later, BR-45), `speakerReady` (the DFPlayer and its memory card answer; firmware 2.4.2 or later, FARM-FR-006), `wifiSsid` (the Wi-Fi in use), `wifiChange` (`ssid`, `result: FAILED` after a remote Wi-Fi change it could not keep; firmware 2.4.4 or later, FARM-FR-003b) `otaError` (`version`, `reason`, `issuedAt` of the OTA command whose download failed, until the next OTA command or restart; firmware 2.4.10 or later, FARM-FR-013) and `actuatorOk` (`reading`: the current was read last time; `misting`, `ventilation`: `{on, off}`, the load was seen to follow its relay for 30 s while ON / OFF since the start, a relearn or its last fault; only from a board that measures currents, firmware 2.4.15 or later; the backend resolves the matching `ACTUATOR_FAULT`, BR-16) | 0 |
| `heartbeat` | AI node → cloud | `deviceId`, model version, processed frames per second (0 while the camera gives no video), `cameraStatus` (`OK`, `NO_SOURCE`, `AUTH_FAILED`, `UNREACHABLE`, `NO_FRAMES`; D22), `defaultRings` (its default counting ring, shown on the web while no ring is drawn); sent by its own timer, so it goes out while the camera gives no frames | 0 |
| `relay/status` | controller → cloud | `deviceId`, per relay: state, mode, expiry; `commandId` of the command that caused the change, if any | 1 |
| `alert` | controller → cloud | `deviceId`, `eventId`, type, severity (for the log only: the backend sets the severity from the type, BR-15), details (reset reason for `UNEXPECTED_RESTART`; `sensors`, the keys of the sensors that did not answer, for `SENSOR_FAULT` and `RS485_BUS_FAILURE` from firmware 2.4.6; `load`, `fault`, `normalCurrentA`, `currentA` for `ACTUATOR_FAULT`, where `fault: NO_READING` from firmware 2.4.13 has no `load`); kept in NVS until PUBACK | 1 |
| `vision/bird-count` | AI node → cloud | Session counts every 30 s, or `kind: BUCKET` 5-minute counts | 1 |
| `vision/alert` | AI node → cloud | `EDGE_AI_DEGRADED` with the frame rate | 1 |
| `ota/progress` | controller → cloud | `deviceId`, `version` and `issuedAt` of the running OTA command, `stage` (`RECEIVED`, `DOWNLOADING` with `percent` at 0 and every 10 %, `REBOOTING`); the backend keeps it in `ota_pending.progress` only for the pending update (firmware 2.4.11 or later, FARM-FR-013) | 0 |
| `config` | cloud → device | Retained. Controller: thresholds, fuzzy and detection parameters, speaker settings, `config_version`. AI node: `counting_rings` (0–4, `[]` = its default ring), `config_version`, `session_windows` (morning and evening windows of the next 7 days of the house's counting schedule, VISION-FR-019), `camera_source_version` (version of the camera address entered on the web; the address itself is fetched over HTTPS, D22) | 1 |
| `compensation` | cloud → controller | Retained. `deviceId`, `offset_pct` (−10…+10, 0 when no rule holds), `expires_at` (epoch ms, like `issuedAt`), `rule_id` (null with offset 0); the controller uses 0 after `expires_at` or 2 h without the broker, and keeps a message received before its clock is set until it is (BR-38) | 1 |
| `cmd` | cloud → device | Envelope `commandId`, `type` (`RELAY`, `CLEAR_OVERRIDE`, `AUDIO`, `RESTART`, `OTA`, `SET_WIFI` with `ssid` and `password`, firmware 2.4.4 or later, `RELEARN_CURRENT` without payload, firmware 2.4.13 or later), `issuedAt`, payload. Applied once per `commandId`; `RELAY`, `AUDIO`, `RESTART` and `SET_WIFI` older than BR-35 are not applied | 1 |

Retained messages are never ingested by the backend. A move to another zone only updates the database and republishes `config`; nothing is sent about farm, house or zone.

### 7.3 WebSocket (Socket.io)

Clients authenticate with the access token. Rooms: `zone:<id>` (`JOIN_ZONE`), `house:<id>` (`JOIN_HOUSE`) and the personal room `user:<id>`. Server events: `TELEMETRY_UPDATE`, `RELAY_UPDATE`, `DEVICE_STATUS_CHANGE`, `ALERT_NEW`, `RECOMMENDATION_NEW`, `BIRD_COUNT_UPDATE`, `NOTIFICATION_NEW`, `DATA_CHANGED`. `DATA_CHANGED` tells every open screen that data changed, so the pages of every role update without a reload: it carries only the names of the changed groups (the first segment of the route, such as `alerts` or `work-orders`), never ids or data, and the client reloads what it shows through the API, where permissions are checked. It is sent after every successful write request of a signed-in user (to that user's room only for `/notifications`), after a background job that changed something, with every `ALERT_NEW`, `DEVICE_STATUS_CHANGE` and `RECOMMENDATION_NEW`, and for the progress of an update; events within 300 ms go out as one. Escalations and Work Orders have no event of their own: an escalation (ALERT-FR-017) goes to the Farm Owners by push and Telegram (ALERT-FR-002, 013), and a Work Order that is opened, reopened, reassigned, not started in time or awaiting approval is notified in the app, so `NOTIFICATION_NEW` carries it; starting, approving and cancelling one notify nobody. `RECOMMENDATION_NEW` goes to `house:<id>` with the recommendation id, house id, rule name and the day the rule held.

---

## 8. State Machine Diagrams

One diagram per lifecycle of Report 3, Section 6, named after the entity of the conceptual model (Section 6.1) that owns it. Transition labels name the triggering requirement; the diagrams add no rule of their own.

### 8.1 Alert — status (SM-01)

```mermaid
stateDiagram-v2
  [*] --> ACTIVE : incident detected, no open alert (ALERT-FR-001, 008)
  ACTIVE --> ACTIVE : same incident again, count +1 (ALERT-FR-008)
  ACTIVE --> ACKNOWLEDGED : Farm Owner acknowledges (ALERT-FR-009)
  ACTIVE --> DISMISSED : expert rejects (EXPERT-FR-003)
  ACKNOWLEDGED --> DISMISSED : expert rejects (EXPERT-FR-003)
  DISMISSED --> DISMISSED : same incident again, silent (ALERT-FR-008)
  DISMISSED --> ACTIVE : verdict changed to CONFIRMED, was ACTIVE (EXPERT-FR-003)
  DISMISSED --> ACKNOWLEDGED : verdict changed to CONFIRMED, was ACKNOWLEDGED (EXPERT-FR-003)
  ACTIVE --> RESOLVED : condition recovers, device back, farm deleted (ALERT-FR-008, THREAT-FR-009, FARM-FR-001, BR-16)
  ACKNOWLEDGED --> RESOLVED : condition recovers (ALERT-FR-008, BR-16)
  DISMISSED --> RESOLVED : condition recovers (ALERT-FR-008, BR-16)
  RESOLVED --> [*]
```

### 8.2 ExpertVerdict (SM-02)

```mermaid
stateDiagram-v2
  [*] --> PENDING : inferred alert created (ALERT-FR-001, EXPERT-FR-003)
  PENDING --> CONFIRMED : expert, or owner without expert (EXPERT-FR-003, BR-22)
  PENDING --> REJECTED : same, note required (EXPERT-FR-003, BR-22)
  CONFIRMED --> REJECTED : verdict changed (EXPERT-FR-003)
  REJECTED --> CONFIRMED : verdict changed (EXPERT-FR-003)
```

### 8.3 Controller — relay control mode (SM-03)

```mermaid
stateDiagram-v2
  [*] --> AUTO
  AUTO --> MANUAL : override applied (ENV-FR-016, 017)
  AUTO --> AUTO : rejected 403 / 422 / 409, or command older than BR-35 (ENV-FR-016)
  MANUAL --> MANUAL : another relay overridden, own expiry kept (ENV-FR-018, BR-20)
  MANUAL --> AUTO : this relay expires or is cancelled (ENV-FR-018, 019, BR-20)
```

### 8.4 Invitation (SM-04)

```mermaid
stateDiagram-v2
  [*] --> PENDING : Primary Owner invites (AUTH-FR-005, EXPERT-FR-001)
  PENDING --> ACCEPTED : invitee accepts (AUTH-FR-010)
  PENDING --> DECLINED : invitee declines (AUTH-FR-010)
  PENDING --> EXPIRED : 7 days, farm deleted, inviter deleted (AUTH-FR-010, FARM-FR-001, AUTH-FR-012)
  ACCEPTED --> [*]
  DECLINED --> [*]
  EXPIRED --> [*]
```

### 8.5 (SM-05, number not used)

The number is kept so that SM-06…SM-17 match Report 3, Sections 6.6–6.17.

### 8.6 Controller and CameraNode — connection status (SM-06)

```mermaid
stateDiagram-v2
  [*] --> PENDING : registered (FARM-FR-003, 004)
  PENDING --> ONLINE : first heartbeat, configuration sent (FARM-FR-003b, 003c)
  ONLINE --> OFFLINE : silent beyond BR-10 for its kind (FARM-FR-005, THREAT-FR-009, 010)
  OFFLINE --> ONLINE : heartbeat (FARM-FR-005)
  PENDING --> DECOMMISSIONED : removed (FARM-FR-008)
  ONLINE --> DECOMMISSIONED : removed or replaced (FARM-FR-008)
  OFFLINE --> DECOMMISSIONED : removed or replaced (FARM-FR-008)
  DECOMMISSIONED --> OFFLINE : restored within 24 h, had connected (FARM-FR-008)
  DECOMMISSIONED --> PENDING : restored within 24 h, never connected (FARM-FR-008)
  DECOMMISSIONED --> [*] : 24 h passed
```

Registration, move and removal are done by the Farm Owner or by the Farm Technician of the house (SF-01); the technician's requests are checked against the assigned houses of the device and of the zone (AUTH-FR-013), and each one is audited and notified in the app to the Farm Owners. A restore is refused (409) when another device replaced it or its ID was registered again (Report 3, Section 6.6). A device still `PENDING` 15 min after registration stays `PENDING` and its registrant is notified (FARM-FR-012).

### 8.7 Controller — misting protection (SM-07)

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> MONITORING : misting demand > 0 or manual ON (THREAT-FR-011)
  MONITORING --> IDLE : demand back to 0 (THREAT-FR-011)
  MONITORING --> LATCHED : below humidity_min, no rise after pump_dry_on_sec, MISTING_INEFFECTIVE (THREAT-FR-011)
  LATCHED --> IDLE : demand back to 0, or auto/manual switch (THREAT-FR-011, ENV-FR-016)
  LATCHED --> MONITORING : retry after 30 min (THREAT-FR-011, BR-11)
```

### 8.8 Controller — noise baseline per hour (SM-08)

```mermaid
stateDiagram-v2
  [*] --> LEARNING
  LEARNING --> READY : 3,600 samples for that hour, speaker off (THREAT-FR-007)
  READY --> READY : baseline keeps learning while speaker off (THREAT-FR-007)
  LEARNING --> NOT_EVALUATED : speaker playing or clock not synchronised (THREAT-FR-007)
  READY --> NOT_EVALUATED : speaker playing or clock not synchronised (THREAT-FR-007)
  NOT_EVALUATED --> LEARNING : speaker off, clock synchronised, hour not learned (THREAT-FR-007)
  NOT_EVALUATED --> READY : speaker off, clock synchronised, hour learned (THREAT-FR-007)
```

### 8.9 HealthReport (SM-09)

```mermaid
stateDiagram-v2
  [*] --> GENERATED : daily, weekly, monthly job or custom period (EXPERT-FR-005)
  GENERATED --> CONCLUDED : expert writes conclusion (EXPERT-FR-006)
  CONCLUDED --> CONCLUDED : author edits (EXPERT-FR-006)
```

### 8.10 ReviewItem (SM-10)

```mermaid
stateDiagram-v2
  [*] --> PENDING_REVIEW : owner accepts a recommendation changing parameters on a farm with expert (EXPERT-FR-010, 018)
  PENDING_REVIEW --> PENDING_REVIEW : another accepted change of the group, original values kept (EXPERT-FR-010)
  PENDING_REVIEW --> ACCEPTED : expert accepts (EXPERT-FR-010)
  PENDING_REVIEW --> REVERTED : expert reverts, values restored (EXPERT-FR-010)
  PENDING_REVIEW --> ADJUSTED : expert saves new values (EXPERT-FR-010, 004)
  [*] --> PROPOSED : threshold proposal of a visit or false-alert suggestion (OPS-FR-010, EXPERT-FR-023)
  PROPOSED --> ACCEPTED : expert sets values (EXPERT-FR-004, 008)
  PROPOSED --> REJECTED : rejected with a note (OPS-FR-010, EXPERT-FR-023)
  ACCEPTED --> [*]
  REVERTED --> [*]
  ADJUSTED --> [*]
  REJECTED --> [*]
```

### 8.11 CoefficientProposal (SM-11)

```mermaid
stateDiagram-v2
  [*] --> PROPOSED : the daily switching review opens one (EXPERT-FR-011, ANALYTICS-FR-019)
  PROPOSED --> APPROVED : expert approves, coefficients applied (EXPERT-FR-011)
  PROPOSED --> REJECTED : expert rejects with note (EXPERT-FR-011)
  PROPOSED --> SUPERSEDED : newer proposal or any edit (EXPERT-FR-011)
  APPROVED --> [*]
  REJECTED --> [*]
  SUPERSEDED --> [*]
```

### 8.12 Controller — configuration sync (SM-12)

```mermaid
stateDiagram-v2
  [*] --> PENDING : controller registered, zone configuration sent (FARM-FR-012, ENV-FR-027)
  APPLIED --> PENDING : new zone configuration saved (ENV-FR-027)
  PENDING --> APPLIED : heartbeat reports new version (ENV-FR-027)
  PENDING --> MISMATCH : online, 3 heartbeats still old, CONFIG_MISMATCH (ENV-FR-027, BR-24)
  MISMATCH --> APPLIED : version applied, alert resolved (ENV-FR-027)
  APPLIED --> UNKNOWN : firmware reports no version (ENV-FR-027)
  PENDING --> UNKNOWN : firmware reports no version (ENV-FR-027)
  UNKNOWN --> APPLIED : heartbeat reports the current version (ENV-FR-027)
  UNKNOWN --> PENDING : heartbeat reports an older version (ENV-FR-027)
```

---

### 8.13 HarvestBatch (SM-13)

```mermaid
stateDiagram-v2
  [*] --> DRAFT : technician enters a harvest (HARVEST-FR-001)
  [*] --> CONFIRMED : owner enters a harvest (HARVEST-FR-001, 006, 007)
  DRAFT --> DRAFT : author or owner edits (HARVEST-FR-005)
  DRAFT --> CONFIRMED : owner confirms, cycle closed (HARVEST-FR-006, 007)
  CONFIRMED --> CONFIRMED : owner corrects, cycle recomputed (HARVEST-FR-005, 007)
  DRAFT --> DELETED : soft-deleted (HARVEST-FR-005)
  CONFIRMED --> DELETED : owner soft-deletes (HARVEST-FR-005)
  DELETED --> [*]
```

### 8.14 User (SM-14)

```mermaid
stateDiagram-v2
  [*] --> ACTIVE : created by the Administrator, or from an invitation link (AUTH-FR-005c, 010)
  ACTIVE --> LOCKED : Administrator locks with reason (AUTH-FR-011)
  LOCKED --> ACTIVE : Administrator unlocks (AUTH-FR-011)
  ACTIVE --> DELETION_REQUESTED : user requests deletion (AUTH-FR-012)
  DELETION_REQUESTED --> ACTIVE : user cancels or Administrator rejects (AUTH-FR-012)
  DELETION_REQUESTED --> DELETED : Administrator completes, data anonymised (AUTH-FR-012)
  DELETED --> [*]
```

### 8.15 Controller — firmware update (SM-15)

```mermaid
stateDiagram-v2
  [*] --> NONE
  NONE --> PENDING : Administrator sends OTA, firmware >= 1.4.0 (FARM-FR-013)
  PENDING --> NONE : heartbeat reports the new version (FARM-FR-013)
  PENDING --> FAILED : no confirmation in 30 min, image discarded or rolled back (FARM-FR-013)
  FAILED --> PENDING : OTA sent again (FARM-FR-013)
  NONE --> PENDING : rollout reaches the controller, online or at its first heartbeat after reconnecting (FARM-FR-013b)
```

### 8.16 DeviceStockItem — label (SM-16)

```mermaid
stateDiagram-v2
  [*] --> IN_STOCK : added to stock, label issued (FARM-FR-010)
  IN_STOCK --> IN_SERVICE : registered from the label (FARM-FR-003, 004)
  IN_SERVICE --> RELEASED : removed or replaced (FARM-FR-008)
  RELEASED --> IN_SERVICE : registered again (BR-26)
  IN_STOCK --> IN_STOCK : key re-issued (FARM-FR-010, BR-26)
  RELEASED --> RELEASED : key re-issued, label lost or exposed (FARM-FR-010, BR-26)
  IN_STOCK --> REVOKED : revoked by Administrator (FARM-FR-010)
  RELEASED --> REVOKED : revoked by Administrator (FARM-FR-010)
  REVOKED --> [*]
```

The state is derived from `provisioneddevices` (`claimed_at`, `revoked_at`) and whether a sensor or camera node with that device ID is in service; it is not a stored field.

### 8.17 DailyHealthStatus and DailyRating (SM-17, SM-18)

```mermaid
stateDiagram-v2
  [*] --> COMPUTED : daily assessment (ANALYTICS-FR-012)
  COMPUTED --> COMPUTED : late data or verdict, current status recomputed, snapshots kept (ANALYTICS-FR-012, BR-31)
```

```mermaid
stateDiagram-v2
  [*] --> PENDING : day computed, one per assigned Farm Technician and Farm Owner, status shown (BR-31)
  PENDING --> RATED : rating + snapshot stored together (EXPERT-FR-012)
  PENDING --> SKIPPED : not in NFR-14 (EXPERT-FR-012, BR-31)
  PENDING --> EXPIRED : 7 days without rating (EXPERT-FR-012)
  RATED --> RATED : note added (EXPERT-FR-012)
  RATED --> [*]
  SKIPPED --> [*]
  EXPIRED --> [*]
```

The rating state is derived per assessor from `househealthdays.ratings` and the day's date (Report 3, Section 6.18); a request to rate again after `RATED`, `SKIPPED` or `EXPIRED` is rejected with 409.


### 8.19 WorkOrder (SM-19)

```mermaid
stateDiagram-v2
  [*] --> OPEN : alert of BR-39, confirmed inferred alert, due plan, accepted recommendation, device received for a plan, or owner (OPS-FR-001, FARM-FR-019)
  OPEN --> IN_PROGRESS : technician starts, becomes the assignee (OPS-FR-002)
  OPEN --> CLOSED : alert recovered for 10 min before the work starts, self-recovered, unless device_left (OPS-FR-003)
  IN_PROGRESS --> VERIFYING : outcome FIXED or replaced on site with cause and photos, or checklist complete (OPS-FR-002, 010)
  IN_PROGRESS --> AWAITING_APPROVAL : outcome FALSE_ALERT, not verified, threshold proposal (OPS-FR-010)
  IN_PROGRESS --> WAITING_PARTS : DEVICE_DAMAGED with replacement request, or checklist defect (OPS-FR-010, 011)
  WAITING_PARTS --> IN_PROGRESS : replacement received by its label (OPS-FR-011)
  IN_PROGRESS --> IN_PROGRESS : outcome NOT_RESOLVED, owners notified (OPS-FR-010)
  WAITING_PARTS --> CANCELLED : owner cancels, house deleted or plan cancelled (OPS-FR-004)
  VERIFYING --> AWAITING_APPROVAL : recovered for recovery_verify_min (installation BR-47), or no data shows it or device_left, marked not verified (BR-41)
  VERIFYING --> IN_PROGRESS : condition comes back (OPS-FR-003)
  AWAITING_APPROVAL --> CLOSED : owner approves, alert resolved (OPS-FR-004, 009)
  AWAITING_APPROVAL --> IN_PROGRESS : owner reopens, or the incident comes back (OPS-FR-003, 004)
  OPEN --> CANCELLED : owner cancels with reason (OPS-FR-004)
  IN_PROGRESS --> CANCELLED : owner cancels with reason (OPS-FR-004)
  VERIFYING --> CANCELLED : owner cancels with reason (OPS-FR-004)
  OPEN --> CANCELLED : alert of its needs-visit verdict rejected (EXPERT-FR-003)
  IN_PROGRESS --> CANCELLED : alert of its needs-visit verdict rejected (EXPERT-FR-003)
  VERIFYING --> CANCELLED : alert of its needs-visit verdict rejected (EXPERT-FR-003)
  OPEN --> OPEN : not started within escalation_min of its assignment, escalated (OPS-FR-004, 006, BR-40)
  CLOSED --> [*]
  CANCELLED --> [*]
```

### 8.20 MaintenancePlan — due cycle (SM-20)

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED : owner defines the plan (OPS-FR-005)
  SCHEDULED --> DUE : run hours, switches or date reached, MAINTENANCE_DUE and Work Order (OPS-FR-006, ALERT-FR-016)
  DUE --> OVERDUE : still due after maintenance_grace_days, owners notified (OPS-FR-006)
  DUE --> SCHEDULED : maintenance recorded, counter reset (OPS-FR-008)
  OVERDUE --> SCHEDULED : maintenance recorded (OPS-FR-008)
  SCHEDULED --> RETIRED : owner deletes the plan (OPS-FR-005)
  RETIRED --> [*]
```

### 8.21 Recommendation (SM-21)

```mermaid
stateDiagram-v2
  [*] --> OPEN : rule holds for the house, none open (EXPERT-FR-017)
  OPEN --> ACCEPTED : owner accepts, Work Order or review item (EXPERT-FR-018)
  OPEN --> REJECTED : owner rejects with reason (EXPERT-FR-018)
  OPEN --> EXPIRED : 7 days without decision (EXPERT-FR-017, BR-42)
  ACCEPTED --> MEASURED : effect computed 7 days after acceptance (EXPERT-FR-019)
  REJECTED --> [*]
  EXPIRED --> [*]
  MEASURED --> [*]
```

### 8.22 HarvestCycle (SM-22)

```mermaid
stateDiagram-v2
  [*] --> OPEN : first controller of the zone, or previous cycle closed (HARVEST-FR-007)
  OPEN --> CLOSED : harvest confirmed, yield and comparisons computed (HARVEST-FR-006, 007, BR-43)
  CLOSED --> CLOSED : closing harvest corrected, figures recomputed (HARVEST-FR-005, 007)
  CLOSED --> CONCLUDED : expert writes the season conclusion (EXPERT-FR-020)
  CONCLUDED --> CONCLUDED : expert edits the conclusion (EXPERT-FR-020)
```

### 8.23 ConfigurationProfile (SM-23)

```mermaid
stateDiagram-v2
  [*] --> DRAFT : expert creates, values in range (EXPERT-FR-014)
  DRAFT --> DRAFT : expert edits (EXPERT-FR-014)
  DRAFT --> APPROVED : expert approves (EXPERT-FR-014)
  APPROVED --> APPROVED : owner applies to houses, new configuration versions (EXPERT-FR-015)
  APPROVED --> ARCHIVED : expert archives (EXPERT-FR-014, 015)
  ARCHIVED --> [*]
```

### 8.24 Controller — weather compensation (SM-24)

```mermaid
stateDiagram-v2
  [*] --> NONE : controller starts, offset 0 (ENV-FR-029)
  NONE --> ACTIVE : non-zero offset with a future expiry (ENV-FR-028, 029)
  ACTIVE --> ACTIVE : newer offset replaces it (ENV-FR-028)
  ACTIVE --> NONE : expiry passed, offset 0, or 2 h without the broker (ENV-FR-029, BR-38)
```

### 8.25 InstallationPlan (SM-25)

```mermaid
stateDiagram-v2
  [*] --> DRAFT : owner creates the plan (FARM-FR-016)
  DRAFT --> SUBMITTED : owner submits, Administrators notified (FARM-FR-016)
  SUBMITTED --> DRAFT : Administrator returns it with a reason (FARM-FR-017)
  SUBMITTED --> ALLOCATED : every planned device has a stock entry (FARM-FR-017)
  ALLOCATED --> INSTALLING : first device received (FARM-FR-018)
  INSTALLING --> COMMISSIONED : last device still in the house commissioned (FARM-FR-020, BR-47)
  DRAFT --> CANCELLED : owner cancels (FARM-FR-016)
  SUBMITTED --> CANCELLED : owner cancels, entries released (FARM-FR-016)
  ALLOCATED --> CANCELLED : owner cancels, entries released (FARM-FR-016)
  INSTALLING --> CANCELLED : house deleted (FARM-FR-002), or every planned device removed (BR-47)
  COMMISSIONED --> [*]
  CANCELLED --> [*]
```

### 8.26 Planned device (SM-26)

```mermaid
stateDiagram-v2
  [*] --> PLANNED : plan created (FARM-FR-016)
  PLANNED --> ALLOCATED : stock entry allocated (FARM-FR-017)
  ALLOCATED --> RECEIVED : received by its label, installation Work Order opened (FARM-FR-018, 019)
  ALLOCATED --> REPLACEMENT_REQUESTED : missing or defective on arrival (FARM-FR-018)
  RECEIVED --> REPLACEMENT_REQUESTED : checklist item defect (FARM-FR-019)
  REPLACEMENT_REQUESTED --> ALLOCATED : another entry allocated (OPS-FR-011)
  RECEIVED --> INSTALLED : registered to its zone from the Work Order (FARM-FR-019)
  INSTALLED --> COMMISSIONED : Work Order approved after BR-47 (FARM-FR-020)
  COMMISSIONED --> [*]
```

## 9. Activity Diagrams

One diagram per main flow (AD-01…08, numbered like MF-01…08, and AD-13 for MF-09, added last) and per supporting flow with more than one actor (AD-09 for SF-06, AD-10…12 for SF-01…03) of Report 3, Section 2.2; SF-04 (notification settings) and SF-05 (system administration) are single-actor settings without a diagram. Lanes are the actors (people), the external services and the SwiftletCare components that act for them (controller, backend, AI node); only the people are actors (Report 3, Section 2.3). The diagram shows who takes part and the business decisions, not the internal processing.

### 9.1 MF-01 Automatic micro-climate control (AD-01)

```mermaid
flowchart TB
  subgraph C[Controller]
    A1[Read 5 sensors every 1 s<br/>filter temp and humidity] --> A2{Valid temp and<br/>humidity within 2 cycles?}
    A2 -- no --> A3[Safe state: misting and fan OFF<br/>SENSOR_FAULT - MF-02]
    A2 -- yes --> A4[Every 10 s: fuzzy misting and fan power,<br/>plus weather offset on misting until it expires]
    A4 --> A5{Relay overridden<br/>or pump latched?}
    A5 -- override --> A6[Keep manual state until this<br/>relay's expiry, then back to AUTO]
    A5 -- latched --> A7[Misting 0 %]
    A5 -- no --> A8[Apply time-proportioning]
    A6 & A7 & A8 --> A9{Broker reachable?}
    A9 -- yes --> A10[Publish telemetry and relay state,<br/>upload buffered samples, QoS 1]
    A9 -- no --> A11[Keep controlling with stored configuration,<br/>buffer 1 sample / 10 s in flash]
    A12[Firmware hang or power loss] --> A13[Watchdog / power-on restart,<br/>resume with stored configuration]
  end
  subgraph B[Backend]
    B1[Store 1 sample / 10 s,<br/>push to dashboard]
    B2{Role allowed, duration within BR-08,<br/>pump ON confirmed if an alert is open?} -- no --> B3[Reject 403 / 422 / 409]
    B2 -- yes --> B4[Log override, send command<br/>with commandId and expiry]
    B5[Heartbeat back: ONLINE,<br/>retained configuration delivered]
    B6[Hourly: forecast x expert rules<br/>-> offset within BR-38, retained]
  end
  subgraph W[Weather service]
    W1[Forecast of the next 2 h;<br/>rules approved in MF-05]
  end
  subgraph O[Farm Owner / Farm Technician]
    O1[Watch live values,<br/>power levels and mode]
    O2[Switch a relay for a duration:<br/>harvest, cleaning, maintenance]
  end
  subgraph H[House - outside the system]
    H1[Controller failed: relays release,<br/>farmer uses the house's own switches]
  end
  A10 --> B1 --> O1
  A10 --> B5
  A11 --> A9
  A13 --> A1
  O2 --> B2
  B4 --> A5
  W1 --> B6 --> A4
  A13 -. cannot restart .-> H1
```

Offline operation and manual override are paths of the same control loop: the loop never waits for the cloud, a manual command changes one relay for a limited time, and every relay returns to `AUTO` by itself. The alerts raised on the way (`SENSOR_FAULT`, `NODE_OFFLINE`, `UNEXPECTED_RESTART`) are handled in MF-02.

### 9.2 MF-02 Incident handling (AD-02)

```mermaid
flowchart TB
  subgraph C[Controller]
    A1{Which fault?}
    A1 -- pump on, humidity not rising --> A2[Stop automatic misting for the episode<br/>MISTING_INEFFECTIVE]
    A1 -- sensor timeout / CRC --> A3[Safe state<br/>SENSOR_FAULT or RS485_BUS_FAILURE]
    A1 -- speaker on, level low; card or module missing --> A4[SPEAKER_FAILURE]
    A1 -- load not following its relay; current unreadable --> A5[ACTUATOR_FAULT]
    A1 -- restart not requested --> A6[UNEXPECTED_RESTART<br/>with reset reason]
  end
  subgraph B[Backend]
    B1{Reading outside its threshold, or NH3 / CO2<br/>above its limit, for the dwell time of BR-34?} -- yes --> B2[THRESHOLD_BREACH<br/>no fan action on NH3 / CO2]
    B3[No heartbeat for 30 s] --> B4[OFFLINE + NODE_OFFLINE]
    B5{In range now, forecast<br/>crosses within 60 min?} -- yes --> B6[FORECAST_BREACH]
    B7[Settled by the readings: REACHED when the reading<br/>crosses, NOT_REACHED when the forecast no longer crosses]
    B9[One open alert per incident,<br/>severity by type, details]
    R1[Route to the house's technician on duty;<br/>CRITICAL also to the Farm Owners]
    R2{Acknowledged within<br/>escalation_min? BR-40} -- no --> R3[Escalate to the Farm Owners]
    W1{Needs a visit? BR-39} -- yes --> W2[Open Work Order<br/>for the technician]
    B13[Breach still open after<br/>breach_visit_min] --> W1
    W6{Outcome?}
    W7[Not verified;<br/>threshold proposal for the expert]
    W8[WAITING_PARTS,<br/>replacement request]
    W3{Recovered for<br/>recovery_verify_min? BR-41} -- no --> W4[Reopen]
    W3 -- yes --> W5[AWAITING_APPROVAL]
    B12[Condition recovers: RESOLVED;<br/>MTTA / MTTR recorded]
  end
  subgraph N[Telegram Bot API and Firebase Cloud Messaging]
    N1[Deliver to the phone,<br/>per channel and quiet hours]
  end
  subgraph T[Farm Technician]
    T1[Acknowledge, go on site] --> T2[End the visit with one outcome<br/>and its evidence - OPS-FR-010]
  end
  subgraph O[Farm Owner]
    O1[Receives escalated and critical alerts;<br/>assigns or acts]
    O2[Approve and close,<br/>or reopen]
  end
  subgraph AD[Administrator]
    D1[Sees device alerts of every farm:<br/>diagnose, restart, OTA - SF-02]
    D2[Allocate a replacement<br/>from the stock - OPS-FR-011]
  end
  subgraph E[Domain Expert]
    E1[Validates inferred alerts - MF-04]
  end
  A2 & A3 & A4 & A5 & A6 --> B9
  B2 & B4 & B6 --> B9
  B9 --> R1 --> N1 --> T1
  R1 --> R2
  R3 --> N1
  N1 --> O1
  B9 --> W1
  W2 --> T1
  T2 --> W6
  W6 -- fixed --> W3
  W6 -- false alert --> W7 --> W5
  W7 -.-> E1
  W6 -- device damaged --> W8 --> D2 --> T1
  W6 -- not resolved --> O1
  B2 -.-> B13
  W4 --> T2
  W5 --> O2
  O2 --> B12
  B9 -.-> D1
  B6 --> B7
```

Without a technician assigned to the house, every alert and Work Order goes to the Farm Owners as before. An alert that recovers before anyone starts the work closes its Work Order as self-recovered. A false alert never changes a threshold by itself: the proposal waits for the Domain Expert (BR-22).

### 9.3 MF-03 Bird counting session (AD-03)

```mermaid
flowchart TB
  subgraph AI[AI node]
    A1[Read RTSP stream] --> A2[Detect on 2 tiles,<br/>track over the whole frame]
    A2 --> A3[Count ring crossings,<br/>extrapolate fast tracks<br/>EXIT / ENTRY]
    A3 --> A4[Publish session counts every 30 s<br/>and 5-minute buckets]
    A2 --> A5[Draw boxes and ring,<br/>publish annotated stream]
  end
  subgraph B[Backend]
    B1[Store per house and session] --> B2[After evening window:<br/>compute return rate]
    B2 --> B3{Both sessions with birds out and back,<br/>≥ 3 baseline days?}
    B3 -- no --> B4[No evaluation]
    B3 -- yes --> B5{Drop above limit?}
    B5 -- yes --> B6[LOW_RETURN_RATE for the house]
    B5 -- no --> B7[Resolve earlier alert]
  end
  subgraph O[Farm Owner]
    O1[Watch live count and stream,<br/>trends]
  end
  subgraph E[Domain Expert]
    E1[Draw counting ring,<br/>set seasonal windows]
    E2[Confirm or reject alert]
  end
  A4 --> B1
  A5 --> O1
  B1 --> O1
  B6 --> E2
  E1 --> A1
```

### 9.4 MF-04 Expert validation of inferred alerts (AD-04)

```mermaid
flowchart TB
  subgraph C[Controller]
    A1[Learn hourly noise baseline<br/>while speaker off] --> A2{Speaker off, hour READY,<br/>clock synced?}
    A2 -- no --> A3[Do not evaluate]
    A2 -- yes --> A4{Above baseline by margin<br/>for min seconds?}
    A4 -- yes --> A5[NOISE_ANOMALY]
  end
  subgraph B[Backend]
    B0[Every 10 min: stuck, jump] --> B01[SENSOR_ANOMALY]
    B1[Attach evidence: environment and noise ±30 min,<br/>bird counts and recording for noise, earlier verdicts] --> B2[Queue for the expert,<br/>notify in app]
    B3[Store verdict, audit,<br/>notify the Farm Owners]
  end
  subgraph E[Domain Expert]
    E1{Real event?} -- yes --> E2[CONFIRMED]
    E1 -- no --> E3[REJECTED with note:<br/>alert DISMISSED]
    E3 --> E4[Tune detection parameters<br/>if needed - MF-05]
  end
  subgraph T[Farm Technician]
    T1[Check the house on site:<br/>birds, work nearby, rain, sensor;<br/>record with a photo]
  end
  subgraph O[Farm Owner]
    O1[Informed of the verdict,<br/>reads it in the activity history]
  end
  A5 --> B1
  B01 --> B1
  B2 --> T0{House has a<br/>technician?}
  T0 -- yes --> T1 --> E1
  T0 -- no --> E1
  T1 -- sensor faulty --> T2[Repair Work Order - MF-02]
  E2 & E3 --> B3 --> O1
```

### 9.5 MF-05 Control-parameter tuning (AD-05)

```mermaid
flowchart TB
  subgraph O[Farm Owner - reads the parameters, BR-22]
    O1[Accept a recommendation that changes<br/>thresholds or coefficients, applied at once] --> O2[Review item for the expert]
    O3[Apply an approved profile to houses]
    O4[Read the expert's decisions]
  end
  subgraph B[Backend]
    B1[Coefficient suggestion from<br/>≥ 3 days of data, BR-06,<br/>or the daily switching review]
    B2{Within the ranges<br/>of BR-05, BR-09?} -- no --> B3[Reject 400]
    B2 -- yes --> B4[New configuration version,<br/>history, audit, notify]
    B5{Reported version<br/>= zone version?} -- yes --> B6[Configuration applied]
    B5 -- no, 3 heartbeats --> B7[CONFIG_MISMATCH - MF-02]
  end
  subgraph E[Domain Expert]
    E1{Accepted change OK?} -- yes --> E2[Accept]
    E1 -- no --> E3[Revert or adjust]
    E4{Apply the suggestion?} -- yes --> E5[Apply it]
    E4 -- no --> E6[Reject with note]
    E7[Set thresholds, coefficients, detection parameters,<br/>health levels, counting ring and schedule,<br/>weather rules, profiles, recommendation rules]
  end
  subgraph C[Controller and AI node]
    C1[Receive retained configuration,<br/>report applied version]
  end
  O1 --> B2
  O1 --> O2 --> E1
  O3 --> B2
  B1 --> E4
  E3 & E5 & E7 --> B2
  B4 --> C1 --> B5
  E2 & E3 & E5 & E6 & E7 --> O4
  B6 --> O4
```

The control-performance chart marks every applied change, so the effect of a new parameter set is visible (ANALYTICS-FR-008).

### 9.6 MF-06 Daily health assessment and periodic reports (AD-06)

```mermaid
flowchart TB
  subgraph W[Weather service]
    W1[Hourly temperature,<br/>humidity, rainfall]
  end
  subgraph B[Backend]
    B1[Evening return-rate check done] --> B2{Environment and flock<br/>complete? BR-28}
    B2 -- no --> B3[INSUFFICIENT_DATA]
    B2 -- yes --> B4[Indicators vs house levels;<br/>optional source incomplete: not assessed;<br/>dismissed noise not counted]
    B4 --> B5{Flock CLEAR and environment,<br/>air or noise deviates? BR-29}
    B5 -- yes --> B6{Deciding sources exactly flock + noise,<br/>rain over a session and a noise episode? BR-30}
    B6 -- no --> B7[ACTION]
    B6 -- yes --> B8[WATCH]
    B5 -- no --> B9{Any CLEAR or two SLIGHT?}
    B9 -- yes --> B8
    B9 -- no --> B10[GOOD]
    B11[Store current status with reasons,<br/>daily report, notify]
    B12[Weekly / monthly reports]
    B13[Late data or verdict:<br/>recompute current status only]
  end
  subgraph A[Farm Technician every day / Farm Owner on site]
    A1[Open the day: give own status first] --> A2[See status and reasons;<br/>snapshot stored with the rating]
    A3[Read reports, download PDF / CSV]
    A4[Farm Owner: farm overview<br/>and house comparison]
  end
  subgraph X[Domain Expert]
    X1[Review days where a rating<br/>and the status disagree;<br/>adjust the house levels]
    X2[Write report conclusions]
  end
  W1 --> B6
  B3 --> B11
  B7 --> B11
  B8 --> B11
  B10 --> B11
  B11 --> A1
  B11 --> B12 --> A3
  A2 --> X1 --> B13
  B12 --> X2
  B11 --> A4
  B13 --> B11
```

### 9.7 MF-07 Preventive maintenance (AD-07)

```mermaid
flowchart TB
  subgraph O[Farm Owner]
    O1[Define plans per equipment:<br/>run hours, switches or calendar, checklist]
    O2[Approve the Work Order]
    O3[Overdue plan notified]
  end
  subgraph C[Controller]
    C1[Relay state and load current<br/>in every telemetry message]
  end
  subgraph B[Backend]
    B1[Run hours and switch counts<br/>per load - BR-45]
    B2{Plan due?}
    B2 -- yes --> B3[MAINTENANCE_DUE +<br/>preventive Work Order]
    B4{Done within<br/>maintenance_grace_days?} -- no --> B5[OVERDUE, escalate]
    B6[Reset counter, next due point]
  end
  subgraph T[Farm Technician]
    T1[Follow the checklist,<br/>photos, record maintenance] --> T2{Defect found?}
    T2 -- yes --> T3[Repair Work Order - MF-02]
  end
  O1 --> B2
  C1 --> B1 --> B2
  B3 --> T1
  B3 --> B4
  B5 --> O3
  T2 -- no --> B6 --> O2
```

### 9.8 MF-08 Recommendation loop (AD-08)

```mermaid
flowchart TB
  subgraph E[Domain Expert]
    E1[Write a rule: indicator, condition,<br/>window, recommended action]
    E2[Read the effect per rule,<br/>adjust or deactivate]
  end
  subgraph B[Backend]
    B1[Daily, after the assessment:<br/>evaluate active rules per house]
    B2{Rule holds and none open?} -- yes --> B3[Recommendation with evidence]
    B4{Decision within 7 days?} -- no --> B5[EXPIRED]
    B6[7 days after acceptance:<br/>7 days before vs 7 days after - BR-42]
  end
  subgraph O[Farm Owner]
    O1{Accept?}
    O1 -- yes --> O2[Work Order - MF-02 / MF-07<br/>or proposed parameter change - MF-05]
    O1 -- no --> O3[Reject with reason]
  end
  subgraph T[Farm Technician]
    T1[Carry out the Work Order]
  end
  E1 --> B1 --> B2
  B3 --> O1
  B3 --> B4
  O2 --> T1
  O2 --> B6 --> E2
```

The system never concludes a cause and never changes a parameter by itself: every action passes through the Farm Owner, and a parameter change through the review of MF-05.

### 9.9 SF-06 Harvest recording and season summary (AD-09)

```mermaid
flowchart TB
  subgraph T[Farm Technician]
    T1[Enter harvest: date, zone, nest count,<br/>weight, type, photo]
  end
  subgraph O[Farm Owner]
    O1{Confirm?} -- correct first --> O2[Edit the batch]
    O3[Compare cycles; turn the conclusion into<br/>a parameter change or a rule]
  end
  subgraph B[Backend]
    B1{Valid and zone accessible?} -- no --> B2[Reject]
    B1 -- yes --> B3[Store DRAFT with snapshots<br/>and trace code]
    B4[Close the cycle of the zone:<br/>yield, previous cycle, same period last year,<br/>GOOD share, return rate, time in range - BR-43]
  end
  subgraph E[Domain Expert]
    E1[Write the season conclusion]
  end
  T1 --> B1
  B3 --> O1
  O2 --> O1
  O1 -- yes --> B4
  B4 --> E1 --> O3
```

The comparison shows relations between the yield and the health of the cycle, not causes.

### 9.10 SF-01 Device setup by the Farm Owner or the Farm Technician (AD-10)

```mermaid
flowchart TB
  subgraph A[Administrator - before delivery]
    A1[Add device to stock] --> A2[Print label:<br/>QR with device ID + key]
  end
  subgraph O[Farm Owner or Farm Technician - mobile app]
    O1[Scan device label] --> O2[Scan floor code<br/>or pick zone]
    O3[Join the device's setup Wi-Fi,<br/>enter farm Wi-Fi]
    O4[See online,<br/>configuration applied]
  end
  subgraph B[Backend]
    B1{Key valid, device not<br/>in service, zone accessible<br/>and, for a technician, assigned?} -- no --> B2[Reject 400 / 409 / 403]
    B1 -- yes --> B3[Register PENDING, audit,<br/>notify the Farm Owners if a technician]
    B9[Still PENDING after 15 min:<br/>notify registrant]
    B4[First heartbeat on the<br/>device's own topics] --> B6[ONLINE, publish zone<br/>configuration retained]
    B7{Reported version =<br/>zone version?} -- yes --> B8[Configuration applied]
    B7 -- no, 3 heartbeats --> B10[CONFIG_MISMATCH]
  end
  subgraph C[Controller]
    C1[Power on, no Wi-Fi:<br/>AP mode] --> C2[Join farm Wi-Fi,<br/>first heartbeat]
    C4[Apply configuration,<br/>report version]
  end
  A2 --> O1
  O2 --> B1
  B3 --> O3
  B3 -.-> B9
  C1 --> O3 --> C2 --> B4
  B6 --> C4 --> B7
  B8 --> O4
```

Moving a controller to another floor, and removing it, are done by the same two people with the same checks (a technician only inside the assigned houses): scan the new floor's code; the backend changes the zone in the database and republishes the new zone's configuration, which an online controller applies at once and an offline one at its next connection.

### 9.11 SF-02 Remote device maintenance (AD-11)

```mermaid
flowchart TB
  subgraph T[Administrator - console]
    T0[Device alert, or new firmware] --> T1[Open device: firmware, uptime,<br/>RSSI, memory, reset reason]
    T1 --> T2{Remote fix?}
    T2 -- yes --> T3[Restart, push configuration or OTA]
    T0 --> T5[New firmware tested in dev,<br/>rollout to chosen controllers - D21]
    T2 -- no --> T4[Ask the Farm Owner or the house's technician<br/>to replace it or set it up again - SF-01]
  end
  subgraph B[Backend]
    B1{Administrator, or Farm Owner<br/>restart; device online?} -- no --> B2[Reject 403 / 409]
    B1 -- yes --> B3[Send command with deviceId, audit]
    B3 --> B4[Notify the Farm Owners in the app]
    B5{OTA confirmed by heartbeat<br/>within 30 min?} -- no --> B6[FAILED]
    B6 --> B7[Rollout paused,<br/>Administrator told]
    B8[Offline controller reconnects] --> B9[Send its queued OTA]
  end
  subgraph C[Controller]
    C1[Restart, apply configuration,<br/>or verify and install image]
    C1 --> C2{New firmware reaches<br/>broker in 10 min?} -- no --> C3[Roll back]
  end
  subgraph O[Farm Owner]
    O0[Restart a controller<br/>of the farm]
    O1[Sees what the Administrator did]
  end
  T3 --> B1
  O0 --> B1
  B3 --> C1
  C2 -- yes --> B5
  B4 --> O1
```

### 9.12 SF-03 Account and access management (AD-12)

```mermaid
flowchart TB
  subgraph A0[Administrator]
    A0a[Create the Farm Owner's account<br/>temporary password]
  end
  subgraph U[Farm Owner]
    U1[First sign-in, change password] --> U2[Create farm]
    U2 --> U3[Invite co-owner or Domain Expert]
  end
  subgraph B[Backend]
    B1[Invitation PENDING, 7 days] --> B2{Accepted in time?}
    B2 -- yes --> B3[Add member with role]
    B2 -- no --> B4[EXPIRED]
  end
  subgraph E[Invitee]
    E1[Accept or decline;<br/>no account: create it from the link]
  end
  subgraph A[Administrator]
    A1[Lock accounts,<br/>handle deletion requests]
  end
  A0a --> U1
  U3 --> B1 --> E1 --> B2
```

### 9.13 MF-09 Installation and commissioning of a house (AD-13)

```mermaid
flowchart TB
  subgraph O[Farm Owner]
    O1[Create house and zones] --> O2[Write the plan:<br/>controllers per zone, AI nodes,<br/>extra checklist items] --> O3[Submit]
    O4[Fix the plan<br/>or cancel it]
    O5[Approve the commissioning<br/>of each device]
  end
  subgraph A[Administrator]
    A1{Stock can fill it?} -- no --> A2[Return with a reason]
    A1 -- yes --> A3[Allocate one stock entry<br/>per planned device]
    A4[Allocate a replacement - OPS-FR-011]
  end
  subgraph T[Farm Technician or Farm Owner - mobile app]
    T1[Scan each label on receipt] --> T2{Every planned<br/>device there and sound?}
    T2 -- missing or defective --> T3[Report with photo]
    T4[Installation Work Order:<br/>checklist and photos]
    T5[Register from the Work Order:<br/>floor code, Wi-Fi - SF-01]
  end
  subgraph B[Backend]
    B1[Plan SUBMITTED,<br/>Administrators notified]
    B2[Plan ALLOCATED,<br/>entries reserved for the house]
    B3[One installation Work Order<br/>per received device]
    B4{Online, configuration applied,<br/>every reading for 10 min? BR-47} -- no --> B5[Stay VERIFYING,<br/>name what is missing]
    B4 -- yes --> B6[AWAITING_APPROVAL]
    B7[Device commissioned;<br/>last one: plan COMMISSIONED]
  end
  subgraph C[Controller or AI node]
    C1[First heartbeat, configuration,<br/>telemetry]
  end
  O3 --> B1 --> A1
  A2 --> O4 --> O3
  A3 --> B2 --> T1
  T2 -- yes --> B3 --> T4
  T3 --> A4 --> T1
  T4 -- defect --> T3
  T4 --> T5 --> C1 --> B4
  B5 -.-> T4
  B6 --> O5 --> B7
```

A device outside a plan (a replacement after a damage, an extra controller) is still set up with SF-01 alone (AD-10). The Administrator sees the plan and the step of each device, never the readings of the house (FARM-FR-021).

## 10. Security Design

| Concern | Design |
| --- | --- |
| Authentication | JWT access token (15 min) in the response body; refresh token (30 days) in an httpOnly, `sameSite=strict` cookie and stored hashed per user so each one can be revoked; password reset revokes all |
| Authorisation | No public sign-up: accounts are created by the Administrator or from an invitation link; `requireRole` on every route following Report 3, Section 2.4; farm membership checked in services (`farmAccess.util`); the Administrator reaches every farm's devices and their device alerts (FARM-FR-009) but never its environmental data, relays, thresholds, or its environmental and inferred alerts, and every remote command is audited and notified to the Farm Owners |
| Farm Technician scope | A Farm Technician is a farm member whose requests are also checked against the houses assigned to them (AUTH-FR-013): every route on a house, zone, device, alert, Work Order or harvest compares the target's house with the assignment; photos of Work Orders are stored in MinIO and served through short-lived signed URLs |
| Passwords and codes | bcrypt; one-time codes hashed and never returned by the API |
| Rate limiting | 10 failed sign-ins / 15 min per IP and 10 password-reset e-mails / 15 min per IP; the API of a signed-in account and token refresh are not limited |
| Devices | Activation key from the provisioned stock, printed on the device label and checked only by the backend (stored hashed, compared in constant time, one message for an unknown ID and a wrong key); never stored on the controller; a device in service is never registered again (BR-26); labels and floor codes carry no Wi-Fi or broker credential. Each device has its own broker secret, flashed with its device ID and stored hashed in the stock; EMQX checks it through `/internal/mqtt-auth` and refuses it once the entry is revoked |
| Broker | MQTT over TLS only (8883), the controller and the AI node verifying the server with the CA certificate of its issuer; a device reaches only `swiftletcare/dev/${username}/#` (NFR-10 d); commands carry a command ID and issue time and are applied once and only while fresh (BR-35); device alerts carry an event ID; OTA only over HTTPS with the CA certificate, SHA-256 verification and rollback |
| Health and reports | Ratings limited to the Farm Technicians assigned to the house and the Farm Owners, downloads to the Farm Owners and the Domain Expert of the farm; the status of a day is shown to every member who may read it, rated or not (BR-31); exported files carry names and figures, never internal identifiers; the weather service receives only the farm's coordinates |
| Camera | The RTSP port of the camera is forwarded on the house modem (VNPT static-IP plan) with a source-IP rule: only the AI node's static public IP reaches it, every other source is dropped by the modem (NFR-10 e); strong camera password, kept only in the AI node's `.env`; the rule is re-checked from a 4G connection after any change of the modem or of the AI node's line. RTSP is not encrypted between the two lines; this residual risk is accepted for the prototype, and RTSPS (if the camera supports it) or a VPN between the two modems replaces it when available (Report 3, Section 8.1) |
| Video | Viewing tokens valid 60 s for one camera path, signed with a separate secret, for WebRTC and HLS alike; the raw feed is readable only by the pipeline; recordings are reached only through links signed for 1 h, given to the users who may watch that camera |
| Secrets | Environment variables only (`.env.example` documents them); gitleaks scan in CI |
| Personal data | Account deletion with anonymisation (AUTH-FR-012, Decree 13/2023/ND-CP); audit log of sensitive changes with source IP, client and correlation ID; push tokens and Telegram chat IDs never written to logs |

---

## 11. Deployment and Operations

```mermaid
flowchart LR
  subgraph VPS[Staging VPS - Docker]
    RP[Nginx<br/>HTTPS 443, TLS 8883 and 8322<br/>Let's Encrypt via Certbot] --> API[backend container]
    RP --> WEBS[web static build]
    RP -- WHEP signalling,<br/>RTSPS 8322 to RTSP --> MTX[MediaMTX]
    MTX -- 10-minute segments --> REC[(recordings volume<br/>internal only)]
    API -- move, clean-up --> REC
    RP -- MQTT TLS 8883<br/>to 1883 --> EMQX[(EMQX)]
    API --> MONGO[(MongoDB<br/>internal only)]
    API -- MQTT 1883<br/>Docker network --> EMQX
    API --> FILES[(file volume<br/>internal only)]
    MTX -- stream auth --> API
  end
  subgraph HOUSE[Test house - VNPT line, static public IP]
    ESP[ESP32 controllers]
    CAM[IP camera<br/>RTSP, port 18554 forwarded,<br/>AI node's IP only]
  end
  subgraph HOME[Member's home]
    PC[AI node:<br/>spare desktop PC]
  end
  CAM -- RTSP over TCP<br/>across the Internet --> PC
  ESP -- MQTT over TLS 8883 --> RP
  PC -- counts, heartbeat<br/>MQTT TLS 8883 --> RP
  PC -- annotated video<br/>RTSPS 8322 --> RP
  USERS[Web and mobile users] -- HTTPS / WSS 443 --> RP
  USERS -- WebRTC media UDP 8189 --> MTX
  API -- outbound HTTPS --> EXT[[Telegram, FCM,<br/>Open-Meteo]]
  API -- files, recordings --> R2[(Cloudflare R2<br/>private bucket)]
  USERS -- signed links --> R2
```

Why this split: users, the panel's network and the controllers need one stable public address with TLS that does not go down with the house's power or line (the house's VNPT line has a static public IP, but on a consumer modem in a borrowed house), so the backend runs on a VPS. The AI node runs on a spare PC at a member's home and pulls the camera's RTSP feed over the Internet through the one port forwarded on the house modem (D5); it sends counts and the annotated stream on to the VPS. Only ports 80/443 (HTTPS), 8883 (MQTT over TLS) and 8322 (RTSPS publish, AI node only), all served by Nginx with one Let's Encrypt certificate renewed by Certbot, and 8189 (WebRTC media, encrypted by WebRTC itself) are open on the VPS; MongoDB, the EMQX dashboard and `/internal/*` are reachable only inside the Docker network or over SSH, and the backend does not write `/internal/*` requests to its access log because their key is in the query string. Staging keeps files (audio tracks, Work Order and harvest photos, firmware images) in a private Cloudflare R2 bucket, because the MinIO images are no longer published: the backend uses the same S3 client as for MinIO, the bucket is not public and the browser receives a signed URL that expires after one hour, so a file survives the loss of the VPS and a link does not last. Without `STORAGE_DRIVER=s3` the backend falls back to a volume served at `/api/files/<key>`, whose random UUID makes a link hard to guess but never expires.

| Operation | Procedure |
| --- | --- |
| Deploy | On the VPS: check out the tag, `docker compose -f docker-compose.staging.yml up -d --build`, run pending `npm run migrate:*` scripts (all idempotent), load demo data with the seed script on a fresh database; smoke check `GET /health`, sign-in, one telemetry message |
| Rollback | Re-deploy the previous tag; restore the MongoDB dump taken before the deployment |
| Backup | `mongodump` before each deployment and once a day by cron, 7 dumps kept, copied off the VPS to the team's shared drive |
| AI node | `stream.py` runs as a service on the spare PC at a member's home that starts at boot and restarts on failure, reconnecting to the camera with back-off; the PC's BIOS is set to power on after a power cut; the camera URL and password live only in the node's `.env`; the counting ring and model file are versioned with the tag |
| Session recordings | MediaMTX writes `/recordings`, a volume also mounted in the backend, whose `sessionRecording` job moves the pieces of the session windows to the R2 bucket under `recordings/`; a lifecycle rule on that prefix removes them after 16 days; free space checked with `df -h`; neither the volume nor the recordings are backed up (data of 15 days) |
| Firmware | OTA from the Administrator console; the new image is kept only after it reaches the broker within 10 minutes, otherwise the bootloader returns to the previous one |
| Simulator | `simulator/` run from a team member's machine against staging for NFR-03 and the demonstration; its devices carry `simulated: true` and are removed with the seed reset |
| Monitoring | Technical overview (SYSTEM-FR-003), device and AI-node status and alerts (`NODE_OFFLINE`, `EDGE_AI_DEGRADED`), audit log, `docker compose logs` |

The staging files are `deploy/docker-compose.staging.yml`, the Dockerfiles of the backend and the web, the Nginx configuration (HTTPS sites and the stream proxy for MQTT and video), the EMQX authentication and authorisation files, `.env.staging.example` and the demo seed of every scenario of the Design Brief, Appendix A2 (procedure: `docs/deploy/staging.md`).

---

## 12. Revision History

| Version | Date | Change |
| --- | --- | --- |
| 2.7.13 | 21/12/2026 | Section 4.5 and the security table: the per-account API limit and the refresh limit are removed, only sign-in and password-reset limits stay (Report 3 4.11.13, NFR-10 c) |
| 2.7.12 | 21/12/2026 | Section 4.5 table: the actuator current check of firmware 2.4.14 compares an ON load with `MIN_LOAD_A` only (`ON_MIN_RATIO` removed; Report 3 4.11.12, BR-32); Section 7.2 heartbeat `actuatorOk` (firmware 2.4.15), with which the backend resolves an `ACTUATOR_FAULT` at once (BR-16); telemetry ingestion resolves `SENSOR_FAULT` and `RS485_BUS_FAILURE` at the first stored live sample carrying all six readings, the 10-min check of `alertEscalation` staying as a fallback; `recoveryCheck` verifies their Work Orders on the readings, not on `resolved_at` (Report 3 4.11.12, BR-16) |
| 2.7.11 | 19/12/2026 | Section 5.2: a track counted at two rings counts once, in the direction of the session (Report 3 4.11.11, VISION-FR-018) |
| 2.7.10 | 16/12/2026 | Section 7.2 `cmd` type `RELEARN_CURRENT` and `alert` `fault: NO_READING`; the fault diagram: a missing speaker card or module, unreadable current (firmware 2.4.13, Report 3 4.11.9, THREAT-FR-006, 014) |
| 2.7.9 | 15/12/2026 | DF-13, DF-18 and Section 5.3: the escalation, the recovery check of BR-41 and the commissioning check of BR-47 run every 15 s (Report 3 4.11.7, NFR-15) |
| 2.7.8 | 11/12/2026 | Section 5.4 and SM-25: the web receives a device by confirmation on the plan; a plan closes by the devices still in the house (Report 3 4.11.6, BR-47) |
| 2.7.7 | 11/12/2026 | Installation state diagram: a device is received by its label, scanned, typed or confirmed on the plan (FARM-FR-018) |
| 2.7.6 | 10/12/2026 | Section 3.1, 5.4 and the technology table: the farm location map on the web uses Vietmap tiles with the browser key `VITE_VIETMAP_API_KEY` (OpenStreetMap without it); address suggestions stay on Photon (FARM-FR-001) |
| 2.7.5 | 10/12/2026 | Section 5.2: birds side by side are split by YOLO, MOG2 ghosts are matched last, a track broken at the hole is continued across the ring (Report 3 4.11.1, VISION-FR-004) |
| 2.7.4 | 10/12/2026 | The evening check no longer marks a session incomplete from `EDGE_AI_DEGRADED`; a day with both sessions counted, birds out and birds back has a return rate (Report 3 4.11.0, VISION-FR-020); `BirdCountRecord.complete` and the day's `incomplete` are removed |
| 2.7.3 | 10/12/2026 | Notifications to the Administrator about an installation plan carry `ref.kind = installation_plan` (`id` is the plan), and the replacement request one carries the Work Order, so the web opens the plan or the replacement page instead of the account deletion requests (Report 3 4.10.2) |
| 2.7.2 | 09/12/2026 | `GET /notifications` returns `farm_id` and `house_id` for each notification: the stored place of a notification without ref, otherwise the place of the item its ref points to, found when the list is read in one query per kind (no stored field, no migration); the web application sets its farm and house filters to them before opening the item (Report 3 4.9.2, EXPERT-FR-007, G-43) |
| 2.7.1 | 09/12/2026 | Only the Domain Expert sets the parameters, on every farm (Report 3 4.10.0, BR-22): D7 and the review item lifecycle no longer let the Farm Owner decide on a farm without an expert; a false-alert proposal waits for the expert |
| 2.7.0 | 09/12/2026 | The Domain Expert sets the parameters (Report 3 4.7.0, BR-22, BM03 row 29): D7 rewritten, the Farm Owner reads groups A and B and the backend rejects its changes with 403; the owner-only proposal routes `POST /expert-activity/proposals` and `POST /farms/houses/{houseId}/weather-rules/proposal` are removed; review items now come from accepted recommendations, and items and proposals opened earlier are reviewed to the end; the Farm Technician no longer draws the counting ring and AD-03 loses its lane (Sections 4, 5.4, 6.1, 8.10, 8.11, 9.3, 9.5) |
| 2.6.0 | 08/12/2026 | Session recordings in the object storage (Report 3 4.6.0): D26 and DF-20 move the kept segments to the R2 bucket and keep them 15 days; the replay plays the stored pieces with links of 1 h instead of the MediaMTX playback server, so `/playback` leaves the deployment (Sections 5.3, 5.4, 5.5, 6.3, 11) |
| 2.5.1 | 08/12/2026 | Section 7.3 event `DATA_CHANGED`: every open screen reloads what it shows when data change, so the pages of every role update without a reload |
| 2.5.0 | 08/12/2026 | Forecast warnings settled by the readings (Report 3 4.5.0, BM03 row 28): `FORECAST_BREACH` resolves itself as `REACHED` or `NOT_REACHED` and leaves AD-04 (Section 9.2 and 9.4, the `forecast` job); the evidence keeps the bird counts and the recording for `NOISE_ANOMALY` only; `ALERT.metadata` holds the predicted breach and the outcome (Section 6) |
| 2.4.0 | 07/12/2026 | Session recordings (Report 3 4.4.0, BM03 row 27): decision D26 (MediaMTX records the annotated stream it already receives, a backend job keeps the session windows); data flow DF-20; module `sessionRecording` and its job (Section 5.3); replay in the vision screens and from the alert evidence (5.4); constants (5.5); retention (6.3); `/devices` recorded sessions and the `playback` action of `/internal/stream-auth` (7.1); recordings volume and `/playback` in the deployment (Section 11) |
| 2.3.0 | 05/12/2026 | Supervisor review of 05/12/2026 (Report 3 4.3.0, BM03 rows 23–25): decisions D23 (installation plan), D24 (outcome of a visit), D25 (daily switching review with the fuzzy model, no trained model); data flows DF-18, DF-19; installation and relay-log modules (Section 5.3) and screens (5.4); conceptual entities `InstallationPlan`, `PlannedDevice`, `RelayChange`; logical entities `INSTALLATION_PLAN`, `RELAY_EVENT`, and `WORK_ORDER` kind `INSTALLATION`, status `WAITING_PARTS`, outcome and replacement, `PARAMETER_REVIEW` proposals, `COEFFICIENT_PROPOSAL` from the daily review; collections `installationplans`, `relayevents` (TTL 90 days); router `/installation-plans`; SM-10, 11, 19 updated, SM-25, SM-26; AD-02 updated, AD-13 for MF-09 |
| 2.2.52 | 05/12/2026 | Section 7.2 topic `ota/progress` and SENSOR_NODE `ota_pending.progress`: the controller reports the stage and percent of a download (firmware 2.4.11, Report 3 4.2.55, FARM-FR-013) |
| 2.2.51 | 05/12/2026 | Section 7.2 heartbeat `otaError` and SENSOR_NODE `ota_failed.reason`: a failed download is recorded at once with its reason (firmware 2.4.10, Report 3 4.2.54, FARM-FR-013) |
| 2.2.50 | 04/12/2026 | Section 5.2, the deployment diagram and the technology table: motion tracking with YOLO confirmation is the default, YOLO + ByteTrack a fallback mode, only confirmed tracks are drawn (Report 3 4.2.52, VISION-FR-004) |
| 2.2.49 | 02/12/2026 | Section 5.5: where the lullaby track upload limit of 50 MB lives (Report 3 4.2.50, ENV-FR-013c) |
| 2.2.48 | 01/12/2026 | Section 7.2 `alert`: `sensors` names the sensors that did not answer (firmware 2.4.6, Report 3 4.2.49, THREAT-FR-013) |
| 2.2.47 | 01/12/2026 | D21: no test controllers, a rollout goes to every chosen controller at once; the `promote` action and the rollout stage are gone (Report 3 4.2.48, FARM-FR-013b) |
| 2.2.46 | 01/12/2026 | SENSOR_NODE `ota_pending`/`ota_failed` keep the source of the update so it can be sent again (`POST /devices/sensor-nodes/{id}/ota/retry`, Report 3 4.2.47, FARM-FR-013) |
| 2.2.45 | 30/11/2026 | Section 7.2 `cmd` type `SET_WIFI` and heartbeat `wifiSsid`/`wifiChange`; SENSOR_NODE `wifi_ssid`, `wifi_change`; `loop()` applies a remote Wi-Fi change (firmware 2.4.4, Report 3 4.2.46, FARM-FR-003b) |
| 2.2.44 | 30/11/2026 | `loop()`: the setup network retries the saved Wi-Fi and closes once the connection is back (firmware 2.4.3, Report 3 4.2.45, FARM-FR-003b) |
| 2.2.43 | 30/11/2026 | INVITATION.house_ids: a Farm Technician invited from a house is assigned to it on acceptance (Report 3 4.2.44, AUTH-FR-013) |
| 2.2.42 | 30/11/2026 | NOTIFICATION.ref kind `invitation`: an invitation to an existing account also arrives in the app (Report 3 4.2.43, AUTH-FR-010) |
| 2.2.41 | 30/11/2026 | NOTIFICATION keeps the farm, house and zone of a notification without ref, so deleting a place removes its notifications (Report 3 4.2.42, FARM-FR-001, 002) |
| 2.2.40 | 30/11/2026 | Section 7.2 heartbeat and SENSOR_NODE: `speakerReady` / `speaker_ready` (Report 3 4.2.41, FARM-FR-006); `alertEscalation` also resolves `SENSOR_FAULT` and `RS485_BUS_FAILURE` once readings came back (BR-16) |
| 2.2.39 | 30/11/2026 | D9: the stock screen writes firmware and identity in one `esptool-js` pass, the NVS partition built in the browser; the serial `SC INFO`/`SC SET` path is no longer used by the page (Report 3 4.2.40, FARM-FR-010) |
| 2.2.38 | 29/11/2026 | RELAY_OVERRIDE_LOG.end_reason lists the stored values `EXPIRED`, `CLEARED_EARLY`, `REPLACED` (Report 3 4.2.38, ENV-FR-019) |
| 2.2.37 | 29/11/2026 | Section 8.19 and the WORK_ORDER entity follow Report 3 4.2.37: `device_left` set when the device of an open repair Work Order is removed, replaced or moved; cancellation when the alert of a needs-visit verdict is rejected; the technician who works a Work Order becomes its assignee |
| 2.2.36 | 28/11/2026 | The device pages show the open device alerts and Work Orders of each device and what to do for its state (Report 3 4.2.36, FARM-FR-015): `GET /alerts` and `GET /work-orders` take `nodeId`; the web and mobile technician client follow |
| 2.2.35 | 27/11/2026 | Header baseline SRS 4.2.28 (BR-36 lists the Work Orders, maintenance and recommendations kept for good); the privacy policy page of the web has a table of contents and is rewritten as version 1.2 |
| 2.2.34 | 27/11/2026 | Maintenance: the 07:00 run also reminds each due or overdue plan once a day (Report 3 4.2.27, OPS-FR-006); a preventive Work Order needs one photo to be reported done (OPS-FR-008) |
| 2.2.33 | 26/11/2026 | The Farm Technician sets up, moves and removes devices of the assigned houses (Report 3 4.2.26, BM03 row 21): DF-9, D14, §5.4 technician client, the `/devices` route table, device lifecycle, AD-10 and AD-11 follow |
| 2.2.32 | 26/11/2026 | Staging database on MongoDB Atlas instead of the MongoDB container: `MONGODB_URI` in the staging compose, Atlas snapshots plus a logical dump by the backup script (Sections 3.1, 3.4, 11) |
| 2.2.31 | 26/11/2026 | Staging files in a Cloudflare R2 bucket through the S3 client instead of a backend volume: signed URLs that expire, files outside the VPS, `STORAGE_DRIVER=s3` and `MINIO_*` in the staging compose (Sections 3.1, 3.4, 11) |
| 2.2.30 | 25/11/2026 | D22: IP camera address entered on the web and fetched by the AI node, AI node setup codes, video publishing with the node's own login; D5 and §6 follow; header baseline SRS 4.2.25 |
| 2.2.29 | 24/11/2026 | D21: firmware rollout from the catalog, test controllers first, offline controllers updated at their next heartbeat, per-controller download link, pause at the first failure; SM-15, AD-11, §5.4 and §6 (`firmwarerollouts`) follow, the firmware catalog uploaded from the rollout page too; header baseline SRS 4.2.24 |
| 2.2.28 | 24/11/2026 | D9: the stock screen also installs the firmware on a blank board or one older than 2.4.0 (`esptool-js`, NVS partition kept), from a private firmware catalog uploaded by the Administrator and checked by SHA-256; §5.4 lists the catalog; §6 lists `firmwareimages` and the MAC of `provisioneddevices` |
| 2.2.27 | 24/11/2026 | D9: device identity flashed over USB from the stock screen (Web Serial, firmware 2.4.0 `SC INFO`/`SC SET`), chip MAC kept in the stock entry; `flash_identity.py` kept as a fallback |
| 2.2.26 | 23/11/2026 | §5.4: the web carries every task of every role of Report 3 §2.4; the Farm Technician is no longer limited to alerts, devices and houses on the web (decided by the team on 23/11/2026, G-33) |
| 2.2.25 | 23/11/2026 | D6: each track counts once, from where it appeared and where it was lost (Report 3 4.2.19, VISION-FR-005, BR-12: the morning counts only exits and the evening only entries) |
| 2.2.24 | 23/11/2026 | Up to four counting rings per camera (Report 3 4.2.18, VISION-FR-018): `CAMERA_NODE` gains `counting_rings` (the first ring stays in `counting_ring` for older apps) and `default_rings`, the AI node's default ring reported in its heartbeat (`defaultRings`); the retained `config` always carries `counting_rings`, an empty list sends the AI node back to its default ring |
| 2.2.22 | 21/11/2026 | Alert severity and incidents (gap G-32, decision Q-06): the backend sets the severity of every alert from its type (BR-15) and ignores the value a device sends (Section 7.2); `incident_key` with a partial unique index keeps one open alert per incident (ALERT-FR-008; Sections 6.1, 6.2) and its migration in Section 6.4 |
| 2.2.23 | 21/11/2026 | Gap G-32 (decision Q-08, item D-06): the job table of Section 5.3 follows the code (`returnRate` runs the daily assessment, the daily report and the recommendation rules of each house; `houseHealthReport` for the weekly and monthly reports; run hours in `relayUsage`; `cameraConfig` added); the weekly zone reports are moved into house reports by `migrate:zone-reports` and no longer read (Section 6.4) |
| 2.2.21 | 21/11/2026 | Audit of 21/11/2026 (Report 3 4.2.16, gap G-32): Section 5.4 describes the farm location map of 2.2.20 instead of "no map library is added"; houses and zones are edited and soft-deleted (`is_deleted`, `deleted_at`, `deleted_by` in the ERD of Section 6.1 and in Section 6.2; `/farms` in Section 7.1, FARM-FR-002) |
| 2.2.20 | 21/11/2026 | Section 3.1: OpenStreetMap map tiles and Photon address suggestions for picking the farm coordinates on a map (FARM-FR-001); the screens and the report PDF that show weather credit Open-Meteo |
| 2.2.19 | 21/11/2026 | The Farm Owner decides, the Domain Expert reviews (Report 3 4.2.15, BR-22): D7 rewritten in three groups; the review item gains the groups `detection`, `return_rate_drop`, `health_levels`, `counting_schedule`, `counting_ring` with `target_id`, `house_id`, `camera_node_id` (one open item per target and group); weather rule proposals on the house, recommendation rules awaiting approval, profile drafts by the Farm Owner and the Farm Owner's reminders (`POST /expert-activity/reminders`) added to the module table, the notification refs and the MF-05 diagram; header baseline SRS 4.2.15 |
| 2.2.18 | 20/11/2026 | The daily rating is no longer blind (Report 3 4.2.14, BR-31): the endpoints return the status, reasons and other ratings whether or not the caller has rated; the rating screen shows the system's status and asks the assessor to confirm or correct it; the snapshot stored with each rating stays (D16); header baseline SRS 4.2.14 |
| 2.2.17 | 19/11/2026 | WebSocket events as built (Section 7.3, DF-13): there are no `ALERT_ESCALATED` or `WORK_ORDER_UPDATE` events; an escalation goes out by push and Telegram, and the Work Order changes that notify (opened, reopened, reassigned, not started, awaiting approval) reach their people as in-app notifications (`NOTIFICATION_NEW`); the web does not scan QR codes (Sections 3.2, 5.4): `html5-qrcode` removed, scanning stays in the mobile app (FARM-FR-003), and the web setup screen shows the configuration step of FARM-FR-012 |
| 2.2.16 | 19/11/2026 | Section 5.4: the Farm Technician's web screens are listed (devices with restart, alerts with on-site cause, assigned houses with own shifts, notifications, settings); the rest of its work is on mobile; header baseline SRS 4.2.12 |
| 2.2.15 | 18/11/2026 | ANALYTICS-FR-013 as built: the environment chart of `/analytics` carries the farm's hourly outdoor weather on the buckets of the indoor series (Section 7.1); the weekly zone report job is gone, as the migration table of Section 6.4 already said, so weekly reports exist only per house (BR-33); header baseline SRS 4.2.11 |
| 2.2.14 | 18/11/2026 | Run hours as built (G-22, BR-45): the heartbeat carries the learned normal current (`actuatorBaseline`, Section 7.2), kept as the controller's `actuator_baseline`; an interval counts as running only when the current is above 50 % of it |
| 2.2.13 | 18/11/2026 | Data model as built (G-14): `users.status` with the lock fields replaces `is_active` (the API keeps `is_active` and `deactivated_*` as derived names for the clients); audit rows carry `before`, `after`, `source_ip`, `client`, `correlation_id` (`X-Request-Id`); telemetry `stale_fields`, `anomaly_fields`, `buffered`; harvest `photo_object_key` (`PUT /harvests/{id}/photo`); notification `ref.kind` names as in the code, with `device_action`; migration row for the audit fields (Sections 6.1, 6.4) |
| 2.2.12 | 18/11/2026 | k6 1.3.0 in the Testing row of the Technology Declaration (Section 3): the NFR-03 load script runs from a Docker image beside the device simulator (G-27) |
| 2.2.11 | 18/11/2026 | Staging as built (G-17): one domain name instead of four, files on a backend volume instead of MinIO (the MinIO images are no longer published), Certbot v3.1.0, the compose, Dockerfile and certificate script paths; `/internal/*` kept out of the access log (Sections 3.2, 3.4, 11) |
| 2.2.10 | 18/11/2026 | The AI node's retained `config` carries the session windows of the next 7 days (Section 7.2; G-12) |
| 2.2.9 | 17/11/2026 | Playwright 1.64.1 in the Testing row of the Technology Declaration (Section 3): web end-to-end tests run in CI against the seeded backend (G-17) |
| 2.2.8 | 17/11/2026 | Counting schedule as built (G-12): the house keeps the history of its schedule and the date of its last evening check, a session record its computation time; the `returnRate` job runs every 5 minutes and takes each house once a day after its own evening window; the rain of the counting sessions uses the windows of the schedule (Sections 5.3, 5.5, 6) |
| 2.2.6 | 17/11/2026 | Section 5.5: code home of the temporary password and of the SMTP time-outs (Report 3 4.2.9; G-02) |
| 2.2.5 | 17/11/2026 | Section 5.5 lists the code home of the G-25 constants: telemetry gap, latest return-rate look-up, comparison and energy periods, longest period (Report 3 4.2.8) |
| 2.2.4 | 17/11/2026 | Recommendation rules as built (G-24): the ERD gives the rule its `name` and `source`, and the recommendation its `rule_snapshot`, `review_ids` (one per zone) and `expired_at`; the rules are evaluated at the end of `returnRate.job` (Section 5.3); room and payload of `RECOMMENDATION_NEW` (Section 7.3) |
| 2.2.3 | 13/11/2026 | Routing and Work Orders as built (G-21): `escalation_min` and `recovery_verify_min` are constants of the code, the same for every farm (Section 5.5); on-site photo limits; `ALERT.routing` and `site_cause` hold the recipients at creation and the cause found on site |
| 2.2.2 | 12/11/2026 | Configuration sync as built (G-08): the heartbeat field is named `appliedConfigVersion`, like the other heartbeat fields; the ERD stores `config_sync` (Report 3 §6.12) on the controller |
| 2.2.1 | 10/11/2026 | BM02 items due 11/11/2026: SMTP e-mail provider in the Section 2.1 diagram (A-03); mobile versions and Jest from `mobile/package.json` in Section 3.2 (A-06); mDNS broker discovery named as a development aid in Section 3.4 (A-01); services and the `deletionRequestReminder` job of the code listed in Section 5.3 (A-07); every transition of Section 8 names its requirement (ST-06); SM-06 restore within 24 h (ST-01), SM-08 "not evaluated" (ST-07), SM-12 starts at `PENDING` and leaves `UNKNOWN` (ST-03), following SRS 4.2.1; the `alertEscalation` job runs every minute as in DF-13 and the operations modules |
| 2.2.0 | 09/11/2026 | AD-04: every inferred alert of a house with a technician is checked on site first, a faulty sensor opens a Work Order; AD-06: the Farm Technician (daily) and the Farm Owner (on site) rate, the Domain Expert reviews the disagreeing days and adjusts the levels (SRS 4.2.0) |
| 2.1.0 | 09/11/2026 | Eight main flows (SRS 4.1.0): AD-09 is the diagram of supporting flow SF-06 (harvest recording and season summary); AD-04 adds the on-site check by the Farm Technician (EXPERT-FR-021, `onsite_checks` in `ALERT`); AD-07 without the Domain Expert lane; the weather lane of AD-01 takes its rules from MF-05 |
| 2.0.1 | 09/11/2026 | Only people are actors in the activity diagrams (Section 9); AD-03 shows the Farm Technician drawing the counting ring; the ring editor is also in the mobile app (Section 5.4) |
| 2.0.0 | 09/11/2026 | Final scope of Review 2 (SRS 4.0.0, BM03 1.3): D14 rewritten for the Farm Technician; decisions D17 (Work Order closed by the data), D18 (bounded weather compensation), D19 (recommendation rules), D20 (device simulator); data flows DF-12…17; operations and knowledge modules (Section 5.3), technician client (5.4), new constants (5.5); conceptual model and logical ERD with `WORK_ORDER`, `MAINTENANCE_PLAN`, `RECOMMENDATION_RULE`, `RECOMMENDATION`, `CONFIG_PROFILE`, `HARVEST_CYCLE`, technicians and weather rules of the house, run hours and weather offset of the controller, harvest status; six collections; REST routers, MQTT topic `compensation`, socket events; state machines SM-13 updated and SM-19…24; activity diagrams AD-02 and AD-06 updated, AD-07…09 for MF-07…09, supporting flows renumbered AD-10…12, harvest logging diagram replaced by AD-09; technician scope in Section 10; simulator in Section 11 |
| 1.2.0 | 03/11/2026 | Activity diagrams follow the six business main flows of Report 3 3.2.0 (Section 9): AD-01 joins automatic control, offline operation and manual override; AD-02 joins air-quality, equipment-fault, restart, offline and forecast alerts into one incident lifecycle; AD-04 covers every inferred alert; AD-05 the review of parameters and the configuration version; device setup is supporting flow SF-01 (AD-07); AD-08…10 are the former AD-11…13. Technician role removed (Report 3 3.2.0, BM03 row 13): decision D14, ERD role values, AD-02, AD-08, AD-09 and the OTA lifecycle name the Administrator; the Farm Owner may restart a controller. Staging: Nginx with Certbot replaces Caddy and the separate TLS proxy, one component for HTTPS and the TLS ports of MQTT and the video publish (Sections 3.2, 3.4, 11). Conceptual model added to Section 6.1 with its mapping to the logical entities; state machines named after the conceptual entities (Section 8) |
| 1.1.0 | 26/10/2026 | SM-17 splits the day status from the rating state of each assessor (`ratingWindow` job and the day's `state` field removed). Harvest requirements referred to as `HARVEST-FR` (Report 3 3.1.0). Camera port restricted to the AI node's static IP by a modem rule (D5, Sections 10, 11). Final design for Review 2 against Report 3 3.1.0: device topics and one broker credential per device with a static authorisation rule, QoS 1 with event and command IDs, retained configuration, `esp-mqtt` on the ESP32, `config/reassign` removed (D3, D9, Sections 2.2, 5.1, 7.2, 10, AD-10); decisions D15 (manual override within limits) and D16 (current status and evaluation snapshot); Logical ERD as the final design: user status, push tokens, per-relay override, telemetry validity, alert event ID and details, house health reports with a unique key per kind and period, notification references, harvest type and photo, audit source, stock credentials, `sla_hours` removed; Section 6.3 data retention (BR-36), Section 6.4 schema migrations, Section 5.5 code location of the engineering constants; mobile scope, HLS stream and FCM token in Section 5.4; state machines and activity diagrams aligned (SM-03, 06, 14, 17; AD-02, 03, 04, 08, 09, 10, 11, 12, 14); 'planned' marks and the former Section 12 removed: implementation gaps are tracked only in Project Tracking. D11: the DC demo loads are measured with shunt resistors instead of current transformers (Section 3 controller board) |
| 1.0.10 | 26/10/2026 | Tickets, SLA, Technician regions and the Administrator's farm management removed from the code (pull requests #100–#106): permission and supporting-role gaps closed in Section 12, done ticket, region, coordinate and `MAINTENANCE_DUE` rows dropped from Section 6.4 |
| 1.0.9 | 24/10/2026 | A farm is one place with required coordinates (Report 3 FARM-FR-001, A-5): `address` and `coordinates` in the ERD, planned validator in Section 6.4, location field in the farm form (Section 5.4) |
| 1.0.8 | 24/10/2026 | Maintenance tickets, SLA and Technician regions removed (Report 3 §8, BM03 row 9): decision D14, ERD and collections, jobs, REST and WebSocket, SM-05 removed, AD-04 with repeated alerts and `MAINTENANCE_DUE`, AD-11 rewritten as remote device maintenance, security and gaps |
| 1.0.7 | 24/10/2026 | AI node moved to the team's spare PC at a member's home, reading the camera over the Internet through the house's static IP (D5, Sections 2.1, 3.4, 10, 11, 12) |
| 1.0.6 | 23/10/2026 | Staging declared: one VPS with Caddy TLS for backend, web, broker and video server, the team's spare PC at the house as AI node (D5, Sections 3.4 and 11); hardware cost no longer tracked (NFR-12 removed in Report 3); Domain Expert web screens (PR #91), the Farm Owner rework with the WHEP live stream (PR #93) and the live pipeline with MQTT publishing, video push and its pytest CI job (PR #95) noted in Sections 3.3, 5.2, 5.4 and 12; activity-diagram lanes named as actors or system components (Section 9) |
| 1.0.5 | 23/10/2026 | Bypass switch removed (borrowed test house cannot be rewired): architecture, controller board and AD-09 updated; the house's own switches are shown outside the system |
| 1.0.4 | 23/10/2026 | Daily health assessment and periodic reports (MF-11): data flows DF-10, DF-11, decisions D10 (agreement rules), D11 (current transformers), D12 (weather API), D13 (report files), planned entities `HOUSE_HEALTH_DAY` and `WEATHER_OBSERVATION`, SM-17, AD-14; Open-Meteo and the team's controller board declared |
| 1.0.3 | 23/10/2026 | Device setup by the Farm Owner (SF-01): data flow DF-9, decision D9 (label and floor QR codes), QR libraries declared, state machine SM-16 for the device label, activity diagram AD-10 rewritten for MF-10, security of the activation key, setup gaps |
| 1.0.2 | 22/10/2026 | Checked against the Review 2 guideline and the self-review prompt: firmware task responsibilities corrected from `main.cpp`; NTP added and Redis explained in the architecture; CD declared; planned entities and attributes in the ERD (6.4); state machines for harvest, user account and firmware update (SM-13…15); activity diagram for harvest logging (AD-13) |
| 1.0.1 | 22/10/2026 | AI pipeline after PR #88: whole-frame tracking on two tiles, extrapolation at the hole, `FramePipeline` shared with the clip tool, Roboflow and Colab declared, library versions updated |
| 1.0.0 | 21/10/2026 | First SDD for Review 2: architecture, technology declaration, design decisions, component design, Logical ERD with a generated database script, interfaces, 12 state machine diagrams and 12 activity diagrams |
