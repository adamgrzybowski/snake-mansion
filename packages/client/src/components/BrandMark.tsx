type BrandMarkProps = {
  size?: number;
};

export function BrandMark({ size = 16 }: BrandMarkProps) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--accent)' }}>
      <span aria-hidden="true" style={{ display: 'inline-flex', flexShrink: 0 }}>
        <svg viewBox="0 0 16 16" width={size} height={size} style={{ display: 'block' }}>
          <rect x="1" y="1" width="4" height="4" rx="1" fill="currentColor" />
          <rect x="6" y="1" width="4" height="4" rx="1" fill="currentColor" opacity=".7" />
          <rect x="6" y="6" width="4" height="4" rx="1" fill="currentColor" opacity=".4" />
          <rect x="11" y="6" width="4" height="4" rx="1" fill="currentColor" opacity=".25" />
        </svg>
      </span>
      <span
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 12,
          fontWeight: 500,
          letterSpacing: '-0.01em',
          color: 'var(--text)',
          lineHeight: 1,
        }}
      >
        Snake Mansion
      </span>
    </span>
  );
}
