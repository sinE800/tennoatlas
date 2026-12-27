import { useId } from 'react';
import { cn } from '@/lib/utils';

export interface SparklineProps {
  points: Array<{ ts: number; price: number }>;
  className?: string;
  width?: number;
  height?: number;
}

/** Petit graphique en aire (SVG pur, sans dépendance) pour l'évolution du prix. */
export function Sparkline({ points, className, width = 560, height = 132 }: SparklineProps) {
  const rawId = useId();
  const gradientId = `spark-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const lineId = `spark-line-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (points.length < 2) {
    return (
      <div
        className={cn('flex h-[132px] items-center justify-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500', className)}
      >
        Pas assez de données pour tracer la courbe.
      </div>
    );
  }

  const prices = points.map((point) => point.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || Math.max(1, maxPrice * 0.05);
  const padX = 8;
  const padTop = 14;
  const padBottom = 12;
  const innerWidth = width - padX * 2;
  const innerHeight = height - padTop - padBottom;

  const xFor = (index: number) => padX + (index / (points.length - 1)) * innerWidth;
  const yFor = (price: number) => padTop + (1 - (price - minPrice) / range) * innerHeight;

  const coordinates = points.map((point, index) => [xFor(index), yFor(point.price)] as const);
  const linePath = coordinates
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ');
  const areaPath = `${linePath} L${xFor(points.length - 1).toFixed(2)},${(height - padBottom).toFixed(2)} L${xFor(0).toFixed(2)},${(height - padBottom).toFixed(2)} Z`;

  const last = coordinates[coordinates.length - 1];
  const gridRatios = [0.25, 0.5, 0.75];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-[132px] w-full', className)}
      role="img"
      aria-label={`Évolution du prix médian sur 48 heures : de ${Math.round(minPrice)} à ${Math.round(maxPrice)} platinium`}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#67d6ff" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#67d6ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={lineId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#35b7ee" />
          <stop offset="55%" stopColor="#67d6ff" />
          <stop offset="100%" stopColor="#f0d196" />
        </linearGradient>
      </defs>

      {gridRatios.map((ratio) => (
        <line
          key={ratio}
          x1={padX}
          x2={width - padX}
          y1={padTop + innerHeight * ratio}
          y2={padTop + innerHeight * ratio}
          stroke="rgba(255,255,255,0.07)"
          strokeDasharray="3 5"
          vectorEffect="non-scaling-stroke"
        />
      ))}

      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={`url(#${lineId})`}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      <circle cx={last[0]} cy={last[1]} r={7} fill="#67d6ff" opacity="0.16" />
      <circle cx={last[0]} cy={last[1]} r={3.25} fill="#f7e3bd" stroke="#0b1322" strokeWidth={1.5} />
    </svg>
  );
}
