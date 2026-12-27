import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padded?: boolean;
  soft?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { className, interactive = false, padded = true, soft = false, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn(
        soft ? 'panel-soft' : 'panel',
        padded && 'p-5',
        interactive && 'panel-interactive hover:-translate-y-0.5',
        className,
      )}
      {...props}
    />
  );
});
