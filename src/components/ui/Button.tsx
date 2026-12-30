import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger' | 'ice';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'iconSm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'border border-gold-200/40 bg-gradient-to-br from-gold-300 to-gold-500 text-abyss-950 shadow-[0_12px_30px_-14px_rgba(229,183,108,0.65)] hover:brightness-105',
  secondary:
    'border border-white/10 bg-white/[0.045] text-slate-100 hover:border-white/20 hover:bg-white/[0.08]',
  ghost: 'border border-transparent text-slate-300 hover:bg-white/[0.06] hover:text-white',
  outline: 'border border-gold-400/30 bg-gold-400/[0.06] text-gold-200 hover:bg-gold-400/[0.12]',
  danger: 'border border-coral-400/25 bg-coral-400/10 text-coral-400 hover:bg-coral-400/20',
  ice: 'border border-ice-400/25 bg-ice-400/10 text-ice-300 hover:bg-ice-400/20',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-5 text-sm',
  icon: 'h-9 w-9 rounded-xl',
  iconSm: 'h-8 w-8 rounded-lg',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'secondary', size = 'md', loading = false, icon, children, disabled, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
});
