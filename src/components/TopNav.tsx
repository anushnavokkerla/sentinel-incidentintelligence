import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Menu,
  Search,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { getInitials } from '../lib/profile.ts';
import type { IncidentRecord, IntegrationStatus, UserProfile } from '../types.ts';

const AVATAR_URL = '/src/assets/images/sentinel_operator_avatar_1797692188965.jpg';

interface TopNavProps {
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  searchResults: IncidentRecord[];
  onSelectIncident: (incidentId: string) => void;
  onOpenMobileMenu: () => void;
  status: IntegrationStatus | null;
  onOpenStatus: () => void;
  profile: UserProfile;
  onOpenProfile: () => void;
  pendingCount: number;
  contradictionCount: number;
  recentIncidents: IncidentRecord[];
}

export function TopNav({
  globalSearch,
  onGlobalSearchChange,
  searchResults,
  onSelectIncident,
  onOpenMobileMenu,
  status,
  onOpenStatus,
  profile,
  onOpenProfile,
  pendingCount,
  contradictionCount,
  recentIncidents,
}: TopNavProps) {
  const [searchFocused, setSearchFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const totalAlerts = pendingCount + contradictionCount;
  const unverified = recentIncidents.filter((i) => i.verificationStatus === 'Not Yet Verified');

  return (
    <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between gap-4 border-b border-[#16243B] bg-[#060C18]/92 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: mobile menu + search */}
      <div className="flex flex-1 items-center gap-3 min-w-0 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden rounded-lg p-2 text-slate-300 hover:bg-[#101C31] hover:text-white shrink-0"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div ref={searchRef} className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={globalSearch}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search incidents, services, and insights..."
            className="w-full rounded-lg border border-[#1B2C47] bg-[#0A1324] py-2 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/40"
          />

          {searchFocused && globalSearch.trim().length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-2 rounded-xl border border-[#1E314F] bg-[#0B1426] p-2 shadow-2xl shadow-black/60 z-40">
              {searchResults.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  No incidents matching &ldquo;{globalSearch}&rdquo;.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-[#15233A]">
                  {searchResults.slice(0, 6).map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => {
                        onSelectIncident(inc.id);
                        setSearchFocused(false);
                      }}
                      className="flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[#111F38] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-cyan-400">{inc.id}</div>
                        <div className="text-sm font-medium text-slate-100 truncate">
                          {inc.title}
                        </div>
                        <div className="text-xs text-slate-400">
                          {inc.service} · {inc.environment} · {inc.severity}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 mt-0.5">
                        {inc.investigationMode === 'Discovery Mode' ? 'Discovery' : 'Memory'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: monitoring status, notifications, profile */}
      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        <button
          type="button"
          onClick={onOpenStatus}
          className={`hidden sm:flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            status?.mode === 'live'
              ? 'border-teal-500/30 bg-teal-500/10 text-teal-300 hover:bg-teal-500/15'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
          }`}
        >
          {status?.mode === 'live' ? (
            <ShieldCheck className="h-3.5 w-3.5 text-teal-400" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
          )}
          <span>
            {status?.mode === 'live'
              ? 'Live Integrations'
              : status?.mode === 'hybrid'
                ? 'Hybrid Mode'
                : 'Demo Mode Active'}
          </span>
        </button>

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label={`Notifications (${totalAlerts} items)`}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#1B2C47] bg-[#0A1324] text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Bell className="h-4 w-4" />
            {totalAlerts > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-semibold text-slate-950 tabular-nums">
                {totalAlerts}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-full mt-2 w-80 max-w-[90vw] rounded-xl border border-[#1E314F] bg-[#0B1426] p-3 shadow-2xl shadow-black/70 z-40">
              <div className="flex items-center justify-between border-b border-[#16243B] pb-2 mb-2">
                <span className="text-xs font-semibold text-slate-100">Operational Alerts</span>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {pendingCount} unverified
                </span>
              </div>
              {unverified.length === 0 && contradictionCount === 0 ? (
                <div className="py-5 text-center text-xs text-slate-400">
                  All recorded incidents have been reviewed and verified.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {contradictionCount > 0 && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-500/25 p-2.5 text-xs text-amber-200 flex gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                      <div>
                        <div className="font-medium">Contradiction warnings active</div>
                        <div className="text-[11px] text-amber-200/80 mt-0.5">
                          {contradictionCount} investigation(s) flagged historical fixes as
                          mismatched.
                        </div>
                      </div>
                    </div>
                  )}
                  {unverified.slice(0, 4).map((inc) => (
                    <button
                      key={inc.id}
                      type="button"
                      onClick={() => {
                        onSelectIncident(inc.id);
                        setNotifOpen(false);
                      }}
                      className="w-full rounded-lg p-2 text-left hover:bg-[#111F38] transition-colors"
                    >
                      <div className="text-xs font-medium text-slate-100 truncate">
                        {inc.id} · Pending Verification
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {inc.title}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User profile */}
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 rounded-lg pl-1 pr-2 py-1 text-left transition-colors hover:bg-[#0D182C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          aria-label="Open user profile settings"
        >
          {profile.isDefault && !avatarFailed ? (
            <img
              src={AVATAR_URL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-9 w-9 rounded-full object-cover border border-cyan-500/35 shrink-0"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-cyan-950 border border-cyan-400/40 text-xs font-semibold text-cyan-200 shrink-0">
              {getInitials(profile.displayName)}
            </div>
          )}
          <div className="hidden md:block leading-tight max-w-[150px]">
            <div className="text-xs font-semibold text-slate-100 truncate">
              {profile.displayName}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {profile.role}
              {profile.isDefault ? ' · Demo User' : ''}
            </div>
          </div>
        </button>
      </div>
    </header>
  );
}
