# Report 3 – Software Requirements Specification (SRS)

**SwiftletCare: An Automated Environmental Control and Multi-Modal Health Monitoring System for Swiftlet Farming**

| Field | Value |
| --- | --- |
| Project code | FA26SE158 |
| Course | SEP490 – Capstone Project, FA26 |
| Team | Nguyễn Chí Bảo (Leader), Trần Minh Kiệt, Nguyễn Vũ Len, Nguyễn Thị Yến Nhi, Thái Minh Tuấn |
| Supervisor | Nguyễn Văn Chiến, Trương Long |
| Document version | 4.2.55 (Review 2, final scope) |
| Date | 30/11/2026 |
| Scope baseline | Registration form – final version v3 with Record of Changes (BM03 1.3), `docs/reports/registration-v3.md` |
| Repository | `https://github.com/NBao261/SwiftletCare_KLTN/tree/review-2` |

---

## Contents

1. Introduction
2. Overall Description
3. Functional Requirements
4. Business Rules and Configurable Parameters
5. Non-Functional Requirements
6. Main Entity Lifecycles
7. Traceability
8. Out of Scope
9. Revision History

---

## 1. Introduction

### 1.1 Purpose

This document specifies **what** SwiftletCare must do: its actors, functional requirements with testable acceptance criteria, non-functional requirements with metric, threshold and measurement method, and the lifecycles of its main entities. It is the requirement baseline for Review 2, Defense 1.1 and the Viva.

**How** the system is built (architecture, Logical ERD, database script, state machine and activity diagrams, API and MQTT contracts, technology declaration, environments) is specified in **Report 4 – SDD**. Test cases are managed in **Report 5**. Progress per requirement is tracked in **Project Tracking**, not here.

### 1.2 Scope

SwiftletCare is an **automated control and monitoring system** for swiftlet houses. The house regulates and protects itself; people act where the system asks them to: the Farm Technician on site, the Farm Owner deciding, the Domain Expert validating and improving the system's behaviour.

**Installation boundary.** One installation of SwiftletCare serves one owner of swiftlet houses (a person or a business) and the farms of that owner, up to the size of A-7. The Administrator of the installation creates the Farm Owner's account; co-owners, the Domain Expert and Farm Technicians join by invitation; there is no public sign-up. SwiftletCare does not connect buyers and sellers, dispatch external service providers, handle payments or host third parties: maintenance stays inside the owner's organisation (Section 8).

The product consists of:

- an **edge controller** (ESP32 with five RS485 Modbus sensors, a relay module and an attractant speaker) in each zone (floor) of a house;
- an **AI camera node** at the bird entrance (IP camera with infrared night vision at the entrance, read over the Internet by a desktop PC that runs the detection and tracking pipeline);
- a **cloud backend** (REST API, MQTT broker, database, WebSocket, background services);
- a **web application** and a **mobile application** for the Farm Owner, the Farm Technician and the Domain Expert, and a web console for the Administrator. The Farm Owner, or the Farm Technician of the house, sets up devices in the mobile application by scanning the label of a device and the code of its floor (SF-01);
- a **device simulator** that generates many controllers and cameras for the load tests and for demonstrating several houses (SYSTEM-FR-004).

The three research components are:

1. **Autonomous micro-climate control.** Fuzzy-logic control of misting and ventilation from humidity and temperature, a bounded weather compensation of misting approved by the Domain Expert (BR-38), scheduled attractant sound, and offline operation.
2. **Swiftlet entry/exit counting by computer vision.** tracking of every moving object at the entrance of each house, with YOLO confirming the swiftlets (YOLO + ByteTrack as a fallback mode), counting by a closed ring drawn around the entrance hole, a daily return rate per house, and an annotated live stream.
3. **Multi-modal health monitoring with people in the loop.** Self-diagnosis of sensors and actuators, abnormal-noise and return-rate indications, early warning by forecast, and a Domain Expert who confirms or rejects inferred alerts and tunes the system parameters. The three sources of evidence (environmental sensors, noise level, flock movement) are combined by attaching to every inferred alert the readings of the other sources around it (ALERT-FR-014), so that the expert judges each indication against all of them; the system presents the evidence and the expert concludes. Each day the system also gives every house one health status, an indicator from transparent rules and not a diagnosis, that combines the sources by agreement — a deviation of the flock confirmed by the environment, the air quality or the noise of the same day weighs more than one source alone (ANALYTICS-FR-012) — with its reasons, in daily, weekly and monthly reports; the Farm Technician rates every day on site and the Farm Owner the days spent at the house, against what they see (EXPERT-FR-012), and the expert reviews the days that disagree (EXPERT-FR-022); the agreement between the system and these ratings is measured (NFR-14). Each problem reaches the Farm Technician of the house first and escalates to the Farm Owner (ALERT-FR-017); a fault that needs a visit becomes a Work Order closed only when the data confirm recovery (MF-02); maintenance is planned from the measured run hours (MF-07); the expert's recommendation rules turn patterns in the data into actions whose effect is measured (MF-08); each harvest cycle is compared with the health of the house during the cycle (SF-06); and a farm overview compares the houses (ANALYTICS-FR-015, 016).

Items explicitly excluded are listed in Section 8.

### 1.3 Definitions and Abbreviations

| Term | Meaning |
| --- | --- |
| Farm / House / Zone | A farm owns one or more houses; a house has one or more zones (floors). Control, thresholds and alerts are per zone. |
| Controller, SensorNode | The ESP32 edge controller installed in a zone. A zone may have more than one. |
| AI node, CameraNode | The camera at a bird entrance of a house (a house has one or two entrances) and the computer running the counting pipeline. Bird counts, the return rate and their alerts belong to the **house**, not to a zone. |
| Counting ring | A closed polygon (3–12 vertices, as frame ratios) drawn around an entrance hole; a camera counts with up to four, or with the AI node's default ring when none is drawn, and a bird crossing a ring counts as EXIT or ENTRY according to the camera's direction setting. |
| Provisioned-device stock | The list of devices the Administrator has added before delivery, each with a device ID and a hashed activation key. Only a device in the stock can be registered. |
| Device label | Sticker on a device with a QR code and the same values as text: device ID and activation key (FARM-FR-010). Holding the label is what allows registering the device (BR-26). |
| Floor code | QR code fixed on a floor that identifies its zone (FARM-FR-011); scanned to choose the zone of a controller. |
| Device alert | An alert about the equipment rather than the house: `NODE_OFFLINE`, `EDGE_AI_DEGRADED`, `SENSOR_FAULT`, `RS485_BUS_FAILURE`, `UNEXPECTED_RESTART`, `SPEAKER_FAILURE`, `MISTING_INEFFECTIVE`, `ACTUATOR_FAULT`, `CONFIG_MISMATCH`, `MAINTENANCE_DUE`. The Administrator sees the device alerts of every farm (FARM-FR-009). |
| Installation | One deployment of SwiftletCare (backend, broker, database, applications) for one owner of swiftlet houses and that owner's farms (Section 1.2). |
| Primary Owner | The Farm Owner who created the farm. Co-owners are Farm Owners invited by the Primary Owner. |
| Farm Technician | An employee of the owner, invited by the Farm Owner and assigned to houses (AUTH-FR-013). Receives the alerts of those houses first, works their Work Orders, inspections and calibration, may override relays and restart controllers there, enters harvests and rates days. Not the Technician role removed at Review 2 (BM03 row 13), who served every farm. |
| Work Order | An internal job at one house, assigned to its Farm Technician: a repair opened from an alert (BR-39) or by the Farm Owner, or a preventive job opened by a maintenance plan. Closed by the Farm Owner only after the data confirm recovery (BR-41, Section 6.19). |
| Maintenance plan | A rule that makes a preventive Work Order due for one kind of equipment of a house: by run hours or switch count (pump, fan) or by calendar (cleaning sensors and nozzles, calibration), with its checklist (OPS-FR-005). |
| Escalation | Sending an alert, a Work Order or an overdue plan to the Farm Owners after its first recipient has not acted in time (BR-40). |
| MTTA / MTTR | Mean time to acknowledge / mean time to resolve, from the alert being raised to its acknowledgement / to its resolution or the closing of its Work Order (BR-40). |
| Recommendation rule / recommendation | A rule written by the Domain Expert: a condition on the data of a house over a window and a recommended action. A recommendation is one firing of a rule for one house, accepted or rejected by the Farm Owner, whose effect is measured (BR-42, Section 6.21). |
| Configuration profile | A named set of thresholds, fuzzy coefficients, detection parameters and speaker schedule prepared and approved by the Domain Expert, which the Farm Owner applies to several houses at once (EXPERT-FR-014, 015). |
| House stage | `ATTRACTING` (birds not yet settled) or `OCCUPIED`; an attracting house is assessed without the flock indicator (BR-46). |
| Harvest cycle | The period of one zone between two confirmed harvests, with its yield and the health of the house during it (BR-43, Section 6.22). |
| Weather compensation | A bounded, time-limited offset added to the misting demand of a zone from the weather forecast and the expert-approved rules (BR-38). |
| Inferred alert | An alert produced by inference rather than a direct measurement against a threshold: `NOISE_ANOMALY`, `SENSOR_ANOMALY`, `FORECAST_BREACH`, `LOW_RETURN_RATE`. These are validated by the Domain Expert; a rejected one becomes `DISMISSED` (no longer in force). |
| Episode | A continuous period during which one incident persists (for example one period of abnormal noise, or one misting demand period). |
| Session | Morning exit session (`MORNING_EXIT`) or evening return session (`EVENING_ENTRY`) of bird counting. |
| Return rate | Daily ratio of birds returning in the evening to birds leaving in the morning: the morning session counts only exits and the evening session only entries (BR-12). |
| Override | A manual ON/OFF command on one relay for a limited duration. |
| Health indicator | One per-day measure of one source for a house: environment in range, air quality, flock return rate, abnormal noise (BR-28). Each is rated `NORMAL`, `SLIGHT` or `CLEAR` (deviation). |
| Daily health status | The status of a house for one day, combined from its health indicators (BR-29): `GOOD`, `WATCH`, `ACTION` (action needed) or `INSUFFICIENT_DATA`. An indicator, not a diagnosis. |
| Assessor rating | The status a Farm Technician (every day) or a Farm Owner (days at the house) gives a day from their own observation at the house, after seeing the system's status: it confirms or corrects that status (EXPERT-FR-012, BR-31). |
| Time-proportioning | Applying a power level (0–100 %) by switching a relay ON for that fraction of a fixed time window. |
| FR / NFR / BR | Functional requirement / Non-functional requirement / Business rule. |
| AC | Acceptance criterion. |
| MF / SF | Main flow / Supporting flow (Section 2.2). |

### 1.4 References

| ID | Document |
| --- | --- |
| REF-1 | Capstone Project Register – SwiftletCare, final version v3, with Record of Changes (BM03 1.3) |
| REF-2 | Report 4 – Software Design Description (SDD) |
| REF-3 | Report 5 – Test Plan and Test Cases |
| REF-4 | `docs/api/api-spec.yaml` – OpenAPI 3.0 contract of the REST API |
| REF-5 | `docs/evidence-register.md` – sources of thresholds, device specifications and practitioner validation |
| REF-6 | `docs/bird-counting-plan.md` – design of the counting pipeline |
| REF-7 | ISO/IEC/IEEE 29148:2018 – Requirements engineering |
| REF-8 | Decree 13/2023/ND-CP on personal data protection (Vietnam) |
| REF-9 | MS 2273:2012 – Good animal husbandry practice: edible-nest swiftlet ranching (Standards Malaysia); full text not purchased, cited for its scope only — the values used come from REF-11 |
| REF-10 | Law on Animal Husbandry 2018 and Decree 13/2020/ND-CP, Article 25 (swiftlet farming, attractant sound): Clause 2 allows the attractant speaker from 05:00 to 11:30 and from 13:30 to 19:00, at most 70 dBA (`docs/evidence-register.md`, TL-421); provincial rules may be stricter and are checked at installation |
| REF-11 | Field studies of swiftlet-house microclimate (Malaysia, Thailand) and natural caves, listed with their figures in REF-5 |
| REF-12 | Entrance counts of swiftlets by video and their error sources (Atiu swiftlet study; Gorresen et al., Endangered Species Research, 2024) |
| REF-13 | Open-Meteo weather API (hourly forecast and recent observations by coordinates) |

### 1.5 Conventions

- **Requirement IDs** have the form `MODULE-FR-nnn` and are kept stable across versions so that code, tests and commits that reference them stay valid. Gaps in the numbering are requirements removed from scope (Section 9). Version 3.1.0 renamed the harvest-logging requirements `MARKET-FR-001…005` to `HARVEST-FR-001…005` (same numbers and content), since nothing is bought or sold; the marketplace requirements `MARKET-FR-006…013` were removed after Review 1 (Section 8).
- **Priority.** `M` = Mandatory: committed by the registration form and built in this project; the `M` requirements of a main flow are the candidates for the mandatory features of Defense 1.1, those of the supporting flows SF-01…06 are built and tested but not proposed as mandatory features. `S` = Supporting: serves the supporting roles, kept working and regression-tested but not extended and not proposed as a mandatory feature. `O` = Optional, not committed.
- **Acceptance criteria** are written so that each one can be turned into a test with a clear pass or fail result. Values in `code font` are configurable parameters defined in Section 4; the criterion holds for the default value and for any value set within the allowed range.
- **Actor / component.** The column names the person or external service that acts (*Team* is the project team running an evaluation or a test tool). For a requirement the system performs by itself, it names the SwiftletCare component that performs it: *Controller* (ESP32 firmware), *Backend* (API and background jobs) or *AI node*. Components are parts of the system, not actors (Section 2.3); the actors that start such a requirement or receive its result are those of its flow (Section 2.2).
- **Rejection codes.** `400` = the request is well-formed but breaks a business rule checked by the service, including the ranges of the configurable parameters (thresholds, fuzzy coefficients, detection parameters, BR-01, 05, 09) and min ≥ max; `422` = the request fails input validation (a missing or malformed field, or a value outside a fixed limit of the API such as an override duration, coordinates or the number of ring vertices); `403` = the role or farm membership does not allow the action; `409` = the entity is in a state that does not allow it.

---

## 2. Overall Description

### 2.1 Product Perspective

**Context diagram (DFD level 0).** SwiftletCare is one process; the people who use it, the swiftlet house it senses and acts on, and the external services exchange the data flows below. An entity marked * is drawn twice to avoid crossing lines: on the left as the source of the flows it sends, on the right as the receiver of the flows it gets.

```mermaid
flowchart LR
  FOi["<b>FARM OWNER</b><br/>Owner of the swiftlet houses"]
  FTi["<b>FARM TECHNICIAN</b><br/>Owner's staff on site"]
  DEi["<b>DOMAIN EXPERT</b><br/>Swiftlet-farming specialist"]
  ADi["<b>ADMINISTRATOR</b><br/>Installation administrator"]
  SHi["<b>SWIFTLET HOUSE</b><br/>Micro-climate and bird flock"]
  TGi["<b>TELEGRAM BOT API</b><br/>Alert messaging"]
  OMi["<b>OPEN-METEO</b><br/>Weather service"]
  NTP["<b>NTP POOL</b><br/>Time service"]
  SYS(("<b>SWIFTLETCARE SYSTEM</b><br/>Automated Environmental Control<br/>& Multi-Modal Health Monitoring"))
  FOo["<b>FARM OWNER *</b><br/>Owner of the swiftlet houses"]
  FTo["<b>FARM TECHNICIAN *</b><br/>Owner's staff on site"]
  DEo["<b>DOMAIN EXPERT *</b><br/>Swiftlet-farming specialist"]
  ADo["<b>ADMINISTRATOR *</b><br/>Installation administrator"]
  SHo["<b>SWIFTLET HOUSE *</b><br/>Micro-climate and bird flock"]
  TGo["<b>TELEGRAM BOT API *</b><br/>Alert messaging"]
  FCM["<b>FIREBASE CLOUD MESSAGING</b><br/>Mobile push service"]
  OMo["<b>OPEN-METEO *</b><br/>Weather service"]
  GM["<b>GMAIL SMTP</b><br/>E-mail delivery service"]
  FOi -- "Login Credentials<br/>Farm, House & Zone Structure, House Stage<br/>Member Invitations & Technician Assignment<br/>Device QR Scans & Wi-Fi Network<br/>Relay Override, Controller Restart & Alert Acknowledgement<br/>Threshold & Coefficient Changes, Profile Application<br/>Work Order Approval & Maintenance Plans<br/>Recommendation Decisions<br/>Daily Rating & Harvest Confirmation" --> SYS
  FTi -- "Login Credentials<br/>Alert Acknowledgement & On-Site Cause<br/>Work Order Results & Photos<br/>Inspection Checklists & Calibration<br/>On-Site Checks of Inferred Alerts<br/>Relay Override & Controller Restart<br/>Daily Rating<br/>Harvest Entries" --> SYS
  DEi -- "Login Credentials<br/>Alert Verdicts (Confirm / Reject)<br/>Review Decisions & Suggestion Approval<br/>Thresholds, Coefficients & Detection Parameters<br/>Counting Ring & Counting Schedule<br/>Configuration Profiles & Weather Compensation Rules<br/>Recommendation Rules<br/>Disagreement Review & Health Levels<br/>Report & Season Conclusions" --> SYS
  ADi -- "Login Credentials<br/>User Accounts<br/>Device Stock<br/>System Default Thresholds<br/>Restart, Configuration Push & OTA" --> SYS
  SHi -- "Temperature, Humidity, NH3, CO2 & Sound<br/>Birds at the Entrance" --> SYS
  TGi -- "Account Link Command" --> SYS
  OMi -- "Hourly Weather & Forecast" --> SYS
  NTP -- "Time Synchronization" --> SYS
  SYS -- "Live Telemetry & Relay Status<br/>Escalated Alerts & Expert Decisions<br/>Bird Counts & Annotated Live Stream<br/>Daily Health Status & Reports (PDF/CSV)<br/>Farm Overview & House KPIs<br/>Recommendations & Harvest Cycles" --> FOo
  SYS -- "Alerts of Assigned Houses<br/>On-Site Check Requests<br/>Work Orders & Maintenance Due<br/>Live Telemetry & Bird Counts of Assigned Houses" --> FTo
  SYS -- "Inferred Alerts with Evidence<br/>Review Items & Coefficient Suggestions<br/>Telemetry, Bird Counts & Health Reports<br/>Rule Effectiveness & Harvest Cycles" --> DEo
  SYS -- "Account List<br/>Device Labels (QR)<br/>Device Status & Device Alerts<br/>Command & Update Results" --> ADo
  SYS -- "Misting, Ventilation & Lullaby Sound" --> SHo
  SYS -- "Alert Message" --> TGo
  SYS -- "Push Notification" --> FCM
  SYS -- "Farm Coordinates" --> OMo
  SYS -- "Invitation, Temporary Password & Reset Code" --> GM
```

**Components.** Inside the boundary, the system is an edge controller per zone, an AI camera node per house, the cloud backend and the web and mobile apps:

```mermaid
flowchart LR
  FO([Farm Owner])
  FT([Farm Technician])
  DE([Domain Expert])
  AD([Administrator])
  subgraph SC[SwiftletCare]
    ESP[Edge controller<br/>ESP32 + RS485 sensors<br/>relays + speaker]
    AI[AI camera node<br/>IP camera + motion tracking,<br/>YOLO confirmation]
    BE[Cloud backend<br/>API, MQTT broker, DB,<br/>WebSocket, jobs, video server]
    APP[Web and mobile apps]
  end
  TG[[Telegram Bot API]]
  FCM[[Firebase Cloud Messaging]]
  MAIL[[Email service]]
  WX[[Open-Meteo weather API]]
  NTP[[NTP pool]]
  ESP <-- MQTT over TLS --> BE
  AI -- MQTT counts --> BE
  AI -- annotated video --> BE
  BE -- live stream, viewing token --> APP
  BE <-- REST + WebSocket --> APP
  BE -- alert messages --> TG
  BE -- push notifications --> FCM
  BE -- invitations, temporary passwords,<br/>password-reset codes --> MAIL
  BE -- farm coordinates --> WX
  WX -- hourly weather and forecast --> BE
  ESP -- time sync --> NTP
  FO --- APP
  FT --- APP
  DE --- APP
  AD --- APP
```

The component-level architecture, data flows and deployment are in the SDD (REF-2, "System Overview").

### 2.2 Main Flows

The main flows MF-01…08 are Flows 1–8 of the registration form v3 (section D), numbered the same way. Every main flow belongs to the title of the project (automated environmental control, multi-modal health monitoring, or the people who keep both reliable and correct), and every actor listed performs an action in it; a person who only reads its results is not listed. Each main flow is one business process: it starts from one trigger, ends with one business outcome and takes one main entity through its lifecycle. Offline operation, weather compensation and manual override are paths of the automatic control (MF-01), not processes of their own; air-quality limits, equipment faults, unexpected restarts and early warnings share one alert lifecycle, which ends with a Work Order closed by the data when a visit is needed (MF-02); the expert's verdicts on inferred alerts (MF-04) and the review of parameters (MF-05) end in different outcomes and are kept apart; preventive maintenance (MF-07) and the recommendation loop (MF-08) were added at Review 2 (BM03 rows 14, 15). In MF-02 the main entity is the incident (Alert); a Work Order is its repair path when someone must go on site, and it closes only when its alert has recovered. Device setup, remote maintenance, accounts and access, notification settings, system administration and harvest recording (a few harvests a year, BM03 row 16) are done once or rarely and are supporting flows. Each flow is described by one activity diagram in the SDD. The Actors column lists people only, the actors counted for the validity of a flow (two actors or three mandatory features). External services are named in their own column; they, and the controller, the AI node and the backend (Section 2.3), appear as lanes in the activity diagrams but are not actors.

| ID | Flow (registration form) | Actors (people) | External services | Trigger | Business outcome | FRs |
| --- | --- | --- | --- | --- | --- | --- |
| MF-01 | Automatic micro-climate control | Farm Owner, Farm Technician | Open-Meteo | Every 10 s control cycle; a new weather forecast; loss of the Internet, a controller hang or a power loss; the Farm Owner or the Farm Technician switches a relay | Misting and ventilation power follow humidity and temperature, with the bounded weather compensation of misting, also while the cloud is unreachable (compensation then back to zero); buffered data is uploaded on reconnection; a manual override lasts a limited time and every relay returns to automatic by itself | ENV-FR-001, 002, 004, 005, 010, 011, 013b, 014, 015, 016…019, 021, 022, 024, 025, 027, 028, 029, FARM-FR-005, ANALYTICS-FR-001, 005, 011 |
| MF-02 | Incident handling | Farm Technician, Farm Owner | Telegram Bot API, Firebase Cloud Messaging | A reading outside its threshold or NH3/CO2 above its alert limit for the dwell time; misting without a humidity rise, a sensor or bus fault, a speaker failure, a load not drawing current, an unexpected restart, a device offline; a forecast crossing within 60 min | One alert per incident with its details reaches the Farm Technician of the house (push, Telegram, in-app) and escalates to the Farm Owner when it is critical or not acknowledged in time; a fault that needs a visit opens a Work Order, repaired with its cause and photos, verified by the data and approved by the Farm Owner; MTTA and MTTR recorded; the affected loop is held in a safe state; NH3 and CO2 never drive the fan; the Administrator sees the device alerts | ENV-FR-006, 007, ALERT-FR-001, 002, 005, 006, 007, 008, 009, 011, 012, 013, 015, 017, 018, THREAT-FR-006, 009, 011, 012, 013, 014, ANALYTICS-FR-009, FARM-FR-009, OPS-FR-001…004, 009 |
| MF-03 | Bird counting session | Farm Technician, Domain Expert | — | Morning and evening sessions of the house's counting schedule; the Farm Technician draws or adjusts the counting ring on site; the Domain Expert sets the seasonal schedule and temporary windows on bad-weather days | Counts and return rate of the house recorded; alert on abnormal drop with the rainfall of the session; flock trend; annotated live stream | VISION-FR-001…014, 016, 017, 018, 019, THREAT-FR-010, VISION-FR-020, ANALYTICS-FR-002, 003, FARM-FR-004 (camera registered to the house from its label), 004b (camera address entered on the web) |
| MF-04 | Expert validation of inferred alerts | Farm Technician (on-site check), Domain Expert (Farm Owner, BR-22) | — | An inferred alert: abnormal noise, implausible sensor behaviour, early warning, return-rate drop | Each inferred alert is shown with its evidence; the house's Farm Technician checks it on site and records the observation (a sensor found faulty opens a Work Order at once); the expert then confirms or rejects it with a note; a rejected one is dismissed; a confirmed one that needs a visit opens a Work Order; the Farm Owner is informed of every verdict | THREAT-FR-005, 007, ALERT-FR-010, 014, VISION-FR-017, EXPERT-FR-001, 002, 003, 007, 009, OPS-FR-001, EXPERT-FR-021 |
| MF-05 | Control-parameter tuning | Domain Expert, Farm Owner, Farm Technician (counting ring) | — | A change by the Farm Owner of thresholds, coefficients, detection parameters, counting ring or counting schedule (review item); a coefficient suggestion from the data; a configuration profile applied to several houses; a weather compensation rule set proposed by the Farm Owner or set by the expert (BR-22) | Parameters accepted, adjusted, reverted or approved by the expert, sent to the controllers and the AI node as a new configuration version and confirmed applied; the Farm Owner informed of every decision | ENV-FR-006, 009, 020, 021, 027, 030, EXPERT-FR-004, 007, 008, 009, 010, 011, 014, 015, VISION-FR-018, 019, ANALYTICS-FR-008, 010, FARM-FR-014 |
| MF-06 | Daily health assessment and periodic reports | Farm Technician, Farm Owner, Domain Expert | Open-Meteo | End of each day after the evening session; every week; every month | Every house gets a daily status (`GOOD`, `WATCH`, `ACTION`, `INSUFFICIENT_DATA`) with its reasons from all sources and the weather of the day (an attracting house without the flock indicator); daily, weekly and monthly reports are produced and can be downloaded, and the expert writes conclusions on them; the Farm Technician rates each day on site (the Farm Owner the days at the house) after seeing the status, confirming or correcting it; the expert reviews the days that disagree and adjusts the house's levels; the farm overview and the comparison of houses are updated | ANALYTICS-FR-012, 013, 014, 015, 016, 017, EXPERT-FR-005, 006, 012, 013, 022 |
| MF-07 | Preventive maintenance | Farm Owner, Farm Technician | — | A maintenance plan falls due by run hours, switch count or calendar | A preventive Work Order is done with its checklist and photos, the counter is reset and the next due date set; an overdue plan escalates; a defect found opens a repair Work Order (MF-02); on-time maintenance rate recorded | OPS-FR-005…009, ALERT-FR-016 |
| MF-08 | Recommendation loop | Domain Expert, Farm Owner, Farm Technician | — | An active recommendation rule of the Domain Expert holds for a house | A recommendation with its evidence is accepted (Work Order or proposed parameter change) or rejected with a reason; its effect is measured after 7 days and shown per rule to the expert | EXPERT-FR-016…019 |
| SF-01 | Device setup by the Farm Owner or the Farm Technician (supporting) | Administrator, Farm Owner, Farm Technician | — | A new controller, or a controller moved to another floor | Controller registered by scanning its label, assigned to the zone of the scanned floor code, online and running that zone's configuration, confirmed in the application | FARM-FR-003, 003b, 003c, 006, 007, 007b, 008, 010, 011, 012, ENV-FR-027 |
| SF-02 | Remote device maintenance (supporting) | Administrator, Farm Owner, Farm Technician | — | A device alert, or a new firmware release | Device diagnosed, restarted, reconfigured or updated remotely, a new firmware rolled out to many controllers at once, offline ones receiving it when they reconnect; the Farm Owners notified of each action of the Administrator | FARM-FR-006, 009, 013, 013b, 015, ENV-FR-013c |
| SF-03 | Account and access management (supporting) | All users, Administrator | — | Account created by the Administrator, invitation, technician assignment, deletion request | Users hold the right role, farm access and assigned houses | AUTH-FR-002, 003, 004, 005, 005c, 007, 009, 010, 011, 012, 013, 014, FARM-FR-001, 002, EXPERT-FR-001 |
| SF-04 | Notification settings (supporting) | Farm Owner, Farm Technician | Telegram Bot API, Firebase Cloud Messaging | A user changes the channels or quiet hours, or links Telegram | Alerts reach the chosen channels at the chosen hours; a critical alert always reaches at least one channel outside the application | ALERT-FR-005, 006, 013 |
| SF-05 | System administration (supporting) | Administrator | — | The Administrator changes the default thresholds or reads the audit log or the technical overview | Defaults kept with their sources; every action traceable | ENV-FR-007, 026, SYSTEM-FR-001, 002, 003, 004 |
| SF-06 | Harvest recording and season summary (supporting) | Farm Technician, Farm Owner, Domain Expert | — | A harvest is entered and confirmed (a few times a year) | The harvest cycle of the zone is closed with its yield and compared with the previous cycle and the same period of the previous year, with the health of the cycle; the expert writes a season conclusion | HARVEST-FR-001…007, ANALYTICS-FR-004, EXPERT-FR-020 |

### 2.3 Actors and System Components

Actors are the people who use SwiftletCare: they start the flows of Section 2.2 or receive their results, and only they are counted as actors. The external services listed last exchange data with the system but are not actors.

| Actor | Type | Description |
| --- | --- | --- |
| Farm Owner | Human, main flow | Owner of a swiftlet farm. Manages farms, houses (with their stage) and zones; invites Farm Technicians and assigns them to houses; monitors and compares the houses; sets zone thresholds and applies configuration profiles; receives escalated and critical alerts and acknowledges alerts; opens, approves and reopens Work Orders and defines maintenance plans; accepts or rejects recommendations; overrides actuators for a limited time; confirms the harvests entered by the technicians; sets up devices by scanning the label of a controller and the code of its floor, and moves or removes them (SF-01), or leaves this to the Farm Technician of the house; invites a Domain Expert; is informed of every decision the expert makes and reads the expert's conclusions (EXPERT-FR-009). On a farm with a Domain Expert, the Farm Owner also changes detection parameters, the return-rate drop, the health-indicator levels, the counting schedule and ring (each change reviewed by the expert), prepares configuration profiles and writes recommendation and weather compensation rules that apply once the expert approves them, and reminds the expert of pending verdicts and conclusions; while the farm has no Domain Expert, the Farm Owner takes the expert's decisions (BR-22). The Primary Owner additionally deletes the farm and invites or removes members. |
| Farm Technician | Human, main flow | Employee of the owner, invited by the Farm Owner and assigned to houses (AUTH-FR-013). For the assigned houses only: receives alerts first and acknowledges them with the cause found on site; carries out repair and preventive Work Orders, inspection checklists and calibration; overrides relays for a limited time and restarts controllers; draws or adjusts the counting ring of their cameras; enters harvests; rates each day; sets up, moves and removes devices of the assigned houses by scanning the label of a controller and the code of its floor (SF-01). Does not edit thresholds or coefficients, enter the address of a camera, create or edit houses and zones, invite members or act on other houses. |
| Domain Expert | Human, main flow | Swiftlet-farming specialist invited by the Primary Owner, with access to the whole farm. Read-only on operations; confirms or rejects inferred alerts; sets, reviews (accepts, adjusts or reverts) the Farm Owner's changes of, and approves the Farm Owner's proposals for thresholds, fuzzy coefficients, detection parameters, health-indicator levels, the counting ring and schedule, the weather compensation rules, configuration profiles and recommendation rules (BR-22); writes conclusions on reports and harvest seasons. Does not control relays, record harvests or acknowledge alerts. A Domain Expert is optional: the system runs without one (BR-22). |
| Administrator | Human, supporting | Technical administrator of the installation. Maintains the provisioned-device stock and issues device labels; creates the Farm Owner's account, locks and unlocks accounts and handles data-deletion requests; maintains the system-wide default thresholds; sees every device with its device alerts, diagnoses it and sends remote commands (restart, configuration push) and firmware updates (SF-02); reviews the audit log and a technical overview of devices and accounts. Never controls relays, edits thresholds or coefficients, acknowledges alerts, or creates, views or manages farms or their environmental data; the Farm Owners are notified of every device action the Administrator takes on their farm. |
| Telegram Bot API | External service | Delivers alert messages to the Farm Owner's Telegram account. |
| Firebase Cloud Messaging | External service | Delivers push notifications to the mobile application. |
| Weather service (Open-Meteo) | External service | Gives hourly outdoor temperature, humidity and rainfall and their forecast for the farm's coordinates; used as context and for the bounded weather compensation (C-6, BR-38). |
| All users | Human, any role | Shorthand for every human actor above (Farm Owner, Farm Technician, Domain Expert, Administrator) in a requirement that applies to each account alike: sign-in, password reset, account deletion (AUTH-FR-002, 009, 012). |
| Invitee | Human, before joining | A person who holds an invitation link and has not answered it yet; on acceptance becomes a co-owner (Farm Owner), the Domain Expert or a Farm Technician of the farm (AUTH-FR-010, Section 6.4). |
| Team | Project team (evaluation, test tool) | Runs the evaluations (agreement of the daily status, counting accuracy) and the device simulator (SYSTEM-FR-004); not a user of an installation. |

The components below are parts of SwiftletCare built by the team. They perform the requirements marked with their name in the *Actor / component* column and appear as lanes in the activity diagrams of the SDD, but they are not actors: a flow is valid (two actors or three mandatory features, Design Brief Appendix A1) only by counting the human actors above (Farm Owner, Farm Technician, Domain Expert, Administrator).

| Component | Description |
| --- | --- |
| Controller (ESP32) | Reads sensors, filters signals, runs fuzzy control with the received weather compensation, measures the load current, plays the attractant speaker, self-diagnoses and publishes over MQTT. |
| AI node | Detects, tracks and counts swiftlets at the entrance, publishes counts and streams annotated video. |
| Backend | Stores telemetry, runs the alert engine with routing and escalation, Work Orders, maintenance plans, forecasting, weather compensation, anomaly detection, recommendation rules, health reports and house indicators; sends notifications. |
| Device simulator | Test tool of the team: publishes the telemetry, heartbeats and counts of many simulated controllers and cameras (SYSTEM-FR-004). |

### 2.4 Permissions

A Farm Technician acts only on the houses assigned to them (AUTH-FR-013); the Domain Expert sees the whole farm. ✓ = allowed, read = read only, – = not allowed.

| Function | Farm Owner | Farm Technician | Domain Expert | Admin |
| --- | :---: | :---: | :---: | :---: |
| View real-time dashboard, analytics, bird counts, live stream | ✓ | assigned houses | ✓ (read-only) | – |
| Farm overview and comparison of houses (ANALYTICS-FR-015, 016) | ✓ | – | read | – |
| View health reports (daily, weekly, monthly) and daily health statuses | ✓ | assigned houses | ✓ | – |
| Rate the daily status of a house from own observation (BR-31) | days at the house | every day, assigned houses | – | – |
| Download reports (PDF) and daily indicators (CSV) | ✓ | assigned houses | ✓ | – |
| Review disagreeing days and set the health-indicator levels of a house (EXPERT-FR-022) | ✓ (reviewed by the expert) | – | ✓ | – |
| Set the stage of a house (FARM-FR-014) | ✓ | read | ✓ | – |
| Receive alerts | escalated and critical (all alerts without a technician) | first, assigned houses | inferred alerts | device alerts ² |
| Acknowledge alerts, record the cause found on site | ✓ | assigned houses | – | – |
| Choose own out-of-app channels per alert level and link Telegram (ALERT-FR-005, 013) | ✓ | ✓ | – ⁴ | – |
| Set quiet hours (ALERT-FR-006) | ✓ | – | – | – |
| Confirm or reject inferred alerts | read, remind the expert ¹ | – | ✓ | – |
| Open, assign, approve or reopen a Work Order | ✓ | – | read | – |
| Carry out a Work Order, inspection checklist, maintenance and calibration record | ✓ | assigned houses | read | – |
| Define maintenance plans and checklists | ✓ | read | comment | – |
| Write and activate recommendation rules | write (activated by the expert) ¹ | – | ✓ | – |
| Accept or reject a recommendation | ✓ | read | read | – |
| Write conclusions on reports and harvest seasons | read, remind the expert | – | ✓ | – |
| Be notified of and view the expert's decisions | ✓ | – | ✓ | – |
| Edit zone thresholds and fuzzy coefficients; reset thresholds to the defaults | ✓ (reviewed by the expert) | read | ✓ | – |
| Edit system default thresholds (with source) | – | – | – | ✓ |
| Review a Farm Owner's change of thresholds or coefficients (accept, adjust, revert) | read | – | ✓ | – |
| Apply a system coefficient suggestion | submit ¹ | – | ✓ | – |
| Prepare and approve configuration profiles | prepare (approved by the expert) | – | ✓ | – |
| Apply an approved configuration profile to houses | ✓ | – | – | – |
| Edit detection parameters and the counting schedule | ✓ (reviewed by the expert) | read | ✓ | – |
| Edit weather compensation rules | propose (approved by the expert) ¹ | read | ✓ | – |
| Draw, adjust or delete the counting rings of a camera (VISION-FR-018) | ✓ (reviewed by the expert) | assigned houses | ✓ | – |
| Manual relay override | ✓ | assigned houses | – | – |
| Set the speaker schedule of a controller (BR-07, ENV-FR-013b) | ✓ | read | read | – |
| View the manual override history and the automatic-time ratio (ENV-FR-019, ANALYTICS-FR-011) | ✓ | assigned houses | ✓ (read-only) | – |
| Enter a harvest | ✓ | assigned houses | – | – |
| Confirm, edit or delete a harvest | ✓ | own unconfirmed entries | read | – |
| Create farms; create, edit and delete houses and zones | ✓ | – | – | – |
| Delete farm, invite or remove members | Primary Owner | – | – | – |
| Invite Farm Technicians, assign them to houses, set the duty roster | ✓ | read own roster | – | – |
| View devices, their diagnostics and device alerts | ✓ | assigned houses | read | ✓ (every farm) ² |
| Register a device from its label, assign it to a zone, move, remove or replace it | ✓ | assigned houses | – | – |
| Enter the address of a bird-counting camera (FARM-FR-004b) | ✓ | assigned houses | – | – |
| Print the QR code of a floor | ✓ | – | – | – |
| Remote commands (restart, configuration push), OTA | restart | restart, assigned houses | – | ✓ (every farm) ² |
| Maintain the provisioned-device stock: add devices and issue labels, re-issue or revoke an activation key | – | – | – | ✓ |
| Create the Farm Owner's account, lock or unlock accounts, handle data-deletion requests | – | – | – | ✓ |
| View the audit log and the technical overview (devices and accounts) | – ³ | – | – | ✓ |

The Administrator sees the devices of every farm with their farm, house and zone, their details and their device alerts, and the counts of the system overview, never the environmental dashboard, analytics, bird counts, live stream, harvests or reports of a farm (FARM-FR-009, SYSTEM-FR-003).

¹ The Farm Owner takes this decision while the farm has no Domain Expert (BR-22). On a farm with an expert, "reviewed by the expert" means the Farm Owner's change applies at once and opens a review item that the expert accepts, adjusts or reverts (EXPERT-FR-010); "approved by the expert" means it applies only once the expert approves it; "remind the expert" sends the expert one in-app reminder per pending item (BR-22). Zone thresholds and fuzzy coefficients belong to the farm: the Administrator neither edits nor resets them; the Administrator only maintains the system default thresholds (ENV-FR-007). A house without an assigned Farm Technician has its alerts and Work Orders handled by the Farm Owners (ALERT-FR-017).

² The Administrator works on the devices of any farm of the installation without being its member. Every remote command and firmware update by the Administrator is audited and notified in the app to the Farm Owners of the farm (FARM-FR-009). The Administrator never switches relays.

³ The Farm Owner follows the decisions taken on its farm in the activity history and the in-app notifications of EXPERT-FR-009, not in the audit log, which only the Administrator reads (SYSTEM-FR-001).

⁴ The Domain Expert receives no operational alert outside the application (EXPERT-FR-007), so it has no out-of-app channel to choose; its notifications stay in the in-app inbox.

### 2.5 Operating Environment

- Controller: ESP32 on 2.4 GHz Wi-Fi, five RS485 Modbus RTU sensors on one bus, 4-channel relay module, DFPlayer Mini audio module, hardware watchdog.
- AI node: the team's spare desktop PC at a member's home (Intel Core i3-8100, 8 GB RAM, NVIDIA GeForce GTX 1050 Ti), reading the camera's RTSP feed over the Internet through the house's static public IP and reaching the backend over the Internet; IP camera with RTSP (H.264, 1080p, 25 fps) and infrared night vision.
- Backend: Linux server with Docker; MongoDB, EMQX MQTT broker, MinIO object storage.
- Clients: current Chrome, Edge and Safari for the web application; Android 9+ and iOS 16.4+ for the mobile application.

The exact versions and the dev, staging and production environments are declared in the SDD.

### 2.6 Constraints

- C-1. The control loop runs entirely on the controller and must not depend on the cloud.
- C-2. NH3 and CO2 have no established limits for swiftlet houses in the literature reviewed; they are monitored and alerted only and never drive the actuators.
- C-3. The noise sensor returns a sound level in dB, not a waveform; the system therefore does not classify bird calls.
- C-4. Low-cost commodity hardware and open-source software only.
- C-5. Personal data is processed according to Decree 13/2023/ND-CP (REF-8).
- C-6. Weather data is a regional model estimate for the farm's coordinates, not a measurement at the house. It is used by the confounder rule BR-30, for display, and for the weather compensation of BR-38: an offset of misting only, bounded, expiring, applied only under rules approved by the Domain Expert and back to zero when the controller is offline. It never switches an actuator by itself, never drives the fan and never raises a health status.
- C-7. The electrical protection of the loads (breaker, thermal overload relay, float switch of the water tank) belongs to the house's own panel, outside SwiftletCare. The controller's checks (`MISTING_INEFFECTIVE`, `ACTUATOR_FAULT`, the sensor safe state) monitor the equipment; they are not safety interlocks, so a manual override may pass them within the limits of BR-08 and ENV-FR-016.

### 2.7 Assumptions and Dependencies

- A-1. The house has a working Wi-Fi network at installation time; loss of Internet afterwards is handled by MF-01.
- A-2. Out-of-app notifications are delivered on both channels: by push to every signed-in mobile application of the recipient (the Farm Technician on duty or the Farm Owner, ALERT-FR-017) and by Telegram when the recipient has linked an account (ALERT-FR-002, 013). A recipient who uses neither still sees every alert in the applications. The Domain Expert is notified in the app only (EXPERT-FR-007).
- A-3. Default temperature, humidity and light thresholds are taken from the swiftlet-farming literature and reviewed by a practitioner; sources are recorded in REF-5.
- A-4. The engineering constants marked as such in Section 4.4 and listed in Section 4.5 were chosen so that the system can run and have no domain source yet; they are confirmed or replaced by measurement.
- A-5. Each farm has GPS coordinates, required when it is created (FARM-FR-001), and all its houses are close enough to share the weather of those coordinates. A farm created before the coordinates were required and still without them has no weather context, and the assessment says so.
- A-6. During the field evaluation a person with swiftlet-farming experience who is at the test house every day (its caretaker or a cooperating practitioner) acts as its Farm Technician and rates the days (EXPERT-FR-012, NFR-14); practitioners with long experience act as Domain Experts and review the days that disagree (EXPERT-FR-022).
- A-7. One installation serves at most 5 farms, 20 houses, 60 zones, 120 controllers, 20 AI nodes and 50 user accounts (engineering assumption, Section 4.5); NFR-03 loads the system above this size, using the device simulator.
- A-8. The past harvest records of the test house are entered from the owner's notebook when it exists; otherwise the harvest cycles of SF-06 are demonstrated on sample data marked as such.
- A-9. The supply voltage of each load is known (the team's DC demonstration loads, or the value entered at setup for a mains load); the energy indicator is an estimate from the measured current, not a meter reading (BR-45).

---

### 2.8 Farm, House and Zone

| Level | Unit of | Owns |
| --- | --- | --- |
| Farm | Ownership, access and place | One place with one set of coordinates and the weather of that place (houses in another place form another farm of the same owner, FARM-FR-001); members (Farm Owners, Farm Technicians, Domain Expert), configuration profiles, recommendation rules, maintenance plans and checklists, expert activity history |
| House | The flock | Entrances and their cameras (AI nodes), bird counts and 5-minute counts, return rate, `LOW_RETURN_RATE`, `EDGE_AI_DEGRADED`, counting ring, counting schedule, return-rate drop parameter, stage, assigned Farm Technicians and duty roster, health-indicator levels, daily health status and its ratings, daily/weekly/monthly health reports, recommendations, Work Orders, indicators of the house comparison |
| Zone (floor) | Micro-climate and control | Controllers, sensors and relays, thresholds, fuzzy coefficients, the five zone detection parameters, weather compensation, telemetry, environmental and device alerts, actuator current and run hours, configuration sync, harvests and harvest cycles, its section of the house health report |

Where a zone needs flock data it reads the figures of its house: the correlation report compares a zone's environment with its house's return rate (ANALYTICS-FR-003), a health report is per house, with one section per zone and the house's return-rate trend shown once (EXPERT-FR-005), and a harvest of a zone takes the flock snapshot of its house (HARVEST-FR-003). A house with a single floor has a single zone.

## 3. Functional Requirements

### 3.1 Sensing and Telemetry (ENV)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ENV-FR-001 | Controller | Read the five RS485 sensors (temperature-humidity, light, NH3, CO2, noise) by Modbus function 0x03 and publish telemetry over MQTT. | One telemetry message per cycle contains temperature (°C), humidity (%), light (lux), NH3 (ppm), CO2 (ppm) and noise (dB) and the `deviceId`; a disconnected sensor is reported as stale (THREAT-FR-013) instead of a value. | M |
| ENV-FR-002 | Controller | Read sensors every second and make a control decision every 10 seconds. | Over 10 minutes of operation, consecutive telemetry messages are 1 s ± 0.2 s apart and consecutive control outputs 10 s ± 1 s apart. | M |
| ENV-FR-004 | Backend | Validate incoming telemetry and store it in a time-series collection. | A message with a value outside the sensor's measurement range is stored with an anomaly flag; a reading the controller marks stale is stored as missing for that sensor, never as a value; a message from an unknown or decommissioned `deviceId` is not stored; at most one sample per 10 s per device is stored; a buffered sample up to 7 days old keeps its original timestamp, and a buffered sample received twice is stored once. | M |
| ENV-FR-005 | Backend | Push live sensor values, actuator state and control mode to the dashboard over WebSocket. | A telemetry message appears on an open dashboard of that zone within 2 s (NFR-01); users without access to the farm receive no event. | M |
| ENV-FR-022 | Controller | Filter temperature and humidity with a 5-sample median filter followed by a scalar Kalman filter before control; raw values are still published. | After 20 samples at 80 %, one sample at 95 % leaves the filtered value within 0.01 of 80 % while the published raw value shows 95 %; after a real step to 85 %, the filtered value is within 0.5 of 85 % after 40 samples; with `fuzzy_input_filter` off, control uses the raw value. | M |

### 3.2 Thresholds and Control Configuration (ENV)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ENV-FR-006 | Farm Owner, Domain Expert of the farm | Configure per-zone thresholds: `temp_min`, `temp_max`, `humidity_min`, `humidity_max`, `light_max`, `nh3_max`, `co2_max`. | A valid change is stored, recorded in the threshold history with author, role and time, and sent to every controller of the zone; a value with min ≥ max or outside the measurement range is rejected with 400 and nothing is stored; an Administrator request, or a user who is not a member of the farm, is rejected with 403. | M |
| ENV-FR-007 | Administrator | Maintain system-wide default thresholds (BR-01), taken from the sources in REF-5. Defaults are a reference, not live values: they are copied into a zone only when the zone is created or reset (ENV-FR-020). | Defaults are editable only by an Administrator and validated like zone thresholds; a change without a source reference (an entry of REF-5) is rejected with 422; the audit log keeps old values, new values and the source; after a change, the thresholds of every existing zone are unchanged and no configuration is sent to any controller; a zone created afterwards starts with the new defaults. | M |
| ENV-FR-009 | Backend | Keep the history of threshold and coefficient changes. | Each change record holds old value, new value, user, role, time and source (`MANUAL` or `RESET_TO_DEFAULT`). | M |
| ENV-FR-020 | Farm Owner, Domain Expert of the farm | Reset the thresholds of a zone to the current system defaults, for example when a setting proved wrong. | After reset the zone thresholds equal the defaults at that moment, a history record with source `RESET_TO_DEFAULT` exists and the controllers of the zone receive the new values; a later change of the defaults does not change this zone again; an Administrator request, or a user who is not a member of the farm, is rejected with 403. | M |
| ENV-FR-021 | Farm Owner, Domain Expert of the farm | Edit the fuzzy-control coefficients of a zone without reflashing firmware (BR-05). | A value inside its range is stored with history (author, role, time) and applied by every controller of the zone on the next control cycle; a value outside its range is rejected with 400; an Administrator request, or a user who is not a member of the farm, is rejected with 403; the controller also clamps any received value to the range. | M |
| ENV-FR-026 | Backend, Domain Expert (Farm Owner, BR-22) | After the system defaults change, tell the Domain Expert of each farm, or its Farm Owners when it has no expert, which zones now differ from the new defaults; nothing is applied automatically. | After a change of `humidity_min`, the Domain Expert of each farm with a zone whose `humidity_min` differs from the new default (its Farm Owners if it has no expert) has one in-app notification listing those zones; zone thresholds stay unchanged until a Farm Owner or Domain Expert resets or edits them. | O |
| ENV-FR-027 | Backend, Controller | Know whether every controller runs the current configuration of its zone. Each change of thresholds, fuzzy coefficients or detection parameters gives the zone a new configuration version; the controller reports the version it applied in its heartbeat; the backend re-sends the configuration while a controller reports an older version, and raises `CONFIG_MISMATCH` (MEDIUM) when an online controller still has not applied it after the limit of BR-24. | After a change, the zone shows each controller as `PENDING` until its heartbeat reports the new version, then `APPLIED`; an offline controller stays `PENDING` and receives the configuration when it reconnects; an online controller that keeps reporting the old version raises one `CONFIG_MISMATCH`, resolved when it applies the version; a controller whose firmware does not report a version is shown as `UNKNOWN` and raises no alert; the person who made the change sees the sync state per controller. | M |
| ENV-FR-030 | Domain Expert (Farm Owner, BR-22) | Define the weather compensation rules of a house: a condition on the forecast (temperature at least a value, outdoor humidity at least a value, rain expected) and an offset of the misting demand within BR-38. On a farm with an expert the Farm Owner proposes a rule set and the expert approves or rejects it (BR-22). | A rule within BR-38 is stored with history and becomes active from the next hourly computation (ENV-FR-028); an offset outside −10…+10 % or a duration above 2 h is rejected with 400; a Farm Technician request is rejected with 403; on a farm with an expert a Farm Owner setting the rules directly is rejected with 403, its proposal is stored without changing the active rules (one per house, a new one replaces it) and the expert is notified in the app; *approve* applies the proposed rules as an expert change and notifies the Farm Owners; *reject* without a note is rejected with 422 and with a note drops the proposal and notifies the Farm Owners; a proposal on a farm without an expert is rejected with 409. | M |

### 3.3 Closed-Loop Control (ENV)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ENV-FR-010 | Controller | Control the misting pump with zero-order Sugeno fuzzy logic on humidity and temperature, applied by time-proportioning over `fuzzy_window_sec`. | For the shared fuzzy test cases (firmware and backend), the misting output equals the expected value: humidity LOW → 100 %, MEDIUM and HOT → 50 %, MEDIUM and not HOT → 0 %, HIGH → 0 %, with smooth transitions inside `fuzzy_humidity_band`; the relay is ON for output × window at the start of each window. | M |
| ENV-FR-011 | Controller | Control the ventilation fan with fuzzy logic on temperature and humidity only. | HOT and not DRY → 100 %; HOT and DRY → `fuzzy_fan_dry_level`; not HOT → 0 %; the fan window is offset by half a window from the misting window; changing NH3 or CO2 alone never changes the fan output. | M |
| ENV-FR-013b | Controller | Play the attractant sound on the configured schedule through the speaker relay and the audio module. | Inside a scheduled period (default BR-07) the speaker relay is ON and the selected track plays; outside it the relay is OFF; a schedule change sent from the application takes effect without restart. | M |
| ENV-FR-014 | Controller | Keep closed-loop control running with the stored configuration while the Internet or the broker is unreachable. | With the uplink disconnected for 30 minutes, the controller keeps producing a control decision every 10 s with the last received thresholds and coefficients (NFR-06). | M |
| ENV-FR-024 | Controller | Buffer telemetry in flash while the broker is unreachable (one sample per 10 s, up to 256 KB) and upload it when the connection returns. | After a 30-minute outage every buffered sample is stored by the backend with its original timestamp (ENV-FR-004) and the buffer is emptied; a sample leaves the buffer only after the broker has acknowledged it, so a connection lost during the upload loses no sample; when the buffer is full, new samples are dropped and older ones are kept. | M |
| ENV-FR-025 | Controller | Restart itself through the hardware watchdog when the firmware hangs, then resume control with the stored configuration. | With the main loop blocked on purpose, the controller restarts, resumes control decisions and reports `UNEXPECTED_RESTART` with reset reason `WATCHDOG` (THREAT-FR-012) within the time of NFR-07. | M |
| ENV-FR-015 | Controller, Backend | Publish relay state and control mode on every change and synchronise it to the cloud. | Every relay change is visible in the application within 2 s with its mode (`AUTO` or `MANUAL`). | M |
| ENV-FR-028 | Backend | Compute the weather compensation of each zone from the forecast of the next 2 h and the active rules of its house (ENV-FR-030, BR-38), and send it to the zone's controllers with its expiry. | With a rule "+5 % when the forecast temperature reaches 33 °C" and a forecast of 34 °C within 2 h, the controllers receive +5 % with an expiry at most 2 h later; without an active rule, or with the forecast unavailable, they receive 0. | M |
| ENV-FR-029 | Controller | Add the received weather compensation to the misting demand of the fuzzy controller until it expires (BR-38); it never changes ventilation, a manual override or the misting latch. | With +5 % received, a fuzzy misting demand of 40 % becomes 45 %; the demand stays within 0–100 %; after the expiry, or 2 h without a broker connection, the offset is 0; ventilation is unchanged; with readings invalid (THREAT-FR-013) misting stays off, and with humidity at or above `humidity_max` a positive offset is not added (the fuzzy rule HIGH → 0 of ENV-FR-010 wins); an offset received before the controller's clock is set is applied once the clock is set, if it has not expired. | M |

### 3.4 Manual Override (ENV)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ENV-FR-016 | Farm Owner, Farm Technician (assigned houses) | Switch one relay (misting, fan, speaker) ON or OFF by hand for a limited duration. While the zone has an open `SENSOR_FAULT`, `RS485_BUS_FAILURE` or `MISTING_INEFFECTIVE`, the application shows these alerts and a pump ON is sent only after the user confirms it. A Farm Technician request on a house not assigned to them is rejected with 403; a Farm Technician's override, and its early end, is notified in the app to the Farm Owners of the farm, as its other device actions are. | The command is applied by the target controller and the relay reports `MANUAL`; a duration outside BR-08 is rejected with 422 (a pump ON of 31 min included); a pump ON request without the confirmation while one of those alerts is open is rejected with 409; a command that reaches the controller later than BR-35 after it was issued is not applied; an Administrator or a Domain Expert request is rejected with 403. | M |
| ENV-FR-017 | Controller, Backend | Suspend automatic control of an overridden relay and show it clearly; the precedence of BR-19 applies. | While in `MANUAL`, neither the fuzzy output, the misting latch nor the sensor safe state changes that relay, while `MISTING_INEFFECTIVE` and `SENSOR_FAULT` are still raised; the dashboard shows a manual-mode banner for it. | M |
| ENV-FR-018 | Backend, Controller | End an override automatically when its duration expires, or early on request, and return to automatic control (BR-20). | At its expiry (default 30 min) an overridden relay returns to `AUTO` within one control cycle while the other relays keep their own expiry; an early cancel of one relay, or of all relays of the controller, does the same immediately. | M |
| ENV-FR-019 | Backend | Log every override and show the history. | Each record holds user, role, relay, state, start, end, end reason (`EXPIRED`; `CLEARED_EARLY` when cancelled before its expiry, also when the controller is moved or removed; `REPLACED` when a new override of the same relay takes its place) and whether an open alert was confirmed, and is listed in the zone history; the history is shown to the Farm Owners and the Domain Expert of the farm, and an Administrator request is rejected with 403. | M |

### 3.5 Self-Protection and Self-Diagnosis (THREAT, ALERT)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| THREAT-FR-005 | Controller | Measure the noise level in dB continuously for speaker and abnormal-noise detection; no call classification. | Every telemetry message carries `sound_db` in dB (or marks it invalid when the sensor read fails); the noise sensor gives one dB value per sample and no requirement reads a waveform or a frequency spectrum. | M |
| THREAT-FR-006 | Controller | Raise `SPEAKER_FAILURE` when the speaker is on and playing but the sound level drops more than `speaker_drop_pct` below its baseline. | With the speaker ON and playing and a measured level 75 % below baseline (default 70 %), one `SPEAKER_FAILURE` alert is raised; at a 50 % drop no alert is raised. | M |
| THREAT-FR-007 | Controller, Backend | Learn a noise baseline for each hour of the day (90th percentile while the speaker is off) and raise `NOISE_ANOMALY` (MEDIUM) when noise stays above the baseline of that hour by `noise_margin_db` for `noise_min_sec` within 15 s. The indication is never a conclusion on its own: it is shown with the bird counts of the same period and waits for the Domain Expert's verdict. | Noise 20 dB above a learned baseline for 12 s of 15 s raises one alert (defaults 15 dB, 10 s); 20 dB for 8 s raises none; no evaluation while the speaker plays, for an hour of the day with fewer than 3,600 learned samples (one hour at 1 Hz, Section 4.5), or before the clock is synchronised; the alert is shown with the 5-minute bird counts around it. | M |
| THREAT-FR-009 | Backend | Mark a controller offline when no heartbeat arrives and raise `NODE_OFFLINE`. | With heartbeats stopped, the device is `OFFLINE` and one `NODE_OFFLINE` alert exists within the controller limit of BR-10; the alert resolves automatically when the device reconnects. | M |
| THREAT-FR-010 | Backend | Raise `EDGE_AI_DEGRADED` for the house when its AI node stops sending heartbeats, or reports fewer than 10 frames per second. Every AI-node heartbeat carries its processed frames per second and model version. | With heartbeats stopped, the camera node is `OFFLINE` and one `EDGE_AI_DEGRADED` alert exists for the house within the AI-node limit of BR-10; it resolves at the next heartbeat; a heartbeat or an `EDGE_AI_DEGRADED` message from the node reporting 8 fps also raises it. | M |
| THREAT-FR-011 | Controller | Detect misting that does not raise the humidity and stop automatic misting for the rest of the episode. The system cannot tell the cause (dry pump, empty tank, clogged nozzle, open door, sensor far from the nozzles), so the alert names the checks and concludes none. | With humidity below `humidity_min` and the pump ON for an accumulated `pump_dry_on_sec` (default 300 s) in one episode without humidity rising by `pump_dry_min_rise_pct` (default 2 %), automatic misting output becomes 0, one `MISTING_INEFFECTIVE` alert is raised listing water, nozzles, pump, doors and sensor position, and misting is retried after BR-11; a manual ON override keeps the pump running within BR-08 and the alert says so. | M |
| THREAT-FR-012 | Controller | Report an unexpected restart after reboot, with its reset reason: power-on after a power loss, watchdog, brown-out or crash. A restart requested by a remote command or a firmware update is not unexpected. | After a forced watchdog reset or a power cut, one `UNEXPECTED_RESTART` alert carrying reset reason `WATCHDOG` or `POWER_ON` reaches the backend; if the Internet is down at the restart, the alert is kept on the controller and delivered when the connection returns; a remote RESTART raises none. | M |
| THREAT-FR-013 | Controller | Detect sensor and bus failures and hold a safe state. | A single sensor timeout or CRC error marks that reading stale and raises `SENSOR_FAULT` (MEDIUM); ≥ 3 of 5 sensors timing out in 3 consecutive cycles raises one `RS485_BUS_FAILURE` (CRITICAL) instead; both name the sensors that did not answer (firmware 2.4.6 or later), so the person on site knows which wiring to check; if no valid temperature or humidity is available for more than 2 control cycles, misting and fan outputs are 0 until a valid reading returns. | M |
| THREAT-FR-014 | Controller | Measure the current drawn by the pump and the fan, learn each load's normal current, and raise `ACTUATOR_FAULT` when a load does not follow its relay (BR-32). | The normal current is learned during the first ON period of each load after registration, after a replacement, or on request; with the relay ON and the current below the learned level for `BR-32` time, one `ACTUATOR_FAULT` names the load and asks to check it (burnt motor, tripped breaker, broken wire, or the house's own switch turned off); with the relay OFF and current flowing, one `ACTUATOR_FAULT` says that the relay is stuck or the load is switched on by another switch; telemetry carries both currents; the alert resolves when the load follows its relay again. | M |
| ALERT-FR-010 | Backend | Detect implausible sensor behaviour every 10 minutes on the last 2 hours of raw telemetry: stuck values, physically impossible jumps, and drift between devices of the same zone (BR-14). | Each of the three injected patterns produces one `SENSOR_ANOMALY` (MEDIUM); the alert resolves when the data is normal again; a normal 2-hour series produces none. | M |

### 3.6 Alerts and Notifications (ALERT)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ALERT-FR-001 | Backend | Classify every alert as CRITICAL, HIGH, MEDIUM or LOW by its type. | Every alert type has exactly one default severity (BR-15), and every stored alert has a severity. | M |
| ALERT-FR-005 | Farm Owner, Farm Technician | Choose per event type which channels deliver notifications (in-app, push, Telegram). A CRITICAL alert cannot be switched off on every channel outside the application. | A channel disabled for an event type receives nothing for it, while the alert is still listed in the notification centre; a setting that disables every out-of-app channel for CRITICAL alerts is rejected with 400. | M |
| ALERT-FR-006 | Farm Owner | Set quiet hours during which only CRITICAL alerts are sent out of the app. | During quiet hours a HIGH alert is not sent by push or Telegram but is listed in the app; a CRITICAL alert is sent on both. | M |
| ALERT-FR-007 | Farm Owner, Farm Technician (assigned houses) | View the alert list with the number of alerts waiting for acknowledgement (`ACTIVE`); alerts in force (`ACTIVE`, `ACKNOWLEDGED`) are shown apart from `DISMISSED` and `RESOLVED` ones. Read and unread belong to the notification inbox (EXPERT-FR-007), not to the alert. The Domain Expert receives the inferred alerts on the verdict queue (EXPERT-FR-003) and the device alerts with the devices (Section 2.4), not this list. | The list shows only alerts of farms the user can access and filters by farm, zone or house, status (including `DISMISSED`), severity, type and expert verdict; a `DISMISSED` alert shows who rejected it, when and why; an invalid filter value is rejected with 422. | M |
| ALERT-FR-008 | Backend | Keep one open alert per incident (same type and same zone and device, or same house for house-level alerts) and close alerts automatically when conditions recover (BR-16). | A repeated occurrence increments `occurrence_count` of the open alert (`ACTIVE`, `ACKNOWLEDGED` or `DISMISSED`) instead of creating a new alert, and a `DISMISSED` alert sends no notification; the same device alert message received twice (same event ID) is counted once; a threshold breach, an episodic alert and `LOW_RETURN_RATE` resolve as BR-16 states. | M |
| ALERT-FR-009 | Farm Technician (assigned houses), Farm Owner | Acknowledge an alert with a note; when an equipment alert is closed, record the cause found on site (ALERT-FR-018). | An `ACTIVE` alert becomes `ACKNOWLEDGED` with user, time and note; acknowledging an alert that is not `ACTIVE` is rejected with 409; a Domain Expert or Administrator request, or a Farm Technician request on another house, is rejected with 403. | M |
| ALERT-FR-011 | Backend | Raise `FORECAST_BREACH` when humidity or temperature is in range now but is forecast to cross a threshold within 60 minutes. | With a series forecast to cross `humidity_min` in 40 min, one LOW alert is raised containing the expected minutes and the forecast error; it resolves when the forecast no longer crosses or when the reading actually crosses (then `THRESHOLD_BREACH` applies). | M |
| ALERT-FR-012 | Backend | Raise `THRESHOLD_BREACH` (MEDIUM) when a zone reading stays outside its threshold for the dwell time of BR-34: temperature below `temp_min` or above `temp_max`, humidity below `humidity_min` or above `humidity_max`, light above `light_max`, NH3 above `nh3_max`, CO2 above `co2_max`. Only temperature and humidity are acted on, by the fuzzy control; light, NH3 and CO2 never drive an actuator (C-2, BR-03, BR-04). | Humidity 5 %RH below `humidity_min` for 10 min raises one alert carrying the metric, the observed value, the threshold, the direction and the start time; the same reading for 9 min raises none; a reading that resumes outside the threshold after a silence longer than 30 s starts a new dwell time; NH3 above `nh3_max` for 5 min raises one alert stating that the limit is the zone's alert limit, and the fan output is unchanged; a stale reading never counts as a breach; the alert resolves as BR-16 states; both the Farm Owner and the Domain Expert see it. | M |
| ALERT-FR-013 | Backend | Deliver alerts to the phone of their recipient (the Farm Technician on duty or the Farm Owner, ALERT-FR-017) through a Telegram bot after a one-time account link. | After linking with the one-time code, a CRITICAL alert produces a Telegram message within 5 s (NFR-02); after unlinking, no message is sent; the bot token is read from the environment and never stored in the repository. | M |
| ALERT-FR-014 | Backend | Attach multi-modal evidence to every inferred alert (BR-23): for `NOISE_ANOMALY`, `SENSOR_ANOMALY` and `FORECAST_BREACH`, the temperature, humidity, NH3, CO2 and noise of the zone and the 5-minute bird counts of its house ±30 min around the alert, with the open device alerts of the zone; for `LOW_RETURN_RATE`, the day's % time in range of each zone of the house and that day's `NOISE_ANOMALY` and device alerts of the house. The system presents the evidence; it does not conclude. | Opening an inferred alert returns these series for the window and they equal the stored data; a source with no data in the window (for example an AI node offline) is reported as missing, not as zero; a user without access to the farm is refused (403). | M |
| ALERT-FR-002 | Backend, Farm Owner | Deliver alerts as push notifications to the mobile application through Firebase Cloud Messaging; the app registers its device token after sign-in and removes it at sign-out. | A signed-in device receives a push for a CRITICAL alert within 5 s (NFR-02); after sign-out it receives none; an invalid token reported by FCM is removed. | M |
| ALERT-FR-015 | Backend | Send an alert again when nobody has acknowledged it: a CRITICAL or HIGH alert other than `NODE_OFFLINE` still `ACTIVE` 15 min after it was raised, and a `NODE_OFFLINE` alert still `ACTIVE` 1 h after it was raised, are sent once more to their recipients (ALERT-FR-017) on the channels they chose (ALERT-FR-005). | An unacknowledged CRITICAL alert is sent a second time 15 min after it was raised and never a third time; an alert acknowledged, dismissed or resolved before then is not sent again; quiet hours (ALERT-FR-006) apply to the repeat as to the first message; MEDIUM and LOW alerts are never repeated. | M |
| ALERT-FR-016 | Backend | Raise `MAINTENANCE_DUE` (LOW) for the pump or the fan of a controller when a maintenance plan of its house falls due by run hours or switch count (OPS-FR-005, 006), or, for a load without a plan, when its ON time or relay switch count since its last service exceeds its service limit (Section 4.5). Recording the maintenance resolves it (OPS-FR-008). | When the accumulated pump run hours pass the plan's interval, one `MAINTENANCE_DUE` alert names the controller, the load and the counter, and one preventive Work Order is opened; below the interval none is raised; recording the maintenance restarts the counter of that load and resolves the alert. | M |
| ALERT-FR-017 | Backend | Route every alert of a house to its Farm Technician on duty (AUTH-FR-013, 014) and escalate it to the Farm Owners of the farm when it is not acknowledged within `escalation_min` (BR-40); a CRITICAL alert goes to both at once; a house without a technician sends its alerts to the Farm Owners; inferred alerts also reach the Domain Expert (EXPERT-FR-007). | With a technician assigned, a HIGH alert is delivered to the technician only, and to the Farm Owners after 15 min without acknowledgement, once; a CRITICAL alert reaches both within 5 s (NFR-02); an alert acknowledged before the deadline is not escalated. | M |
| ALERT-FR-018 | Farm Technician, Farm Owner | Record the cause found on site when an equipment alert is acknowledged or its Work Order is done: water, nozzle, pump, fan, door, sensor, speaker or other, with an optional photo. | Closing the Work Order of a `MISTING_INEFFECTIVE`, `ACTUATOR_FAULT`, `SENSOR_FAULT`, `RS485_BUS_FAILURE` or `SPEAKER_FAILURE` without a cause is rejected with 422; the cause and photo are stored with the alert and counted per cause in the house comparison. | M |

### 3.7 Forecasting, Control Performance and Tuning Suggestion (ANALYTICS)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| ANALYTICS-FR-001 | Farm Owner, Domain Expert | Show historical telemetry charts for 1 h, 6 h, 24 h, 7 d and 30 d. | Each range returns the samples of that range for the selected zone, aggregated into buckets of at least 1 min so that a chart has at most 120 points (Section 4.5): 60 points for 1 h, 120 for the other ranges. | M |
| ANALYTICS-FR-002 | Farm Owner, Farm Technician, Domain Expert | Show bird-count trends: entry/exit per day, return rate per week, and the flock trend: the mean morning exit count per week and per month with its change against the previous period. | For seeded count records, the chart values equal the stored daily totals, the weekly mean return rate and the weekly and monthly mean morning exits; an incomplete session is left out of the means. | M |
| ANALYTICS-FR-003 | Farm Owner, Domain Expert | Show the correlation between environmental conditions and return rate. | For seeded data with a known correlation, the report returns the expected coefficient within ± 0.01. | M |
| ANALYTICS-FR-005 | Farm Owner, Domain Expert | Compare several zones on one screen. | One request for two to six zones returns the averages and sample count of every zone over the same start and end of the chosen range; more than six zones are rejected (400). | M |
| ANALYTICS-FR-008 | Farm Owner, Domain Expert | Show control performance: humidity against misting and fan output, % time in range, relay switching per hour, and markers at coefficient changes. | For seeded telemetry with known in-range time and switch count, the reported values equal the expected ones. | M |
| ANALYTICS-FR-009 | Backend | Forecast humidity and temperature for the next 60 minutes (damped-trend Holt smoothing on 5-minute means of the last 6 hours) with the MAE at 30 and 60 minutes. | With at least 2 hours of data no older than 15 min, a forecast with MAE is returned; with less data the request returns a clear "insufficient data" result. | M |
| ANALYTICS-FR-010 | Backend | Suggest fuzzy coefficients from recorded data (BR-06); a suggestion is never applied automatically and is applied only as EXPERT-FR-011 allows. | With ≥ 3 days of data and R² ≥ 0.3, a suggestion with the predicted in-range time is returned; otherwise the response gives the reason; zone coefficients do not change until the suggestion is applied under EXPERT-FR-011. | M |
| ANALYTICS-FR-011 | Backend | Report the share of time each zone ran in automatic mode. | For seeded override logs covering 6 h of 24 h, the autonomy ratio is 75 %. | M |
| ANALYTICS-FR-012 | Backend | Each day, after the return-rate check (BR-21), assess every house: compute its health indicators (BR-28), rate each one against the house's levels, and combine them into one daily health status by agreement between sources (BR-29), with the weather of the day as context (BR-30). The status carries its reasons with the figures behind them and links to the evidence (ALERT-FR-014). | For seeded days the indicators equal the values computed from the stored telemetry, counts and alerts; a day whose return rate is `CLEAR` and whose humidity is `SLIGHT` is `ACTION`; the same return rate alone is `WATCH`; return rate `CLEAR` with noise `SLIGHT` is `ACTION`, and `WATCH` when rain of BR-30 overlaps a counting session and one of the noise episodes; a day with an incomplete session or too few valid temperature and humidity samples (BR-28) is `INSUFFICIENT_DATA`, never `GOOD`; a day without valid noise samples is assessed without noise and its reasons say "noise not assessed"; a dismissed `NOISE_ANOMALY` is not counted; late data or a later verdict recomputes the day's current status, also after it was rated, while the evaluation snapshots of BR-31 stay unchanged; the levels of a house are set within the BR-28 ranges by its Domain Expert or its Farm Owner, whose change on a farm with an expert opens a review item (EXPERT-FR-010, BR-22). | M |
| ANALYTICS-FR-013 | Backend | Fetch the outdoor temperature, humidity and rainfall of each farm's coordinates every hour from the weather service, keep them for the period of BR-36, and show them beside the indoor readings and in the daily assessment; show the current outdoor condition of the farm's coordinates (clear or sunny, partly cloudy, cloudy, fog, drizzle, rain, thunderstorm) to the Farm Owner, the Domain Expert and the Farm Technician of the house. | After a fetch, the stored hourly values equal the service's response for those coordinates; a farm without coordinates or a failed fetch gives missing values, shown as missing, never as zero; the values never change an actuator (C-6); the current condition comes from the service's current values, kept for 10 minutes (Section 4.5), says "not available" when the farm has no coordinates or the fetch fails, and shows rain only for a drizzle, rain or thunderstorm code. | M |
| ANALYTICS-FR-014 | Team (evaluation) | Evaluate the daily health assessment against the assessors' ratings over the field run (NFR-14), using the evaluation snapshot stored with each rating (BR-31): agreement with its 95 % confidence interval, linear-weighted Cohen's kappa and Gwet's AC1 on the ordered statuses `GOOD` < `WATCH` < `ACTION`, the confusion matrix, and the false-alarm rate of the combined status against each single-source status. | The evaluation report lists every rated day with its snapshot status and each rating, gives every figure above recomputable from the stored data, and reports separately the rated days whose snapshot was `INSUFFICIENT_DATA` (left out of the agreement). | M |
| ANALYTICS-FR-004 | Farm Owner, Domain Expert | Show the yield trend of a zone over its harvest cycles (nest count and weight per cycle). | For seeded confirmed harvests the trend values equal the yields of the closed cycles (HARVEST-FR-007). | M |
| ANALYTICS-FR-015 | Farm Owner | Show a farm overview: every house with its stage, today's daily status, open alerts, open Work Orders and the latest return rate. | For seeded data each figure equals the stored value; a house without a status today shows the reason (not yet computed, insufficient data). | M |
| ANALYTICS-FR-016 | Farm Owner, Domain Expert (read) | Compare the houses of a farm over a period on the indicators of BR-44, sortable by each column, with no aggregate score. | For seeded data each cell equals the value computed by BR-44; sorting by a column orders the houses by that value. | M |
| ANALYTICS-FR-017 | Backend | Estimate the energy of the pump and the fan of each house per month from the measured current (BR-45). | For a seeded load drawing 1.0 A at 12 V for 10 h, the estimate is 0.12 kWh; a load without a measured current shows "not available". | M |

### 3.8 Bird Counting and Live View (VISION)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| VISION-FR-001 | AI node | Receive the RTSP stream of the entrance camera, or read a video file for development and evaluation. | The pipeline processes both a live RTSP source and a recorded file with the same configuration. | M |
| VISION-FR-002 | AI node | Run a lightweight YOLO detection model (ONNX Runtime) fast enough for real time; the model version is declared in the SDD. | Measured throughput on the AI node meets NFR-04. | M |
| VISION-FR-003 | AI node | Detect one class: `swiftlet`. | The model output has exactly one class. | M |
| VISION-FR-004 | AI node | Track every bird over the whole frame, so that a bird circling in the room already has an identity before it reaches the hole and is not counted twice. Every moving object is tracked by motion, including the blur of a bird crossing the hole in 1–2 frames, and a track is counted only once YOLO has detected a swiftlet on it; still or crawling objects are dropped (Section 4.5). YOLO + ByteTrack remains a configuration option. | On a clip in which one bird circles and then crosses the ring once, exactly one count is produced; an object YOLO never detects as a swiftlet is not counted; a still object next to the hole is neither boxed nor counted. | M |
| VISION-FR-005 | AI node | Count each tracked bird at most once, when its track ends, from where it appeared and where it was lost relative to the counting ring (with `into_ring_is_exit`, moving into the ring is EXIT): appeared in the ring and lost away from it → one direction, appeared away from it and lost in it → the other; a bird circling at the hole and crossing the ring several times is counted once or not at all. Because a bird passing the hole is only a 1–2-frame blur, a fast track first seen just outside the ring moving away from it counts as appearing in it, and one lost just outside the ring moving into it counts as lost in it, by extrapolation (BR-25). A track born and lost inside the ring is counted only as ambiguous. | On a labelled clip, a bird that crosses the ring several times and is lost in it adds one EXIT; a fly-past adds nothing; a fast track lost just outside the ring heading into it adds one EXIT; a fast track first seen just outside the ring moving away adds one ENTRY; a slow track (circling speed) lost at the same place adds nothing; a track lost at the frame edge adds nothing; a track that never leaves the ring increases only the ambiguous count. | M |
| VISION-FR-006 | AI node, Backend | Publish cumulative session counts every 30 seconds over MQTT; the backend upserts one record per camera, session and day (Vietnam time) for the house the camera is registered to. | Each message holds `entry_count`, `exit_count`, `timestamp` and `confidence`; resending the same cumulative counts does not double them. | M |
| VISION-FR-007 | AI node | Count in daylight and in low light using the camera's infrared mode. | Accuracy is reported separately for daylight and low-light clips (VISION-FR-016). | M |
| VISION-FR-008 | Backend | Aggregate counts per house and session (morning exit, evening return), summing the raw counts of all cameras of the house; a session is the sum of the 5-minute counts (VISION-FR-017) inside the session window in force that day (VISION-FR-019). | For a house with two cameras, the session totals equal the sum of both cameras' 5-minute counts inside that day's windows; each day's record stores the windows it was computed with. | M |
| VISION-FR-009 | Backend | Compute the daily return rate of a house from the morning exits and the evening entries (BR-12). | For morning exit 1 000 / entry 50 and evening entry 920 / exit 20, the return rate is 92.0 % (the 50 morning entries and 20 evening exits are stored but not subtracted); if the morning or the evening session of the day is missing, the return rate is empty (null), not 0. | M |
| VISION-FR-010 | Backend | Keep count history by day, week and month and show trend charts. | Daily, weekly and monthly aggregates equal the sums of the stored session records. | M |
| VISION-FR-011 | Backend | Each evening after the session (BR-21), raise `LOW_RETURN_RATE` for a house in stage `OCCUPIED` (BR-46) when its return rate drops more than `return_rate_drop_pct` (default 20 %) below the mean of up to 7 previous days that have a return rate. The alert states the rainfall of the day's sessions (ANALYTICS-FR-013), or that the weather is unavailable. | With a mean of 95 % over 3–7 previous days, a day at 70 % raises one alert and a day at 85 % none; with fewer than 3 previous complete days, an empty return rate today, or an incomplete day (VISION-FR-020), nothing is evaluated; re-running the check on the same day adds no second alert. | M |
| VISION-FR-012 | Farm Owner, Farm Technician (assigned houses), Domain Expert | Show the live count of the house during peak hours (BR-13). | Opening the page shows today's counts of the house; during a session the count updates within 2 s of each published message; users without access to the farm receive no update. | M |
| VISION-FR-013 | Farm Owner, Farm Technician (assigned houses), Domain Expert | Watch the annotated live stream of a camera in the web and mobile applications, using a short-lived viewing token. | A Farm Owner or Domain Expert of the farm, or a Farm Technician of the camera's house, obtains a token valid for 60 s for that camera only and can open the stream; any other user, including a Farm Technician of another house, is refused (403); a token cannot open the unannotated source stream. | M |
| VISION-FR-014 | AI node | Draw a box on every tracked bird and the day's total count on the stream before it is published; the counting rings are used to count and are not drawn for the viewers. | Every frame of the published stream shows a box with a track ID for each tracked bird and the number of birds that crossed a ring that day, and no ring; entries and exits are shown in the applications (VISION-FR-012), not on the stream; the AI node can draw the rings on its local preview to set a ring. | M |
| VISION-FR-016 | Team (evaluation) | Evaluate detection on labelled frames and counting against manual counts on recorded video (NFR-09), on recording days kept out of training and tuning. | The evaluation report gives detection Precision and Recall (IoU ≥ 0.5) and the count error per direction, separately for daylight and low light, lists the recording days of each set, and stores the labelled frames, clips and manual counts for re-running. | M |
| VISION-FR-017 | AI node, Backend | Record entry/exit counts of the house per 5-minute bucket all day, kept for the period of BR-36. | Bucket totals of one day equal the session totals for the session windows; buckets older than BR-36 allows are removed; one read covers at most 7 days. | M |
| VISION-FR-018 | Domain Expert, Farm Owner, Farm Technician (assigned houses) | Draw up to four counting rings of a camera on a frame of the live video, each counting birds both in and out, starting from the AI node's default ring, which is shown as an ordinary ring; delete or redraw each ring, or go back to the default ring; the AI node applies the change without restart and adds up the counts of its rings. | The AI node reports its default ring in its heartbeat and the application shows it while no ring is drawn; after 4 vertices the next tap starts a new ring, and a ring selected again takes up to 12; one to four rings with 3–12 vertices inside [0, 1], with the counting direction of the camera's existing ring, are stored with history, role and audit and sent to the AI node, which applies them while keeping the session's counts; deleting the last ring sends an empty list and the AI node goes back to its default ring; the one-ring body of an older application replaces only the first ring; a camera with no ring and no default ring yet asks once where it is placed (indoor or outdoor) to set the direction; five rings, two identical rings, a ring with 2 or 13 vertices or a vertex outside [0, 1] are rejected with 422; a Farm Technician of the camera's house is accepted and a Farm Technician of another house is rejected with 403; a Farm Owner is accepted, and on a farm with a Domain Expert the change opens a review item for the expert (EXPERT-FR-010, BR-22); if the AI node is offline the ring is stored and sent when it reconnects. | M |
| VISION-FR-019 | Domain Expert, Farm Owner | Set the counting schedule of a house: seasonal profiles, each a yearly date range (day and month) with a morning and an evening window, plus temporary windows for given dates (for example a spell of bad weather) that take precedence over the profile. A day covered by no profile uses the house's own default windows when they are set, else the system default windows (BR-13); both can be changed or set back to the system ones. | A valid schedule is stored with history and applies from the next day; overlapping profiles, a window whose start is not before its end, or a morning window that does not end before the evening window starts are rejected with 400; on a date with a temporary window the session uses it instead of the profile; on a date with neither, the house's own default windows replace the system ones, and removing them brings the system ones back; days already computed keep their windows; a Farm Owner is accepted, and on a farm with a Domain Expert the change opens a review item for the expert (EXPERT-FR-010, BR-22). | M |
| VISION-FR-020 | Backend | Mark a session incomplete when an AI node of the house was offline during the session window (an `EDGE_AI_DEGRADED` alert of the house open at any time inside the window), and keep incomplete days out of the return-rate check. | A day with an incomplete morning or evening session shows its return rate flagged as incomplete in every chart and report; `LOW_RETURN_RATE` is not evaluated on that day, and the day is not used in the baseline of later days; a day whose AI nodes stayed online is complete. | M |

### 3.9 Health Monitoring and Expert in the Loop (EXPERT)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| EXPERT-FR-001 | Farm Owner (Primary) | Invite a Domain Expert to the farm. | The invitation has role `DOMAIN_EXPERT` and covers the whole farm; a co-owner cannot invite (403); one expert can belong to several farms. | M |
| EXPERT-FR-002 | Domain Expert | View, read-only, the dashboard, analytics, bird counts, live stream, alerts, change histories and harvests of invited farms. | Every read endpoint of these features returns data to the expert; every write endpoint outside EXPERT-FR-003…008 returns 403. | M |
| EXPERT-FR-003 | Domain Expert (Farm Owner, BR-22) | Confirm or reject an inferred alert, seeing sensor readings and 5-minute bird counts ±30 minutes around it and the earlier verdicts on the same alert type at the same zone or house. A rejected alert is no longer in force (`DISMISSED`); the system reports the confirmation rate per alert type so that the detection parameters can be calibrated (EXPERT-FR-008). | The verdict is stored with author, role, time and note and can be changed; `REJECTED` without a note is rejected with 422; a verdict on a non-inferred alert type is rejected with 400; a Farm Owner verdict is rejected with 403 while the farm has a Domain Expert and accepted while it has none; on a farm with an expert the Farm Owner may remind the expert once of an alert still without a verdict (BR-22). Effect on the status (Section 6.1): `REJECTED` moves an `ACTIVE` or `ACKNOWLEDGED` alert to `DISMISSED`, which leaves the list of alerts in force, absorbs further occurrences of the same incident without a new alert or notification, and becomes `RESOLVED` when the condition recovers (BR-16); changing the verdict to `CONFIRMED` returns a `DISMISSED` alert to the status it had before (`ACTIVE` or `ACKNOWLEDGED`) and notifies the Farm Owners again; `CONFIRMED` on an alert in force and any verdict on a `RESOLVED` alert leave the status unchanged. The statistics count confirmed, rejected and pending alerts per type and per role of the author. | M |
| EXPERT-FR-004 | Domain Expert | Approve or adjust zone thresholds and fuzzy coefficients, including system suggestions. | Changes follow ENV-FR-006/021 and are stored with role `DOMAIN_EXPERT`; the control-performance chart shows a marker at each change. | M |
| EXPERT-FR-005 | Backend | Produce health reports per house, with a section per zone: daily (after the daily assessment), weekly and monthly (BR-33), also on demand for any period up to 31 days; notify the farm's Farm Owners and Domain Expert in the app when one is ready. | A report contains the daily statuses of the period with their reasons and ratings, and per zone the % time in range, % time automatic, relay switching, alerts by type with inferred alerts split into confirmed, dismissed and pending, device and actuator faults and NH3/CO2 mean and maximum; for the house the return-rate trend with incomplete sessions marked and the outdoor weather summary; its figures equal those computed from the seeded data. | M |
| EXPERT-FR-006 | Domain Expert, Farm Owner | The expert writes a conclusion and recommendations on a report; the Farm Owner is notified and reads it. Without an expert the report is still produced and read by the Farm Owner, with no conclusion. | After saving, every Farm Owner of the farm has a new in-app notification (and a Telegram message if linked) and sees the conclusion; only its author can edit it (403 for another expert), and the edit time is stored; a Farm Owner cannot write a conclusion (403). | M |
| EXPERT-FR-007 | Backend, Domain Expert, Farm Owner | Keep an in-app notification inbox per user; notify the expert in the app of new health reports, inferred alerts awaiting validation, review items (EXPERT-FR-010), proposals (EXPERT-FR-011, ENV-FR-030, EXPERT-FR-014, 016) and the Farm Owner's reminders (BR-22) (the Farm Owners when the farm has no expert); never send operational alerts to the expert out of the app. | A new `NOISE_ANOMALY` creates an in-app notification for the expert, pushed live over WebSocket, and no push or Telegram message to the expert; on a farm without an expert the same notification goes to its Farm Owners; a user sees only their own notifications, can mark one or all as read, and notifications older than BR-36 allows are removed. | M |
| EXPERT-FR-008 | Domain Expert, Farm Owner | Tune the detection parameters within technical limits (BR-09): five per zone (noise, misting check, speaker) and the return-rate drop per house; with history and reset to defaults. | A value inside its range is stored with author, role and time and, for the zone parameters, sent to the controllers of the zone; a value outside its range is rejected with 400; a Farm Owner is accepted, and on a farm with a Domain Expert the change opens a review item for the expert (EXPERT-FR-010, BR-22). | M |
| EXPERT-FR-009 | Backend, Farm Owner | Keep the Farm Owner informed of every decision the Domain Expert makes on the farm: zone thresholds (edit, reset), fuzzy coefficients, detection parameters, return-rate drop, counting ring, counting schedule, alert verdicts, conclusions, reviews of the Farm Owner's changes (EXPERT-FR-010) and suggestion approvals (EXPERT-FR-011). Each one notifies the Farm Owners in the app and is listed in one expert activity history of the farm. A save that leaves every value as it already is (for example a reset while the values are already the defaults) changes nothing: it is not recorded, not sent to the devices, not notified and opens no review item. | For each of these decision types made by an expert, every Farm Owner of the farm has one in-app notification naming the expert, the time, the zone or house and the old and new values (or the verdict); the activity history of the farm lists the same entries, filterable by period, type and zone or house, and is readable by its Farm Owners and Domain Experts only (403 for the Administrator); a decision made by a Farm Owner on a farm without an expert (BR-22) is listed with role `FARM_OWNER` and creates no notification for its author. | M |
| EXPERT-FR-010 | Domain Expert, Farm Owner | Keep the expert in the loop for the Farm Owner's own changes: on a farm with a Domain Expert, a change by a Farm Owner of zone thresholds or fuzzy coefficients (edit or reset), zone detection parameters, the return-rate drop, the health-indicator levels or the counting schedule of a house, or the counting ring of a camera takes effect immediately and opens a review item for the expert, who accepts it, reverts it, or adjusts it (Section 6.10, BR-22). A save that leaves every value as it already is (for example a reset while the values are already the defaults) changes nothing: it is not recorded, not sent to the devices, not notified and opens no review item. | The owner's change is applied and sent to the devices at once, and a review item `PENDING_REVIEW` with old and new values is created with an in-app notification to the expert; a further owner change on the same zone, house or camera and parameter group before the review updates the same item and keeps the original old values; *accept* closes it as `ACCEPTED`; *revert* restores the original old values, sends them to the devices, stores a history record (source `EXPERT_REVERT` for thresholds and coefficients) and closes it as `REVERTED`; a revert of counting rings drawn on a camera that had none sends the camera back to its default ring; an expert edit of the same group closes it as `ADJUSTED`; the Farm Owners are notified of the outcome (EXPERT-FR-009); on a farm without an expert no review item is created; a Farm Owner or Administrator calling *accept* or *revert* is rejected with 403. | M |
| EXPERT-FR-011 | Domain Expert, Farm Owner | Approve system coefficient suggestions (ANALYTICS-FR-010): on a farm with a Domain Expert, only the expert applies a suggestion; a Farm Owner submits it to the expert as a proposal (Section 6.11). On a farm without an expert the Farm Owner applies it directly (BR-22). | A Farm Owner applying a suggestion directly on a farm with an expert is rejected with 403; submitting creates a `PROPOSED` item with the suggested and current values and notifies the expert; *approve* applies the coefficients as ENV-FR-021 with history source `SUGGESTION_APPROVED`; *reject* without a note is rejected with 422; a newer proposal for the same zone, or any edit of its coefficients, marks the older one `SUPERSEDED`; the Farm Owners are notified of the outcome. | M |
| EXPERT-FR-012 | Farm Technician (assigned houses, every day), Farm Owner (days at the house) | Rate the day of a house from their own observation at the house (BR-37): the application shows the system's status, its reasons and the rating guide, and asks for the assessor's status of the day (`GOOD`, `WATCH`, `ACTION`), confirming or correcting the system's, and an optional note (BR-31). | The day's status, reasons and the other assessors' ratings are returned to every member who may read the day (screen, report, CSV, API), whether or not that person has rated; the rating and its evaluation snapshot (the system status and reasons at that moment, BR-31) are stored in one atomic write; once submitted the rating can no longer be changed, only a note added; each Farm Technician and each Farm Owner rate separately; a day can be rated until 7 days after it; a Domain Expert or Administrator request is rejected with 403. | M |
| EXPERT-FR-013 | Farm Owner, Domain Expert | Download a health report as a PDF file and the daily indicators of a period as a CSV file. | The PDF shows the same figures as the report in the application; the CSV has one row per house and day with every indicator, its level, the daily status and the ratings; neither file contains internal identifiers; a user without access to the farm is rejected with 403. | M |
| EXPERT-FR-014 | Domain Expert, Farm Owner | Prepare and approve configuration profiles: thresholds, fuzzy coefficients, detection parameters and speaker schedule, optionally for a house stage. The Farm Owner may prepare a draft; only the expert approves it (BR-22). | A profile with every value within its range is stored as `DRAFT` and becomes `APPROVED` on the expert's approval; a value out of range is rejected with 400; a draft prepared by a Farm Owner notifies the farm's experts in the app; a non-expert approval or archive is rejected with 403, also on a farm without an expert. | M |
| EXPERT-FR-015 | Farm Owner | Apply an approved profile to selected houses: every zone of those houses takes its values as one change with history (source: the profile) and a new configuration version (ENV-FR-027). | After applying, each zone holds the profile values and reports the new version applied; applying a `DRAFT` or archived profile is rejected with 409. | M |
| EXPERT-FR-016 | Domain Expert, Farm Owner | Write recommendation rules: a condition on a house indicator (time in range, hours of NH3 or CO2 above the limit, return rate, abnormal-noise episodes, misting-ineffective count) over a window, and a recommended action (a Work Order type or a parameter change); activate or deactivate a rule. On a farm with an expert a rule written by the Farm Owner waits, inactive, until the expert activates it (BR-22). | A rule with a supported indicator, a window of 1–30 days and an action is stored and active; an unsupported indicator is rejected with 400; a Farm Technician request is rejected with 403; on a farm with an expert a Farm Owner's rule is stored inactive and awaiting approval, the experts are notified in the app, it stays inactive when the Farm Owner edits it, it becomes active when the expert activates it, and a Farm Owner edit of an active rule is rejected with 403; on a farm without an expert the Farm Owner's rule is active. | M |
| EXPERT-FR-017 | Backend | Evaluate the active rules every day after the daily assessment for each house and raise a recommendation with the chart of the data that met the condition (BR-42). | For seeded data meeting a rule (NH3 above the limit 4 h a day for 3 days), one recommendation is raised for that house; no second one is raised while it is open; an open recommendation expires after 7 days. | M |
| EXPERT-FR-018 | Farm Owner | Accept a recommendation (it opens a Work Order of the action's type, or a proposed parameter change that follows MF-05) or reject it with a reason. | Accepting creates exactly one Work Order, or a parameter change of every zone of the house with one review item per zone on a farm with a Domain Expert (BR-22), linked to the recommendation; rejecting without a reason is rejected with 422. | M |
| EXPERT-FR-019 | Backend, Domain Expert | Measure the effect of an accepted recommendation 7 days after its acceptance: the rule's indicator over the 7 days after against the 7 days before; show per rule how many recommendations were raised, accepted and improved. | For seeded data the measured change equals the difference of the two 7-day values; the rule page shows the counts. | M |
| EXPERT-FR-020 | Domain Expert | Write a conclusion and recommendations for the next season on a closed harvest cycle; the Farm Owner is notified. | After saving, the cycle is `CONCLUDED` and each Farm Owner has one in-app notification; a non-expert request is rejected with 403 (Farm Owner without an expert, BR-22). | M |
| EXPERT-FR-021 | Farm Technician (assigned houses), Backend | Check every inferred alert of an assigned house on site: the backend asks the house's Farm Technician as soon as the alert is raised; the technician records what is observed (birds disturbed, work or people nearby, rain, sensor dirty or faulty, nothing unusual, other) with an optional photo, added to the alert's evidence (ALERT-FR-014) before the expert's verdict. A `SENSOR_ANOMALY` that the technician finds to be a faulty or dirty sensor opens a repair Work Order at once (BR-39). | An inferred alert on a house with a technician creates one check request for that technician; the answer is shown with the evidence and kept with the verdict; a `SENSOR_ANOMALY` answered "sensor faulty" opens one Work Order; an answer by a technician of another house is rejected with 403; on a house without a technician no request is made and the expert decides on the data. | M |
| EXPERT-FR-022 | Domain Expert, Farm Owner | Review the rated days where an assessor's rating differs from the system's snapshot, with the indicators and reasons of each day, and adjust the health-indicator levels of the house (BR-28) when the disagreements show a level that does not fit. | The list shows exactly the seeded disagreeing days with both statuses; a level change is stored with history and applies from the next assessment; a Farm Technician request is rejected with 403; a Farm Owner is accepted, and on a farm with a Domain Expert the change opens a review item for the expert (EXPERT-FR-010, BR-22). | M |

### 3.10 House, Zone and Device Management (FARM)

FARM-FR-003…012 (except 004, 005 and 009) form supporting flow SF-01: the Farm Owner, or the Farm Technician of the house, sets up a device with two QR scans and the farm Wi-Fi password, so the owner does not have to be on site (BR-26, BR-27). A Farm Technician acts only on the houses assigned to them: a zone, house or device of another house is rejected with 403, and every registration, move and removal by a Farm Technician is audited and notified in the app to the Farm Owners of the farm.

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| FARM-FR-001 | Farm Owner | Create, update and soft-delete a farm (name, address, GPS coordinates, description). A farm is one place: a Farm Owner with houses in several places creates one farm for each place, under the same account, so that each farm gets the weather of its own coordinates (ANALYTICS-FR-013). | The coordinates (latitude −90…90, longitude −180…180) are required at creation; a missing or out-of-range value is rejected with 422, and an update keeps the same check; one account can own several farms, each with its own coordinates; the Farm Owner who creates a farm is its Primary Owner, and only the Primary Owner deletes it; a farm whose houses still hold a controller or camera not `DECOMMISSIONED` cannot be deleted (409), so the devices are removed first (as for a house, FARM-FR-002); deleting soft-deletes each of its houses as FARM-FR-002 does (zones, open alerts, open Work Orders, maintenance plans, open recommendations, notifications), resolves the farm's remaining open alerts and removes every in-app notification about the farm; a deleted farm produces no new alerts; an Administrator request to create, edit or delete a farm is rejected with 403. | M |
| FARM-FR-002 | Farm Owner | Manage houses and zones (floors) of a farm: create, edit (name, floors, description; zone name and floor) and delete them. | A zone always belongs to exactly one house of one farm; a name of more than 50 characters is rejected with 422 and a name already used by another house of the farm, or another zone of the house, with 409; a house with fewer floors than the highest floor of its zones, or a zone on a floor above the floors of its house, is rejected with 400; a house or zone that still holds a controller or camera not `DECOMMISSIONED` cannot be deleted (409), so the devices are removed first (FARM-FR-008); deleting is a soft delete: the house (with its zones) or the zone leaves every list, background job and comparison, its open alerts are resolved and its open Work Orders cancelled, the in-app notifications about it are removed from every member's inbox and its alerts, Work Orders and Domain Expert queue items no longer appear in the farm's lists, its telemetry, counts, reports and harvests stay queryable, and its floor code no longer selects it (FARM-FR-011); a Domain Expert, Farm Technician or Administrator request to create, edit or delete them is rejected with 403. | M |
| FARM-FR-003 | Farm Owner, Farm Technician (assigned houses) | Register a controller from the provisioned-device stock by scanning the QR code on its label in the mobile application, or by typing the device ID and activation key printed under it. | A wrong key and an ID not in stock are rejected with 400 and the same message, so the stock cannot be probed; a revoked device is rejected with 409; a device in service in any farm is rejected with 409 (BR-26); a Domain Expert or Administrator request is rejected with 403, and so is a Farm Technician request for a zone of a house that is not assigned to them; a registered device starts in `PENDING` and the registration is audited. | M |
| FARM-FR-003b | Farm Owner, Farm Technician (assigned houses) | Provision the farm Wi-Fi through the controller's access-point mode, without reflashing; the mobile application guides this step right after registration, and the web and mobile device screens guide it again for an installed controller when the house changes its Wi-Fi; while the controller is still online, the web device screen sends it the new Wi-Fi name and password instead. | After submitting SSID and password in AP mode, the controller joins the network and its first heartbeat sets it `ONLINE`; a controller that opened its setup network because its saved Wi-Fi was unreachable tries that Wi-Fi again at the interval of Section 4.5 while no phone is joined to the setup network, and restarts into normal operation once it connects, so a router that only lost power brings it back without a visit; a Wi-Fi sent remotely (controller online, firmware 2.4.4 or later, otherwise refused with 409 or 501) is kept only once the controller has joined it and reached the broker within the times of Section 4.5, otherwise the controller rejoins its old Wi-Fi and its heartbeat reports the failure, and the screen shows which Wi-Fi the controller uses; the password goes only to the controller and is never stored or logged by the backend. | M |
| FARM-FR-003c | Controller, Backend | The AP-mode page takes only the Wi-Fi network. The controller knows only its device ID, its broker credential and the broker address, all set when the firmware is flashed (a development build may also find a broker on the local network by mDNS, Report 4 §3.4); its farm, house and zone are kept by the backend from its registration (BR-27), and it publishes and subscribes only on its own device topics. | The AP-mode page has no broker, farm, house, zone, key or credential field; a controller registered or moved to a zone receives that zone's configuration at its first heartbeat after the registration or the move, with nothing changed on the device. | M |
| FARM-FR-004 | Farm Owner, Farm Technician (assigned houses) | Register the AI node of an entrance of a house with its device ID and activation key, scanned from its label or typed. | A registered camera node is linked to exactly one house; the rejections of FARM-FR-003 apply; a Farm Technician request for a house that is not assigned to them is rejected with 403; registration takes no camera address (FARM-FR-004b); the camera list never returns its RTSP address. | M |
| FARM-FR-004b | Farm Owner, AI node, Backend | Enter the address of the IP camera an AI node reads (host, port, user name, password, stream path, or a pasted RTSP address) on the web; the AI node fetches it with its own device login and reports whether it receives the video. | The password is stored encrypted and never returned by any API, list or audit row; leaving the password empty keeps the saved one; each change reaches the AI node through its configuration within one heartbeat, without anything changed on the AI node's machine; the address is given only to the AI node itself (another device login or a wrong secret is rejected with 401); the camera card shows `OK`, no address, wrong user name or password, unreachable or no video from the AI node's heartbeat; a Farm Technician, Domain Expert or Administrator cannot read or edit the address (403). | M |
| FARM-FR-005 | Farm Owner, Farm Technician (assigned houses), Domain Expert | See each device online or offline in real time. | A device switches to offline within the limit of BR-10 for its kind and back to online at its next heartbeat. | M |
| FARM-FR-006 | Farm Owner, Farm Technician (assigned houses), Administrator | See device details for remote diagnosis: firmware version, uptime, Wi-Fi RSSI, free memory, last reset reason, IP address and whether the speaker module (DFPlayer and its memory card) answers. | The values shown equal those of the last heartbeat; a reset caused by a watchdog, a crash or a brown-out is shown as such; a controller on firmware 2.4.2 or later whose speaker module does not answer shows its speaker as not found rather than without fault. | M |
| FARM-FR-007 | Farm Owner, Farm Technician (assigned houses) | Choose the zone of a controller at registration by scanning the QR code fixed on that floor (FARM-FR-011) or by picking the zone from the list; a zone may have several controllers. | Scanning the floor code fills in its zone; a zone of a farm the user cannot access, or of a house not assigned to a Farm Technician, is rejected with 403; a Domain Expert request is rejected with 403. | M |
| FARM-FR-007b | Farm Owner, Farm Technician (assigned houses) | Move an installed controller to another zone by scanning the new floor's code or picking the zone. An online controller is moved at once; an offline one is moved when it next connects (FARM-FR-003c). | After the move the controller's readings and alerts belong to the new zone and it runs that zone's configuration (FARM-FR-012); its history stays attached to the device; a move to the zone it is already in is rejected with 400 and to a zone the user cannot access with 403; a Farm Technician moves only a controller of an assigned house to a zone of an assigned house (403 otherwise); every move is audited. A device goes to a farm of another owner only through removal (FARM-FR-008) and a new registration. | M |
| FARM-FR-008 | Farm Owner, Farm Technician (assigned houses) | Remove or replace a device without losing its history. | A removed device no longer appears as active but its telemetry remains queryable; after removal the same label registers it again (BR-26); a removal can be restored within 24 h (Section 6.6), later it is rejected (409); a Farm Technician removes, replaces or restores only a device of an assigned house (403 otherwise). | M |
| FARM-FR-009 | Administrator, Backend | Let the Administrator see every device of the installation with its farm, house and zone, its details and its device alerts, without being a member of the farm and without its operational data; audit every remote command and firmware update of the Administrator and notify it in the app to the Farm Owners of the farm. | The Administrator lists every device with its farm, house and zone; Administrator requests to the dashboard, analytics, telemetry, bird counts, live stream, harvests and health reports of a farm are rejected with 403; a restart sent by the Administrator creates one audit entry and one in-app notification for each Farm Owner of the farm. | S |
| FARM-FR-010 | Administrator, Backend | Issue a device label when a device is added to the stock: a QR code holding `swiftletcare://claim?d=<device ID>&k=<activation key>` and the same two values as text, for typing when the camera cannot read the code. The same step issues the device's broker credential, which is flashed with the device ID and never printed. | The QR code decodes to exactly the device ID and key; the label carries no Wi-Fi or broker credential; the key and the credential are shown only when the device is added and are stored hashed; for a device not in service the Administrator re-issues the key and the old label is then rejected with 400; a device in service cannot be revoked (409); the broker refuses the credential of a revoked device; from the stock screen the Administrator writes into a controller plugged in over USB, in one step and whatever firmware it held before, the latest firmware the Administrator uploaded together with the device ID, the broker credential and the broker address, without copying the credential; everything the controller stored before, Wi-Fi included, is erased, the Wi-Fi being entered later in access-point mode (FARM-FR-003b); the chip's MAC address is kept with the stock entry so one chip holds one ID (a second entry for the same chip is rejected with 409) and a controller found by its MAC is flashed again under its own ID; a firmware file that is not an installation image for the controller, or whose version differs from the one entered, is rejected with 400; for a bird-counting camera the Administrator issues a setup code instead (8 characters, single use, expires after 30 min, stored hashed), which the AI node swaps for its device ID, a new broker credential, the broker address and its own video publishing login, so that nobody copies the credential; a used, expired or wrong code is rejected with 400 and a code is issued only for a camera entry that is not revoked. | M |
| FARM-FR-011 | Farm Owner | Print a QR code for each zone, to be fixed on that floor; it holds `swiftletcare://zone?z=<zone ID>` only. | The code decodes to the zone ID; it gives no access by itself (FARM-FR-007 checks the user's access); it stays valid until the zone is deleted. | M |
| FARM-FR-012 | Farm Owner, Farm Technician (assigned houses) | Follow the setup of a device in the application: registered (`PENDING`), online (first heartbeat), configuration of the zone applied (ENV-FR-027). | Each step is shown when the device reaches it; "configuration applied" is shown only after the controller reports the zone's current configuration version; a device still `PENDING` 15 min after registration notifies the person who registered it, naming Wi-Fi provisioning as the step to check (BR-27). | M |
| FARM-FR-014 | Farm Owner, Domain Expert | Set the stage of a house: `ATTRACTING` (birds not yet settled) or `OCCUPIED`. | A change is stored with history; the next daily assessment of an attracting house leaves out the flock indicator (BR-46); a Farm Technician request is rejected with 403. | M |
| FARM-FR-015 | Farm Owner, Farm Technician (assigned houses), Domain Expert (read) | Show on each device the device alerts that are open for it and the open Work Orders of those alerts, each opening its own screen, and one line of what to do for the state of the device: a controller or AI node `OFFLINE`, `PENDING` for 15 min (BR-27), a camera whose status is not `OK` (FARM-FR-004b); the wording of each line is set by the team and read by a Farm Technician before release. The restart of a controller that cannot be sent (not `ONLINE`, firmware older than 1.4.0, FARM-FR-013) is shown locked with the reason instead of being hidden. | For seeded data the alerts and Work Orders listed for a device are those whose node is that device and nothing else; a Farm Technician request for a device of a house that is not assigned to them is rejected with 403; a device with nothing open lists nothing; an `OFFLINE` controller shows its restart locked with the reason. | M |

### 3.11 Harvest Recording and Season Summary (HARVEST, supporting flow SF-06)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| HARVEST-FR-001 | Farm Technician (assigned houses), Farm Owner | Enter a harvest batch: date, zone, nest count, weight (g), nest type, photo. A batch entered by a Farm Technician waits for the Farm Owner's confirmation (HARVEST-FR-006). | A batch without a valid date, nest count or weight is rejected with 422; a zone the user cannot access is rejected with 403; a Domain Expert request is rejected with 403; a technician's batch is stored as `DRAFT`. | M |
| HARVEST-FR-002 | Backend | Attach the 7-day environmental means before the harvest date. | The snapshot equals the means of the seeded telemetry for the 7 days before the date. | M |
| HARVEST-FR-003 | Backend | Attach the flock information of the house the zone belongs to: 30-day mean return rate and the mean evening entry count of the house (Section 2.8). | The values equal those computed from the seeded count records. | M |
| HARVEST-FR-004 | Backend | Give every batch a unique trace code (UUID). | Two batches never share a trace code. | M |
| HARVEST-FR-005 | Farm Owner, Farm Technician | Edit or soft-delete a batch: the Farm Owner any batch, the Farm Technician only their own `DRAFT` batch; the Domain Expert can only view. | A soft-deleted batch is hidden from lists but kept in the database and leaves its cycle; an expert edit, or a technician edit of a confirmed batch, is rejected with 403. | M |
| HARVEST-FR-006 | Farm Owner | Confirm a harvest batch entered by a Farm Technician; a batch entered by the Farm Owner is confirmed at once. | A `DRAFT` batch becomes `CONFIRMED`; confirming a confirmed batch is rejected with 409; a technician request is rejected with 403. | M |
| HARVEST-FR-007 | Backend | On confirmation, close the harvest cycle of the zone (BR-43): yield, comparison with the previous cycle and the same period of the previous year, share of `GOOD` days, mean return rate and time in range of the cycle, with its completeness. | For a seeded cycle the figures equal those computed from the seeded batches, statuses and telemetry; the first harvest of a zone starts its cycle at the registration of its first controller; a cycle with less than 80 % of its days assessed is marked incomplete. | M |

### 3.12 Supporting Flows

These requirements serve the supporting role of the registration form ("Administrator") and the supporting tasks of the Farm Owner (SF-01…05; harvest recording SF-06 is in Section 3.11). They are kept working and regression-tested and are not proposed as mandatory features; priority `S` marks those that are not extended, `M` those added for the final scope (AUTH-FR-013, SYSTEM-FR-004).

#### 3.12.1 Remote Device Maintenance (SF-02)

On-site repair is a Work Order of MF-02 for the Farm Technician of the house (OPS-FR-001…004). Remote work on a device is done by the Administrator, who sees the devices and device alerts of every farm (FARM-FR-009); the Farm Owner and the Farm Technician of the house may restart a controller and set a device up again with the steps of SF-01.

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| FARM-FR-013 | Administrator, Farm Owner, Farm Technician | Send remote commands to a controller: restart, push configuration, OTA firmware update; the Farm Owner may only restart a controller of the farm, and the Farm Technician a controller of an assigned house. The controller verifies the downloaded image and keeps the new firmware only after it reconnects to the broker. | A command to a device that is not `ONLINE` is rejected with 409; RESTART or OTA to firmware older than 1.4.0 is rejected with 501; an image with a wrong SHA-256 or an interrupted download is discarded and the old firmware keeps running; a new firmware that does not reach the broker within 10 min rolls back; an OTA not confirmed within 30 min is reported as failed to the Administrator who sent it and to the Farm Owners, and a download the controller reports as failed (unreachable server, refused link, interrupted download, damaged image, no room, write error) is reported at once with that reason; while an update is running, the screens show its stage (command received, downloading with the percent done, restarting) as the controller reports it; a Domain Expert request, or a configuration push or OTA by a Farm Owner, is rejected with 403, except that the Farm Owner, or the Farm Technician of the house, may send again, to an online controller, the very update the Administrator sent when it was not confirmed (no other version can be chosen); every command is audited and notified to the Farm Owners of the farm (FARM-FR-009), and a firmware update sent, sent again or not confirmed is also notified to the co-owners, the Domain Expert and the Farm Technicians of the house; an OTA command to a controller that is in an unfinished rollout (FARM-FR-013b) is rejected with 409, and an offline controller is updated through a rollout. | S |
| FARM-FR-013b | Administrator, Backend | Roll out a firmware from the firmware catalog (FARM-FR-010) to chosen controllers, for real and to all of them at once: a build is tested in the development environment before it is uploaded, and no farm controller serves as a test device; a controller that is offline receives the update when it reconnects. The controller downloads the image through a link valid only for it. | Controllers with firmware older than 1.4.0, already on the version, or with an update not finished are refused (409, each named); online controllers receive the OTA command at once and an offline one at its first heartbeat after reconnecting; a controller not confirmed within 30 min, or reporting that its download failed, is marked failed with the reason and the rollout pauses itself, the Administrator and the Farm Owners of that controller being notified; the Administrator pauses, resumes, cancels (controllers still waiting are not updated, and a controller that failed in it is no longer offered to be sent again) and retries a failed controller; the download link works only for that controller while it awaits confirmation and at most 30 min; a firmware used by an unfinished rollout cannot be deleted (409); a request by another role is rejected with 403; the Administrator is notified when the rollout ends. | S |
| ENV-FR-013c | Farm Owner | Manage attractant tracks: the Farm Owner registers a track copied to the SD card, selects the default track or plays one for testing. | A track not marked as copied to the SD card cannot be selected or played (400). | O |

#### 3.12.2 Account and Access Management (SF-03)

| ID | Actor / component | Requirement | Acceptance criteria | Pri. |
| --- | --- | --- | --- | :---: |
| AUTH-FR-002 | All users | Sign in with email and password. | Wrong credentials return 401; repeated failures are limited by NFR-10. | S |
| AUTH-FR-003 | Backend | Manage sessions with a 15-minute access token and a 30-day refresh token. | An expired access token returns 401 and a valid refresh token issues a new one. | S |
| AUTH-FR-004 | Backend | Enforce the four roles of Section 2.4 (Farm Owner, Farm Technician, Domain Expert, Administrator) on every route, farm membership in every service, and the assigned houses of a Farm Technician. | Every role/route pair not allowed in Section 2.4 returns 403; a Farm Technician request on a house not assigned to them returns 403. | S |
| AUTH-FR-005 | Farm Owner (Primary) | Invite co-owners, Domain Experts and Farm Technicians; remove members. | An account that already holds another role cannot accept the invitation (409); removing a Farm Technician removes their house assignments and reassigns their open Work Orders to the Farm Owners. | S |
| AUTH-FR-005c | Administrator | Create the Farm Owner's account with a temporary password that must be changed at the first sign-in; there is no public sign-up (Section 1.2). | A new Farm Owner signs in with the temporary password; until it is changed, every request other than changing the password or signing out is rejected with 403 (`PASSWORD_CHANGE_REQUIRED`); a non-Administrator request is rejected with 403; the API has no public sign-up route. | S |
| AUTH-FR-007 | Backend | Record sign-ins and configuration changes in the audit log. | Every change listed in Sections 3.2, 3.4 and 3.9 produces an audit entry with actor and time. | S |
| AUTH-FR-009 | All users | Reset a forgotten password with a single-use code valid for 15 minutes. | A code used twice or after 15 min is rejected; after a reset all previous refresh tokens are revoked. | S |
| AUTH-FR-010 | Invitee | Accept or decline an invitation valid for 7 days (Section 6.4); an invitee without an account creates it from the invitation link, with the invited e-mail address; an invitee who already has an account also receives the invitation as an in-app notification that opens it for accepting or declining. | After 7 days the invitation is `EXPIRED` and cannot be accepted; an account created from an invitation has the invited e-mail and role and no other farm; inviting an e-mail that has an account produces both the e-mail and one in-app notification, which is removed once the invitation is accepted, declined or expired or its farm deleted. | S |
| AUTH-FR-011 | Administrator | Lock or unlock an account with a mandatory reason. | A locked user's still-valid token is rejected with 401. | S |
| AUTH-FR-012 | All users, Administrator | Request deletion of one's account and personal data; the Administrator completes or rejects it within 30 days. | The request is due 30 days after it was made: a request still open 23 days after it was made sends one reminder to the Administrator, and none is sent again; on completion, ownership passes to the earliest co-owner, or, if none, the farm's devices are decommissioned and the farm is soft-deleted (FARM-FR-001); a member leaves every farm as when removed by the Farm Owner (off its assigned houses and duty shifts, its open Work Orders back to the Farm Owners); personal data is anonymised; completing or rejecting an account that has no open request is rejected (400). | S |
| SYSTEM-FR-001 | Administrator | Browse and filter the audit log. | Filtering by actor, action, target and period returns only matching entries. | S |
| SYSTEM-FR-002 | Administrator | Reach the system default thresholds from the administration console: the current defaults with their source history. Editing them is ENV-FR-007, which holds the only rules and validation. | The page lists the current defaults and every change with its source, author and time; a non-Administrator request is rejected with 403; a change follows ENV-FR-007. | S |
| SYSTEM-FR-003 | Administrator | View a technical overview of the system: number of farms and zones, devices by status, accounts by role and state; no farm's data. | For seeded data each count equals the expected value; soft-deleted farms are excluded. | S |
| AUTH-FR-013 | Farm Owner | Assign Farm Technicians to houses: each house has at most one primary technician; a technician may serve several houses; an invitation of a Farm Technician may name houses of the farm, to which the technician is assigned on accepting it. | After assignment the technician sees and acts on that house only; a request of the technician on another house is rejected with 403; assigning a user who is not a Farm Technician of the farm is rejected with 409; a technician who accepts an invitation naming houses is assigned to them at once, as primary technician on a house that has none and as secondary otherwise; an invitation naming a house of another farm, or naming houses for another role, is rejected with 400. | M |
| AUTH-FR-014 | Farm Owner | Set a duty roster per house: primary and backup technician by shift; outside the primary's shift the alerts go to the technician on duty. | For a seeded roster, an alert raised in the backup's shift is routed to the backup; a house without a roster uses its primary technician. | O |
| SYSTEM-FR-004 | Team (test tool) | Run a device simulator that registers and drives N simulated controllers and cameras (telemetry, heartbeats, counts) over MQTT; simulated devices are flagged and shown as simulated. | With N = 120 controllers and 20 cameras the backend stores their data like real devices; every screen showing a simulated device marks it as simulated. | M |

---

### 3.13 Operations and Maintenance (OPS)

Work Orders and maintenance are internal to the owner's organisation: each Work Order belongs to one house and is assigned to its Farm Technician; there are no external providers, regions, queues or chat (Section 8).

| ID | Actor / component | Requirement | Acceptance criteria | Priority |
| --- | --- | --- | --- | --- |
| OPS-FR-001 | Backend, Farm Owner | Open a repair Work Order: automatically for an alert that needs a visit (BR-39) or an inferred alert the expert confirms as needing a visit, or by hand by the Farm Owner; assign it to the Farm Technician of the house. | A `MISTING_INEFFECTIVE` alert opens one Work Order assigned to the house's technician (the Farm Owners when none); a repeated occurrence of the same alert opens no second one; a Farm Technician or Domain Expert request to open one is rejected with 403. | M |
| OPS-FR-002 | Farm Technician (assigned houses) | Carry out a Work Order: start it, record the work, the cause (ALERT-FR-018) and photos, and mark it done. A technician of the house who starts or completes a Work Order assigned to another technician, or to no one, becomes its assignee, and the previous assignee is notified. | A started Work Order is `IN_PROGRESS`; marking it done stores the record and moves it to `VERIFYING`; a Work Order started by a technician other than its assignee has that technician as assignee; a request on another house is rejected with 403. | M |
| OPS-FR-003 | Backend | Verify recovery: a done Work Order moves to `AWAITING_APPROVAL` once its condition has stayed recovered for `recovery_verify_min` (BR-41); it returns to `IN_PROGRESS` if the condition comes back; a Work Order whose alert recovers before the work starts closes as self-recovered. | With the humidity back in range for 10 min after "done", the Work Order is `AWAITING_APPROVAL`; a new `MISTING_INEFFECTIVE` during verification reopens it; an alert resolved before the technician starts closes the Work Order with the result "self-recovered". | M |
| OPS-FR-004 | Farm Owner | Approve (close), reopen or reassign a Work Order. | Approving an `AWAITING_APPROVAL` Work Order closes it and its alert; approving in another state is rejected with 409; a reopened Work Order is `IN_PROGRESS` again with the owner's note. | M |
| OPS-FR-005 | Farm Owner, Domain Expert (comment) | Define maintenance plans per house and kind of equipment: by run hours or switch count (pump, fan) and by calendar (cleaning sensors and nozzles, calibration), each with its checklist. | A plan with a positive interval and a checklist is stored and its first due point computed; an interval of zero or less is rejected with 422; a Farm Technician request is rejected with 403. | M |
| OPS-FR-006 | Backend | Count run hours and switch counts of the pump and the fan from the relay state, confirmed by the measured current where the controller has it (BR-45) and, when a plan falls due, raise `MAINTENANCE_DUE` (ALERT-FR-016) and open a preventive Work Order for the house's technician; a plan still due after `maintenance_grace_days` escalates to the Farm Owners; until the maintenance is recorded, remind every day at 07:00 the technician of the open preventive Work Order (the Farm Owners when it has none) and, once the plan is overdue, the Farm Owners too. | With a 500 h pump plan, the 500th seeded run hour raises one `MAINTENANCE_DUE` and one preventive Work Order; a calendar plan due today does the same at 07:00; the technician is reminded at 07:00 on each following day, not on the day it fell due; after 7 days without closing, the Farm Owners are notified and are reminded again every day at 07:00, at most once a day, until the maintenance is recorded; recording it stops the reminders. | M |
| OPS-FR-007 | Farm Technician (assigned houses) | Follow an inspection checklist (water tank, nozzles, fans, doors, signs of rats or snakes) with a result and an optional photo per item. | A checklist with every item answered is stored with time and author; a finding marked "defect" opens a repair Work Order (OPS-FR-001). | M |
| OPS-FR-008 | Farm Technician (assigned houses), Farm Owner | Record maintenance or sensor calibration: closing a preventive Work Order resets the run-hour counter of the load, resolves `MAINTENANCE_DUE` and computes the next due point; a calibration record stores the next calibration date. | After the record the counter is 0, the alert is `RESOLVED` and the next due point equals the interval from now; the history lists every record; reporting a preventive Work Order done with no photo, on the Work Order or on any checklist item, is rejected with 422, so every maintenance record has at least one photo as evidence (a repair Work Order keeps its photos optional). | M |
| OPS-FR-009 | Backend, Farm Owner | Compute MTTA, MTTR and the on-time maintenance rate per house and per technician over a period, against the internal targets (BR-40). | For seeded alerts and Work Orders the values equal those computed by BR-40; the house comparison (ANALYTICS-FR-016) shows MTTR per house. | M |

## 4. Business Rules and Configurable Parameters

### 4.1 Environmental Thresholds

| ID | Rule | Value | Source |
| --- | --- | --- | --- |
| BR-01 | Default zone thresholds | Temperature 26–31 °C; humidity 75–95 %; light < 0.2 lux | Swiftlet-farming literature and practitioner review (REF-5, REF-9, REF-11). The studies of REF-11 put the humidity floor near 80 %; 75 % is kept until the practitioner interview confirms or raises it (`docs/evidence-register.md` §7) |
| BR-02 | NH3 and CO2 alert limits | Provisional defaults NH3 < 25 ppm, CO2 < 1 500 ppm, used only for alerting until the Domain Expert sets them | No established source for swiftlet houses (C-2) |
| BR-03 | Below `temp_min` | Alert only (ALERT-FR-012); the system has no heating | Out of scope (Section 8) |
| BR-04 | Above `light_max` | Alert only (ALERT-FR-012); the system has no light actuator | Out of scope (Section 8) |

### 4.2 Control Parameters

| ID | Parameter | Range | Default |
| --- | --- | --- | --- |
| BR-05 | `fuzzy_humidity_band` (%RH) / `fuzzy_temp_band` (°C) / `fuzzy_fan_dry_level` (%) / `fuzzy_window_sec` (s) / `fuzzy_input_filter` | 2–20 / 1–10 / 0–100 / 60–600 / on-off | 8 / 4 / 40 / 120 / on |
| BR-06 | Coefficient suggestion | Linear model `Δh(10 min) = a·misting + b·fan + c·(T − T̄) + d` on ≤ 14 days; 120 candidate sets simulated on the last 24 h; refused if < 3 days, R² < 0.3, or misting does not raise humidity | — |
| BR-07 | Speaker schedule | Up to the configured periods per day, inside the hours allowed by REF-10 (05:00–11:30 and 13:30–19:00) | 05:00–07:00 and 17:00–19:00 |
| BR-08 | Override duration | Pump ON: 1–30 min. Pump OFF, fan and speaker: 1 min – 24 h | 30 min |

### 4.3 Detection Parameters (EXPERT-FR-008)

| ID | Parameter | Range | Default | Used by |
| --- | --- | --- | --- | --- |
| BR-09a | `noise_margin_db` | 5–30 dB | 15 | THREAT-FR-007 |
| BR-09b | `noise_min_sec` (within a 15 s window) | 5–15 s | 10 | THREAT-FR-007 |
| BR-09c | `pump_dry_on_sec` | 120–900 s | 300 | THREAT-FR-011 |
| BR-09d | `pump_dry_min_rise_pct` | 0.5–10 % | 2 | THREAT-FR-011 |
| BR-09e | `speaker_drop_pct` | 30–90 % | 70 | THREAT-FR-006 |
| BR-09f | `return_rate_drop_pct` (per house) | 5–50 % | 20 | VISION-FR-011 |

The ranges are technical limits that prevent input errors, not domain recommendations.

The defaults of the fuzzy coefficients (BR-05) and of the detection parameters (BR-09) are engineering constants fixed in the software; they are not edited by the Administrator, and "reset to defaults" of these parameters returns to these constants. Only the environmental thresholds (BR-01, BR-02) have Administrator-maintained defaults, because only they are taken from documented sources.

### 4.4 Timing and Calculation Rules

| ID | Rule | Value |
| --- | --- | --- |
| BR-10 | Device offline | Controller: no heartbeat for 30 s, checked every 10 s, so detected within 40 s. AI node: no heartbeat for 90 s (three 30-second heartbeats), detected within 100 s |
| BR-11 | Misting retry after a misting latch (THREAT-FR-011) | 30 min (engineering constant, A-4) |
| BR-12 | Return rate | `evening entry / morning exit × 100 %`: the morning session counts only birds going out and the evening session only birds coming back; the opposite direction of each session is still stored, in the session records and the 5-minute counts, for checking |
| BR-13 | Default session windows (used when no seasonal profile or temporary window covers the day) | Morning 05:30–07:00, evening 17:30–19:00 (engineering default, A-4), unless the house sets its own default windows (VISION-FR-019); live count (VISION-FR-012) follows the windows in force that day |
| BR-14 | Sensor anomaly | Stuck: temperature or humidity unchanged ≥ 2 h. Jump: ≥ 3 changes between consecutive samples above 2 °C / 10 % RH / 20 ppm NH3 / 500 ppm CO2. Drift: two devices of a zone differ by > 2 °C or > 8 % RH on 1-hour means |
| BR-15 | Default severity | CRITICAL: `RS485_BUS_FAILURE`. HIGH: `UNEXPECTED_RESTART`, `SPEAKER_FAILURE`, `NODE_OFFLINE`, `ACTUATOR_FAULT`. MEDIUM: `THRESHOLD_BREACH`, `CONFIG_MISMATCH`, `NOISE_ANOMALY`, `SENSOR_FAULT`, `SENSOR_ANOMALY`, `MISTING_INEFFECTIVE`, `EDGE_AI_DEGRADED`. LOW: `LOW_RETURN_RATE`, `FORECAST_BREACH`, `MAINTENANCE_DUE` |
| BR-16 | Automatic resolution | Threshold breach: 5 min with the metrics it reports back in range. `NODE_OFFLINE`: device reconnects. `LOW_RETURN_RATE`: the first later complete day back within the limit. Episodic alerts (`NOISE_ANOMALY`, `MISTING_INEFFECTIVE`): 60 min without a new occurrence, while the controller repeats the alert every 15 min during an ongoing episode (engineering constants, A-4). `MAINTENANCE_DUE`: recording the maintenance (OPS-FR-008) restarts the counter of that load and resolves the alert. `SENSOR_FAULT`, `RS485_BUS_FAILURE`, which the controller reports once when they start: every sensor reading present for `recovery_verify_min` (10 min) after the last occurrence, the condition of BR-41 |
| BR-18 | Safe state of the control loop | Last valid temperature and humidity are used for up to 2 control cycles (20 s); beyond that misting and fan are OFF (engineering constant, A-4) |
| BR-19 | Control precedence for the pump and the fan (highest first) | 1. Manual override (ENV-FR-016), within BR-08 and with the confirmation of ENV-FR-016. 2. Misting latch (THREAT-FR-011, misting only) and sensor safe state (BR-18). 3. Fuzzy output (ENV-FR-010, 011). Levels 1–3 are software; the electrical protection of the loads is the house's panel, outside the system (C-7). The house's own switches act on the loads outside the system: the controller cannot override them, and a load that does not follow its relay is reported by THREAT-FR-014 |
| BR-20 | Override expiry | Each overridden relay has its own expiry: a new override on one relay does not change the expiry of the others; a cancel names one relay, or all relays of the controller |
| BR-21 | Return-rate check | Runs daily 15 min after the end of that day's evening window (19:15 with the default windows); needs at least 3 previous days with a return rate, of up to 7 (engineering constants, A-4) |
| BR-22 | Farm Owner and Domain Expert decisions | The Farm Owner is accountable for the farm and the Domain Expert advises it. On a farm with a Domain Expert the decisions are split in three groups. (A) Applied at once and reviewed by the expert (EXPERT-FR-010): zone thresholds and fuzzy coefficients, detection parameters (EXPERT-FR-008), the return-rate drop, the health-indicator levels (EXPERT-FR-022), the counting schedule (VISION-FR-019) and the counting ring (VISION-FR-018). (B) Applied only once the expert approves: weather compensation rules (ENV-FR-030, BR-38), configuration profiles (EXPERT-FR-014), recommendation rules (EXPERT-FR-016) and system coefficient suggestions (EXPERT-FR-011). (C) The expert's alone, which the Farm Owner may remind the expert of once per item: verdicts on inferred alerts (EXPERT-FR-003) and conclusions on reports and harvest seasons (EXPERT-FR-006). While no Domain Expert is a member of the farm, its Farm Owners take the decisions of groups A and B directly, the verdicts on inferred alerts and the expert notifications (EXPERT-FR-007, ENV-FR-026); configuration profiles still wait for an expert's approval and no conclusions are written. Each decision is stored with the author's role; decisions taken before an expert joins stay valid and the expert may change them |
| BR-23 | Evidence window of an inferred alert | ±30 min around the alert time; for `LOW_RETURN_RATE`, the whole day of the session (ALERT-FR-014) |
| BR-24 | Configuration mismatch | `CONFIG_MISMATCH` after 3 consecutive heartbeats of an online controller reporting an older configuration version (engineering constant, A-4) |
| BR-25 | Counting at the hole (AI node) | Whole frame processed as 2 overlapping tiles with the camera's date overlay masked; extrapolation only for tracks faster than 60 px/frame, over at most 2 frames (birds circle at 20–35 px/frame and pass the hole at 150–200 px/frame, measured on the 22/10/2026 morning clip). Values picked by hand from that clip and re-measured after the camera exposure is shortened (engineering constants, A-4) |
| BR-26 | Device label | The device ID and activation key on the label are the only credential needed to register a device: whoever holds the label of a device not in service can register it. A device in service cannot be registered again by anyone (409) until it is removed (FARM-FR-008); after a removal the same label registers it again. The Administrator re-issues the key only when a label is lost or exposed; the earlier label then no longer works. The controller never stores the activation key |
| BR-27 | Device identity and activation | The device ID and the device's broker credential are set when the firmware is flashed and never change at run time; the credential allows publishing and subscribing only on the device's own topics. The farm, house and zone of a device follow its registration and are kept by the backend (FARM-FR-003c). A device still `PENDING` 15 min after registration is reported as not connected (engineering constant, A-4) |
| BR-28 | Health indicators of a house-day and their levels | **Environment:** share of the day each zone keeps temperature and humidity in range; the house takes its lowest zone. `SLIGHT` below 90 %, `CLEAR` below 75 %. **Air quality:** hours with NH3 or CO2 above the zone alert limit. `SLIGHT` from 1 h, `CLEAR` from 4 h. **Flock:** drop of the return rate below the mean of the earlier complete days (BR-21). `SLIGHT` from half of `return_rate_drop_pct`, `CLEAR` from `return_rate_drop_pct` (BR-09f). **Noise:** `NOISE_ANOMALY` episodes of the day, not counting dismissed ones. `SLIGHT` from 1, `CLEAR` from 3. **Data completeness, per source:** environment — every zone has valid (not stale) temperature and humidity in at least 80 % of its expected samples; air quality — the same for NH3 and CO2; noise — the same for noise; flock — both sessions of the day are complete (VISION-FR-020). Environment and flock are required sources; air quality and noise are optional. Every level boundary except `return_rate_drop_pct` is a default (engineering constant, A-4) that the house's Domain Expert sets within 50–100 % (in range), 0.5–12 h (air quality) and 1–10 episodes (noise) once confirmed by practitioners (REF-5) |
| BR-29 | Daily health status | Evaluated in this order: 1. `INSUFFICIENT_DATA` when a required source (environment, flock) is incomplete. 2. `ACTION` when the flock is `CLEAR` and at least one of environment, air quality and noise is `SLIGHT` or `CLEAR`. 3. `WATCH` when any assessed indicator is `CLEAR`, or two or more are `SLIGHT`. 4. `GOOD` otherwise. Then BR-30 is applied. An optional source that is incomplete is not assessed and is named in the reasons ("noise not assessed"). The status lists the indicators that decided it. Agreement between sources is preferred to a single source because one source alone has known false causes (rain lowers the return rate, rain on the roof raises the noise) |
| BR-30 | Rain confounder | An `ACTION` whose deciding indicators are exactly the flock and the noise becomes `WATCH` when rainfall of at least 1 mm in an hour (ANALYTICS-FR-013) overlaps a counting session of the day and also overlaps at least one counted `NOISE_ANOMALY` episode; the reasons name the rain. Rain changes no other case, never raises a status and never drives an actuator (C-6). Missing weather leaves the status unchanged and the reasons say "weather unavailable". Outdoor temperature and humidity are shown, never scored (engineering constant, A-4) |
| BR-31 | Rating after the system status | The assessor sees the day's status, its reasons and indicators, then rates the day from their own observation at the house, confirming or correcting the status; a submitted rating cannot be changed. The assessors are the Farm Technicians of the house (every day) and the Farm Owners (the days they spend at the house); the Domain Expert does not rate. The status, its reasons and the other assessors' ratings are shown on every channel (the day screen, the daily, weekly and monthly reports, the CSV and the API) whether or not the person has rated; skipping leaves that person's rating out of NFR-14. Each assessor has their own rating state for each day (Section 6.18); when the rating window closes, a pending rating becomes `EXPIRED`. The status and reasons shown at that moment are stored with the rating as its evaluation snapshot, which never changes; NFR-14 uses only these snapshots. The day's current status keeps following late data and later verdicts (Section 6.17) |
| BR-32 | Actuator current check | Normal current = mean current over the first 30 s of an ON period, learned per load; `ACTUATOR_FAULT` when the relay is ON and the current stays below 50 % of normal, or the relay is OFF and the current stays above 20 % of normal, for 30 s (engineering constants, A-4) |
| BR-33 | Report schedule | Daily report after the daily assessment; weekly report Monday 06:00; monthly report the 1st of the month 06:00, Vietnam time |
| BR-34 | Threshold-breach dwell time | A reading must stay outside its threshold, without a valid in-range sample in between, for 10 min (temperature, humidity) or 5 min (light, NH3, CO2) before `THRESHOLD_BREACH` is raised (ALERT-FR-012). A silence of the controller longer than its offline limit of BR-10 (30 s) restarts the count, since no reading covers that time. Temperature and humidity get the longer time because the fuzzy control is already acting on them (engineering constants, A-4) |
| BR-35 | Command freshness | Every command to a device carries a command ID and the time it was issued. A device applies a command ID at most once, and does not apply a relay, audio or restart command received more than 60 s after it was issued; configuration is applied by version, so a late configuration is harmless (engineering constant, A-4) |
| BR-36 | Data retention | Telemetry, 5-minute bird counts, hourly weather and in-app notifications: 90 days. Resolved alerts: 180 days after resolution. Session counts, daily health statuses with their ratings, health reports, Work Orders with their photos, maintenance plans and records, recommendations, harvests, override logs, change histories and the audit log: kept for the life of the installation (engineering constants, A-4); the privacy policy states the same periods |
| BR-37 | Rating guide (what an assessor observes) | The assessor does not repeat the sensors' measurements but judges the house and its flock on site, and rates before opening the day's charts. **Flock:** birds returning at dusk (17:00–19:00) as many as usual, fewer, or clearly fewer or late; the morning exit as usual. **Environment:** inside the house damp and cool, or dry, hot or stuffy; condensation on the walls; nests dry, cracked or yellowing. **Air:** smell of droppings normal, strong, or stinging the eyes. **Disturbance:** birds flying in panic or calling in alarm; rats, geckos or snakes; loud noise outside. **Equipment:** misting, fan and water tank working. **Severe signs:** dead birds, fallen chicks, many fallen nests. Status: `GOOD` nothing unusual; `WATCH` one mild sign; `ACTION` clearly fewer birds together with another sign, or any severe sign. A day not observed at the house is skipped, not guessed. The guide restates BR-28 and BR-29 in observable terms so that both sides rate on the same scale; it is confirmed with the practitioners at the interview (`docs/evidence-register.md` §7) |
| BR-38 | Weather compensation | An offset of the misting demand in percentage points, from −10 to +10, given by the active rules of the house (ENV-FR-030) on the forecast of the next 2 h; when several rules hold, the largest absolute offset applies. Each value expires at most 2 h after it is sent; the controller uses 0 after the expiry or after 2 h without a broker connection; it applies to misting only and never to a manual override or the misting latch; the result stays within 0–100 % (limits agreed by the team and the supervisor, A-4) |
| BR-39 | Automatic Work Order | A repair Work Order opens when one of `MISTING_INEFFECTIVE`, `ACTUATOR_FAULT`, `SENSOR_FAULT`, `RS485_BUS_FAILURE`, `SPEAKER_FAILURE` is raised, when a `NODE_OFFLINE` or `EDGE_AI_DEGRADED` alert is still open after 30 min, when the Farm Technician finds a `SENSOR_ANOMALY` to be a faulty or dirty sensor on site (EXPERT-FR-021), or when the expert confirms an inferred alert as needing a visit; one open Work Order per alert (engineering constant, A-4) |
| BR-40 | Routing, escalation and response targets | An alert goes to the house's technician on duty; when it is not acknowledged within `escalation_min` (15 min, an engineering constant of Section 4.5) it goes to the Farm Owners, once; CRITICAL goes to both at once. The internal target to acknowledge is `escalation_min` for every severity. MTTA = mean of (acknowledged − raised); MTTR = mean of (resolved, or Work Order closed − raised); on-time maintenance rate = preventive Work Orders closed by their due point plus `maintenance_grace_days` / preventive Work Orders due. Reported, not contractual |
| BR-41 | Recovery verification | A done Work Order needs its condition to stay recovered for `recovery_verify_min` (10 min, an engineering constant of Section 4.5): the metric back in range for a threshold alert, the humidity back above `humidity_min` for `MISTING_INEFFECTIVE`, every sensor reading present for `SENSOR_FAULT` and `RS485_BUS_FAILURE`, normal current for `ACTUATOR_FAULT`, the device online for `NODE_OFFLINE`, the alert resolved for the others; for a preventive Work Order, the checklist complete. When no data can show the recovery (`SPEAKER_FAILURE`, reported once when it starts; `UNEXPECTED_RESTART`, which never resolves; `ACTUATOR_FAULT` until the controller reports its learned normal current), the Work Order goes to `AWAITING_APPROVAL` marked as not verified and the Farm Owner checks on site before approving |
| BR-42 | Recommendation rules | Evaluated once a day after the daily assessment (BR-21) for each house; one open recommendation per rule and house; once a recommendation is decided or expires, the same rule raises a new one for that house only when every day of its window is after that day; an open recommendation expires after 7 days; the effect is the change of the rule's indicator between the 7 days before acceptance and the 7 days after it, computed on the 7th day after acceptance (engineering constants agreed by the team, A-4) |
| BR-43 | Harvest cycle | A cycle of a zone runs from its previous confirmed harvest (or the registration of its first controller) to the next confirmed harvest. Yield = nest count and weight of the closing harvest. "Same period of the previous year" = the cycle of the same zone whose closing harvest is within ±30 days of one year earlier; none, then the comparison says so. A cycle with less than 80 % of its days assessed is incomplete (engineering constants, A-4) |
| BR-44 | House comparison indicators | Over the chosen period: time in range (environment indicator of BR-28, mean over the days), share of `GOOD` days, mean return rate, flock trend (ANALYTICS-FR-002), alerts raised and open, MTTR (BR-40), estimated energy (BR-45), yield of the last closed cycle, causes found on site counted per kind (ALERT-FR-018; one per alert, the cause of its Work Order when it has one). No weighted total or ranking score is computed |
| BR-45 | Run hours and energy | A load counts as running while its relay is ON and, when the controller measures its current, while that current is above 50 % of its normal current (BR-32); a controller without current sensing counts the relay ON time. Energy = Σ supply voltage × mean current × running time, per load and month, only for loads with measured current (otherwise "not available"); an estimate, not a meter reading |
| BR-46 | House stage | For a house in stage `ATTRACTING`, the flock indicator is not assessed and `LOW_RETURN_RATE` is not raised; the reasons of the daily status say "attracting stage"; changing to `OCCUPIED` starts the comparison window of BR-21 on the next complete day |


### 4.5 Engineering Constants (A-4)

Values picked by the team so that the system can run. None comes from swiftlet-farming literature and none has been measured in a real house yet; each is confirmed or replaced by measurement (A-4). They are constants in the code, not settings in the application; where each one lives in the code is listed in the SDD (Section 5.5). Retention periods are defined once, in BR-36. A new hand-picked constant is added to this table in the same change that introduces it.

| Constant | Value | Purpose |
| --- | --- | --- |
| Misting retry after a misting latch | 30 min | One false detection cannot stop misting for good (THREAT-FR-011, BR-11) |
| Highest humidity still valid | 101 % | Sensor tolerance at saturation while misting (THREAT-FR-013) |
| Last valid temperature/humidity reused | 2 control cycles (20 s) | One failed RS485 read does not switch relays off (BR-18) |
| Repeat of an ongoing episodic alert | 15 min | The backend knows a `NOISE_ANOMALY` or `MISTING_INEFFECTIVE` episode is still going (BR-16) |
| Automatic resolution of an episodic alert | 60 min without a new occurrence | A later recurrence is a new alert (ALERT-FR-008); must stay longer than the 15 min above |
| AUTO status ignored after a manual command | 30 s | A status sent before the command but received after it does not cancel the override |
| Override duration limits | pump ON 1–30 min; other cases 1 min – 24 h | 1 min = 2 × the 30 s above; 30 min keeps a remote pump command from running unattended on a faulty sensor; 24 h keeps the autonomy ratio meaningful (BR-08) |
| Command freshness | 60 s | A relay, audio or restart command delivered late after a reconnection is not applied (BR-35) |
| Command IDs remembered | 16 | A command delivered twice is applied once (BR-35); the list is kept in memory, so a restart forgets it |
| Alerts waiting for a broker acknowledgement | 8 | Kept in NVS until PUBACK, one per alert type (NFR-06 c); a full queue refuses the next type until one is acknowledged |
| Wait for the acknowledgement of a buffered sample | 5 s | Past this the upload stops and starts again; the backend drops the samples it already has (ENV-FR-024) |
| Broker reconnection and keepalive | 1 s; 30 s | With the existing 30 failed attempts, a broker unreachable for about 30 s reopens the AP-mode page so the Wi-Fi network can be changed |
| Threshold-breach dwell time | 10 min (temperature, humidity); 5 min (light, NH3, CO2) | Short excursions while the control acts raise no alert (BR-34) |
| AI node silent before it is offline | 90 s (three 30 s heartbeats) | `EDGE_AI_DEGRADED` (THREAT-FR-010, BR-10) |
| AI node frame rate that raises `EDGE_AI_DEGRADED` | below 10 fps | The node is running but too slow to count (THREAT-FR-010) |
| Default session windows | 05:30–07:00 and 17:30–19:00 | Used when no seasonal profile covers the day (BR-13) |
| Return-rate check | 15 min after the evening window; ≥ 3 of up to 7 earlier days | Waits for the last message of the session; one odd day alone raises no alert (BR-21) |
| One read of 5-minute counts | at most 7 days; 24 h when no start is given | Response size (VISION-FR-017) |
| Points of a telemetry chart | at most 120 per range, buckets of at least 1 min | A 30-day range holds about 260 000 samples, too many to draw (ANALYTICS-FR-001) |
| Noise baseline learned | 3,600 samples (one hour at 1 Hz) per hour of the day | Before that the hour is not evaluated (THREAT-FR-007, Section 6.8) |
| Restore of a removed device | within 24 h of the removal | A mistaken removal is undone without a new registration (FARM-FR-008, Section 6.6) |
| Earlier verdicts shown with an inferred alert | the 10 latest on the same alert type at the same zone or house | Size of the evidence (EXPERT-FR-003) |
| Proposal retry on concurrent submission | 3 attempts | Absorbs concurrent submission on the same zone before failing with duplicate-key error (EXPERT-FR-011) |
| Live-stream viewing token | 60 s | A leaked token expires quickly (VISION-FR-013) |
| Live stream sent by the AI node | 1280×720, 25 frames/s, 2500 kbit/s | The frame rate of the test camera, so viewers see its motion; the bit rate picked by hand (VISION-FR-013) |
| Video sender of the AI node counted as stuck | one frame not accepted for 10 s | It is then restarted; without this a connection made while the video server was not ready never ends or retries (reproduced 05/12/2026). Picked by hand (VISION-FR-013) |
| Counting ring vertices | 3–12 | Input check (VISION-FR-018) |
| Counting rings per camera | 0–4 drawn | Rings around the entrance holes a camera sees, the test house has two; none drawn = the AI node's default ring. Rings must not overlap: a bird crossing two rings is counted twice (VISION-FR-018) |
| Vertices before the next ring | 4 | An entrance hole is a rectangle, so after 4 taps the next one starts a new ring; a ring selected again takes up to 12 vertices (VISION-FR-018) |
| Farm, house and zone names | at most 50 characters | Input check, the same in the applications (FARM-FR-001, 002) |
| Source of a default-threshold change | at most 500 characters, containing a REF-5 entry code (`TL-xxx` or `MC-xxx`) | Input check; room for the entry code and its section, not a document (ENV-FR-007) |
| Floors of a house | 1–10 | Input check; a zone floor cannot exceed the floors of its house (FARM-FR-002) |
| Ring margin around the hole outline | 60 px | Outline measured on 21/10/2026, widened evenly (VISION-FR-005) |
| Overlap of the two image tiles | 160 px | Larger than a circling bird (about 40 px), so a bird at a tile edge is whole in the other tile (VISION-FR-004) |
| Extrapolation at the hole | tracks faster than 60 px/frame, over at most 2 frames | Measured on one clip (BR-25) |
| Motion tracking at the entrance | change between 3 consecutive frames, blurred over 10 px, of at least 10 grey levels, each change widened by 14 px before the two are intersected (a faint blur does not line up pixel for pixel); objects of 30–1000 px (8 px for slow objects, after removing specks under 6 px); fragments closer than 0.3 × the larger box (10–120 px) are one object; a box joins a track within 260 px of where a new track is predicted, otherwise max(120 px, 1.5 × its speed), and never less than the side of the track's last box; a frame in which more than 10 % changes is dropped (the camera re-exposing or switching its infrared) when more than 80 % changes or when less than 80 % of the change is left after removing specks under 36 px, otherwise it is one big object such as a bird close to the lens; an object whose median step is under 4 px/frame over its last 50 positions is still (a lizard, a fixed spot) and is neither drawn nor counted, nor is a new object within 40 px of where one was seen in the last 5 s; a track lost for 5 frames ends; a track is counted only if a YOLO box at confidence 0.30 or more lies within 15 px of it at least once, and not from an end (birth or loss) whose box is larger than 600 px: a bird close to the lens covers the ring in the image without being at the hole (24/10/2026, 513 counts: 486 decided by a box under 100 px, the blur of a bird crossing the hole is 250–550 px long, the 3 counts over 700 px were birds covering half the frame) | Chosen by hand on the clips of 24/10/2026 (not a test day), checked by eye on the annotated video: a crossing swiftlet is a blur for 1–2 frames that YOLO mostly misses; YOLO confirmation keeps insects and noise out of the counts. The dropped-frame limits were checked on every frame of the clips of 22 and 24/10/2026 in which more than 10 % changed (521 frames): birds close to the lens kept 94–100 % of their change, re-exposure speckle 54–71 %. Not yet checked against hand counts (VISION-FR-004, 005) |
| Expert work queue | the 5 newest tasks of each kind (reminded ones first), disagreeing days of the last 14 days; the rest opens on the page of that kind | One page lists every task waiting for the Domain Expert on a farm (Report 4 §5.4); chosen by hand |
| Counting per track | each track counts at most once, when it has been lost for `lost_track_buffer` frames | On the evaluation clips of 25–26/10/2026, counting every crossing gave almost as many entries as exits in morning sessions (18/21, 12/16): birds circling at the hole. Counting once per track keeps the same net on these four infrared clips; not yet checked against hand counts (VISION-FR-005, BR-12) |
| Camera frames warning | a warning in the AI node's log when it starts receiving under 80 % of the camera's frame rate (checked every 5 s), and one line when it recovers | With many birds the camera's stream goes from about 4.8 to 10 Mbit/s (clip of 26/10/2026) and reaches the AI node over the Internet; chosen by hand |
| New firmware must reach the broker | 10 min, else rollback | A broken image cannot stay installed (FARM-FR-013) |
| Firmware download stalled | 10 s without data | Treated as a lost connection; the old firmware keeps running |
| OTA not confirmed | 30 min | Reported as failed (FARM-FR-013, Section 6.15); the download link of a rollout expires at the same time (FARM-FR-013b) |
| Bird-counting camera setup | setup code: 8 characters from the 31 unambiguous letters and digits of the labels, single use, valid 30 min; camera address fields: user name up to 64 characters, password up to 128, stream path up to 200 starting with `/`, port 1–65535; the AI node asks the backend again after 30 s when it is unreachable and waits up to 10 s for `ffprobe` to tell a wrong password from an unreachable camera | How FARM-FR-004b and FARM-FR-010 are carried out; chosen by the team (A-4) |
| Controller setup network | the saved Wi-Fi is tried again every 5 min, 15 s per attempt, only while no phone is joined to the setup network | How FARM-FR-003b recovers from a router outage; chosen by the team (A-4) |
| Remote Wi-Fi change | 20 s to join the new Wi-Fi, then 5 s to reach the broker over it, else back to the old Wi-Fi | How long a controller tries a Wi-Fi sent remotely before keeping its old one (FARM-FR-003b); chosen by the team (A-4) |
| Firmware flashing and rollout timings | firmware upload and download 2 min; rollout page refreshed every 10 s while a rollout is open; at most 500 controllers per rollout; a controller still `SENT` 2 min after the 30-min confirmation is failed by the minute job; a failed download reported by the controller counts for the pending update only if its command was issued at most 1 s before that update was recorded | How FARM-FR-010 and FARM-FR-013b are carried out; chosen by the team (A-4) |
| Firmware rollout | pauses at the first failed controller | A broken image does not reach the controllers still waiting, mostly the offline ones (FARM-FR-013b); a build is tested in the development environment, never on a farm; chosen by the team (A-4) |
| Configuration mismatch | 3 heartbeats | `CONFIG_MISMATCH` (ENV-FR-027, BR-24) |
| Device not connected after registration | 15 min | Registrant told to check Wi-Fi (FARM-FR-012, BR-27) |
| API rate limit (signed in) | 300 requests/min per account | The overview page calls the API per zone |
| Sign-in and password-reset limit | 10 wrong attempts / 15 min per IP | NFR-10 |
| Token refresh limit | 30/min per IP | Refresh still works when the API quota is used up |
| Account deletion reminder | once, 7 days before the 30-day deadline | AUTH-FR-012 |
| Repeat of an unacknowledged alert | once, 15 min after it was raised (CRITICAL, HIGH); 1 h for `NODE_OFFLINE` | The owner is told again when nobody reacted (ALERT-FR-015) |
| Service limits of the pump and the fan | 500 h (pump) and 2 000 h (fan) of ON time, 100 000 switchings each, since the last service | `MAINTENANCE_DUE` (ALERT-FR-016); to be replaced by the makers' figures of the installed pump, fan and relay |
| Temporary password of an account created by the Administrator | 12 random characters, changed at the first sign-in | AUTH-FR-005c |
| SMTP time-outs of account mails | 10 s each for the connection, the greeting and the socket | An SMTP server that hangs never holds the request that creates an account or an invitation for minutes (SF-03, AUTH-FR-005c, 010) |
| Live-data label on the dashboard | latest reading older than 20 s shows the controller as disconnected | Display only; the device status itself follows BR-10 |
| Zone balance score bands | ≥ 90 / ≥ 80 / ≥ 65 of 100 | Colour and label of the zone comparison card only; no alert depends on them |
| Health-indicator level defaults | in range 90 % / 75 %; air quality 1 h / 4 h; noise 1 / 3 episodes; completeness 80 % of valid samples per source | Daily health status until the Domain Expert sets confirmed levels (BR-28) |
| Rain confounder | ≥ 1 mm in an hour overlapping a session and a noise episode | Avoids `ACTION` on rainy days (BR-30) |
| Actuator current check | learn over 30 s; fault below 50 % (ON) or above 20 % (OFF) of normal for 30 s | `ACTUATOR_FAULT` (BR-32) |
| Current outdoor condition | kept 10 min per coordinates rounded to 2 decimals | The service refreshes its current values every 15 min; many screens and houses of one farm share one call (ANALYTICS-FR-013) |
| Weather fetch | every hour; a request is dropped after 10 s and the next hour fetches the last day again | Weather context (ANALYTICS-FR-013) |
| Rating window | 7 days after the day | Ratings stay close to the observation (EXPERT-FR-012) |
| Evaluation range | up to 366 days per request | Bounds one agreement computation (ANALYTICS-FR-014) |
| Size of the detection test set | at least 200 labelled frames per lighting condition | Enough boxes for Precision and Recall per lighting (NFR-09) |
| Size of one installation | 5 farms, 20 houses, 60 zones, 120 controllers, 20 AI nodes, 50 accounts | Sizing of the staging server and of the NFR-03 load test (A-7) |
| Escalation time (`escalation_min`) | 15 min, from the alert, or for a Work Order from its assignment | First recipient's window before the Farm Owners are told (BR-40); value agreed by the team, not from a field source |
| Recovery verification (`recovery_verify_min`) | 10 min | A repair counts only after the data stay recovered (BR-41) |
| Weather compensation limits | ±10 percentage points; at most 2 h; 0 offline after 2 h | Keeps the forecast a small correction of the fuzzy output (BR-38) |
| Weather compensation rules | At most 10 rules per house; condition entered within 0–50 °C, 0–100 % outdoor humidity, 0.1–50 mm of rain over the next 2 h | Input limits against typing errors (ENV-FR-030), not farming advice |
| Weather compensation computation | Every hour at minute 10; forecast of the next 2 h summarised as the highest temperature, the highest outdoor humidity and the total rain (0.1 mm); an offset is not 0 and lasts 1–120 min; of two rules with the same largest absolute offset the one listed first applies; the last 100 rule changes are kept on the house | How ENV-FR-028 and BR-38 are computed; picked by the team (A-4) |
| Automatic Work Order for offline devices | after 30 min open | A short outage that recovers by itself opens no job (BR-39) |
| On-site photos | JPEG, PNG or WebP, at most 5 MB each; at most 5 per Work Order, 1 per on-site check | Input check; a phone photo fits after the app's compression (ALERT-FR-018, EXPERT-FR-021) |
| Lullaby track upload | `.mp3`, at most 50 MB per file | A swiftlet call of about 50 min at 128 kbps fits; the file is the web copy, the controller plays the one on its memory card (ENV-FR-013c) |
| Gap between two telemetry samples | more than 30 s = connection lost, the interval is not counted | Run hours (ALERT-FR-016) and the energy estimate (BR-45) do not guess what the relay did while the controller was silent |
| Farm overview and house comparison | latest return rate looked up over the last 30 days; comparison period 30 days by default and energy estimate 90 days by default (telemetry kept 90 days, BR-36), both in whole Vietnam days, at most 366 days | Page load stays bounded on a farm with years of counts (ANALYTICS-FR-015…017) |
| Work Order and alert text | title ≤ 200 characters; description and work note ≤ 2,000; reopen note, cancel reason, acknowledgement note, verdict note and on-site check note ≤ 1,000 | Input check; a work note is a short report, not a document (OPS-FR-001, 002, 004) |
| Recommendation expiry and effect window | 7 days; 7 days before against 7 days after acceptance | BR-42 |
| Recommendation rule inputs | A rule holds when every day of its window has a value meeting the condition (a missing day does not hold); value entered within 0–100 % in range, 0–24 h of NH3 or CO2 over the limit, 0–200 % return rate, 0–1000 noise episodes or misting-ineffective alerts a day; source of the rule required (up to 500 characters); Work Order title up to 200 characters; a parameter change is checked against every zone of the house before any zone is changed; the misting-ineffective count of a day not yet assessed is missing, not 0; a recommendation keeps the rule as it was when raised; reject reason up to 1000 characters; rules evaluated right after the daily assessment, expiry and effect checked daily at 06:30; the effect is measured on the 9th day after acceptance, once the 7th day has been recomputed with late data; no minimum number of days with data: a side without any value gives no change and no improvement; a change of 0 is not an improvement | How EXPERT-FR-016, 017 are computed; input limits against typing errors, not farming advice (A-4) |
| Counting schedule and sessions | At most 12 seasonal profiles and 60 temporary windows a house, profile name up to 50 characters; windows are half-open [start, end) in Vietnam time; a 5-minute count belongs to a session when it starts inside the window; the evening check of each house runs within 5 minutes after its due time (15 min after the evening window), at 23:59 at the latest; the last 100 changes of a schedule are kept; an incomplete day keeps its flag in the daily counts and is left out of every average of the return rate (trends, health reports, harvest flock snapshot) and of the environment–return-rate correlation; a 5-minute count arriving late recomputes a computed session only when it starts inside that session's window | VISION-FR-008, 019, 020, BR-21; input limits against typing errors, not farming advice (A-4) |
| Session windows sent to the AI node | The windows of today and the next 6 days (7 days), sent in the AI node's retained configuration when it reconnects, when the ring or the counting schedule changes, and every night at 00:05; a day not sent uses the node's default windows (BR-13) | VISION-FR-019, BR-13; an AI node offline for a week still counts in the right windows (A-4) |
| Session window limits in the mobile app | morning window inside 05:00–07:00, evening window inside 17:00–19:00 | A typing check around the system defaults of BR-13 (VISION-FR-019): the app checks only a time the user has just changed, so windows saved earlier (or on the web) still save; the backend and the web do not check it; chosen by the team (A-4), to be confirmed by the departure and return times seen in the test house |
| Grace before an overdue plan escalates (`maintenance_grace_days`) | 7 days | OPS-FR-006 |
| Reminder of a due or overdue plan (`maintenance_remind_days`) | Every 1 day, at 07:00 | OPS-FR-006; a maintenance task is not urgent, so one reminder a day keeps it visible without flooding (A-4) |
| Photos required to report a preventive Work Order done | At least 1 of the 5 allowed per Work Order, counting the photo of a checklist item | OPS-FR-008; evidence that the work was done on site (A-4) |
| Maintenance plan and checklist text | 1–30 checklist items of at most 200 characters; source of the interval at most 300 characters; plan note, expert comment and checklist item note at most 1,000 characters each | Input check, the same in the applications; enough for a short inspection list (OPS-FR-005, 007) |
| Same period of the previous year | ±30 days | BR-43 |
| Complete harvest cycle | at least 80 % of its days assessed | BR-43 |
| Harvest amounts typed in the mobile app | nest count and weight up to 6 digits before the decimal point; weight up to 2 decimals | A typing check against slips (HARVEST-FR-001): checked while typing only, so a harvest saved earlier with larger figures still saves; the backend accepts at most 100,000 nests and 1,000,000 g a batch (harvest batch limits below), so the typing limit of the application follows them in a later change of the application; chosen by the team (A-4) |
| Season conclusion text | conclusion and recommendations ≤ 2,000 characters each | Input check; a season summary, not a report (EXPERT-FR-020) |
| Account and farm text | farm address ≤ 200 characters; house description ≤ 500; full name ≤ 100; e-mail ≤ 254; phone 8–20 characters of digits, spaces and `+ - ( )`; reason of a device or account action ≤ 500; device activation code ≤ 128; device ID 1–40 characters of letters, digits, `_` and `-`; device token for push ≤ 512; invitation link token ≤ 128; speaker track number 1–255 | Input check; stops a form or a script from storing unbounded text (all of Section 3 forms) |
| Password length | new password 8–72 characters (72 is the limit of the hash, which would cut a longer one silently); the password typed at sign-in ≤ 128 | Input check (AUTH-FR-002, 005c, 010) |
| Harvest batch limits | at most 100,000 nests and 1,000,000 g a batch; at most 5 image links of at most 2,048 characters, `http` or `https` only | Input check against a mistyped digit and against a link that is not a picture (HARVEST-FR-001) |
| Readings of a device | temperature, humidity, light, NH3 and CO2 within the sensor range of the thresholds (humidity up to 101 %, Section 4.4); noise 0–140 dB; a reading outside its range is stored as missing, like a failed sensor, except that light, NH3 and CO2 above their range are kept at its maximum, so that a saturated sensor still raises its alert | A broken sensor cannot store or raise an impossible value (ENV-FR-001, ALERT-FR-012) |
| Diagnostics of a device | RSSI −127…0 dBm; FPS 0–1,000; firmware version ≤ 32 characters, model version ≤ 64; a value of another type is ignored, never rejects the heartbeat | A wrong field cannot make a working device look offline (FARM-FR-006) |
| Alert text of a device | title ≤ 200 characters; event ID ≤ 128; message ≤ 500 characters; picture link `http` or `https` ≤ 2,048; raw message kept only up to 8 KB | Input check on what a controller sends (ALERT-FR-001) |
| Bird counts of a device | at most 1,000,000 a session; confidence 0–1; time not before 01/01/2025 and not more than 5 min after the receiving time, else the receiving time is used | A clock not yet synchronised cannot put a count on the wrong day (VISION-FR-006, 008) |

---

## 5. Non-Functional Requirements

Every NFR has one metric, one threshold and one measurement method. The NFRs committed in the Design Brief (Section 7) each have a test case in Report 5; the others are measured with the method below and reported in the evaluation report.

| ID | Quality attribute | Metric | Threshold | Measurement method |
| --- | --- | --- | --- | --- |
| NFR-01 | Performance – telemetry latency | Time from the controller's publish to the `TELEMETRY_UPDATE` event received by a dashboard client | P95 ≤ 2 s | Script publishes 200 telemetry messages over MQTT on staging with the send time embedded; a Socket.io client records the receive time; P95 computed from the differences |
| NFR-02 | Performance – alert delivery | Time from the alert message on MQTT to (a) the in-app alert event, (b) the push notification, (c) the Telegram message | P95 ≤ 5 s for each channel | 30 injected alerts on staging; in-app time from the Socket.io client, push time from the receive timestamp logged by the mobile app, Telegram time from the message `date` returned by the Bot API |
| NFR-03 | Performance – API response | Response time of the REST API | P95 ≤ 500 ms | k6 load test on staging with 100 concurrent WebSocket clients connected and the device simulator publishing for the size of A-7, 5 minutes on the dashboard, alerts and analytics endpoints |
| NFR-04 | Performance – counting throughput | Frames processed per second by the AI node, against the frame rate of the camera stream it counts on (25 fps as configured, Section 2.5) | Processed rate ≥ stream rate over a whole 90-minute session, so no frame is skipped; NFR-09 is measured at the same stream rate | Pipeline timing log and the reader's skipped-frame counter over one recorded session played at its native rate on the AI-node PC declared in the SDD |
| NFR-05 | Reliability – control cycle | Interval between consecutive control decisions on the controller | 10 s ± 1 s for 100 % of cycles over 1 h | Timestamps of `control_output` in telemetry over a 1-hour run on the prototype |
| NFR-06 | Reliability – offline operation | (a) Control decisions made during an Internet outage; (b) telemetry samples lost after reconnection; (c) device alerts raised during the outage | (a) 100 % of expected cycles; (b) 0 samples lost for an outage of 30 min; (c) every alert delivered once after reconnection | Disconnect the router uplink for 30 min on the prototype while forcing one sensor fault; compare the decision log and the stored samples with the expected 10-second grid, and the stored alerts with the forced fault |
| NFR-07 | Reliability – recovery | Time from power restored (or watchdog reset) to the first heartbeat on the backend; `UNEXPECTED_RESTART` reported with the right reset reason | ≤ 30 s in 10 of 10 trials; alert in 10 of 10 | 10 power cuts and 10 forced hangs on the prototype, timed from the backend heartbeat log |
| NFR-08 | Autonomy | (a) Share of time all relays of a zone are in `AUTO` (ANALYTICS-FR-011); (b) share of time humidity is within `humidity_min`…`humidity_max` (ANALYTICS-FR-008) | (a) ≥ 95 %; (b) ≥ 80 %. Temperature in range is reported without a threshold, because the system has no heating and cools only by ventilation | Continuous run of ≥ 7 days in the test house; values read from the analytics endpoints and checked against the raw logs |
| NFR-09 | Accuracy – bird counting | (a) Detection Precision and Recall on labelled frames, a detection matching a labelled box at IoU ≥ 0.5; (b) count error per direction (entry, exit) per clip against manual counts | (a) Precision ≥ 0.80 and Recall ≥ 0.80; (b) count error ≤ 10 %; each met separately for daylight and low light | Test set from recording days never used for training, validation, model selection, the confidence threshold or the tuning of the ring and the tracker: (a) at least 200 labelled frames per lighting condition; (b) 20 clips of 5 minutes (10 daylight, 10 low light) counted by hand by two members, differences re-checked frame by frame (VISION-FR-016) |
| NFR-10 | Security | (a) Share of non-public endpoints that reject requests without a valid token; (b) password storage; (c) sign-in throttling; (d) device isolation on the broker; (e) exposure of the camera's RTSP port | (a) 100 %; (b) bcrypt cost ≥ 12; (c) the 11th wrong sign-in attempt within 15 min from one IP returns 429; (d) a device credential that publishes or subscribes outside its own device topics is refused in 100 % of attempts, and a revoked credential cannot connect; (e) the forwarded RTSP port of the house answers only the AI node's public IP: 100 % of connection attempts from any other IP fail, while the AI node keeps reading the stream | Automated test enumerating every path of `api-spec.yaml` without a token; unit test on the stored hash; integration test on the sign-in limiter; script on staging that tries another device's topics, and a revoked credential, with one device credential; for (e), a port check and an RTSP open attempt on the house's static IP from a 4G connection and from one other fixed line, both refused, while the AI node reads the stream at the same time |
| NFR-11 | Accuracy – forecast | Mean absolute error of the 60-minute humidity and temperature forecasts (MAE60), against the persistence forecast (last value carried forward) on the same data | MAE60 of the forecast lower than MAE60 of persistence for both humidity and temperature (skill > 0) | Back-test on ≥ 7 days of recorded telemetry, values returned by ANALYTICS-FR-009 and the persistence baseline computed on the same windows |
| NFR-13 | Usability – device setup | Time from powering a new controller to "configuration applied" in the application (FARM-FR-012), and the input it needs | ≤ 10 min in 5 of 5 trials, with two QR scans and only the Wi-Fi password typed | 5 trials on the prototype by people who have not set up a device before, timed from power-on to the confirmation in the application |
| NFR-14 | Accuracy – daily health assessment | Agreement between the evaluation snapshot of each rated day (BR-31) and each assessor's rating; the assessor rates after seeing the status, so the figure is the share of days the people at the house confirm, and the corrected days are listed | Agreement ≥ 70 %, reported with its 95 % confidence interval; linear-weighted Cohen's kappa, Gwet's AC1 and the confusion matrix reported (not pass/fail: when most days are `GOOD`, kappa understates agreement); over ≥ 14 rated days | Field run in the test house; ratings collected through EXPERT-FR-012, mainly the daily ratings of the Farm Technician on site (A-6); computed by ANALYTICS-FR-014; days whose snapshot is `INSUFFICIENT_DATA` reported apart |
| NFR-15 | Performance – routing and verification | (a) Delay between the escalation deadline of an unacknowledged alert and the Farm Owners' notification; (b) delay between the end of `recovery_verify_min` and the Work Order reaching `AWAITING_APPROVAL` | (a) and (b) ≤ 60 s for P95 | 30 alerts and 10 Work Orders injected with the device simulator on staging; times from the backend log and the Socket.io client |
| NFR-16 | Evidence – operations and improvement | MTTA and MTTR per house; on-time maintenance rate; change of the rule's indicator for accepted recommendations; time in range of the zones with and without the weather compensation | Reported with the number of cases (not pass/fail: too few incidents in a short field run to set a threshold) | Field run in the test house over ≥ 14 days (with NFR-14), alternating days with the compensation on and off |

NFR-12 (hardware cost) was removed in 3.0.0: the registration's "Cost-Efficiency" is a design constraint (C-4), not a measured target, and the team's controller board is still being built. Its ID is not reused.

The Design Brief (BM01, section 7) proposes at most six of these NFRs for commitment at Review 2.

---

## 6. Main Entity Lifecycles

Each lifecycle below belongs to an entity of the conceptual model and has a state machine diagram in the SDD (REF-2, Sections 6.1 and 8). Every transition names the FR that triggers it. The transitions of the main entities (alert status and verdict, relay mode, device, device label, configuration sync, review item, proposal, daily health status, assessor rating, health report, Work Order, maintenance plan and recommendation) are each covered by one test case in Report 5, including the rejected ones (Design Brief, Appendix A3). Sections 6.1–6.3, 6.6–6.12, 6.16–6.21, 6.23 and 6.24 belong to the main flows; 6.4, 6.13, 6.14, 6.15 and 6.22 belong to the supporting flows (6.5 is no longer used).

### 6.1 Alert — status

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `ACTIVE` | An incident is detected and no open alert exists for the same type, zone and device | ALERT-FR-001, 008 |
| `ACTIVE` | `ACTIVE` | The same incident occurs again (occurrence count incremented) | ALERT-FR-008 |
| `ACTIVE` | `ACKNOWLEDGED` | Farm Owner, or the Farm Technician of the house, acknowledges with a note | ALERT-FR-009 |
| `ACTIVE`, `ACKNOWLEDGED` | `DISMISSED` | Domain Expert (or the Farm Owner, BR-22) rejects an inferred alert | EXPERT-FR-003 |
| `DISMISSED` | `DISMISSED` | The same incident occurs again: counted, no notification | ALERT-FR-008 |
| `DISMISSED` | `ACTIVE` or `ACKNOWLEDGED` (the status before dismissal) | The verdict is changed to `CONFIRMED`; Farm Owners notified again | EXPERT-FR-003 |
| `ACTIVE`, `ACKNOWLEDGED`, `DISMISSED` | `RESOLVED` | Condition recovers (BR-16), device reconnects, or the farm is deleted | ALERT-FR-008, THREAT-FR-009, FARM-FR-001 |
| `DISMISSED`, `RESOLVED` | — | Acknowledge request rejected (409) | ALERT-FR-009 |
| `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED` | unchanged | `CONFIRMED` verdict on an alert in force, or any verdict on a resolved alert | EXPERT-FR-003 |
| `RESOLVED` | — | A later occurrence creates a new alert | ALERT-FR-008 |

### 6.2 ExpertVerdict (inferred alert types only)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (pending) | `CONFIRMED` / `REJECTED` | Domain Expert records a verdict (the Farm Owner while the farm has no expert, BR-22); `REJECTED` requires a note | EXPERT-FR-003 |
| `CONFIRMED` / `REJECTED` | `REJECTED` / `CONFIRMED` | Domain Expert changes the verdict after reviewing more data; the alert status follows Section 6.1 | EXPERT-FR-003 |
| any | — | Verdict on a non-inferred type rejected (400) | EXPERT-FR-003 |

### 6.3 Controller — relay control mode

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| `AUTO` | `MANUAL` | Farm Owner override applied by the controller | ENV-FR-016, 017 |
| `MANUAL` | `MANUAL` | Another relay of the controller is overridden; this relay keeps its own expiry (BR-20) | ENV-FR-018 |
| `MANUAL` | `AUTO` | This relay's override expires or is cancelled | ENV-FR-018, 019 |
| `AUTO` | `AUTO` | Domain Expert or Administrator override request rejected (403); duration outside BR-08 rejected (422); pump ON without confirmation while a sensor or misting alert is open rejected (409); command older than BR-35 not applied | ENV-FR-016 |

### 6.4 Invitation

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PENDING` | Primary Owner invites a co-owner or a Domain Expert | AUTH-FR-005, EXPERT-FR-001 |
| `PENDING` | `ACCEPTED` | Invitee accepts (an invitee without an account creates it from the invitation link) | AUTH-FR-010 |
| `PENDING` | `DECLINED` | Invitee declines | AUTH-FR-010 |
| `PENDING` | `EXPIRED` | 7 days pass, the farm is deleted, or the inviter's account is deleted | AUTH-FR-010, FARM-FR-001, AUTH-FR-012 |
| `ACCEPTED`, `DECLINED`, `EXPIRED` | — | Accept request rejected (409) | AUTH-FR-010 |

### 6.5 (number not used)

The number is kept so that Sections 6.6–6.17 keep the numbers that code, tests and Report 5 refer to (Section 9, version 3.0.0).

### 6.6 Controller and CameraNode — connection status

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PENDING` | Farm Owner or Farm Technician of the house registers the device from its label | FARM-FR-003, 004 |
| `PENDING` | `ONLINE` | First heartbeat after Wi-Fi provisioning; the backend sends the configuration of the registered zone (controller) or the counting rings (AI node) | FARM-FR-003b, 003c |
| `ONLINE` | `OFFLINE` | No heartbeat within the limit of BR-10 for its kind | FARM-FR-005, THREAT-FR-009, 010 |
| `OFFLINE` | `ONLINE` | Heartbeat received | FARM-FR-005 |
| `PENDING`, `ONLINE`, `OFFLINE` | `DECOMMISSIONED` | Farm Owner or Farm Technician of the house removes or replaces the device; history kept; the label can register it again | FARM-FR-008, BR-26 |
| `DECOMMISSIONED` | `OFFLINE` (had connected) or `PENDING` (never connected) | Farm Owner or Farm Technician of the house restores the removal with a reason within 24 h, while no other device took its place and its ID is not registered again; `ONLINE` again only at its next heartbeat | FARM-FR-008 |

These are the only device states. A device still `PENDING` 15 min after registration stays `PENDING` and its registrant is notified (FARM-FR-012).

### 6.7 Controller — misting protection

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| `IDLE` | `MONITORING` | Misting demand > 0 in automatic mode, or a manual ON override of the pump | THREAT-FR-011 |
| `MONITORING` | `LATCHED` | Humidity below `humidity_min` and no rise of `pump_dry_min_rise_pct` after `pump_dry_on_sec` of accumulated pump ON time; `MISTING_INEFFECTIVE` raised once | THREAT-FR-011 |
| `MONITORING` | `IDLE` | Misting demand returns to 0 (end of the episode) | THREAT-FR-011 |
| `LATCHED` | `IDLE` | Misting demand returns to 0, or the pump switches between automatic and manual mode | THREAT-FR-011, ENV-FR-016 |
| `LATCHED` | `MONITORING` | Retry period elapsed (BR-11) | THREAT-FR-011 |
| `MONITORING`, `LATCHED` | unchanged | Humidity reading invalid: state kept, no time accumulated | THREAT-FR-011, 013 |

While `LATCHED`, automatic misting output is 0; a manual ON override still runs the pump within BR-08 (BR-19).

### 6.8 Controller — noise baseline (per hour of the day)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| `LEARNING` | `READY` | 3,600 samples (one hour at 1 Hz) learned for that hour of the day while the speaker is off | THREAT-FR-007 |
| `READY` | `READY` | Baseline keeps updating while the speaker is off | THREAT-FR-007 |
| any | not evaluated | Speaker playing, or the clock is not synchronised | THREAT-FR-007 |
| not evaluated | `LEARNING` or `READY` (by the samples of that hour) | Speaker off and clock synchronised | THREAT-FR-007 |

`NOISE_ANOMALY` is evaluated only for an hour in `READY`.

### 6.9 HealthReport (house; daily, weekly, monthly)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `GENERATED` | Daily, weekly or monthly job (BR-33), or a request for a custom period | EXPERT-FR-005 |
| `GENERATED` | `CONCLUDED` | Domain Expert writes a conclusion; Farm Owners notified | EXPERT-FR-006 |
| `CONCLUDED` | `CONCLUDED` | The author edits the conclusion (edit time stored); another expert is rejected with 403 | EXPERT-FR-006 |

### 6.10 ReviewItem (farm with a Domain Expert)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PENDING_REVIEW` | Farm Owner on a farm with an expert changes thresholds, fuzzy coefficients or detection parameters of a zone, the return-rate drop, health-indicator levels or counting schedule of a house, or the counting ring of a camera | EXPERT-FR-010, BR-22 |
| `PENDING_REVIEW` | `PENDING_REVIEW` | Farm Owner changes the same zone, house or camera and parameter group again; original old values kept | EXPERT-FR-010 |
| `PENDING_REVIEW` | `ACCEPTED` | Expert accepts | EXPERT-FR-010 |
| `PENDING_REVIEW` | `REVERTED` | Expert reverts; original values restored and sent to the devices (counting rings drawn on a camera that had none: back to the default ring) | EXPERT-FR-010 |
| `PENDING_REVIEW` | `ADJUSTED` | Expert saves new values for the same group | EXPERT-FR-010, 004 |
| `ACCEPTED`, `REVERTED`, `ADJUSTED` | — | Further review actions rejected (409) | EXPERT-FR-010 |

### 6.11 CoefficientProposal (farm with a Domain Expert)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PROPOSED` | Farm Owner submits a system suggestion | EXPERT-FR-011 |
| `PROPOSED` | `APPROVED` | Expert approves; coefficients applied | EXPERT-FR-011 |
| `PROPOSED` | `REJECTED` | Expert rejects with a note | EXPERT-FR-011 |
| `PROPOSED` | `SUPERSEDED` | A newer proposal for the zone, or any edit of its coefficients | EXPERT-FR-011 |
| `APPROVED`, `REJECTED`, `SUPERSEDED` | — | Further actions rejected (409) | EXPERT-FR-011 |

### 6.12 Controller — configuration sync

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PENDING` | Controller registered to a zone; the zone configuration is sent | FARM-FR-012, ENV-FR-027 |
| `APPLIED` | `PENDING` | A new configuration version of the zone is saved | ENV-FR-027 |
| `PENDING` | `APPLIED` | Heartbeat reports the new version | ENV-FR-027 |
| `PENDING` | `MISMATCH` | Online and still reporting the old version after BR-24; `CONFIG_MISMATCH` raised | ENV-FR-027 |
| `MISMATCH` | `APPLIED` | Heartbeat reports the new version; alert resolved | ENV-FR-027 |
| any | `UNKNOWN` | Firmware does not report a configuration version | ENV-FR-027 |
| `UNKNOWN` | `APPLIED` | Heartbeat reports the current version (firmware updated) | ENV-FR-027 |
| `UNKNOWN` | `PENDING` | Heartbeat reports an older version | ENV-FR-027 |

---

### 6.13 HarvestBatch

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `DRAFT` | A Farm Technician enters a harvest; snapshots and trace code attached | HARVEST-FR-001…004 |
| (new) | `CONFIRMED` | The Farm Owner enters a harvest; it is confirmed at once and closes the cycle of the zone | HARVEST-FR-001, 006, 007 |
| `DRAFT` | `DRAFT` | Its author or a Farm Owner edits it | HARVEST-FR-005 |
| `DRAFT` | `CONFIRMED` | The Farm Owner confirms it; the cycle of the zone closes | HARVEST-FR-006, 007 |
| `CONFIRMED` | `CONFIRMED` | The Farm Owner corrects it; the cycle figures are recomputed | HARVEST-FR-005, 007 |
| `DRAFT`, `CONFIRMED` | deleted | The Farm Owner soft-deletes it (a technician only their own `DRAFT`); kept in the database, hidden from lists, its cycle merged with the next one | HARVEST-FR-005 |
| any | — | Domain Expert edit or delete rejected (403); confirming a confirmed batch rejected (409) | HARVEST-FR-005, 006 |

### 6.14 User

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `ACTIVE` | Farm Owner account created by the Administrator (temporary password), or account created from an invitation link | AUTH-FR-005c, 010 |
| `ACTIVE` | `LOCKED` | Administrator locks with a reason; valid tokens stop working | AUTH-FR-011 |
| `LOCKED` | `ACTIVE` | Administrator unlocks | AUTH-FR-011 |
| `ACTIVE` | `DELETION_REQUESTED` | User requests deletion of the account and personal data | AUTH-FR-012 |
| `DELETION_REQUESTED` | `ACTIVE` | User cancels, or Administrator rejects with a reason | AUTH-FR-012 |
| `DELETION_REQUESTED` | `DELETED` | Administrator completes the request: ownership passed on or farm soft-deleted, personal data anonymised | AUTH-FR-012 |
| `DELETED` | — | Lock or unlock rejected (409) | AUTH-FR-011, 012 |

### 6.15 Controller — firmware update

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| `NONE` | `PENDING` | Administrator sends an OTA command to an online controller with firmware ≥ 1.4.0 | FARM-FR-013 |
| `PENDING` | `NONE` | A heartbeat reports the requested version (update confirmed) | FARM-FR-013 |
| `PENDING` | `FAILED` | No confirmation within 30 min (the controller discarded a bad image or rolled back) | FARM-FR-013 |
| `FAILED` | `PENDING` | Administrator sends the OTA command again, or the Farm Owner or the Farm Technician of the house sends the same update again | FARM-FR-013 |
| any | — | OTA to a device that is not online, or with firmware older than 1.4.0, rejected (409 / 501) | FARM-FR-013 |
| `NONE` | `PENDING` | A rollout reaches the controller: at once when it is online, else at its first heartbeat after reconnecting | FARM-FR-013b |

A rollout (FARM-FR-013b) is `ACTIVE` when created, `PAUSED` by the Administrator or by itself when one of its controllers ends `FAILED`, `ACTIVE` again when resumed, or when a failed controller is retried after a pause of its own; `CANCELLED` by the Administrator, the controllers still waiting being dropped; and `COMPLETED` when no controller is waiting or updating.
### 6.16 DeviceStockItem — label

The state is derived from the stock entry and the device record; it is not a stored field.

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `IN_STOCK` | Administrator adds the device; label issued | FARM-FR-010 |
| `IN_STOCK` | `IN_SERVICE` | Device registered from its label | FARM-FR-003, 004 |
| `IN_SERVICE` | `RELEASED` | Device removed or replaced | FARM-FR-008 |
| `RELEASED` | `IN_SERVICE` | Device registered again from its label | BR-26 |
| `IN_STOCK`, `RELEASED` | same state | Administrator re-issues the key; the earlier label is rejected | FARM-FR-010, BR-26 |
| `IN_STOCK`, `RELEASED` | `REVOKED` | Administrator revokes the entry (lost, faulty); it can no longer be registered | FARM-FR-010 |

### 6.17 DailyHealthStatus (per house and day)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `COMPUTED` | Daily assessment after the return-rate check | ANALYTICS-FR-012 |
| `COMPUTED` | `COMPUTED` | Buffered data, a late count or a later verdict on an inferred alert of the day arrives; the current status is recomputed, while every evaluation snapshot stays unchanged | ANALYTICS-FR-012, BR-31 |

The day itself has no rating state: ratings are per assessor (Section 6.18). `INSUFFICIENT_DATA` is a value of the status, not a state: such a day can still be rated.

### 6.18 DailyRating (per Farm Technician or Farm Owner, house and day)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `PENDING` | The day is computed; one pending rating for each Farm Technician assigned to the house and each Farm Owner (who skips the days not spent at the house); the status is shown to them (BR-31) | EXPERT-FR-012 |
| `PENDING` | `RATED` | The assessor gives a status after seeing the system's; the rating and its evaluation snapshot are stored together | EXPERT-FR-012, BR-31 |
| `PENDING` | `SKIPPED` | The assessor skips; no rating counts for NFR-14 | EXPERT-FR-012, BR-31 |
| `PENDING` | `EXPIRED` | 7 days pass without a rating; nothing counts for NFR-14 | EXPERT-FR-012 |
| `RATED` | `RATED` | The assessor adds a note; the rating is unchanged | EXPERT-FR-012 |
| `RATED`, `SKIPPED`, `EXPIRED` | — | A new or changed rating is rejected (409) | EXPERT-FR-012, BR-31 |

The state is derived from the day's stored ratings and its date; it is not a separate stored field.

### 6.19 WorkOrder

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `OPEN` | An alert that needs a visit (BR-39), a confirmed inferred alert, a due maintenance plan, an accepted recommendation, a checklist defect, or the Farm Owner by hand; assigned to the house's technician | OPS-FR-001, 006, 007, EXPERT-FR-018 |
| `OPEN` | `IN_PROGRESS` | The Farm Technician starts it; a technician who is not its assignee, or one who starts a Work Order assigned to no one, becomes the assignee and the previous assignee is notified | OPS-FR-002 |
| `OPEN` | `CLOSED` | Its alert recovers and stays recovered for `recovery_verify_min` before the work starts; result "self-recovered". Not when its device was removed, replaced or moved while it was open: the alert was closed by that, not by the data | OPS-FR-003, FARM-FR-007b, 008 |
| `IN_PROGRESS` | `VERIFYING` | The technician marks it done with the work, cause and photos; a technician who is not its assignee becomes the assignee | OPS-FR-002, ALERT-FR-018 |
| `VERIFYING` | `AWAITING_APPROVAL` | The condition stays recovered for `recovery_verify_min`, or no data can show the recovery (also when its device was removed, replaced or moved) and the Work Order is marked as not verified (BR-41) | OPS-FR-003 |
| `VERIFYING` | `IN_PROGRESS` | The condition comes back during verification; the technician is notified | OPS-FR-003 |
| `AWAITING_APPROVAL` | `CLOSED` | The Farm Owner approves; its alert is resolved; MTTR recorded | OPS-FR-004, 009 |
| `AWAITING_APPROVAL` | `IN_PROGRESS` | The Farm Owner reopens it with a note | OPS-FR-004 |
| `AWAITING_APPROVAL` | `IN_PROGRESS` | The incident comes back before approval; the technician and the Farm Owners are notified | OPS-FR-003 |
| `OPEN`, `IN_PROGRESS`, `VERIFYING` | `CANCELLED` | The Farm Owner cancels it with a reason (from `VERIFYING` when the condition cannot recover in a way the system measures); a preventive Work Order is not cancelled on its own: retiring its plan cancels it (Section 6.20) | OPS-FR-004, 005 |
| `OPEN`, `IN_PROGRESS`, `VERIFYING` | `CANCELLED` | The inferred alert whose "needs a visit" verdict opened it is rejected (by the Domain Expert, or the Farm Owner on a farm without one); the holder is notified. A Work Order of that alert opened otherwise (on-site check, by hand) or awaiting approval stays open with the rejection in its history, and its holder and the Farm Owners are notified | EXPERT-FR-003, OPS-FR-001 |
| `OPEN`, `IN_PROGRESS`, `VERIFYING`, `AWAITING_APPROVAL` | `CANCELLED` | Its house or zone is deleted: there is no place left to work, verify or approve; the assignee is notified | FARM-FR-002 |
| `OPEN` | same | Not started within `escalation_min` of its assignment: escalated to the Farm Owners once (BR-40) | OPS-FR-004, 006 |
| `OPEN`, `IN_PROGRESS` | same | Reassigned by the Farm Owner; a technician removed from the house or the farm leaves it to the Farm Owners (AUTH-FR-005) | OPS-FR-004, AUTH-FR-005 |

### 6.20 MaintenancePlan — due cycle

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `SCHEDULED` | The Farm Owner defines the plan; its first due point is computed | OPS-FR-005 |
| `SCHEDULED` | `DUE` | The run hours, switch count or date reach the due point; `MAINTENANCE_DUE` and a preventive Work Order are raised | OPS-FR-006, ALERT-FR-016 |
| `DUE` | `OVERDUE` | Still due after `maintenance_grace_days`; the Farm Owners are notified and reminded every day until the maintenance is recorded | OPS-FR-006 |
| `DUE`, `OVERDUE` | `SCHEDULED` | The maintenance is recorded; the counter resets and the next due point is computed | OPS-FR-008 |
| any | `RETIRED` | The Farm Owner deletes the plan | OPS-FR-005 |

### 6.21 Recommendation

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `OPEN` | An active rule holds for a house and no recommendation of that rule is open there | EXPERT-FR-017 |
| `OPEN` | `ACCEPTED` | The Farm Owner accepts; a Work Order or a proposed parameter change is created | EXPERT-FR-018 |
| `OPEN` | `REJECTED` | The Farm Owner rejects it with a reason | EXPERT-FR-018 |
| `OPEN` | `EXPIRED` | 7 days pass without a decision | EXPERT-FR-017 |
| `ACCEPTED` | `MEASURED` | 7 days after the acceptance the effect is computed (BR-42) | EXPERT-FR-019 |
| `REJECTED`, `EXPIRED`, `MEASURED` | — | Final; the rule's statistics include it | EXPERT-FR-019 |

### 6.22 HarvestCycle (per zone)

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `OPEN` | The first controller of the zone is registered, or the previous cycle closes | HARVEST-FR-007 |
| `OPEN` | `CLOSED` | A harvest of the zone is confirmed; yield, comparisons and health of the cycle computed | HARVEST-FR-006, 007 |
| `CLOSED` | `CLOSED` | Its closing harvest is corrected; figures recomputed | HARVEST-FR-005, 007 |
| `CLOSED` | `CONCLUDED` | The Domain Expert writes the season conclusion | EXPERT-FR-020 |
| `CONCLUDED` | `CONCLUDED` | The expert edits the conclusion | EXPERT-FR-020 |

### 6.23 ConfigurationProfile

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `DRAFT` | The Domain Expert or a Farm Owner creates a profile with values in range (a Farm Owner's draft notifies the experts) | EXPERT-FR-014, BR-22 |
| `DRAFT` | `DRAFT` | The expert or a Farm Owner edits it (a Farm Owner's edit notifies the experts; an edit after approval is rejected with 409) | EXPERT-FR-014, BR-22 |
| `DRAFT` | `APPROVED` | The expert approves it | EXPERT-FR-014 |
| `APPROVED` | `APPROVED` | The Farm Owner applies it to houses; each zone gets a new configuration version | EXPERT-FR-015 |
| `APPROVED` | `ARCHIVED` | The expert archives it; applying it is then rejected (409) | EXPERT-FR-014, 015 |

### 6.24 Controller — weather compensation

| From | To | Trigger | FR |
| --- | --- | --- | --- |
| (new) | `NONE` | The controller starts; offset 0 | ENV-FR-029 |
| `NONE` | `ACTIVE` | A non-zero offset arrives with a future expiry | ENV-FR-028, 029 |
| `ACTIVE` | `ACTIVE` | A newer offset replaces it | ENV-FR-028 |
| `ACTIVE` | `NONE` | The expiry passes, an offset 0 arrives, or the broker is unreachable for 2 h (BR-38) | ENV-FR-029 |

## 7. Traceability

### 7.1 Registration Form → Requirements

| Registration item (form v3) | Requirements |
| --- | --- |
| C.1 Sensing & Telemetry | ENV-FR-001, 002, 004, 005, 014, 022, 024, ANALYTICS-FR-013 |
| C.1 Closed-Loop Control | ENV-FR-010, 011, 013b, 013c, 015, 021, 027, 028, 029, BR-38 |
| C.1 Self-Protection & Self-Diagnosis | THREAT-FR-005, 006, 007, 009, 010, 011, 012, 013, 014, ENV-FR-025, ALERT-FR-010 |
| C.1 Forecasting & Tuning Suggestion | ANALYTICS-FR-008, 009, 010, ALERT-FR-011 |
| C.1 Bird Counting | VISION-FR-001…011, 014, 016, 017, THREAT-FR-010, VISION-FR-019, 020, FARM-FR-004, ANALYTICS-FR-002 |
| C.1 Alert Routing & Work Orders | ALERT-FR-001, 008, 015, 017, 018, OPS-FR-001…004, 009, BR-39…41 |
| C.1 Preventive Maintenance & Recommendations | OPS-FR-005…008, ALERT-FR-016, EXPERT-FR-016…019, BR-42, 45 |
| C.1 Health Assessment & Analytics | ALERT-FR-014, ANALYTICS-FR-012, 013, 015, 016, 017, EXPERT-FR-005, 013, HARVEST-FR-007, BR-44, 46 |
| C.2 Farm, House & Team Management | FARM-FR-001, 002, 005, 006, 014, 015, AUTH-FR-005, 013, 014 |
| C.2 Device Setup | FARM-FR-003, 003b, 003c, 004b, 007, 007b, 008, 011, 012, ENV-FR-027, NFR-13 |
| C.2 Real-Time Monitoring & Farm Overview | ENV-FR-005, 015, ANALYTICS-FR-001, 005, 015, 016 |
| C.2 Flock Monitoring & Live View | ANALYTICS-FR-002, 003, VISION-FR-010, 012, 013, 014 |
| C.2 Alerts & Work Orders | ALERT-FR-002, 005, 006, 007, 009, 012, 013, 015, 017, OPS-FR-001, 004 |
| C.2 Maintenance Planning | OPS-FR-005, 006, 009 |
| C.2 Recommendations & Configuration | EXPERT-FR-015, 018, ENV-FR-006, 009, 020, 021, EXPERT-FR-010 |
| C.2 Daily Health, Reports & Harvest Seasons | ANALYTICS-FR-004, 012, EXPERT-FR-005, 012, 013, HARVEST-FR-005…007 |
| C.2 Manual Override | ENV-FR-016…019, ANALYTICS-FR-011 |
| C.3 Farm Technician – Alerts First | ALERT-FR-009, 017, 018, EXPERT-FR-021 |
| C.3 Farm Technician – Work Orders | OPS-FR-002, 003 |
| C.3 Farm Technician – Inspection & Calibration | OPS-FR-007, 008 |
| C.3 Farm Technician – On-Site Operation | ENV-FR-016, FARM-FR-005, 006, 013, 015 |
| C.3 Farm Technician – Rating & Harvest Entry | EXPERT-FR-012, BR-31, HARVEST-FR-001…004 |
| C.4 Review | EXPERT-FR-002, 005 |
| C.4 Validation | EXPERT-FR-003, 007, 021, THREAT-FR-007, ALERT-FR-014 |
| C.4 Tuning & Profiles | EXPERT-FR-004, 008, 014, VISION-FR-018, 019, ENV-FR-006, 009, 020, 021, 026, 030, EXPERT-FR-010, 011, FARM-FR-014 |
| C.4 Recommendation Rules | EXPERT-FR-016, 019 |
| C.4 Disagreement Review & Conclusions | EXPERT-FR-006, 020, 022 |
| C.5 Administrator | FARM-FR-006, 009, 010, 013, 013b, AUTH-FR-002, 003, 004, 005c, 007, 009, 010, 011, 012, ENV-FR-007, SYSTEM-FR-001, 002, 003 |
| B. Installation boundary: one owner, no public sign-up (BM03 row 10) | Section 1.2, A-7, AUTH-FR-005c, 010, Section 8 |
| D. Flows 1–8 | MF-01…08 (Section 2.2); supporting flows SF-01…06 |
| D. Maintenance inside the owner's organisation (BM03 row 9) | OPS-FR-001…009, Section 8 |
| Section 4 (no bypass switch, BM03 row 6) | Section 8; the house's own switches stay outside the system (Section 8.1) |
| Section 4 (infrared night vision) | VISION-FR-007, 016 |
| Section 4 (load-current sensing, run hours) | THREAT-FR-014, BR-32, 45, OPS-FR-006 |
| Section 4 (23) Device simulator | SYSTEM-FR-004, NFR-03 |
| E. Reliability & Offline Resiliency | NFR-05, 06, 07 |
| E. Performance | NFR-01, 02, 03, 05, 15 |
| E. Autonomy | NFR-08, 16 |
| E. Accuracy & Evidence | NFR-04, 09, 11, 14, 16, ANALYTICS-FR-014 |
| E. Cost-Efficiency | Constraint C-4 (no measured NFR) |
| (added) Security and usability of device setup | NFR-10, 13 |
| 3.2 a) Weather API | ANALYTICS-FR-013, ENV-FR-028, C-6 |
| 3.2 b) Evaluation report | ANALYTICS-FR-008, 011, 014, VISION-FR-016, OPS-FR-009, EXPERT-FR-019, NFR-01…09, 14, 16 |

### 7.2 Requirement → Main Flow

The FR column of the table in Section 2.2 gives the flow of each requirement. Every Mandatory FR belongs to at least one main or supporting flow.

### 7.3 Requirement → Test

Report 5 maps the committed items of the Design Brief to test cases: the mandatory features (each feature lists its FRs in Report 5, Section 4.1), the main workflows, the transitions of the main entities and the committed NFRs. FRs outside the mandatory features are covered by the automated suites but are not part of the commitment.

---

## 8. Out of Scope

| Item | Reason |
| --- | --- |
| Predator detection by camera (rats, snakes, owls) | Removed after Review 1; the entrance camera does not see inside the house and vision is limited to one class (`swiftlet`); the Farm Technician records signs of rats or snakes in the inspection checklist (OPS-FR-007) |
| Bird-call classification and audio recording | The noise sensor gives a level in dB only (C-3) |
| Heating and light actuators | No heating or light-control equipment in the prototype; low temperature and excess light raise alerts only (BR-03, BR-04) |
| Automatic ventilation driven by NH3 or CO2 | No established limits for swiftlet houses (C-2) |
| Zalo and SMS notifications | Replaced by mobile push and a Telegram bot (ALERT-FR-002, 013) |
| Online trading of nests, marketplace, buyer role, public trace page, stock of finished nests, prices | Removed after Review 1; harvests are recorded and assessed per cycle only (SF-06) |
| Sign-in with Google, two-factor authentication | Not in the registration form |
| Public sign-up, accounts of owners outside the installation, operation for several unrelated owners on one installation | One installation serves one owner (Section 1.2, BM03 row 10); that owner's co-owners and Domain Expert join by invitation |
| Heatmaps of flight paths | Not in the registration form; the tracks exist but no source links a path pattern to the flock's state |
| Bypass switches at the cabinet (registration form v2, section 4 and Flow 9; former ENV-FR-023) | The test house is borrowed and its electrical installation cannot be modified; it already has its own switches, which stay outside the system (Section 8.1) |
| Driving the fan from outdoor weather | Needs a practitioner-confirmed rule and a measurement at the house; the weather only shifts misting within BR-38 (C-6), and the fan follows the measured temperature |
| Automatic session windows from weather data | Weather is a regional estimate used as context only (C-6); bad-weather days are handled by temporary windows set by the Domain Expert (VISION-FR-019) |
| Camera image settings (brightness, infrared, WDR) in the application, PTZ, two-way audio, cloud video storage | The model is trained on one fixed image setup, so camera settings stay locked in the vendor's app; recording of past events is deferred (the camera's own memory card records continuously) |
| Publication to the App Store or Google Play | The mobile app is distributed as an internal build |
| External technical service providers, routing by region, job queues, chat, contracts and service-level agreements with third parties; farms created or managed by the Administrator on behalf of owners | Removed after Review 1 (BM03 row 9): they serve a service company with many customers. Work Orders stay inside the owner's organisation, and their response targets are internal goals (BR-40) |
| Timekeeping and payroll of Farm Technicians | Human-resources administration, not the operation of the houses |
| Disease diagnosis or identification of individual birds; an exact count of the birds inside the house | The entrance camera gives movements at the hole only; "health" is at the level of the house and the flock, and the flock size is a relative indicator (ANALYTICS-FR-002) |
| Yield prediction by machine learning | Too few harvest seasons of data; harvest cycles show relations, not predictions (BR-43) |
| Commercial production operation (99.9 % uptime, 24/7 on-call) | NFR targets are for the prototype and staging environment |

### 8.1 Known Limitations

| Limitation | Effect | Handling |
| --- | --- | --- |
| The controller has no battery-backed clock | After a power loss while the Internet is down, the speaker keeps its current state instead of following the schedule, and abnormal noise is not evaluated, until the clock is synchronised again | Control of misting and fan does not depend on the clock and continues (ENV-FR-014) |
| The controller has no clock until NTP answers | A relay command received before the first synchronisation cannot be checked against BR-35 and is not applied, because a persistent session can deliver an old command right after a restart; audio and restart commands are applied, so that the device can still be recovered remotely | The window lasts seconds after a connection; the Farm Owner sends the command again, and the house's own switches stay available |
| When the controller fails, its relays release and the pump and fan stop | Misting and ventilation stop until someone acts; the system cannot run the loads without the controller | The house keeps its own switches, which the system never rewires (Section 8.1): the farmer runs the house's pump and fan with them, and the controller only drives the team's own 5 V misting unit and 12 V fan (Report 4, D11), so a failed controller never blocks the house's equipment; `NODE_OFFLINE` and THREAT-FR-014 tell the Farm Owner that the loads are not driven |
| Actuator current is compared with a level learned at installation | A load replaced by one of a different power raises a false `ACTUATOR_FAULT` until the level is learned again; the speaker has no current sensing | The level is learned again after a replacement or on request (THREAT-FR-014) |
| The AI node reads the camera over the Internet | An outage of the house's line or of the AI node's line, or lost frames on the way, can miss birds or part of a session | The session is marked incomplete and left out of the return-rate comparison (VISION-FR-020); counts read over the Internet are compared with the same clip read locally before the field run (Report 4, D5) |
| The camera's RTSP port is forwarded on the house modem | The camera can be reached from the Internet through that port; if the AI node moves to another line, its public IP changes and the modem rule must follow, or counting stops | The house's static IP plan allows a source-IP rule on the modem: only the AI node's static public IP reaches the port (NFR-10 e); strong camera password kept only on the AI node; the rule is checked again whenever the AI node's line changes. RTSP itself is not encrypted, so the video and the camera login can be read on the path between the two lines: accepted for the prototype, RTSPS or a VPN between the two modems when available |
| The daily health status is an indicator, not a diagnosis | No source links a status to a disease or cause; the levels are defaults until practitioners confirm them | Every status shows its reasons and evidence; the expert concludes (EXPERT-FR-006); agreement is measured (NFR-14) |
| Weather values are a regional model estimate | Rain or heat at the house may differ from the grid value | Used as context and for a small, expiring misting offset approved by the expert (C-6, BR-38); its effect is measured on days with and without it (NFR-16) |
| The energy indicator is an estimate | It assumes the supply voltage of each load and integrates the measured current; it is not a meter reading | Named "estimated" wherever shown (BR-45, A-9) |
| Several houses are demonstrated with simulated devices | The farm overview and the house comparison need more houses than the one borrowed house | Simulated devices are flagged and marked on every screen (SYSTEM-FR-004) |
| The controller cannot tell which floor it is on | Floors of a house share one Wi-Fi network and are too close for placement by radio signal | The floor is chosen by scanning the code fixed on it (FARM-FR-007, 011), and the application confirms that the zone's configuration is applied (FARM-FR-012) |
| Whoever holds the label can register a device that is not in service | A label lost before installation, or kept after a removal, lets someone else register the device | The Administrator re-issues the key when a label is lost or exposed (FARM-FR-010); a device in service is never taken over (BR-26) |
| One sensor measures the noise level, and the speaker plays in the morning and evening (BR-07) | Abnormal noise is not evaluated while the speaker plays, which covers part of the counting sessions | The bird counts of those hours are the evidence; the speaker schedule can leave short silent periods if the expert asks for noise checks then |
| The controller's checks are software checks (C-7) | A dry-run, a stuck motor or a short circuit is reported, not prevented | The house's breaker, thermal relay and float switch protect the loads; a manual pump ON is limited to 30 min and needs a confirmation while a sensor or misting alert is open (BR-08, ENV-FR-016) |
| Automatic session windows from weather data are not provided | Bad-weather days need a temporary window set by the expert (VISION-FR-019) | Rain in a session window is named in the day's status (BR-30) |

---

## 9. Revision History

| Version | Date | Change |
| --- | --- | --- |
| 4.2.55 | 05/12/2026 | FARM-FR-013: the screens show the stage and percent of a running firmware update |
| 4.2.54 | 05/12/2026 | FARM-FR-013, 013b: a controller that cannot download an update reports the reason, which is recorded at once instead of after 30 min; a cancelled rollout is no longer offered to be sent again; Section 4.5: the 1 s match between a reported failure and the pending update |
| 4.2.53 | 05/12/2026 | Section 4.5: time after which the AI node restarts a stuck video sender (VISION-FR-013) |
| 4.2.52 | 04/12/2026 | VISION-FR-004, Section 1 and the context diagram: every moving object is tracked and YOLO confirms the swiftlets, YOLO + ByteTrack kept as a fallback mode; Section 4.5: constants of the motion tracking |
| 4.2.51 | 03/12/2026 | Section 4.5: size, frame rate and bit rate of the live stream sent by the AI node (VISION-FR-013) |
| 4.2.50 | 02/12/2026 | Section 4.5: lullaby track upload limited to 50 MB (was 10 MB in the code), so a swiftlet call of about 50 min fits (ENV-FR-013c) |
| 4.2.49 | 01/12/2026 | THREAT-FR-013: `SENSOR_FAULT` and `RS485_BUS_FAILURE` name the sensors that did not answer |
| 4.2.48 | 01/12/2026 | FARM-FR-013b: a rollout goes for real to every chosen controller at once; no test controllers on farms, a build is tested in the development environment before upload (Section 4.5) |
| 4.2.47 | 01/12/2026 | FARM-FR-013, 013b: every member of a controller (owners, Domain Expert, Farm Technicians of the house) is told when a firmware update is sent and when it is not confirmed within 30 min; the Farm Owner or the Farm Technician of the house may send the same failed update again |
| 4.2.46 | 30/11/2026 | FARM-FR-003b: the web device screen sends a new Wi-Fi to an online controller, which keeps its old Wi-Fi when it cannot reach the broker over the new one (Section 4.5) |
| 4.2.45 | 30/11/2026 | FARM-FR-003b: a controller on its setup network retries the saved Wi-Fi every 5 min (Section 4.5), and the device screens guide Wi-Fi setup again after the house changes its Wi-Fi |
| 4.2.44 | 30/11/2026 | AUTH-FR-013: inviting a Farm Technician from a house assigns that house on acceptance, as primary technician when the house has none |
| 4.2.43 | 30/11/2026 | AUTH-FR-010: an invitee who already has an account also receives the invitation as an in-app notification to accept or decline it |
| 4.2.42 | 30/11/2026 | FARM-FR-001, 002: deleting a farm, house or zone removes the in-app notifications about it from every inbox, and its alerts, Work Orders and expert queue items leave the farm's lists |
| 4.2.41 | 30/11/2026 | BR-16: `SENSOR_FAULT` and `RS485_BUS_FAILURE` resolve once every sensor reading has been present for `recovery_verify_min`; FARM-FR-006: the heartbeat tells whether the speaker module answers (firmware 2.4.2) |
| 4.2.40 | 30/11/2026 | FARM-FR-010: the stock screen writes the latest firmware and the device identity in one step, erasing what the controller stored (Wi-Fi is entered later in access-point mode); the flashing-station waits leave §4.5 |
| 4.2.39 | 29/11/2026 | ENV-FR-016: a Farm Technician's manual override and its early end are notified in the app to the Farm Owners, like its other device actions |
| 4.2.38 | 29/11/2026 | ENV-FR-019 names the end reasons the system stores (`EXPIRED`, `CLEARED_EARLY`, `REPLACED`) instead of `CANCELLED` |
| 4.2.37 | 29/11/2026 | Section 6.19: a Work Order whose device is removed, replaced or moved while open no longer closes as self-recovered and is verified on site; rejecting an inferred alert cancels the Work Order its "needs a visit" verdict opened; a technician who starts or completes another's or an unassigned Work Order becomes its assignee (OPS-FR-002) (PR #301) |
| 4.2.36 | 28/11/2026 | FARM-FR-005, 006: the Farm Technician of the assigned houses is an actor, as the permission row of Section 2.4 already says; FARM-FR-015 (new): each device shows its open device alerts and Work Orders and what to do for its state, and a restart that cannot be sent says why instead of disappearing; SF-02 and the registration traceability follow (plan `docs/reports/todo-device-pages-by-role-1128.md`, gap G-36) |
| 4.2.34 | 28/11/2026 | VISION-FR-014: the counting rings are no longer drawn on the published stream, only the boxes with track IDs and the day's total; the rings keep counting and can be shown on the local preview |
| 4.2.33 | 28/11/2026 | EXPERT-FR-009, 010: a save that changes no value (a reset while the values are the defaults, a save of the same values) is not recorded, sent, notified or reviewed |
| 4.2.32 | 28/11/2026 | ANALYTICS-FR-013: the current outdoor condition (sunny, cloudy, rain…) of the farm is shown to the people who see the house; Section 4.5 keeps it 10 min |
| 4.2.30 | 28/11/2026 | Input limits of text, passwords, harvests, device readings, alerts and bird counts in Section 4.5 (audit of validation, `docs/reports/todo-validation-audit-1128.md`) |
| 4.2.29 | 27/11/2026 | §4.5 adds two typing checks of the mobile app (A-4): the session window limits (morning 05:00–07:00, evening 17:00–19:00) around BR-13, checked on an edited time only, and the 6-digit harvest amounts (HARVEST-FR-001), checked while typing only; neither is checked by the backend or the web |
| 4.2.28 | 27/11/2026 | BR-36 lists the Work Orders with their photos, maintenance plans and records and recommendations among the data kept for the life of the installation, as the code does; the privacy policy (version 1.2) is rewritten from the permissions of Section 2.4, the retention of BR-36 and the services the system uses |
| 4.2.27 | 27/11/2026 | OPS-FR-006: a due plan is reminded every day at 07:00 (the technician of its Work Order, and the Farm Owners once it is overdue) until the maintenance is recorded, instead of one notice after 7 days; OPS-FR-008: a preventive Work Order needs at least one photo to be reported done; §4.5 constants `maintenance_remind_days` and the photo minimum; Section 6.19 state row |
| 4.2.26 | 26/11/2026 | Farm Technician sets up devices: SF-01, FARM-FR-003, 003b, 004, 007, 007b, 008 and 012 are open to the Farm Technician of the assigned houses (403 elsewhere, audited and notified to the Farm Owners), §2.3 and §2.4 role rows, permission row, §3.12 and Section 6.6 triggers; the camera address (FARM-FR-004b), floor codes (FARM-FR-011) and houses and zones (FARM-FR-002) stay with the Farm Owner; BM03 row 21 |
| 4.2.25 | 25/11/2026 | FARM-FR-004b: the Farm Owner enters the IP camera address on the web, stored encrypted, fetched by the AI node with its own login, camera status shown; FARM-FR-004 registration takes no address; FARM-FR-010: AI node setup code; §2.4 permission row; camera setup constants in §4.5; C.2 traceability |
| 4.2.24 | 24/11/2026 | FARM-FR-013b: firmware rollout from the catalog to chosen controllers, test controllers first, offline controllers updated when they reconnect, pause at the first failure; FARM-FR-013, SF-02, Section 6.15 and the rollout constants of Section 4.5; the flashing and rollout timings of Section 4.5 |
| 4.2.23 | 24/11/2026 | FARM-FR-010: the stock screen installs the latest uploaded firmware on a controller with no firmware or one older than 2.4.0, keeping its stored ID and Wi-Fi |
| 4.2.22 | 24/11/2026 | FARM-FR-010: the Administrator flashes the device ID, broker credential and broker address over USB from the stock screen; the chip's MAC is kept with the stock entry |
| 4.2.21 | 24/11/2026 | FARM-FR-001: a farm with devices in service cannot be deleted, and deleting it soft-deletes its houses as FARM-FR-002; AUTH-FR-012: a sole owner's farm gets its devices decommissioned before it is deleted, and a leaving member is taken off houses, shifts and Work Orders |
| 4.2.20 | 23/11/2026 | VISION-FR-019, BR-13: a house can replace the system default session windows with its own and set them back; on the web every tuning value can also be typed, not only stepped |
| 4.2.19 | 23/11/2026 | BR-12, VISION-FR-009: the return rate is the evening entries over the morning exits, without subtracting the opposite direction of each session (decided by the team on 23/11/2026; both directions are still stored); VISION-FR-005: each track counts at most once, from where it appeared and where it was lost, so birds circling at the hole no longer add counts; Section 4.5 gains counting per track and the camera frames warning |
| 4.2.18 | 23/11/2026 | VISION-FR-018: up to four counting rings per camera, each counting both ways, with their counts added up; the AI node's default ring is shown as an ordinary ring, and each ring can be deleted or redrawn, or all of them dropped to go back to the default ring; VISION-FR-014: the stream shows the day's total count instead of entries, exits, FPS and session, which the applications show; Section 4.5 gains the number of rings per camera and the vertices before the next ring |
| 4.2.17 | 22/11/2026 | Section 6.19: a Work Order whose house or zone is deleted (FARM-FR-002) is cancelled from any open state, `AWAITING_APPROVAL` included, and its assignee is notified (review of G-32 PR 3) |
| 4.2.16 | 21/11/2026 | Audit of 21/11/2026 (`todo-audit-1121.md`, gap G-32): FARM-FR-002 states how houses and zones are edited and deleted (soft delete, refused while a device is still in service, floors kept consistent) and Section 2.4 lists editing and deleting them; BR-44 adds the causes found on site counted per kind, which ALERT-FR-018 already required; VISION-FR-012, 013 name the Farm Technician of the house, as Section 2.4 already allowed; Section 6.1 names the Farm Technician as acknowledging, as ALERT-FR-009 does |
| 4.2.15 | 21/11/2026 | The Farm Owner decides, the Domain Expert reviews (BR-22 rewritten, decided by the team on 21/11/2026; it follows Flow 5 of the registration form v3, which already applied the Farm Owner's changes of detection parameters, counting ring and counting schedule at once with a review item; the Farm Owner adjusting health levels, drafting profiles and writing recommendation rules is change 20 of BM03 1.4): on a farm with an expert the Farm Owner's changes of detection parameters, return-rate drop, health-indicator levels, counting schedule and counting ring apply at once and open a review item (EXPERT-FR-008, 010, 022, VISION-FR-018, 019, Section 6.10); weather compensation rules, configuration profiles and recommendation rules of the Farm Owner wait for the expert's approval (ENV-FR-030, EXPERT-FR-014, 016); inferred-alert verdicts and conclusions stay the expert's, and the Farm Owner may remind the expert once per item (EXPERT-FR-003); Sections 2.3, 2.4, ANALYTICS-FR-012 and 6.23 updated |
| 4.2.14 | 20/11/2026 | The daily rating is no longer blind (BR-31, EXPERT-FR-012, MF-06, NFR-14, Section 6.18, glossary): the assessor sees the system's status and reasons, then confirms or corrects it; the status, reasons and other ratings are shown on every channel whether or not the person has rated; the rating stays final once submitted and keeps its evaluation snapshot. ALERT-FR-007: the alert list is the Farm Owner's and the assigned Farm Technician's, as Section 2.4 says; the Domain Expert works on the verdict queue (EXPERT-FR-003) |
| 4.2.13 | 20/11/2026 | Notification settings (SF-04, ALERT-FR-005, Section 2.4 with note ⁴): the Domain Expert chooses no out-of-app channel, as EXPERT-FR-007 keeps its notifications in the app; quiet hours are the Farm Owner's only (ALERT-FR-006); Telegram and push reach the alert's recipient, the Farm Technician on duty or the Farm Owner (ALERT-FR-013, A-2), as MF-02 already says |
| 4.2.12 | 19/11/2026 | Section 2.4: the audit log is the Administrator's only (SYSTEM-FR-001); the Farm Owner follows the farm's decisions in the activity history of EXPERT-FR-009 (note ³) |
| 4.2.11 | 18/11/2026 | Session windows sent to the AI node in Section 4.5: 7 days ahead, refreshed every night (VISION-FR-019, BR-13; G-12) |
| 4.2.10 | 17/11/2026 | Counting schedule and sessions as built (G-12): input limits, kept schedule changes, session membership of a 5-minute count, incomplete days left out of the averages and the correlation, and the time of the evening check in Section 4.5 (VISION-FR-008, 019, 020, BR-21) |
| 4.2.9 | 17/11/2026 | SMTP time-outs of the account mails in Section 4.5 (SF-03; G-02) |
| 4.2.8 | 17/11/2026 | Telemetry gap, overview look-up, comparison period (30 days) and energy period (90 days) constants in Section 4.5 (ANALYTICS-FR-015…017, BR-45; G-25) |
| 4.2.7 | 17/11/2026 | Recommendation rules as built (G-24): EXPERT-FR-018 one review item per zone on a farm with a Domain Expert; effect measured once the 7th day is recomputed; BR-42 a new recommendation of the same rule and house waits for a whole window after the last decision or expiry; rule inputs in Section 4.5 |
| 4.2.6 | 15/11/2026 | Length of the source of a default-threshold change in Section 4.5 (ENV-FR-007; G-18) |
| 4.2.5 | 15/11/2026 | Length of the maintenance plan and checklist texts in Section 4.5 (OPS-FR-005, 007; G-22); Section 6.19: a preventive Work Order is cancelled only by retiring its plan (G-22) |
| 4.2.4 | 15/11/2026 | Length of the season conclusion in Section 4.5 (EXPERT-FR-020; G-26) |
| 4.2.2 | 13/11/2026 | Size and number of on-site photos, and Work Order text lengths, in Section 4.5 (ALERT-FR-018, EXPERT-FR-021, OPS-FR-001…004; G-21); BR-41 names the recovery check per alert type and the case without data, Section 6.19 adds the return from `AWAITING_APPROVAL` when the incident comes back (OPS-FR-003; G-21); `escalation_min` and `recovery_verify_min` stated as constants, Work Order escalation counted from the assignment, cancel from `VERIFYING`, alert note lengths (G-21) |
| 4.2.1 | 10/11/2026 | BM02 items due 11/11/2026: "All users" and "Invitee" in Section 2.3 (R-02); ANALYTICS-FR-001 at most 120 chart points (R-03); THREAT-FR-007 and Section 6.8 learn 3,600 samples per hour (R-04); testable criteria for THREAT-FR-005, ANALYTICS-FR-005 and AUTH-FR-012 with its 30-day deadline (R-05); the AP-mode page takes only the Wi-Fi network, the broker address is flashed (FARM-FR-003c, S-03); restore of a removed device within 24 h (FARM-FR-008, Section 6.6, ST-01); configuration sync starts at `PENDING` and leaves `UNKNOWN` (Section 6.12, ST-03); "not evaluated" has an exit (Section 6.8, ST-07); ENV-FR-013c traced to C.1 (S-02); three constants in Section 4.5 |
| 4.2.0 | 09/11/2026 | The Farm Technician does the on-site work of MF-04 and MF-06: every inferred alert of a house is checked on site by its technician before the expert's verdict, and a faulty sensor found on site opens a Work Order (EXPERT-FR-021, BR-39); the daily rating is done by the Farm Technician every day and by the Farm Owner on the days at the house, not by the Domain Expert, who reviews the days that disagree and adjusts the levels (EXPERT-FR-012, 022, BR-31, A-6, NFR-14, Section 6.18) |
| 4.1.0 | 09/11/2026 | Eight main flows: every main flow belongs to the title and every listed actor acts in it (Section 2.2). Harvest season assessment becomes supporting flow SF-06 (harvests happen a few times a year; BM03 row 16); MF-01 actors Farm Owner and Farm Technician; MF-03 Farm Technician (counting ring) and Domain Expert (schedule); MF-07 Farm Owner and Farm Technician; MF-04 adds the on-site check by the Farm Technician (EXPERT-FR-021) |
| 4.0.1 | 09/11/2026 | Only people are counted as actors: the main-flow table gets an External services column (Telegram Bot API, Firebase Cloud Messaging, Open-Meteo), Section 2.3 says so; the Farm Technician may draw or adjust the counting ring of the cameras of the assigned houses (VISION-FR-018, Section 2.4, MF-03, MF-05) |
| 4.0.0 | 09/11/2026 | Final scope agreed by the team and the supervisor after Review 2 (registration form v3 final, BM03 rows 4, 9, 12–19): Farm Technician role (Sections 1.3, 2.3, 2.4; AUTH-FR-004, 005, 013, 014); alert routing and escalation, on-site cause (ALERT-FR-017, 018); module OPS for Work Orders, maintenance plans and MTTA/MTTR (OPS-FR-001…009); weather compensation of misting (ENV-FR-028…030, BR-38, C-6); house stage (FARM-FR-014, BR-46); configuration profiles and recommendation rules (EXPERT-FR-014…019); harvest season assessment as main flow MF-09 (HARVEST-FR-006, 007, EXPERT-FR-020); farm overview, house comparison and energy estimate (ANALYTICS-FR-015…017); flock trend and rain on `LOW_RETURN_RATE`; device simulator (SYSTEM-FR-004); nine main flows MF-01…09 and five supporting flows SF-01…05; BR-38…46, NFR-15, 16, A-8, 9; lifecycles 6.19…6.24; Section 8 drops the Technician and ticket rows. NH3 and CO2 stay monitor-and-alert only (C-2) |
| 3.2.0 | 03/11/2026 | Main flows regrouped into six business processes (Section 2.2; BM03 row 12): automatic micro-climate control with offline operation and manual override as its paths (MF-01), incident handling for thresholds, air quality, equipment faults, restarts and early warnings (MF-02), bird counting (MF-03), expert validation of inferred alerts (MF-04), control-parameter tuning (MF-05), daily health assessment and reports (MF-06); device setup becomes supporting flow SF-01. BR-37 rating guide. No requirement added or removed; context diagram (DFD level 0) added to Section 2.1; Technician role removed (BM03 row 13): device setup stays with the Farm Owner, remote commands and firmware updates move to the Administrator, the Farm Owner may restart a controller; lifecycles of Section 6 named after the entities of the SDD conceptual model |
| 3.1.0 | 26/10/2026 | Review of the specification before Review 2: one installation for one owner, no public sign-up (Section 1.2, A-7, AUTH-FR-001 removed, AUTH-FR-005c, 010; BM03 row 10); `PUMP_DRY` renamed `MISTING_INEFFECTIVE` and `POWER_OUTAGE` renamed `UNEXPECTED_RESTART` with a reset reason (BM03 row 11); C-7 and BR-19: software checks are not safety interlocks; manual pump ON limited to 30 min with a confirmation while a sensor or misting alert is open, and one expiry per relay (BR-08, BR-20, ENV-FR-016…018); `THRESHOLD_BREACH` for every threshold with a dwell time (ALERT-FR-012, BR-34); command freshness (BR-35); retention in one rule (BR-36); health status rules rewritten: per-source completeness, required and optional sources, rain confounder only for flock + noise, dismissed alerts not counted, evaluation snapshot apart from the current status (BR-28…31, ANALYTICS-FR-012, 014, Section 6.17, C-6); device topics and broker credential per device (FARM-FR-003c, 010, BR-27, NFR-10 d); acknowledged delivery of buffered samples and device alerts (ENV-FR-024, THREAT-FR-012, ALERT-FR-008, NFR-06 c); NFR-04, 08, 09, 11, 13, 14 thresholds set; `DEGRADED` removed from FARM-FR-013; one device lifecycle with `PENDING` → `DECOMMISSIONED`; label reuse after removal (BR-26); flock snapshot of the house (HARVEST-FR-003); code locations of the engineering constants moved to the SDD; rejection codes: parameter ranges are 400 (SYSTEM-FR-002 aligned); alert list apart from the notification inbox (ALERT-FR-007); MF-10 covers controllers, camera registration moves to MF-06; traceability statements limited to the committed items of the Design Brief; camera RTSP port open only to the AI node's IP, unencrypted RTSP as residual risk (NFR-10 e, Section 8.1); status hidden from an assessor until they rate or skip (BR-31, EXPERT-FR-012), with one rating state per assessor (Section 6.18) instead of a rating state of the day; SYSTEM-FR-002 refers to ENV-FR-007 for the rules of default thresholds; NFR-09 split into detection on labelled frames and count error on clips, with test days kept out of training and tuning; FARM-FR-004 raised to M (MF-06), harvest logging FRs set to S (SF-04) and renamed `MARKET-FR` → `HARVEST-FR`; THREAT-FR-014 no longer names the sensing method (Report 4 D11) |
| 3.0.0 | 21–24/10/2026 | Every mandatory and supporting FR belongs to a flow; supporting flow SF-04 (harvest logging); lifecycles 6.13–6.15 (harvest, account, firmware update); rejection codes 400 / 422 distinguished. The Farm Owner is notified of every expert decision and sees them in one activity history (EXPERT-FR-009). Bird counting tracks over the whole frame and extrapolates fast tracks at the hole (VISION-FR-004, 005, BR-25). Expert in the loop for owner changes (EXPERT-FR-010) and suggestions (EXPERT-FR-011); configuration sync with `CONFIG_MISMATCH` (ENV-FR-027); multi-modal evidence on inferred alerts (ALERT-FR-014); incomplete counting sessions (VISION-FR-020); no maintenance tickets, SLA or Technician regions (BM03 row 9): the Technician is the technical role that sees the devices of every farm and never switches relays (FARM-FR-009, SF-02 remote device maintenance with FARM-FR-013, formerly TICKET-FR-008), an unacknowledged alert is sent again (ALERT-FR-015, replacing TICKET-FR-002) and pump or fan wear raises `MAINTENANCE_DUE` (ALERT-FR-016, replacing TICKET-FR-018), farms are created and managed only by their owners; a farm is one place with required coordinates, so an owner with houses in several places has one farm per place (FARM-FR-001, A-5); only the Farm Owner sets the speaker schedule, and the override history is shown to the Farm Owner and the Domain Expert only; Farm/House/Zone responsibilities (2.8) and known limitations (8.1). A rejected inferred alert becomes `DISMISSED`; session windows follow per-house seasonal profiles and temporary windows (VISION-FR-019). Zone thresholds and fuzzy coefficients are edited and reset only by the Farm Owner or Domain Expert of the farm; without an expert the Farm Owner takes the expert's decisions (BR-22). Default thresholds are a reference copied only at zone creation or reset, require a source, and only the Farm Owner or Domain Expert of the farm resets a zone; ENV-FR-026 (optional) tells experts which zones differ from new defaults. New requirements ENV-FR-024 (offline buffer) and ENV-FR-025 (watchdog restart), previously stated only as NFRs; VISION-FR-018 (counting ring drawn by the Domain Expert); bird counts, return rate and their alerts per house; in-app notification inbox; live-stream viewing token; remote restart and OTA with rollback; rules BR-19 (control precedence) and BR-20 (override expiry); push notifications (ALERT-FR-002) committed together with Telegram. Device setup becomes main flow MF-10 for the Farm Owner (replacing SF-01): label QR code with device ID and activation key (FARM-FR-010), floor QR code (FARM-FR-011), setup progress (FARM-FR-012), move of an offline controller applied when it reconnects; farm, house and zone are never entered on the controller (FARM-FR-003c); rules BR-26, BR-27; lifecycle 6.16; NFR-13. Rewritten in English for Review 2: requirements only, with actor and acceptance criteria per FR, NFRs with metric/threshold/method, entity lifecycles and traceability to the registration form. Design content moved to Report 4, test plan to Report 5, progress to Project Tracking. Engineering constants listed in one table (Section 4.5). Daily health assessment of each house by agreement between sources, with weather context, independent ratings by Farm Owner and expert, daily/weekly/monthly reports with PDF and CSV export (MF-11, ANALYTICS-FR-012…014, EXPERT-FR-005, 012, 013, BR-28…31, 33, NFR-14, lifecycle 6.17); actuator current sensing (THREAT-FR-014, BR-32, `ACTUATOR_FAULT`); references REF-9…13. Bypass switches (former ENV-FR-023) removed by BM03 because the borrowed test house cannot be rewired; BR-19 and the known limitations say how the loads run when the controller fails. NFR-12 (hardware cost) removed; the registration's Cost-Efficiency is traced to constraint C-4. AI node declared as the team's spare PC at a member's home, reading the camera over the Internet. Actors (people and external services) separated from the system's own components (controller, backend, AI node) in Section 2.3; flow actors and the FR column follow. Requirements removed from scope after Review 1 (predator detection, marketplace, heating, Zalo/SMS, sales) are no longer listed; their IDs are not reused. |
| 2.1.5 | 10/2026 | Internal working SRS (Vietnamese) after Review 1, aligned with registration form v2 |
