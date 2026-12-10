// DomainExpertReviewsPage.tsx: Màn hình thẩm định thay đổi tham số, đề xuất sửa tham số và đề xuất hệ số mờ

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { NotificationFocusState } from '@/constants/notificationTargets';
import { AlertTriangle } from 'lucide-react';
import { useZoneStore } from '@/stores/zoneStore';
import { useToastStore } from '@/stores/toastStore';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { Button, SectionCard } from '@/components/ui';
import StatusTabs from '@/components/common/StatusTabs';
import { type SelectMenuOption } from '@/components/ui/SelectMenu';
import ChoiceChips from '@/components/ui/ChoiceChips';
import FilteredEmptyState from '@/components/common/FilteredEmptyState';
import EmptyState from '@/components/ui/EmptyState';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import {
  useParameterReviews,
  useAcceptParameterReview,
  useRevertParameterReview,
  useCoefficientProposals,
  useApproveCoefficientProposal,
  useRejectCoefficientProposal,
  useApplyProposal,
  useRejectReviewProposal,
} from '@/hooks/domain-expert/useExpertReviews';
import ParameterReviewCard, { type ReviewPlaces } from '@/components/features/domain-expert/reviews/ParameterReviewCard';
import { useAllZones, useHouses } from '@/hooks/shared/useFarms';
import CoefficientProposalCard from '@/components/features/domain-expert/reviews/CoefficientProposalCard';
import ParameterProposalCard from '@/components/features/domain-expert/reviews/ParameterProposalCard';
import type {
  ParameterReviewStatus,
  CoefficientProposalStatus,
} from '@/types/expert/reviews.types';
import { useExpertDecisionRights } from '@/hooks/domain-expert/useExpertDecisionRights';
import { t } from '@/i18n';

type ActiveTab = 'reviews' | 'proposals';

// Trần limit của backend, dùng khi mở một mục từ thông báo
const FOCUS_LIMIT = 100;

const REVIEW_STATUS_OPTIONS: SelectMenuOption<ParameterReviewStatus | 'ALL'>[] = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { value: 'ACCEPTED', label: 'Đã giữ' },
  { value: 'REVERTED', label: 'Đã hoàn tác' },
  { value: 'ADJUSTED', label: 'Chuyên gia đã chỉnh' },
];

// Một bộ lọc cho cả đề xuất sửa tham số và đề xuất hệ số mờ
type ProposalFilter = 'PENDING' | 'APPLIED' | 'REJECTED' | 'ALL';

const PROPOSAL_STATUS_OPTIONS: SelectMenuOption<ProposalFilter>[] = [
  { value: 'PENDING', label: 'Chờ quyết định' },
  { value: 'APPLIED', label: 'Đã áp dụng' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'ALL', label: 'Tất cả trạng thái' },
];

const PARAMETER_PROPOSAL_STATUS: Record<Exclude<ProposalFilter, 'ALL'>, ParameterReviewStatus> = {
  PENDING: 'PROPOSED',
  APPLIED: 'ACCEPTED',
  REJECTED: 'REJECTED',
};

const COEFFICIENT_PROPOSAL_STATUS: Record<Exclude<ProposalFilter, 'ALL'>, CoefficientProposalStatus> = {
  PENDING: 'PROPOSED',
  APPLIED: 'APPROVED',
  REJECTED: 'REJECTED',
};

export default function DomainExpertReviewsPage() {
  const { isExpert, canEditParameters: canDecide } = useExpertDecisionRights();
  // Trang ở cấp farm: mục theo nhà, theo camera không có Zone nên không lọc theo Zone đang chọn
  const { selectedFarmId } = useZoneStore();
  const farmId = selectedFarmId || '';
  // Tên Zone và nhà dựng một lần cho mọi thẻ mục duyệt
  const { data: allZones } = useAllZones();
  const { data: houses } = useHouses(farmId || undefined);
  const places = useMemo<ReviewPlaces>(() => ({
    zoneNames: new Map((allZones ?? []).map(zone => [zone._id, `${zone.houseName} · ${zone.name}`])),
    houseNames: new Map((houses ?? []).map(house => [house._id, house.name])),
  }), [allZones, houses]);

  const pushToast = useToastStore((state) => state.push);
  const apiErrorMessage = useApiErrorMessage();

  // Hàng đợi việc mở thẳng tab đề xuất bằng ?tab=proposals
  const [searchParams] = useSearchParams();
  const opensProposals = searchParams.get('tab') === 'proposals';
  const [activeTab, setActiveTab] = useState<ActiveTab>(opensProposals ? 'proposals' : 'reviews');
  // Mở từ thông báo (mã qua history state): xem mọi trạng thái, vì mục đã quyết định không nằm trong "chờ duyệt"
  const location = useLocation();
  const focusId = (location.state as NotificationFocusState | null)?.reviewId ?? null;
  const [reviewStatusFilter, setReviewStatusFilter] = useState<ParameterReviewStatus | 'ALL'>(focusId ? 'ALL' : 'PENDING_REVIEW');
  const [proposalStatusFilter, setProposalStatusFilter] = useState<ProposalFilter>(focusId ? 'ALL' : 'PENDING');
  // Bấm thông báo khi trang đang mở chỉ đổi location: đặt lại tab và bỏ lọc theo mỗi lần bấm
  useEffect(() => {
    if (opensProposals) setActiveTab('proposals');
    if (!focusId) return;
    setReviewStatusFilter('ALL');
    setProposalStatusFilter('ALL');
  }, [focusId, opensProposals, location.key]);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Mục của thông báo có thể cũ hơn 20 mục mới nhất: lấy 100, trần của backend
  const focusLimit = focusId ? FOCUS_LIMIT : undefined;
  // 1. Data hooks với usePaginatedListQuery
  const {
    records: reviews,
    isLoading: isLoadingReviews,
    isError: isReviewsError,
    refetch: refetchReviews,
  } = useParameterReviews({
    farmId,
    kind: 'CHANGE',
    status: reviewStatusFilter === 'ALL' ? undefined : reviewStatusFilter,
    limit: focusLimit,
  });

  const {
    records: parameterProposals,
    isLoading: isLoadingParameterProposals,
    isError: isParameterProposalsError,
    refetch: refetchParameterProposals,
  } = useParameterReviews({
    farmId,
    kind: 'PROPOSAL',
    status: proposalStatusFilter === 'ALL' ? undefined : PARAMETER_PROPOSAL_STATUS[proposalStatusFilter],
    limit: focusLimit,
  });

  const {
    records: proposals,
    isLoading: isLoadingProposals,
    isError: isProposalsError,
    refetch: refetchProposals,
  } = useCoefficientProposals({
    farmId,
    status: proposalStatusFilter === 'ALL' ? undefined : COEFFICIENT_PROPOSAL_STATUS[proposalStatusFilter],
    limit: focusLimit,
  });

  // Query đếm tổng số pending để hiển thị badge tab
  const { total: pendingReviewsCount = 0 } = useParameterReviews({
    farmId,
    kind: 'CHANGE',
    status: 'PENDING_REVIEW',
  });
  const { total: pendingParameterProposalsCount = 0 } = useParameterReviews({
    farmId,
    kind: 'PROPOSAL',
    status: 'PROPOSED',
  });
  const { total: pendingProposalsCount = 0 } = useCoefficientProposals({
    farmId,
    status: 'PROPOSED',
  });

  // 2. Mutation hooks
  const acceptMutation = useAcceptParameterReview();
  const revertMutation = useRevertParameterReview();
  const approveProposalMutation = useApproveCoefficientProposal();
  const rejectProposalMutation = useRejectCoefficientProposal();
  const applyParameterProposalMutation = useApplyProposal();
  const rejectParameterProposalMutation = useRejectReviewProposal();

  // Handlers for Parameter Reviews
  const handleAcceptReview = async (reviewId: string) => {
    try {
      setProcessingId(reviewId);
      await acceptMutation.mutateAsync(reviewId);
      pushToast('Đã giữ thay đổi tham số.', 'success');
      void refetchReviews();
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không giữ được thay đổi. Thử lại.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRevertReview = async (reviewId: string) => {
    try {
      setProcessingId(reviewId);
      await revertMutation.mutateAsync(reviewId);
      pushToast('Đã hoàn tác, tham số về giá trị cũ.', 'success');
      void refetchReviews();
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không hoàn tác được. Thử lại.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  // Handlers for Coefficient Proposals
  const handleApproveProposal = async (proposalId: string) => {
    try {
      setProcessingId(proposalId);
      await approveProposalMutation.mutateAsync(proposalId);
      pushToast('Đã duyệt và áp dụng đề xuất hệ số mờ.', 'success');
      void refetchProposals();
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không duyệt được đề xuất. Thử lại.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectProposal = async (proposalId: string, note: string): Promise<boolean> => {
    try {
      setProcessingId(proposalId);
      await rejectProposalMutation.mutateAsync({ proposalId, note });
      pushToast('Đã từ chối đề xuất hệ số mờ kèm lý do chuyên môn.', 'success');
      void refetchProposals();
      return true;
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không từ chối được đề xuất. Thử lại.'), 'error');
      return false;
    } finally {
      setProcessingId(null);
    }
  };

  // Handlers for parameter proposals
  const handleApplyParameterProposal = async (reviewId: string, values: Record<string, number>) => {
    try {
      setProcessingId(reviewId);
      await applyParameterProposalMutation.mutateAsync({ reviewId, values });
      pushToast('Đã áp dụng đề xuất sửa tham số.', 'success');
      void refetchParameterProposals();
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không áp dụng được đề xuất. Thử lại.'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectParameterProposal = async (reviewId: string, note: string): Promise<boolean> => {
    try {
      setProcessingId(reviewId);
      await rejectParameterProposalMutation.mutateAsync({ reviewId, note });
      pushToast('Đã từ chối đề xuất sửa tham số.', 'success');
      void refetchParameterProposals();
      return true;
    } catch (error: unknown) {
      pushToast(apiErrorMessage(error, 'Không từ chối được đề xuất. Thử lại.'), 'error');
      return false;
    } finally {
      setProcessingId(null);
    }
  };

  // Đề xuất sửa tham số cũng mang thông báo parameter_review: mã nằm ở tab Đề xuất thì chuyển sang đó, một lần mỗi lần bấm
  const switchedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || switchedFor.current === location.key || !parameterProposals.some(review => review._id === focusId)) return;
    switchedFor.current = location.key;
    setActiveTab('proposals');
  }, [focusId, parameterProposals, location.key]);
  // Cuộn tới thẻ của thông báo khi nó đã hiện, một lần mỗi lần bấm, không cuộn lại khi đổi tab
  const hasFocusedCard = Boolean(focusId) && (activeTab === 'reviews'
    ? reviews.some(review => review._id === focusId)
    : proposals.some(proposal => proposal._id === focusId) || parameterProposals.some(review => review._id === focusId));
  const scrolledFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focusId || !hasFocusedCard || scrolledFor.current === location.key) return;
    scrolledFor.current = location.key;
    document.getElementById(`review-${focusId}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusId, hasFocusedCard, location.key]);
  // Tải xong mà không thấy mục ở đâu: nói rõ thay vì để trang như không có gì
  const isFocusMissing = Boolean(focusId) && !isLoadingReviews && !isLoadingParameterProposals && !isLoadingProposals
    && !isReviewsError && !isParameterProposalsError && !isProposalsError
    && !reviews.some(review => review._id === focusId)
    && !parameterProposals.some(review => review._id === focusId)
    && !proposals.some(proposal => proposal._id === focusId);
  // Thẻ của thông báo được viền nổi bật
  const focusClass = (id: string): string => (id === focusId ? 'rounded-2xl ring-2 ring-climateOrange ring-offset-2' : '');

  const isReviewFiltered = reviewStatusFilter !== 'ALL';
  const isProposalFiltered = proposalStatusFilter !== 'ALL';

  // Render danh sách thay đổi tham số
  const renderReviewsContent = () => {
    if (isLoadingReviews) {
      return <LoadingSkeleton count={3} className="h-44 w-full rounded-2xl" />;
    }

    if (isReviewsError) {
      return (
        <div className="p-8">
          <EmptyState
            icon={<AlertTriangle className="h-8 w-8 text-alertRed" />}
            title={t('Không tải được danh sách thay đổi tham số')}
            description={t('Kiểm tra kết nối mạng rồi thử lại.')}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void refetchReviews()}
              >
                {t('Thử lại')}
              </Button>
            }
          />
        </div>
      );
    }

    if (reviews.length === 0) {
      if (reviewStatusFilter === 'PENDING_REVIEW') {
        return <FilteredEmptyState title={t('Không có thay đổi nào chờ duyệt')} description={t('Các thay đổi đã giữ hoặc đã hoàn tác vẫn được lưu lại.')} onShowAll={() => setReviewStatusFilter('ALL')} />;
      }
      if (isReviewFiltered) {
        return <FilteredEmptyState title={t('Không có mục nào ở trạng thái này')} description={t('Đổi bộ lọc hoặc xem mọi trạng thái.')} onShowAll={() => setReviewStatusFilter('ALL')} />;
      }
      return <FilteredEmptyState title={t('Chưa có thay đổi tham số nào')} description={t('Thay đổi ngưỡng, hệ số mờ đã áp khi chủ nhà yến chấp nhận khuyến nghị sẽ hiện ở đây để chuyên gia xem lại.')} />;
    }

    return (
      <div className="grid grid-cols-1 gap-4">
        {reviews.map((review) => (
          <div key={review._id} id={`review-${review._id}`} className={focusClass(review._id)}>
            <ParameterReviewCard
              review={review}
              onAccept={handleAcceptReview}
              onRevert={handleRevertReview}
              isProcessing={processingId === review._id}
              readOnly={!isExpert}
              places={places}
            />
          </div>
        ))}
      </div>
    );
  };

  // Render danh sách đề xuất hệ số mờ
  const renderProposalsContent = () => {
    if (isLoadingProposals || isLoadingParameterProposals) {
      return <LoadingSkeleton count={3} className="h-44 w-full rounded-2xl" />;
    }

    if (isProposalsError || isParameterProposalsError) {
      return (
        <div className="p-8">
          <EmptyState
            icon={<AlertTriangle className="h-8 w-8 text-alertRed" />}
            title={t('Không tải được danh sách đề xuất')}
            description={t('Kiểm tra kết nối mạng rồi thử lại.')}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void refetchProposals();
                  void refetchParameterProposals();
                }}
              >
                {t('Thử lại')}
              </Button>
            }
          />
        </div>
      );
    }

    if (proposals.length === 0 && parameterProposals.length === 0) {
      if (proposalStatusFilter === 'PENDING') {
        return <FilteredEmptyState title={t('Không có đề xuất nào chờ quyết định')} description={t('Các đề xuất đã áp dụng hoặc đã từ chối vẫn được lưu lại.')} onShowAll={() => setProposalStatusFilter('ALL')} />;
      }
      if (isProposalFiltered) {
        return <FilteredEmptyState title={t('Không có mục nào ở trạng thái này')} description={t('Đổi bộ lọc hoặc xem mọi trạng thái.')} onShowAll={() => setProposalStatusFilter('ALL')} />;
      }
      return <FilteredEmptyState title={t('Chưa có đề xuất nào')} description={t('Đề xuất của kỹ thuật viên khi báo cảnh báo nhầm, đề xuất của hệ thống và đề xuất hệ số mờ sẽ hiện ở đây.')} />;
    }

    return (
      <div className="grid grid-cols-1 gap-4">
        {parameterProposals.map((review) => (
          <div key={review._id} id={`review-${review._id}`} className={focusClass(review._id)}>
            <ParameterProposalCard
              // Backend cập nhật đề xuất cảnh báo giả tại chỗ: đổi key để ô nhập lấy lại giá trị mới
              key={`${review._id}-${review.updated_at}`}
              review={review}
              places={places}
              canDecide={canDecide}
              onApply={handleApplyParameterProposal}
              onReject={handleRejectParameterProposal}
              isProcessing={processingId === review._id}
            />
          </div>
        ))}
        {proposals.map((proposal) => (
          <div key={proposal._id} id={`review-${proposal._id}`} className={focusClass(proposal._id)}>
            <CoefficientProposalCard
              proposal={proposal}
              onApprove={handleApproveProposal}
              onReject={handleRejectProposal}
              isProcessing={processingId === proposal._id}
              readOnly={!canDecide}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <SectionCard
      className="flex-1"
      description={activeTab === 'reviews'
        ? t('Giữ hoặc hoàn tác thay đổi ngưỡng, hệ số mờ đã áp khi chủ nhà yến chấp nhận khuyến nghị.')
        : t('Áp dụng hoặc từ chối đề xuất sửa tham số của kỹ thuật viên, của hệ thống và đề xuất hệ số mờ.')}
      // Hai tab nằm góc trên phải của khung, ngang dòng mô tả
      action={(
        <StatusTabs
          ariaLabel={t('Duyệt & đề xuất')}
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'reviews', label: t('Duyệt thay đổi tham số'), badge: pendingReviewsCount },
            { id: 'proposals', label: t('Đề xuất'), badge: pendingProposalsCount + pendingParameterProposalsCount },
          ]}
        />
      )}
    >

      {isFocusMissing && (
        <p className="rounded-2xl bg-climateOrange/10 px-4 py-3 text-sm text-charcoal">
          {t('Không thấy mục của thông báo này trong 100 mục mới nhất. Mục có thể đã bị xoá.')}
        </p>
      )}

      {/* Lọc trạng thái dàn thành hàng chip, mặc định "Chờ duyệt"; rê chuột vào chip khác thì tô đen */}
      {activeTab === 'reviews' ? (
        <ChoiceChips value={reviewStatusFilter} options={REVIEW_STATUS_OPTIONS} onChange={setReviewStatusFilter} ariaLabel={t('Lọc theo trạng thái duyệt tham số')} />
      ) : (
        <ChoiceChips value={proposalStatusFilter} options={PROPOSAL_STATUS_OPTIONS} onChange={setProposalStatusFilter} ariaLabel={t('Lọc theo trạng thái đề xuất')} />
      )}

      {activeTab === 'reviews' ? renderReviewsContent() : renderProposalsContent()}
    </SectionCard>
  );
}
