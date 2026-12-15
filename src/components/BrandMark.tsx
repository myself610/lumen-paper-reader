export default function BrandMark({ size }: { size?: number }) {
  return (
    <span className="brand-mark" style={size ? { width: size, height: size, borderRadius: size * 0.3 } : undefined}>
      <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path
          d="M12 2.6c.55 4.6 2.9 7.0 7.5 7.55-4.6.55-6.95 2.95-7.5 7.55-.55-4.6-2.9-7-7.5-7.55C9.1 9.6 11.45 7.2 12 2.6Z"
          fill="url(#lumen-star)"
        />
        <circle cx="18.1" cy="17.6" r="1.75" fill="#FFD36A" />
        <defs>
          <linearGradient id="lumen-star" x1="5" y1="3" x2="19" y2="18" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" />
            <stop offset="1" stopColor="#B8C3FF" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}
