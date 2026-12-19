import {
  Activity,
  Brain,
  CheckCircle2,
  Clock,
  Database,
  History,
  LayoutDashboard,
  Pencil,
  SearchCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { getInitials } from '../lib/profile.ts';
import type { IntegrationStatus, NavPage, UserProfile } from '../types.ts';

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  status: IntegrationStatus | null;
  onOpenStatus: () => void;
  profile: UserProfile;
  onOpenProfile: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: { id: NavPage; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'investigate', label: 'Investigate Incident', icon: SearchCheck },
  { id: 'memory', label: 'Memory Intelligence', icon: Brain },
  { id: 'history', label: 'Incident History', icon: History },
  { id: 'insights', label: 'Learning Insights', icon: TrendingUp },
];

export function SentinelLogo() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="sentinelShieldGrad" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#0E7490" />
        </linearGradient>
      </defs>
      <path
        d="M18 3L5 8.5V17.4C5 25.1 10.6 31.6 18 33.5C25.4 31.6 31 25.1 31 17.4V8.5L18 3Z"
        fill="rgba(14, 116, 144, 0.22)"
        stroke="url(#sentinelShieldGrad)"
        strokeWidth="1.8"
      />
      <path
        d="M18 9L10.5 12.2V17.4C10.5 21.9 13.7 25.8 18 27.1C22.3 25.8 25.5 21.9 25.5 17.4V12.2L18 9Z"
        fill="rgba(34, 211, 238, 0.08)"
        stroke="rgba(34, 211, 238, 0.35)"
        strokeWidth="1"
      />
      <path
        d="M14 18.2L16.7 20.9L22.5 14.8"
        stroke="#22D3EE"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Sidebar({
  activePage,
  onNavigate,
  status,
  onOpenStatus,
  profile,
  onOpenProfile,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const initials = getInitials(profile.displayName);
  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#070D19] border-r border-[#17253D]">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-[#142238]">
        <button
          type="button"
          onClick={() => {
            onNavigate('overview');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-lg"
        >
          <SentinelLogo />
          <div className="min-w-0">
            <div className="font-display text-[17px] font-bold tracking-[0.06em] text-white whitespace-nowrap">
              SENTINEL
            </div>
            <div className="text-[11px] text-slate-400 whitespace-nowrap truncate">
              Incident Intelligence
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-[#111E33] hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onNavigate(id);
                onCloseMobile();
              }}
              className={`group flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                active
                  ? 'bg-cyan-500/12 text-cyan-300 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.28)]'
                  : 'text-slate-400 hover:bg-[#0E182B] hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  active ? 'text-cyan-400' : 'text-slate-500 group-hover:text-slate-300'
                }`}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom User Profile & System Status */}
      <div className="p-4 border-t border-[#142238] space-y-3">
        <button
          type="button"
          onClick={() => {
            onOpenProfile();
            onCloseMobile();
          }}
          className="group flex w-full items-center gap-3 rounded-xl bg-[#0B1426] border border-[#182843] p-3 text-left transition-colors hover:border-cyan-500/40 hover:bg-[#0E192E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          aria-label="Edit user profile"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400/40 bg-cyan-500/15 text-xs font-semibold text-cyan-200 shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-xs font-semibold text-slate-100 truncate">
              {profile.displayName}
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {profile.role}
            </div>
            {profile.isDefault && (
              <div className="text-[10px] font-medium text-amber-300 mt-1">
                Demo User
              </div>
            )}
          </div>
          <Pencil className="h-3.5 w-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0 transition-colors" />
        </button>

        <button
          type="button"
          onClick={onOpenStatus}
          className="w-full rounded-xl bg-[#0B1426] border border-[#182843] p-3.5 text-left transition-colors hover:border-cyan-500/35 hover:bg-[#0E192E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              System Status
            </span>
            <span
              className={`text-[11px] font-medium whitespace-nowrap ${
                status?.mode === 'live'
                  ? 'text-teal-400'
                  : status?.mode === 'hybrid'
                    ? 'text-cyan-400'
                    : 'text-amber-400'
              }`}
            >
              {status?.mode === 'live'
                ? 'Live'
                : status?.mode === 'hybrid'
                  ? 'Hybrid'
                  : 'Demo Mode'}
            </span>
          </div>

          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2 text-slate-400">
              <span className="truncate">AI Engine (Groq)</span>
              <span
                className={`flex items-center gap-1 font-medium shrink-0 ${
                  status?.groq.configured ? 'text-teal-400' : 'text-amber-300'
                }`}
              >
                {status?.groq.configured ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Live
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" /> Demo
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-400">
              <span className="truncate">Hindsight Memory</span>
              <span
                className={`flex items-center gap-1 font-medium shrink-0 ${
                  status?.hindsight.configured ? 'text-teal-400' : 'text-amber-300'
                }`}
              >
                {status?.hindsight.configured ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Live
                  </>
                ) : (
                  <>
                    <Clock className="h-3 w-3" /> Local
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-400">
              <span className="truncate">Incident Store</span>
              <span className="flex items-center gap-1 font-medium text-cyan-300 shrink-0">
                <Database className="h-3 w-3" /> Ready
              </span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[260px]">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[264px] max-w-[82vw] h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
