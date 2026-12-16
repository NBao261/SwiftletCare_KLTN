import type {
  CreateHarvestPayload,
  FarmMember,
  HarvestBatch,
  HarvestCycleComparison,
  HarvestEnvSnapshot,
  HarvestFlockSnapshot,
  NestType,
  UpdateHarvestPayload,
  User,
} from '@/types'
import { formatPercentValue } from '@/utils/number.utils'
import { formatVietnamDateOf, getVietnamDate } from '@/utils/date.utils'
import { getNestTypeLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { parseNumberInput, validateNumber, type NumberRule } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const GRAMS_PER_KG = 1000

export interface MonthYield {
  kg: number
  nests: number
  // Số lần thu: nhiều loại yến cùng zone, cùng ngày tính là 1 lần — như web (groupHarvests)
  batches: number
  // Lần thu gần nhất trong tháng
  lastHarvestAt: string
}

// Năm-tháng theo giờ Việt Nam, dạng "2026-11"
function getVietnamMonth(time: number): string {
  return getVietnamDate(time).slice(0, 7)
}

// Sản lượng tháng này (giờ Việt Nam) của một nhà: cộng các đợt thu đã xác nhận của các zone thuộc nhà, bỏ đợt đã xoá mềm
// (HARVEST-FR-005) và đợt còn chờ xác nhận (BR-43). Thẻ "Sản lượng tháng" ở màn nhà chuyên gia; tháng chưa thu thì null
export function summarizeHouseMonthYield(
  batches: HarvestBatch[],
  zoneIds: readonly string[],
  now: number = Date.now(),
): MonthYield | null {
  const zoneIdSet = new Set(zoneIds)
  const month = getVietnamMonth(now)
  const runKeys = new Set<string>()
  let grams = 0
  let nests = 0
  let lastHarvestAt: string | null = null

  for (const batch of batches) {
    if (batch.is_deleted || batch.status === 'DRAFT' || !zoneIdSet.has(batch.zone_id)) continue
    if (getVietnamMonth(Date.parse(batch.harvest_date)) !== month) continue
    grams += batch.weight_grams
    nests += batch.nest_count
    runKeys.add(`${batch.zone_id}|${batch.harvest_date}`)
    if (!lastHarvestAt || batch.harvest_date > lastHarvestAt) lastHarvestAt = batch.harvest_date
  }

  if (!lastHarvestAt) return null
  return { kg: grams / GRAMS_PER_KG, nests, batches: runKeys.size, lastHarvestAt }
}

// Ba loại tổ theo thứ tự xếp chồng từ dưới lên, như web: yến trắng → hồng → huyết
export const NEST_TYPES: readonly NestType[] = ['RAW', 'CLEANED', 'PREMIUM']

// Gộp sản lượng theo tháng, quý của một năm, hoặc theo từng năm có dữ liệu (ANALYTICS-FR-004)
export type HarvestPeriod = 'month' | 'quarter' | 'year'

export interface HarvestPeriodTotals {
  // Số thứ tự từng cột: tháng 1–12, quý 1–4, hoặc năm
  buckets: number[]
  // Kg và số tổ của từng loại tổ trong từng cột, để xếp chồng theo loại
  kilogramsByType: Record<NestType, number[]>
  nestsByType: Record<NestType, number[]>
  // Số lần thu trong từng cột: nhiều loại yến cùng zone, cùng ngày tính là 1 lần
  runs: number[]
}

const MONTHS_PER_QUARTER = 3

// Năm, tháng theo giờ Việt Nam của một ngày thu
function getVietnamYearMonth(isoDate: string): { year: number; month: number } {
  const [year, month] = getVietnamDate(Date.parse(isoDate)).split('-').map(Number)
  return { year, month }
}

// Đợt thu còn hiệu lực của các zone đang xem (bỏ đợt đã xoá mềm — HARVEST-FR-005)
function filterBatches(batches: HarvestBatch[], zoneIds: readonly string[]): HarvestBatch[] {
  const zoneIdSet = new Set(zoneIds)
  return batches.filter(batch => !batch.is_deleted && zoneIdSet.has(batch.zone_id))
}

// Đợt tính vào sản lượng: thêm điều kiện đã xác nhận (BR-43, như web); lô cũ không có status coi như đã xác nhận
function filterConfirmedBatches(batches: HarvestBatch[], zoneIds: readonly string[]): HarvestBatch[] {
  return filterBatches(batches, zoneIds).filter(batch => batch.status !== 'DRAFT')
}

// Tổng kg, số tổ theo loại tổ và số lần thu của từng cột (chỉ đợt đã xác nhận) — cùng cách tính biểu đồ năm của web
export function harvestTotalsByPeriod(
  batches: HarvestBatch[],
  zoneIds: readonly string[],
  period: HarvestPeriod,
  year: number,
): HarvestPeriodTotals {
  const valid = filterConfirmedBatches(batches, zoneIds)
  const buckets =
    period === 'year'
      ? [...new Set(valid.map(batch => getVietnamYearMonth(batch.harvest_date).year))].sort((first, second) => first - second)
      : Array.from({ length: period === 'month' ? 12 : 4 }, (_, index) => index + 1)
  const indexByBucket = new Map(buckets.map((bucket, index) => [bucket, index]))
  const emptyByType = (): Record<NestType, number[]> => ({
    RAW: new Array<number>(buckets.length).fill(0),
    CLEANED: new Array<number>(buckets.length).fill(0),
    PREMIUM: new Array<number>(buckets.length).fill(0),
  })
  const kilogramsByType = emptyByType()
  const nestsByType = emptyByType()
  const runKeys = buckets.map(() => new Set<string>())

  for (const batch of valid) {
    const harvestMonth = getVietnamYearMonth(batch.harvest_date)
    if (period !== 'year' && harvestMonth.year !== year) continue
    const bucket =
      period === 'year'
        ? harvestMonth.year
        : period === 'month'
          ? harvestMonth.month
          : Math.floor((harvestMonth.month - 1) / MONTHS_PER_QUARTER) + 1
    const index = indexByBucket.get(bucket)
    if (index === undefined) continue
    kilogramsByType[batch.nest_type][index] += batch.weight_grams / GRAMS_PER_KG
    nestsByType[batch.nest_type][index] += batch.nest_count
    runKeys[index].add(`${batch.zone_id}|${batch.harvest_date}`)
  }
  return { buckets, kilogramsByType, nestsByType, runs: runKeys.map(keys => keys.size) }
}

// Các năm có đợt thu của các zone đang xem (luôn gồm năm hiện tại), mới nhất trước — cho bộ chuyển năm
export function harvestYears(batches: HarvestBatch[], zoneIds: readonly string[], currentYear: number): number[] {
  const years = new Set<number>([currentYear])
  for (const batch of filterConfirmedBatches(batches, zoneIds)) years.add(getVietnamYearMonth(batch.harvest_date).year)
  return [...years].sort((first, second) => second - first)
}

// Một lần thu: các đợt (mỗi loại yến một đợt) cùng zone, cùng ngày thu — backend không có mã nhóm, như web (groupHarvests)
export interface HarvestRun {
  key: string
  zone_id: string
  harvest_date: string
  batchByType: Partial<Record<NestType, HarvestBatch>>
  // Các loại có trong lần thu, theo thứ tự yến trắng → hồng → huyết
  nestTypes: NestType[]
  nest_count: number
  weight_grams: number
  // Còn lô DRAFT do kỹ thuật viên nhập, chờ chủ trại xác nhận (HARVEST-FR-006)
  isPending: boolean
  // Ảnh sản phẩm dùng chung của lần thu (web ghi cùng link cho mọi loại)
  product_images: string[]
}

// Khoá lần thu của một đợt
function getRunKey(batch: Pick<HarvestBatch, 'zone_id' | 'harvest_date'>): string {
  return `${batch.zone_id}|${batch.harvest_date}`
}

// Gom đợt thu của các zone đang xem thành lần thu, giữ thứ tự backend trả (ngày mới nhất trước), bỏ đợt đã xoá mềm
export function groupHarvestRuns(batches: HarvestBatch[], zoneIds: readonly string[]): HarvestRun[] {
  const runByKey = new Map<string, HarvestRun>()
  for (const batch of filterBatches(batches, zoneIds)) {
    const key = getRunKey(batch)
    const run = runByKey.get(key) ?? {
      key,
      zone_id: batch.zone_id,
      harvest_date: batch.harvest_date,
      batchByType: {},
      nestTypes: [],
      nest_count: 0,
      weight_grams: 0,
      isPending: false,
      product_images: [],
    }
    run.batchByType[batch.nest_type] = batch
    run.nest_count += batch.nest_count
    run.weight_grams += batch.weight_grams
    run.isPending = run.isPending || batch.status === 'DRAFT'
    if (run.product_images.length === 0) run.product_images = batch.product_images ?? []
    runByKey.set(key, run)
  }
  const runs = [...runByKey.values()]
  for (const run of runs) run.nestTypes = NEST_TYPES.filter(type => run.batchByType[type])
  return runs
}

// Số liệu hệ thống gắn cho lần thu: các loại yến cùng khu vực, cùng ngày có cùng số nên lấy của đợt đầu, như web
export function getRunSnapshot(run: HarvestRun): { environment?: HarvestEnvSnapshot; flock?: HarvestFlockSnapshot } {
  const batch = run.batchByType[run.nestTypes[0]]
  return { environment: batch?.env_snapshot, flock: batch?.flock_snapshot }
}

// Có số môi trường dùng được không: khu vực đủ số đo của 7 ngày và có nhiệt độ
export function hasEnvironmentSnapshot(snapshot: HarvestEnvSnapshot | undefined): boolean {
  return Boolean(snapshot && !snapshot.insufficient_data && typeof snapshot.avg_temperature === 'number')
}

// Tên người ghi lần thu (người tạo đợt đầu): chính người đang xem hoặc thành viên farm; không tra được (đã rời farm) thì "_"
export function getRunCreatorName(run: HarvestRun, members: readonly FarmMember[], user: User | null): string {
  const creatorId = run.batchByType[run.nestTypes[0]]?.created_by
  if (!creatorId) return '_'
  if (creatorId === user?._id) return user.full_name || '_'
  return members.find(member => member.user_id === creatorId)?.full_name || '_'
}

// Ký tự đầu tệp để Excel đọc đúng tiếng Việt
const CSV_BYTE_ORDER_MARK = '\uFEFF'

// CSV các lần thu đang xem, cùng cột với web: mỗi loại yến một dòng, kèm nhiệt độ và độ ẩm trung bình 7 ngày trước thu; thiếu số
// thì để ô trống cho bảng tính. Không có getCreatorName (người xem không phải chủ trại, không tra được tên) thì bỏ cột Người ghi
export function buildHarvestCsv(
  runs: readonly HarvestRun[],
  names: { getHouseName: (run: HarvestRun) => string; getCreatorName?: (run: HarvestRun) => string },
): string {
  const { getCreatorName } = names
  const header = [
    t('Ngày thu'),
    t('Nhà yến'),
    ...(getCreatorName ? [t('Người ghi')] : []),
    t('Loại yến'),
    t('Số tổ'),
    t('Trọng lượng (g)'),
    t('Nhiệt độ trung bình 7 ngày (°C)'),
    t('Độ ẩm trung bình 7 ngày (%)'),
    t('Trạng thái'),
  ]
  const blankIfMissing = (text: string) => (text === '_' ? '' : text)
  const rows = runs.flatMap(run =>
    run.nestTypes.flatMap(nestType => {
      const batch = run.batchByType[nestType]
      if (!batch) return []
      const environment = hasEnvironmentSnapshot(batch.env_snapshot) ? batch.env_snapshot : undefined
      return [
        [
          formatVietnamDateOf(batch.harvest_date),
          blankIfMissing(names.getHouseName(run)),
          ...(getCreatorName ? [blankIfMissing(getCreatorName(run))] : []),
          getNestTypeLabel(nestType),
          String(batch.nest_count),
          String(batch.weight_grams),
          String(environment?.avg_temperature ?? ''),
          String(environment?.avg_humidity ?? ''),
          batch.status === 'DRAFT' ? t('Chờ xác nhận') : t('Đã xác nhận'),
        ],
      ]
    }),
  )
  return CSV_BYTE_ORDER_MARK + [header, ...rows].map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n')
}

// Tổng của một khoảng (quý, năm) và % kg so với khoảng liền trước; khoảng trước không thu thì null
export interface HarvestPeriodSummary {
  kilograms: number
  nests: number
  runs: number
  changePercent: number | null
}

// Dải số của trang Thu hoạch như web (HarvestStatsCards): lần thu gần nhất, quý hiện tại, cả năm — chỉ tính lần thu đã xác nhận
export interface HarvestOverview {
  latest: { run: HarvestRun; kilograms: number; changePercent: number | null } | null
  quarter: HarvestPeriodSummary & { quarter: number; year: number }
  year: HarvestPeriodSummary & { year: number }
}

// % thay đổi so với số trước; số trước bằng 0 thì null (không chia cho 0), như web
function getPercentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return ((current - previous) / previous) * 100
}

// Cộng dồn gram, số tổ, số lần thu của một khoảng
interface PeriodTotal {
  grams: number
  nests: number
  runs: number
}

function addRunTo(total: PeriodTotal, run: HarvestRun): void {
  total.grams += run.weight_grams
  total.nests += run.nest_count
  total.runs += 1
}

function toPeriodSummary(current: PeriodTotal, previous: PeriodTotal): HarvestPeriodSummary {
  return {
    kilograms: current.grams / GRAMS_PER_KG,
    nests: current.nests,
    runs: current.runs,
    changePercent: getPercentChange(current.grams, previous.grams),
  }
}

// Lần thu gần nhất (so với lần trước đó), quý và năm hiện tại theo giờ Việt Nam (so với quý trước, năm ngoái) — cùng cách tính
// summarizeHarvestOverview của web; today là ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
export function summarizeHarvestOverview(batches: HarvestBatch[], zoneIds: readonly string[], today: string): HarvestOverview {
  const runs = groupHarvestRuns(filterConfirmedBatches(batches, zoneIds), zoneIds)
  const [currentYear, currentMonth] = today.split('-').map(Number)
  const currentQuarter = Math.floor((currentMonth - 1) / MONTHS_PER_QUARTER) + 1
  const previousQuarter =
    currentQuarter === 1 ? { year: currentYear - 1, quarter: 4 } : { year: currentYear, quarter: currentQuarter - 1 }
  const empty = (): PeriodTotal => ({ grams: 0, nests: 0, runs: 0 })
  const quarterNow = empty()
  const quarterBefore = empty()
  const yearNow = empty()
  const yearBefore = empty()
  const newestFirst = [...runs].sort((first, second) => second.harvest_date.localeCompare(first.harvest_date))

  for (const run of newestFirst) {
    const harvestMonth = getVietnamYearMonth(run.harvest_date)
    const quarter = Math.floor((harvestMonth.month - 1) / MONTHS_PER_QUARTER) + 1
    if (harvestMonth.year === currentYear) addRunTo(yearNow, run)
    if (harvestMonth.year === currentYear - 1) addRunTo(yearBefore, run)
    if (harvestMonth.year === currentYear && quarter === currentQuarter) addRunTo(quarterNow, run)
    if (harvestMonth.year === previousQuarter.year && quarter === previousQuarter.quarter) addRunTo(quarterBefore, run)
  }

  const [latest, secondLatest] = newestFirst
  return {
    latest: latest
      ? {
          run: latest,
          kilograms: latest.weight_grams / GRAMS_PER_KG,
          changePercent: secondLatest ? getPercentChange(latest.weight_grams, secondLatest.weight_grams) : null,
        }
      : null,
    quarter: { ...toPeriodSummary(quarterNow, quarterBefore), quarter: currentQuarter, year: currentYear },
    year: { ...toPeriodSummary(yearNow, yearBefore), year: currentYear },
  }
}

// Kỹ thuật viên chỉ sửa, xoá lần thu khi mọi lô còn DRAFT và do chính mình nhập (HARVEST-FR-005); chủ trại sửa mọi lần thu
export function canEditHarvestRun(user: User | null, run: HarvestRun): boolean {
  if (canPerform(user, 'editAnyHarvest')) return true
  if (!user || !canPerform(user, 'recordHarvest')) return false
  return NEST_TYPES.every(type => {
    const batch = run.batchByType[type]
    return !batch || (batch.status === 'DRAFT' && batch.created_by === user._id)
  })
}

// Chữ người dùng gõ cho một loại yến: số tổ và khối lượng (gram)
export interface NestAmountText {
  nests: string
  grams: string
}

export interface NestAmountCheck {
  nests: number
  grams: number
  // Có đủ cả số tổ và khối lượng: thành một đợt thu
  isFilled: boolean
  // Câu lỗi của dòng; dòng trống cả hai ô là không thu loại này, không lỗi
  error: string | null
}

// Số tổ và số gram của một loại yến gõ tối đa 6 chữ số phần nguyên (Report 3 §4.5, A-4: chặn gõ nhầm; backend chưa đặt mức
// trên); số gram có tối đa 2 chữ số lẻ. Chỉ chặn lúc gõ, không chặn khi lưu: lần thu cũ có số lớn hơn vẫn lưu lại được
export const HARVEST_AMOUNT_MAX_DIGITS = 6
export const HARVEST_GRAMS_MAX_DECIMALS = 2

// Số tổ, khối lượng không âm; kiểm "> 0" ở bước dưới vì dòng trống cả hai là hợp lệ
const NEST_COUNT_RULE: NumberRule = { min: 0, max: Number.MAX_SAFE_INTEGER, integer: true }
const WEIGHT_GRAMS_RULE: NumberRule = { min: 0, max: Number.MAX_SAFE_INTEGER }

// Số chữ số phần nguyên của chữ trong ô
function countIntegerDigits(text: string): number {
  const separatorIndex = text.search(/[.,]/)
  return (separatorIndex === -1 ? text : text.slice(0, separatorIndex)).replace(/\D/g, '').length
}

// Chữ gõ vào ô số tổ / số gram, cắt ngay khi gõ: chỉ chữ số và một dấu thập phân (phẩy hoặc chấm), phần nguyên tối đa 6 chữ số
// (hoặc bằng số chữ số của số cũ đang có trong ô, `previous`, nếu số cũ dài hơn), phần lẻ tối đa `decimals` chữ số (số tổ: 0)
export function limitAmountInput(text: string, decimals: number, previous = ''): string {
  const maxDigits = Math.max(HARVEST_AMOUNT_MAX_DIGITS, countIntegerDigits(previous))
  const cleaned = text.replace(/[^\d.,]/g, '')
  const separatorIndex = cleaned.search(/[.,]/)
  const integerPart = (separatorIndex === -1 ? cleaned : cleaned.slice(0, separatorIndex)).slice(0, maxDigits)
  if (separatorIndex === -1 || decimals === 0) return integerPart
  const decimalPart = cleaned
    .slice(separatorIndex + 1)
    .replace(/[.,]/g, '')
    .slice(0, decimals)
  return `${integerPart}${cleaned[separatorIndex]}${decimalPart}`
}

// Kiểm một dòng loại yến như form web (checkNestAmount) và backend (nest_count nguyên ≥ 1, weight_grams > 0 — HARVEST-FR-001)
export function checkNestAmount(amount: NestAmountText): NestAmountCheck {
  const nestsText = amount.nests.trim()
  const gramsText = amount.grams.trim()
  const formatError =
    (nestsText ? validateNumber(nestsText, NEST_COUNT_RULE) : null) ??
    (gramsText ? validateNumber(gramsText, WEIGHT_GRAMS_RULE) : null)
  if (formatError) return { nests: 0, grams: 0, isFilled: false, error: formatError }
  const nests = nestsText ? (parseNumberInput(nestsText) ?? 0) : 0
  const grams = gramsText ? (parseNumberInput(gramsText) ?? 0) : 0
  if (nests === 0 && grams === 0) return { nests, grams, isFilled: false, error: null }
  if (nests === 0 || grams === 0) {
    return { nests, grams, isFilled: false, error: t('Điền cả số tổ và trọng lượng') }
  }
  return { nests, grams, isFilled: true, error: null }
}

// Ngày thu sớm nhất được chọn — chặn năm gõ nhầm như web (HARVEST_DATE_MIN)
export const HARVEST_DATE_MIN = '2000-01-01'

// Ngày thu là 0 giờ giờ Việt Nam của ngày đã chọn, như web; backend chặn ngày sau hôm nay theo giờ Việt Nam
export function toHarvestDateIso(date: string): string {
  return `${date}T00:00:00+07:00`
}

// Một thao tác lưu của một loại yến khi ghi hoặc sửa một lần thu
export type HarvestOperation =
  | { kind: 'create'; nestType: NestType; payload: CreateHarvestPayload }
  | { kind: 'update'; nestType: NestType; harvestId: string; payload: UpdateHarvestPayload }
  | { kind: 'remove'; nestType: NestType; harvestId: string }

export interface HarvestRunDraft {
  zoneId: string
  harvestDateIso: string
  // Dòng đã kiểm của từng loại; dòng không đủ số thì không thành đợt
  checks: Record<NestType, NestAmountCheck>
  // Đợt đang có của lần thu theo loại (sửa, hoặc đã lưu được ở lần bấm trước)
  existing: Partial<Record<NestType, HarvestBatch>>
  productImages: string[]
}

// Mỗi loại: có số và đã có đợt thì sửa (chỉ khi đổi số), có số mà chưa có thì tạo, hết số mà đã có thì xoá — như web
export function planHarvestRunOperations(draft: HarvestRunDraft): HarvestOperation[] {
  return NEST_TYPES.flatMap<HarvestOperation>(nestType => {
    const check = draft.checks[nestType]
    const batch = draft.existing[nestType]
    if (check.isFilled && batch) {
      if (batch.nest_count === check.nests && batch.weight_grams === check.grams) return []
      return [{ kind: 'update', nestType, harvestId: batch._id, payload: { nest_count: check.nests, weight_grams: check.grams } }]
    }
    if (check.isFilled) {
      return [
        {
          kind: 'create',
          nestType,
          payload: {
            zone_id: draft.zoneId,
            harvest_date: draft.harvestDateIso,
            nest_count: check.nests,
            weight_grams: check.grams,
            nest_type: nestType,
            product_images: draft.productImages,
          },
        },
      ]
    }
    if (batch) return [{ kind: 'remove', nestType, harvestId: batch._id }]
    return []
  })
}

// Đợt của lần thu sau khi lưu: đợt vừa tạo hoặc sửa thay đợt cũ cùng loại, loại vừa xoá (null) thì bỏ — ảnh gửi cho mọi đợt còn lại
export function getRunBatchIdsAfterSave(
  existing: Partial<Record<NestType, HarvestBatch>>,
  saved: Partial<Record<NestType, HarvestBatch | null>>,
): string[] {
  return NEST_TYPES.flatMap(nestType => {
    const batch = nestType in saved ? saved[nestType] : existing[nestType]
    return batch ? [batch._id] : []
  })
}

// Chênh lệch một chu kỳ với chu kỳ đem so (HARVEST-FR-007): "+12 % khối lượng · −5 % số tổ"; không có chu kỳ để so thì "_"
export function formatCycleComparison(comparison: HarvestCycleComparison | null | undefined): string {
  if (!comparison || (comparison.weight_change_pct === null && comparison.nest_count_change_pct === null)) return '_'
  const formatChange = (value: number) => `${value > 0 ? '+' : ''}${formatPercentValue(value, 0)}`
  const parts: string[] = []
  if (comparison.weight_change_pct !== null) {
    parts.push(t('{change} khối lượng', { change: formatChange(comparison.weight_change_pct) }))
  }
  if (comparison.nest_count_change_pct !== null) {
    parts.push(t('{change} số tổ', { change: formatChange(comparison.nest_count_change_pct) }))
  }
  return parts.join(' · ')
}
