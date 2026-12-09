import HeaderTitleBadge from '@/components/layouts/HeaderTitleBadge';
import InfoTip from '@/components/ui/InfoTip';
import { useLocation } from 'react-router-dom';
import { usePermission } from '@/hooks/common/usePermission';
import { useExpertDecisionRights } from '@/hooks/domain-expert/useExpertDecisionRights';
import { t } from '@/i18n';

// Huy hiệu quyền: từ màn 2xl ghi cả tên quyền, màn hẹp hơn chỉ còn nút (i) để tên trang không bị cắt; tên quyền luôn nằm đầu câu giải thích
function RightsBadge({ label, explanation }: { label: string; explanation: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full border border-warmGray/20 bg-white/60 py-0.5 pl-0.5 pr-0.5 2xl:pl-2.5">
      <span className="hidden text-small font-medium text-graphite 2xl:inline">{label}</span>
      <InfoTip>
        <strong className="font-semibold">{label}.</strong> {explanation}
      </InfoTip>
    </span>
  );
}

// Badge quyền của Farm Owner, Kỹ thuật viên trên trang chuyên gia: nằm ở header cạnh tên trang; câu đầy đủ nằm trong nút (i) vì điện thoại không rê chuột được
export default function ExpertReadOnlyBadge() {
  const isOwner = usePermission('FARM_OWNER');
  const isTechnician = usePermission('FARM_TECHNICIAN');
  const { canDecide, farmKnown } = useExpertDecisionRights();
  const { pathname } = useLocation();
  // Kỹ thuật viên chỉ đọc tham số, lịch đếm, luật thời tiết
  if (isTechnician) {
    return (
      <HeaderTitleBadge>
        <RightsBadge label={t('Chỉ xem')} explanation={t('Chuyên gia đặt các tham số này. Bạn xem để đối chiếu khi làm việc tại nhà yến.')} />
      </HeaderTitleBadge>
    );
  }
  // Chưa biết farm có chuyên gia hay chưa (đang tải): không hiện gì kẻo nói sai
  if (!isOwner || !farmKnown) return null;

  // Tham số chỉ chuyên gia chỉnh ở mọi trại; trại chưa có chuyên gia thì chủ nhà yến chỉ kiểm chứng cảnh báo thay
  const actsOnVerdicts = canDecide && pathname.startsWith('/domain-expert/alert-verdicts');
  const label = actsOnVerdicts ? t('Quyết định thay') : t('Chỉ xem');
  let explanation = t('Chuyên gia chỉnh tham số, lịch đếm, vòng đếm, luật thời tiết, hồ sơ và luật khuyến nghị, bạn xem để theo dõi và áp dụng hồ sơ đã duyệt. Kiểm chứng cảnh báo và kết luận do chuyên gia làm, bạn nhắc được.');
  if (actsOnVerdicts) explanation = t('Trang trại chưa có chuyên gia: bạn kiểm chứng cảnh báo suy luận thay chuyên gia. Tham số, luật và hồ sơ chỉ chuyên gia chỉnh.');
  else if (canDecide) explanation = t('Chỉ chuyên gia chỉnh tham số, lịch đếm, vòng đếm, luật thời tiết, hồ sơ và luật khuyến nghị. Trang trại chưa có chuyên gia nên các giá trị giữ nguyên tới khi bạn mời chuyên gia.');

  return (
    <HeaderTitleBadge>
      <RightsBadge label={label} explanation={explanation} />
    </HeaderTitleBadge>
  );
}
