import { useEffect, useState } from 'react';
import { RotateCcw, UserCog, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { DEFAULT_USER_PROFILE, getInitials } from '../lib/profile.ts';
import type { UserProfile } from '../types.ts';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onProfileSaved: (profile: UserProfile) => void;
}

export function ProfileModal({
  open,
  onClose,
  profile,
  onProfileSaved,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [role, setRole] = useState(profile.role);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(profile.displayName);
      setRole(profile.role);
      setError(null);
    }
  }, [open, profile]);

  if (!open) return null;

  const trimmedName = displayName.trim();
  const trimmedRole = role.trim();
  const previewIsDefault =
    trimmedName === DEFAULT_USER_PROFILE.displayName &&
    trimmedRole === DEFAULT_USER_PROFILE.role;
  const initials = getInitials(trimmedName || profile.displayName);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (trimmedName.length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (trimmedRole.length < 2) {
      setError('Job title / role must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const res = await api.updateProfile({
        displayName: trimmedName,
        role: trimmedRole,
      });
      onProfileSaved(res.profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setResetting(true);
    try {
      const res = await api.resetProfile();
      onProfileSaved(res.profile);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset profile.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-[#1E314F] bg-[#0A1324] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#16243B] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <UserCog className="h-5 w-5 text-cyan-400" />
              User Profile
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Customize the display name and role used across SENTINEL and incident verifications.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#13223A] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Preview */}
        <div className="mt-5 flex items-center gap-3.5 rounded-xl border border-[#182944] bg-[#070E1B] p-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/15 text-sm font-semibold text-cyan-200 shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-white truncate">
                {trimmedName || profile.displayName}
              </span>
              {previewIsDefault && (
                <span className="text-[11px] font-medium text-amber-300 whitespace-nowrap shrink-0">
                  Demo User
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {trimmedRole || profile.role}
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-200">Display Name</span>
            <input
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g., Priya Nair"
              className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-200">Job Title / Role</span>
            <input
              type="text"
              required
              maxLength={60}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g., Incident Commander"
              className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#16243B] pt-4">
            <button
              type="button"
              disabled={saving || resetting || profile.isDefault}
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24395C] bg-[#0D182C] px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-40 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? 'Resetting...' : 'Reset to Demo'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#1E3354] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || resetting}
                className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
