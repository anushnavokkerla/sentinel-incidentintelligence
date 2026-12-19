import type { UserProfile } from '../types.ts';

export const DEFAULT_USER_PROFILE: UserProfile = {
  displayName: 'Alex Rivera',
  role: 'On-Call SRE',
  isDefault: true,
  updatedAt: '2026-12-19T00:00:00.000Z',
};

export function getInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
