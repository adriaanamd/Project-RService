/** Extracts up to 3 uppercase initials (e.g., "Juan Dela Cruz" -> "JDC") */
export function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'RS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return parts
    .slice(0, 3)
    .map((p) => p[0].toUpperCase())
    .join('');
}

/** Formats elapsed seconds since updatedAt into human-readable freshness text */
export function formatFreshness(updatedAt: string, nowMs = Date.now()): { label: string; isStale: boolean } {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(updatedAt).getTime()) / 1000));
  const isStale = diffSec >= 60;
  if (diffSec < 10) return { label: 'Just now', isStale: false };
  if (diffSec < 60) return { label: `${diffSec}s ago`, isStale: false };
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return { label: `${mins}m ago`, isStale: true };
  return { label: `${Math.floor(mins / 60)}h ago`, isStale: true };
}
