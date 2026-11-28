// Foyer mark: arch with a Signal-yellow dot. Never flipped, yellow only on the dot.
export function Mark({ size = 32, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path fillRule="evenodd" fill={color} d="M8 60V30A24 24 0 0 1 56 30V50L62 60Z M20 60V32A12 12 0 0 1 44 32V60Z" />
      <circle cx="32" cy="41" r="5" fill="#FFC23D" />
    </svg>
  );
}
