/** Gancho de ropa: el ícono de "Mi probador". */
export function Hanger({ size = 24, strokeWidth = 1.75, className }: { size?: number; strokeWidth?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M9.8 5.6a2.2 2.2 0 1 1 3.3 1.9c-.7.4-1.1.9-1.1 1.6v.4" />
      <path d="M12 9.5 3.4 15.6c-.9.6-.4 2 .7 2h15.8c1.1 0 1.6-1.4.7-2L12 9.5Z" />
    </svg>
  );
}
