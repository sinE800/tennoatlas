import { useState, type ImgHTMLAttributes, type ReactNode } from 'react';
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
  // Mémorise l'URL en échec : une nouvelle image s'affiche sans repasser par le secours.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src) && failedSrc === src;

  if (!src || failed) {
    return (
      <div
        className={cn('flex items-center justify-center text-slate-400', fallbackClassName ?? className)}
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
        setFailedSrc(src ?? null);
        onError?.(event);
      }}
      {...props}
    />
  );
}
