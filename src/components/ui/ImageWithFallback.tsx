import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ImageWithFallbackProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> {
  src?: string | null;
  alt: string;
  fallbackClassName?: string;
  fallback?: ReactNode;
}

export function ImageWithFallback({
  src,
  alt,
  className,
  fallbackClassName,
  fallback,
  onError,
  ...props
}: ImageWithFallbackProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={cn('flex items-center justify-center text-slate-500', fallbackClassName ?? className)}
        role="img"
        aria-label={alt}
      >
        {fallback ?? <Sparkles className="h-5 w-5 opacity-60" aria-hidden="true" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={(event) => {
        setFailed(true);
        onError?.(event);
      }}
      {...props}
    />
  );
}
