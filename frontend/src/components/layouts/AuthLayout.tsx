import { Suspense, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { BirdIcon, HeartbeatIcon, ThermometerSimpleIcon } from '@phosphor-icons/react';

import AuthBackLink from '@/components/auth/AuthBackLink';
import { t } from '@/i18n';
import { cn } from '@/lib/cn';
import { AUTH_LOGO_ICON_ID, AUTH_LOGO_TEXT_ID } from '@/stores/loginSplashStore';

// Ảnh nền màn xác thực, dùng cho cả nền trang lẫn khung ảnh
const AUTH_BACKGROUND_CLASS = "bg-[url('/Background_auth.webp')] bg-cover bg-center";
// Mỗi nửa khung trắng: rộng nửa khung trừ lề 12px hai bên và khe 12px ở giữa
const HALF_PANE_CLASS = 'lg:absolute lg:inset-y-3 lg:w-[calc(50%-1.125rem)]';
// Hiệu ứng trượt giữa 2 nửa khung (quãng trượt = rộng 1 nửa + khe 12px)
const SLIDE_TRANSITION_CLASS = 'transition-transform duration-300 ease-in-out motion-reduce:transition-none';

// Khung chung của các trang đăng nhập
export default function AuthLayout(): JSX.Element {
  const { pathname } = useLocation();
  const isLogin = pathname === '/login';

  return (
    <div className={cn('flex min-h-screen items-center justify-center p-4 sm:p-8 lg:p-12', AUTH_BACKGROUND_CLASS)}>
      <div className="relative w-full max-w-6xl rounded-3xl bg-white p-3 shadow-popover lg:h-[680px]">
        {/* Nửa form: logo + nội dung trang con */}
        <div
          className={cn(
            'flex flex-col overflow-y-auto px-4 pb-6 pt-4 sm:px-6 lg:left-3',
            HALF_PANE_CLASS,
            SLIDE_TRANSITION_CLASS,
            !isLogin && 'lg:translate-x-[calc(100%+0.75rem)]',
          )}
        >
          {/* Hàng đầu: logo bên trái (cùng ảnh, cỡ với sidebar), nút quay lại đăng nhập bên phải khi ở trang khác */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img id={AUTH_LOGO_ICON_ID} src="/Logo_SCare_Icon.png" alt="" className="h-10 w-10 shrink-0 rounded-[10px] object-cover" />
              {/* Màn hẹp: nút quay lại cần chỗ nên trang khác đăng nhập chỉ giữ icon logo */}
              <img id={AUTH_LOGO_TEXT_ID} src="/Logo_SCare_Text.png" alt="SwiftletCare" className={cn('h-8 w-auto shrink-0', !isLogin && 'hidden sm:block')} />
            </div>
            {!isLogin && <AuthBackLink />}
          </div>

          <div key={pathname} className="mx-auto flex w-full max-w-sm flex-1 animate-fade-in flex-col justify-center py-4">
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </div>
        </div>

        {/* Nửa ảnh: ẩn trên mobile để form chiếm trọn khung */}
        <div
          className={cn(
            'hidden overflow-hidden rounded-2xl lg:right-3 lg:flex',
            HALF_PANE_CLASS,
            AUTH_BACKGROUND_CLASS,
            SLIDE_TRANSITION_CLASS,
            !isLogin && 'lg:-translate-x-[calc(100%+0.75rem)]',
          )}
        >
          {/* Lớp tối dần từ trên xuống để chữ trắng đọc rõ trên nền trời sáng */}
          <span className="absolute inset-0 bg-gradient-to-b from-charcoal/80 via-charcoal/35 to-transparent" aria-hidden />

          <div className="relative flex w-full flex-col items-center justify-between px-10 py-12 text-center">
            <div className="max-w-md">
              <p className="text-small font-semibold text-white/70">{t('Hệ thống giám sát nhà yến')}</p>
              <p className="mt-3 text-3xl font-bold leading-tight tracking-tight text-white">
                {t('Vi khí hậu ổn định,')}
                <br />
                {t('đàn yến ở lại.')}
              </p>
              <p className="mt-4 text-sm leading-relaxed text-white/80">
                {t('Theo dõi trực tiếp nhiệt độ, độ ẩm, NH3, CO2 và tiếng ồn của từng nhà yến. Bộ điều khiển tự chạy phun sương, quạt theo ngưỡng của từng Zone và phát loa ru theo lịch, kể cả khi mất kết nối Internet.')}
              </p>
            </div>

            {/* Thẻ kính mờ nêu 3 việc chính của hệ thống: không ghi số vì ngưỡng do Domain Expert đặt riêng từng nhà */}
            <div className="glass-panel grid w-full max-w-md grid-cols-3 gap-3 rounded-2xl p-3 shadow-glass backdrop-blur-xl">
              <StatChip icon={<ThermometerSimpleIcon size={16} weight="bold" />} label={t('Vi khí hậu')} />
              <StatChip icon={<BirdIcon size={16} weight="bold" />} label={t('Đếm chim')} />
              <StatChip icon={<HeartbeatIcon size={16} weight="bold" />} label={t('Sức khoẻ')} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface StatChipProps {
  icon: ReactNode;
  label: string;
}

// Ô chỉ số trong thẻ kính mờ: icon + tên chỉ số, không kèm số liệu
function StatChip({ icon, label }: StatChipProps): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl bg-white/80 p-3 text-left">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-limeMist text-charcoal">
        {icon}
      </span>
      <span className="text-sm font-semibold leading-snug text-charcoal">{label}</span>
    </div>
  );
}
