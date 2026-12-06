// Logic thuần của bước báo xong phiếu sửa chữa: kết cục được chọn, trường bắt buộc, dữ liệu gửi đi
import type { CompleteWorkOrderInput } from '@/apis/farm-owner/workOrders.api';
import type { ProposalGroup } from '@/constants/tuningLimits';
import { filledProposals, parseParameterInput, proposalValueErrors } from '@/validations/common/parameterProposal.validation';
import type { AlertType, SiteCause, VisitOutcome, WorkOrder } from '@/types';

// Nhóm tham số mà một báo động giả đề xuất sửa (khớp FALSE_ALERT_GROUP của backend)
export type FalseAlertGroup = ProposalGroup;

const FALSE_ALERT_GROUP: Partial<Record<AlertType, FalseAlertGroup>> = {
  THRESHOLD_BREACH: 'thresholds',
  FORECAST_BREACH: 'thresholds',
  NOISE_ANOMALY: 'detection',
  LOW_RETURN_RATE: 'return_rate_drop',
};

export function falseAlertGroupOf(alertType: AlertType | null): FalseAlertGroup | null {
  if (!alertType) return null;
  return FALSE_ALERT_GROUP[alertType] ?? null;
}

// Phiếu bảo trì không chọn kết cục; báo động giả chỉ khi cảnh báo có tham số chỉnh được
export function outcomesFor(workOrder: Pick<WorkOrder, 'kind' | 'alert_type'>): VisitOutcome[] {
  if (workOrder.kind !== 'REPAIR') return [];
  const outcomes: VisitOutcome[] = ['FIXED'];
  if (falseAlertGroupOf(workOrder.alert_type)) outcomes.push('FALSE_ALERT');
  outcomes.push('DEVICE_DAMAGED', 'NOT_RESOLVED');
  return outcomes;
}

// Giá trị form đang gõ (chuỗi), đổi sang số khi kiểm và khi gửi
export interface OutcomeForm {
  cause: SiteCause | null;
  note: string;
  photos: File[];
  measuredValue: string;
  proposed: Record<string, string>;
  part: string;
  replacedOnSite: boolean | null;
  triedNote: string;
}

export const EMPTY_OUTCOME_FORM: OutcomeForm = {
  cause: null,
  note: '',
  photos: [],
  measuredValue: '',
  proposed: {},
  part: '',
  replacedOnSite: null,
  triedNote: '',
};

export type OutcomeErrorCode = 'required' | 'number' | 'range' | 'proposal' | 'replaced' | 'photo';

export interface OutcomeErrors {
  cause?: OutcomeErrorCode;
  measuredValue?: OutcomeErrorCode;
  proposal?: OutcomeErrorCode;
  // Lỗi từng ô đề xuất theo khoá
  proposedKeys: Record<string, OutcomeErrorCode>;
  photos?: OutcomeErrorCode;
  part?: OutcomeErrorCode;
  replacedOnSite?: OutcomeErrorCode;
  triedNote?: OutcomeErrorCode;
}

export interface OutcomeContext {
  // Cảnh báo thiết bị bắt buộc nguyên nhân khi đã sửa
  needsCause: boolean;
  group: FalseAlertGroup | null;
  // Giá trị đang chạy của nhóm, để kiểm cặp tối thiểu, tối đa sau khi sửa
  currentValues: Record<string, number>;
}

// Lỗi từng trường theo kết cục, khớp kiểm của backend; rỗng = gửi được
export function validateOutcomeForm(outcome: VisitOutcome, form: OutcomeForm, context: OutcomeContext): OutcomeErrors {
  const errors: OutcomeErrors = { proposedKeys: {} };
  if (outcome === 'FIXED' && context.needsCause && !form.cause) errors.cause = 'required';
  if (outcome === 'FALSE_ALERT') {
    const measured = parseParameterInput(form.measuredValue);
    if (measured === null) errors.measuredValue = 'required';
    else if (Number.isNaN(measured)) errors.measuredValue = 'number';
    if (filledProposals(form.proposed).size === 0) errors.proposal = 'proposal';
    if (context.group) errors.proposedKeys = proposalValueErrors(form.proposed, context.group, context.currentValues);
  }
  if (outcome === 'DEVICE_DAMAGED') {
    if (!form.part.trim()) errors.part = 'required';
    if (form.replacedOnSite === null) errors.replacedOnSite = 'replaced';
    if (form.replacedOnSite === true && context.needsCause && !form.cause) errors.cause = 'required';
  }
  if ((outcome === 'FALSE_ALERT' || outcome === 'DEVICE_DAMAGED') && form.photos.length === 0) errors.photos = 'photo';
  if (outcome === 'NOT_RESOLVED' && !form.triedNote.trim()) errors.triedNote = 'required';
  return errors;
}

export function hasOutcomeErrors(errors: OutcomeErrors): boolean {
  const { proposedKeys, ...fields } = errors;
  return Object.values(fields).some(Boolean) || Object.keys(proposedKeys).length > 0;
}

// Dữ liệu gửi POST /work-orders/:id/done: mỗi kết cục chỉ gửi trường của nó
export function toCompleteInput(outcome: VisitOutcome, form: OutcomeForm): CompleteWorkOrderInput {
  const note = form.note.trim() || undefined;
  if (outcome === 'NOT_RESOLVED') return { outcome, tried_note: form.triedNote.trim(), photos: [] };
  if (outcome === 'FALSE_ALERT') {
    const proposed = Object.fromEntries(filledProposals(form.proposed));
    const measuredValue = parseParameterInput(form.measuredValue) ?? undefined;
    return { outcome, measured_value: measuredValue, proposed, work_note: note, photos: form.photos };
  }
  if (outcome === 'DEVICE_DAMAGED') {
    const replacedOnSite = form.replacedOnSite === true;
    const cause = replacedOnSite ? form.cause ?? undefined : undefined;
    return { outcome, part: form.part.trim(), replaced_on_site: replacedOnSite, cause, work_note: note, photos: form.photos };
  }
  return { outcome, cause: form.cause ?? undefined, work_note: note, photos: form.photos };
}
