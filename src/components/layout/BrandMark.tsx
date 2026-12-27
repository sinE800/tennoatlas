export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** Emblème original TennoScope : orbe, orbite et lotus stylisée. */
export function BrandMark({ size = 40, className }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="ts-brand-bg" x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#13223a" />
          <stop offset="0.55" stopColor="#0a1322" />
          <stop offset="1" stopColor="#050910" />
        </linearGradient>
        <linearGradient id="ts-brand-gold" x1="10" y1="8" x2="40" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f9e9c9" />
          <stop offset="0.5" stopColor="#e5b76c" />
          <stop offset="1" stopColor="#b17c36" />
        </linearGradient>
        <linearGradient id="ts-brand-ice" x1="14" y1="10" x2="35" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a5e8ff" />
          <stop offset="1" stopColor="#35b7ee" />
        </linearGradient>
      </defs>

      <rect x="1" y="1" width="46" height="46" rx="14" fill="url(#ts-brand-bg)" />
      <rect x="1.4" y="1.4" width="45.2" height="45.2" rx="13.6" stroke="rgba(255,255,255,0.13)" strokeWidth="0.8" />
      <path d="M8 11.5C15.5 6.5 29 5.8 38.5 8.2" stroke="rgba(255,255,255,0.1)" strokeWidth="0.8" strokeLinecap="round" />

      <ellipse
        cx="24"
        cy="24"
        rx="18"
        ry="8.4"
        transform="rotate(-27 24 24)"
        stroke="url(#ts-brand-gold)"
        strokeWidth="1.25"
        opacity="0.85"
      />
      <ellipse
        cx="24"
        cy="24"
        rx="18"
        ry="8.4"
        transform="rotate(33 24 24)"
        stroke="url(#ts-brand-ice)"
        strokeWidth="0.9"
        opacity="0.42"
      />

      <path
        d="M24 9.4c6.7 5.9 10.4 12.1 10.4 18.4 0 6.4-4.3 11.2-10.4 13.3-6.1-2.1-10.4-6.9-10.4-13.3C13.6 21.5 17.3 15.3 24 9.4Z"
        fill="url(#ts-brand-ice)"
        fillOpacity="0.16"
        stroke="url(#ts-brand-gold)"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M24 17.2 28.5 27 24 34.7 19.5 27 24 17.2Z" fill="url(#ts-brand-gold)" />
      <circle cx="24" cy="27" r="2.1" fill="#07101d" />
      <circle cx="24" cy="27" r="0.9" fill="#a5e8ff" />

      <circle cx="39.6" cy="16.8" r="1.7" fill="#a5e8ff" />
      <circle cx="8.6" cy="31.4" r="1.2" fill="#f0d196" />
    </svg>
  );
}
