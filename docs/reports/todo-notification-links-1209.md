# G-43: notifications open their item in their own farm (09/12/2026)

Branch `feat/notification-farm-scope`, owner Nguyễn Chí Bảo. Requirement: Report 3 4.10.2 (EXPERT-FR-007, FARM-FR-017, FARM-FR-019, OPS-FR-007); design: Report 4 2.7.3; contract: `docs/api/api-spec.yaml` (`Notification`).

## Problem

1. A notification carried only `ref {kind, id}`. The page it opened filtered by the farm and house selected in the header, so a notification of another farm showed an empty list.
2. Work Order, device, daily-rating and review notifications opened a list, not the item.
3. "Thiết lập thiết bị" of an installation Work Order passed nothing for a camera (no zone) and never passed the device kind or ID; "Thiết lập lại" of a device passed nothing.
4. The Work Order checklist stored a result on every click of "Đạt" or "Hỏng".

## Decision

The place is **found when the list is read, not stored**: `GET /notifications` resolves the farm and house of each `ref` in one query per kind (plus at most one for zones and one for houses). Nothing new is written, so there is no migration and the 90-day-old notifications work at once. A place stored at creation (notifications without `ref`) wins. A failure of the lookup never breaks the inbox: the places are null and the web keeps the current filters.

Not done on purpose: stamping the place on every new notification (15 call sites, plus a migration for the old ones, for no gain: the socket event only reloads the list); mobile (opens by id, independent of the selected farm); highlighting a row of the decision history (`DataTable` has no row highlight and the newest decision is on page 1).

## Steps

| Step | What | Where |
| --- | --- | --- |
| B-1 | `placesOfRefs`: farm and house of each ref kind, hops zone → house → farm | `backend/src/services/notificationPlace.service.ts` |
| B-2 | `listNotifications` returns `farm_id`, `house_id`; test with every hop, a deleted item and a stored place | `notification.service.ts`, `tests/integration/notificationPlace.test.ts`, `api-spec.yaml` |
| W-1 | `notificationScope` + `useOpenNotification` set the farm and house filters, then navigate | `constants/notificationTargets.ts`, `hooks/shared/useOpenNotification.ts` |
| W-2 | Each page opens the item: Work Order drawer, device drawer, daily rating (by `GET /health-reports/days/{id}`), review card with all statuses, harvest cycles tab | pages of the four roles |
| W-3 | Installation Work Order: `installationSetupState` (kind and ID from the plan line, camera without zone) | `deviceSetupState.ts`, `WorkOrderDetailDrawer.tsx` |
| W-4 | "Thiết lập lại": `resumeSetupState`, opens the Wi-Fi step (controller) or the wait step (camera) of the registered device | `DeviceWorkPanel.tsx`, `FarmOwnerDeviceSetupPage.tsx` |
| W-5 | Checklist: ticks are a draft (`checklistDraft.ts`), one Save sends the changed items one after another | `WorkOrderDetailDrawer.tsx` |

## Checks

`npx jest tests/integration/notificationPlace.test.ts` (backend); `npx tsc --noEmit`, `npx eslint` and vitest on `constants`, `onboarding`, `work-orders` (frontend).

## Thêm 10/12/2026: thông báo gửi Administrator

Thông báo kế hoạch lắp đặt (gửi mới, máy thiếu hoặc hỏng khi nhận, nhà vào vận hành) không có `ref` nên Administrator bị đưa tới "Yêu cầu xoá tài khoản". Backend gắn `ref.kind = installation_plan` (id là kế hoạch) và phiếu cần máy thay gắn `work_order`; web mở ngăn của kế hoạch, ở tab đúng trạng thái, hoặc trang Yêu cầu thiết bị thay.
