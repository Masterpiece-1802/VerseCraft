export function BrandMark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="currentColor" fillOpacity="0.06" />
      <rect x="2" y="2" width="60" height="60" rx="14" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="1.75" />
      <path
        d="M44 14C34 18 25 27 20 39L16 50L27 46C39 41 48 32 52 22C49 20 46 17 44 14Z"
        fill="var(--accent)"
        fillOpacity="0.2"
        stroke="var(--accent)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M16 50L31 35" stroke="var(--text)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="33.5" cy="32.5" r="2.5" fill="var(--accent)" />
    </svg>
  );
}
