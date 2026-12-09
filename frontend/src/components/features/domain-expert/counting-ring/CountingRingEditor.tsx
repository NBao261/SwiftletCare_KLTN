// trình vẽ vòng đếm trên khung live: tối đa 4 vòng, mỗi vòng đếm cả chim vào lẫn ra; chạm lại điểm đầu để khép vòng; xoá hoặc vẽ lại từng vòng
import { useRef, useState } from 'react'
import { Undo2, Trash2, Save, X, Pencil, RefreshCw, Plus, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import ConfirmModal from '@/components/ui/ConfirmModal'
import ErrorNotice from '@/components/ui/ErrorNotice'
import { useWhepStream } from '@/hooks/shared/useWhepStream'
import { useUpdateCountingRing } from '@/hooks/domain-expert/useCountingRing'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useToastStore } from '@/stores/toastStore'
import CountingRingCanvas from './CountingRingCanvas'
import {
  MAX_POINTS, MAX_RINGS, MIN_POINTS, canSelectOtherRing, clearRing, closedRings, placePoint, removeRing, selectRing, shownRings, tapPoint,
  undoPoint, type RingDraft,
} from '@/components/common/countingRing.utils'
import type { CameraNode, CountingRing } from '@/types'
import { t } from '@/i18n'

interface Props {
  camera: CameraNode
  houseId: string | undefined
  // Chủ nhà yến, Kỹ thuật viên: chỉ xem vòng, không có nút vẽ, xoá
  readOnly?: boolean
}

type Confirming = { kind: 'delete'; index: number } | { kind: 'default' } | null

// Chỉ giữ đỉnh và chiều: bản từ API còn kèm người sửa, lúc sửa
const draftOf = (rings: CountingRing[]): CountingRing[] =>
  rings.map(ring => ({ points: ring.points, into_ring_is_exit: ring.into_ring_is_exit }))

export default function CountingRingEditor({ camera, houseId, readOnly = false }: Props) {
  const shown = shownRings(camera)
  const [draft, setDraft] = useState<RingDraft>(() => ({ rings: draftOf(shown.rings), activeIndex: 0, drawingIndex: null }))
  const { rings, activeIndex, drawingIndex } = draft
  const [isEditing, setIsEditing] = useState(false)
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Chỉ hỏi khi chưa có vòng nào cho biết chiều đếm (nút AI chưa báo vòng mặc định)
  const [chosenDirection, setChosenDirection] = useState<boolean | null>(null)

  const videoRef = useRef<HTMLVideoElement>(null)
  const { status, retry } = useWhepStream(videoRef, camera._id)
  const mutation = useUpdateCountingRing(houseId)
  const getErrorMessage = useApiErrorMessage()
  const pushToast = useToastStore(state => state.push)

  // Chiều đếm là của camera (trong nhà hay ngoài trời), vòng mới lấy theo vòng đang có
  const knownDirection = shown.rings[0]?.into_ring_is_exit
  const intoRingIsExit = knownDirection ?? chosenDirection ?? false
  const activeRing = rings[activeIndex] ?? { points: [], into_ring_is_exit: intoRingIsExit }

  // activeIndex = số vòng đang có: chưa chọn vòng nào, chạm lên khung sẽ mở vòng mới
  function startEditing(next: RingDraft) {
    setDraft(next)
    setIsEditing(true)
    setSaveError(null)
  }
  function handleRedraw(index: number) {
    const redrawn = draftOf(shown.rings).map((ring, position) => (position === index ? { ...ring, points: [] } : ring))
    startEditing({ rings: redrawn, activeIndex: index, drawingIndex: index })
  }
  function handleAddPoint(point: [number, number]) {
    const next = placePoint(draft, point, intoRingIsExit)
    if (next === 'max-rings') {
      pushToast(t('Đã đủ {{n}} vòng. Bỏ bớt một vòng, hoặc chọn một vòng rồi bấm Hoàn tác điểm để sửa.', { n: MAX_RINGS }), 'error')
      return
    }
    if (next === 'max-points') {
      pushToast(t('Vòng đã đủ {{n}} điểm. Chạm điểm đầu để khép vòng.', { n: MAX_POINTS }), 'error')
      return
    }
    setDraft(next)
  }
  function handleCancel() {
    setDraft({ rings: draftOf(shown.rings), activeIndex: 0, drawingIndex: null })
    setIsEditing(false)
    setSaveError(null)
  }

  async function save(next: CountingRing[]) {
    setSaveError(null)
    try {
      const result = await mutation.mutateAsync({ cameraId: camera._id, rings: next })
      setDraft({ rings: next, activeIndex: 0, drawingIndex: null })
      setIsEditing(false)
      setConfirming(null)
      if (next.length === 0) {
        pushToast(
          result.ring_delivered
            ? t('Camera đếm chim dùng lại vòng mặc định.')
            : t('Camera đếm chim dùng lại vòng mặc định khi kết nối lại.'),
          'success',
        )
        return
      }
      pushToast(
        result.ring_delivered
          ? t('Đã lưu vòng đếm và gửi tới camera đếm chim.')
          : t('Đã lưu vòng đếm. Camera đếm chim sẽ nhận khi kết nối lại.'),
        'success',
      )
    } catch (error) {
      setConfirming(null)
      setSaveError(getErrorMessage(error, t('Lưu vòng đếm thất bại')))
    }
  }

  function handleConfirm() {
    if (!confirming) return
    if (confirming.kind === 'default') return void save([])
    // Xoá vòng cuối cùng thì camera về vòng mặc định
    void save(draftOf(shown.rings).filter((_, index) => index !== confirming.index))
  }

  const drawnRings = closedRings(draft)?.map(ring => ({ ...ring, into_ring_is_exit: intoRingIsExit })) ?? null
  const canSave = drawnRings !== null && (knownDirection !== undefined || chosenDirection !== null)
  const drawingPoints = drawingIndex === null ? 0 : rings[drawingIndex].points.length
  const otherRingsLocked = !canSelectOtherRing(draft)
  // Đang chọn một vòng đã khép: chạm lên khung là mở vòng mới, nên nói cách sửa vòng này
  const closedRingSelected = drawingIndex === null && activeIndex < rings.length

  return (
    <div className="space-y-3">
      {/* Khung video giới hạn bề rộng để các nút vẽ vẫn nằm trong màn hình */}
      <div className="relative mx-auto w-full max-w-3xl">
        <CountingRingCanvas
          videoRef={videoRef}
          rings={(isEditing ? rings : shown.rings).map(ring => ring.points)}
          activeIndex={activeIndex}
          drawingIndex={drawingIndex}
          isEditing={isEditing}
          onAddPoint={handleAddPoint}
          onTapPoint={pointIndex => setDraft(tapPoint(draft, pointIndex))}
        />
        {status !== 'playing' && (
          <div className="absolute left-1/2 top-3 -translate-x-1/2 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
            <span>
              {status === 'connecting'
                ? t('Đang mở hình trực tiếp…')
                : t('Chưa có hình trực tiếp (nền đen), vẫn đặt điểm và lưu được')}
            </span>
            {status === 'failed' && (
              <button type="button" onClick={retry} className="inline-flex items-center gap-1 underline">
                <RefreshCw className="w-3 h-3" /> {t('Thử lại')}
              </button>
            )}
          </div>
        )}
      </div>

      {saveError && <ErrorNotice>{saveError}</ErrorNotice>}

      {isEditing ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {rings.map((ring, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setDraft(selectRing(draft, index))}
                disabled={otherRingsLocked && index !== activeIndex}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm disabled:opacity-40',
                  index === activeIndex ? 'border-charcoal bg-charcoal text-white' : 'border-warmGray/20 text-charcoal',
                )}
              >
                {t('Vòng {{n}}', { n: index + 1 })}
                <span className="ml-1 text-xs opacity-70">({ring.points.length})</span>
              </button>
            ))}
            {activeIndex < rings.length && (
              <Button variant="secondary" size="sm" onClick={() => setDraft(removeRing(draft))} disabled={mutation.isPending}>
                <Trash2 className="w-4 h-4" /> {t('Bỏ vòng này')}
              </Button>
            )}
          </div>

          <p className="text-sm text-warmGray">
            {drawingPoints >= MIN_POINTS && t('Chạm lại điểm đầu (chấm to) để khép vòng.')}
            {drawingPoints > 0 && drawingPoints < MIN_POINTS && t('Đặt đủ {{min}} điểm rồi chạm lại điểm đầu để khép vòng. Khép hoặc hoàn tác vòng này trước khi chọn vòng khác.', { min: MIN_POINTS })}
            {closedRingSelected && t('Vòng {{n}} đã khép. Bấm Hoàn tác điểm để mở lại và thêm điểm, chạm một điểm để xoá điểm đó. Chạm chỗ trống trên khung để vẽ vòng mới.', { n: activeIndex + 1 })}
            {drawingPoints === 0 && !closedRingSelected && t('Chạm lên khung để đặt từng điểm quanh miệng lỗ ({{min}}–{{max}} điểm), rồi chạm lại điểm đầu để khép vòng. Khép xong, chạm tiếp lên khung để vẽ vòng mới (tối đa {{rings}} vòng). Chạm vào một điểm để xoá.', { min: MIN_POINTS, max: MAX_POINTS, rings: MAX_RINGS })}
          </p>

          {knownDirection === undefined && (
            <div className="flex flex-col gap-2">
              <span className="label-caption">{t('Camera đặt ở đâu? Camera đếm chim chưa báo vòng mặc định nên cần chọn một lần.')}</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setChosenDirection(true)}
                  className={cn('rounded-xl border px-3 py-2 text-left text-sm', chosenDirection === true ? 'border-charcoal bg-charcoal/5' : 'border-warmGray/20')}
                >
                  <span className="font-semibold text-charcoal">{t('Camera trong nhà')}</span>
                  <span className="block text-xs text-warmGray">{t('Chim bay vào vòng là chim ra khỏi tổ')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChosenDirection(false)}
                  className={cn('rounded-xl border px-3 py-2 text-left text-sm', chosenDirection === false ? 'border-charcoal bg-charcoal/5' : 'border-warmGray/20')}
                >
                  <span className="font-semibold text-charcoal">{t('Camera ngoài trời')}</span>
                  <span className="block text-xs text-warmGray">{t('Chim bay vào vòng là chim về tổ')}</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setDraft(undoPoint(draft))} disabled={(drawingIndex === null ? activeRing.points.length === 0 : drawingPoints === 0) || mutation.isPending}>
                <Undo2 className="w-4 h-4" /> {t('Hoàn tác điểm')}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setDraft(clearRing(draft))} disabled={activeRing.points.length === 0 || mutation.isPending}>
                <Trash2 className="w-4 h-4" /> {t('Xoá hết')}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={handleCancel} disabled={mutation.isPending}>
                <X className="w-4 h-4" /> {t('Huỷ')}
              </Button>
              <Button variant="primary" size="sm" onClick={() => { if (drawnRings) void save(drawnRings) }} disabled={!canSave || mutation.isPending} loading={mutation.isPending}>
                <Save className="w-4 h-4" /> {t('Lưu vòng đếm')}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-3">
          {shown.rings.length === 0 && (
            <p className="text-sm text-warmGray">{t('Chưa có vòng đếm, camera đếm chim dùng vòng mặc định trong cấu hình.')}</p>
          )}
          {/* Các vòng nằm chung một khung, ngăn bằng vạch mảnh; vẽ lại và xoá là nút biểu tượng */}
          {shown.rings.length > 0 && (
            <ul className="divide-y divide-warmGray/10 rounded-2xl border border-warmGray/15 px-4">
              {shown.rings.map((ring, index) => (
                <li key={index} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="font-semibold text-charcoal">
                    {t('Vòng {{n}}', { n: index + 1 })}
                    <span className="ml-2 font-normal text-warmGray">
                      {shown.isDefault ? t('Vòng mặc định') : t('{{n}} điểm', { n: ring.points.length })}
                    </span>
                  </span>
                  {!readOnly && <div className="flex gap-1">
                    <Button variant="icon" size="sm" onClick={() => handleRedraw(index)} disabled={mutation.isPending} aria-label={t('Vẽ lại')} title={t('Vẽ lại')}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    {!shown.isDefault && (
                      <Button variant="icon" size="sm" onClick={() => setConfirming({ kind: 'delete', index })} disabled={mutation.isPending} aria-label={t('Xoá')} title={t('Xoá')}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>}
                </li>
              ))}
            </ul>
          )}
          {!readOnly && <div className="flex flex-wrap justify-end gap-2">
            {!shown.isDefault && (
              <Button variant="secondary" size="sm" onClick={() => setConfirming({ kind: 'default' })} disabled={mutation.isPending}>
                <RotateCcw className="w-4 h-4" /> {t('Dùng lại vòng mặc định')}
              </Button>
            )}
            {shown.rings.length < MAX_RINGS && (
              <Button variant="primary" size="sm" onClick={() => startEditing({ rings: draftOf(shown.rings), activeIndex: shown.rings.length, drawingIndex: null })} disabled={mutation.isPending}>
                <Plus className="w-4 h-4" /> {shown.rings.length > 0 ? t('Vẽ thêm vòng') : t('Vẽ vòng đếm')}
              </Button>
            )}
          </div>}
        </div>
      )}

      <ConfirmModal
        open={confirming !== null}
        title={confirming?.kind === 'default' ? 'Dùng lại vòng mặc định?' : 'Xoá vòng này?'}
        description={
          confirming?.kind === 'delete' && shown.rings.length > 1
            ? 'Camera đếm chim chỉ đếm bằng các vòng còn lại. Số đếm trước và sau khi đổi vòng không so được với nhau.'
            : 'Camera đếm chim sẽ dùng lại vòng mặc định trong cấu hình. Số đếm trước và sau khi đổi vòng không so được với nhau.'
        }
        // Tiêu đề đã nói rõ "vòng mặc định": nút ghi ngắn để hai nút bằng nhau mà không xuống dòng
        confirmLabel={confirming?.kind === 'default' ? 'Dùng lại' : 'Xoá vòng'}
        danger
        loading={mutation.isPending}
        onConfirm={handleConfirm}
        onCancel={() => setConfirming(null)}
      />
    </div>
  )
}
