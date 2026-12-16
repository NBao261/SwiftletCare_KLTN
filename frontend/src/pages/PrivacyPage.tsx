import { Navigate } from 'react-router-dom';

import AuthBackLink from '@/components/auth/AuthBackLink';
import PrivacyPolicy from '@/components/common/PrivacyPolicy';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/stores/authStore';
import { useLanguageStore, type Lang } from '@/stores/languageStore';
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import { t } from '@/i18n'

// Bản công khai; đã đăng nhập thì chuyển sang tab Quyền riêng tư của Cài đặt
export default function PrivacyPage(): JSX.Element | null {
  useDocumentTitle(t('Chính sách quyền riêng tư'))
  const isAuthenticated = useAuthStore(s => s.isAuthenticated);
  const hasHydrated = useAuthStore(s => s.hasHydrated);
  const lang = useLanguageStore(s => s.lang);
  const setLang = useLanguageStore(s => s.setLang);

  if (!hasHydrated) return null;
  if (isAuthenticated) return <Navigate to="/settings?tab=privacy" replace />;

  return (
    <div className="min-h-screen bg-[url('/Background_auth.webp')] bg-cover bg-fixed bg-center p-4 sm:p-8">
      <article className="mx-auto max-w-6xl rounded-3xl bg-white px-6 py-6 shadow-popover sm:px-10 sm:py-8">
        <div className="mb-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img src="/Logo_SCare_Icon.png" alt="" className="h-10 w-10 shrink-0 rounded-[10px] object-cover" />
            {/* Điện thoại không đủ chỗ cho chữ logo cạnh nút ngôn ngữ và nút quay lại: chỉ giữ biểu tượng, tên vẫn đọc được qua sr-only */}
            <span className="sr-only sm:hidden">SwiftletCare</span>
            <img src="/Logo_SCare_Text.png" alt="SwiftletCare" className="hidden h-8 w-auto shrink-0 sm:block" />
          </div>
          <div className="flex items-center gap-2">
            {/* Trang công khai không có header nên tự đặt nút đổi ngôn ngữ */}
            <div className="flex rounded-full border border-warmGray/20 p-0.5">
              {(['vi', 'en'] as Lang[]).map(option => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setLang(option)}
                  aria-pressed={lang === option}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-bold transition-colors',
                    lang === option ? 'bg-charcoal text-white' : 'text-warmGray hover:text-charcoal',
                  )}
                >
                  {option.toUpperCase()}
                </button>
              ))}
            </div>
            <AuthBackLink label={lang === 'en' ? 'Back to sign in' : undefined} />
          </div>
        </div>
        <PrivacyPolicy />
      </article>
    </div>
  );
}
