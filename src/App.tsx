import { useCallback, useEffect, useMemo, useState } from 'react';
import { ProfileModal } from './components/ProfileModal.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { StatusModal } from './components/StatusModal.tsx';
import { TopNav } from './components/TopNav.tsx';
import { api } from './lib/api.ts';
import type { DemoScenarioPreset } from './lib/demoScenarios.ts';
import { DEFAULT_USER_PROFILE } from './lib/profile.ts';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { InsightsPage } from './pages/InsightsPage.tsx';
import { InvestigatePage } from './pages/InvestigatePage.tsx';
import { MemoryPage } from './pages/MemoryPage.tsx';
import { OverviewPage } from './pages/OverviewPage.tsx';
import type { DashboardData, IncidentRecord, NavPage, UserProfile } from './types.ts';

export interface PendingSampleLaunch {
  sample: DemoScenarioPreset;
  autoRun: boolean;
  nonce: number;
}

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [allIncidents, setAllIncidents] = useState<IncidentRecord[]>([]);
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);

  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [pendingSample, setPendingSample] = useState<PendingSampleLaunch | null>(null);

  const loadCoreData = useCallback(async () => {
    setLoadingDashboard(true);
    try {
      const [dashRes, incRes, profRes] = await Promise.all([
        api.getDashboard(),
        api.getIncidents(),
        api.getProfile(),
      ]);
      setDashboard(dashRes);
      setAllIncidents(incRes.incidents);
      setProfile(profRes.profile);
    } catch (err) {
      console.error('Failed to load SENTINEL dashboard data:', err);
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData, refreshToken]);

  const triggerRefresh = useCallback(() => {
    setRefreshToken((n) => n + 1);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    return allIncidents.filter((inc) =>
      [inc.id, inc.title, inc.service, inc.environment, inc.primaryRootCause, inc.proposedResolution]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [allIncidents, globalSearch]);

  const handleOpenIncident = useCallback((incidentId: string) => {
    setSelectedIncidentId(incidentId);
    setActivePage('history');
  }, []);

  const handleNavigate = useCallback((page: NavPage) => {
    if (page !== 'history') {
      setSelectedIncidentId(null);
    }
    setActivePage(page);
  }, []);

  const handleResetDemo = useCallback(async () => {
    await api.resetDemo();
    setSelectedIncidentId(null);
    setPendingSample(null);
    triggerRefresh();
  }, [triggerRefresh]);

  const handleTrySample = useCallback((sample: DemoScenarioPreset) => {
    setPendingSample({ sample, autoRun: false, nonce: Date.now() });
    setActivePage('investigate');
  }, []);

  const handleRunSample = useCallback((sample: DemoScenarioPreset) => {
    setPendingSample({ sample, autoRun: true, nonce: Date.now() });
    setActivePage('investigate');
  }, []);

  return (
    <div className="min-h-screen bg-[#050A12] text-slate-100 sentinel-grid-bg">
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        status={dashboard?.status || null}
        onOpenStatus={() => setStatusModalOpen(true)}
        profile={profile}
        onOpenProfile={() => setProfileModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-[260px] flex min-h-screen flex-col">
        <TopNav
          globalSearch={globalSearch}
          onGlobalSearchChange={setGlobalSearch}
          searchResults={searchResults}
          onSelectIncident={handleOpenIncident}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          status={dashboard?.status || null}
          onOpenStatus={() => setStatusModalOpen(true)}
          profile={profile}
          onOpenProfile={() => setProfileModalOpen(true)}
          pendingCount={dashboard?.metrics.pendingVerificationCount ?? 0}
          contradictionCount={dashboard?.metrics.contradictionAlerts ?? 0}
          recentIncidents={allIncidents}
        />

        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activePage === 'overview' && (
            <OverviewPage
              data={dashboard}
              loading={loadingDashboard}
              onNavigate={handleNavigate}
              onOpenIncident={handleOpenIncident}
              onTrySample={handleTrySample}
              onRunSample={handleRunSample}
              onResetDemo={handleResetDemo}
            />
          )}
          {activePage === 'investigate' && (
            <InvestigatePage
              onDataChanged={triggerRefresh}
              onOpenMemory={() => handleNavigate('memory')}
              pendingSample={pendingSample}
              onSampleConsumed={() => setPendingSample(null)}
              onResetDemo={handleResetDemo}
            />
          )}
          {activePage === 'memory' && (
            <MemoryPage refreshToken={refreshToken} onOpenIncident={handleOpenIncident} />
          )}
          {activePage === 'history' && (
            <HistoryPage
              refreshToken={refreshToken}
              selectedIncidentId={selectedIncidentId}
              onSelectIncidentId={setSelectedIncidentId}
              onDataChanged={triggerRefresh}
              onOpenMemory={() => handleNavigate('memory')}
            />
          )}
          {activePage === 'insights' && (
            <InsightsPage refreshToken={refreshToken} onOpenIncident={handleOpenIncident} />
          )}
        </main>
      </div>

      <StatusModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        status={dashboard?.status || null}
        onResetDemo={handleResetDemo}
      />

      <ProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        profile={profile}
        onProfileSaved={setProfile}
      />
    </div>
  );
}
