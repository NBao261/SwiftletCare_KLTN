import { InputHTMLAttributes, ReactNode, forwardRef, useId, useState } from 'react'
import { EyeIcon, EyeSlashIcon } from '@phosphor-icons/react'
import { cn } from '@/lib/cn'
import { t, tr } from '@/i18n'
import FieldError from '@/components/ui/FieldError'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  // Icon trái trong ô input (VD kính lúp cho ô tìm kiếm): không truyền thì input giữ nguyên như cũ.
  icon?: ReactNode
  // Lỗi cùng hàng nhãn để popup không đổi chiều cao
  errorInLabel?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label: rawLabel, error: rawError, icon, errorInLabel, className, id, placeholder, type, ...props }, ref) => {
    // Ô mật khẩu có nút hiện/ẩn bên phải
    const [isPasswordShown, setIsPasswordShown] = useState(false)
    const isPassword = type === 'password'
    // Không có id hay name thì nhãn vẫn phải gắn vào ô (FE_Design a11y): id tự sinh
    const generatedId = useId()
    const inputId = id ?? props.name ?? generatedId
    // Nhãn/lỗi/placeholder tự dịch theo VI/EN (chuỗi không có bản dịch giữ nguyên)
    const label = tr(rawLabel), error = tr(rawError)
    const errorId = `${inputId}-error`
    const describedBy = [props['aria-describedby'], error ? errorId : undefined].filter(Boolean).join(' ') || undefined
    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <div className="flex items-baseline justify-between gap-3">
            {/* Nhãn dài xuống dòng trong ô hẹp; chỉ giữ một dòng khi câu báo lỗi đứng cùng hàng */}
            <label htmlFor={inputId} className={cn('label-caption', errorInLabel ? 'shrink-0' : 'min-w-0 break-words')}>
              {label}
              {props.required && <span className="ml-0.5 text-alertRed" aria-hidden="true">*</span>}
            </label>
            {errorInLabel && error && <span title={error} className="min-w-0"><FieldError id={errorId} inline>{error}</FieldError></span>}
          </div>
        )}
        <div className="relative">
          {icon && (
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-warmGray">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            type={isPassword && isPasswordShown ? 'text' : type}
            className={cn('input', icon && 'pl-10', isPassword && 'pr-11', error && 'border-alertRed focus:border-alertRed', className)}
            placeholder={tr(placeholder)}
            {...props}
            aria-invalid={error ? true : props['aria-invalid']}
            aria-describedby={describedBy}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setIsPasswordShown(shown => !shown)}
              disabled={props.disabled}
              aria-pressed={isPasswordShown}
              aria-controls={inputId}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-warmGray transition-colors hover:text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-charcoal/20 disabled:opacity-50"
            >
              {/* Tên nút để trong chữ ẩn, không dùng aria-label: getByLabel('Mật khẩu') của e2e sẽ khớp cả nút */}
              <span className="sr-only">{isPasswordShown ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}</span>
              {isPasswordShown ? <EyeSlashIcon size={18} aria-hidden /> : <EyeIcon size={18} aria-hidden />}
            </button>
          )}
        </div>
        {!(errorInLabel && label) && error && <FieldError id={errorId}>{error}</FieldError>}
      </div>
    )
  },
)
Input.displayName = 'Input'
