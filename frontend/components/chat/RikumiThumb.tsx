/** Tiny on-model Rikumi face for chat bubbles (green hair, cat ears, heterochromia). */
export default function RikumiThumb({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} className="shrink-0" aria-hidden>
      <circle cx="20" cy="20" r="20" fill="#1c4f33" />
      {/* ears */}
      <path d="M9 9 L6 1 L15 7 Z" fill="#171419" />
      <path d="M31 9 L34 1 L25 7 Z" fill="#171419" />
      {/* hair top */}
      <path d="M20 4 C9 4 5 14 6 24 C10 16 14 14 20 14 C26 14 30 16 34 24 C35 14 31 4 20 4 Z" fill="#2f7d4f" />
      {/* face */}
      <path d="M20 12 C12 12 9 18 10 24 C11 30 16 33 20 33 C24 33 29 30 30 24 C31 18 28 12 20 12 Z" fill="#b07a52" />
      {/* eyes: green (screen-left) / blue (screen-right) */}
      <circle cx="15" cy="23" r="3" fill="#37c66b" />
      <circle cx="25" cy="23" r="3" fill="#3a7be0" />
      <circle cx="15" cy="23" r="1.2" fill="#1b1020" />
      <circle cx="25" cy="23" r="1.2" fill="#1b1020" />
    </svg>
  );
}
