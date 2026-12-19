import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Lightbulb,
  Plus,
  SearchCheck,
} from 'lucide-react';
import { InvestigationWorkflow } from '../components/InvestigationWorkflow.tsx';
import { SampleIncidentLibrary } from '../components/SampleIncidentLibrary.tsx';
import {
  SeverityLabel,
  VerificationLabel,
  formatShortTime,
} from '../components/SemanticText.tsx';
import type { DemoScenarioPreset } from '../lib/demoScenarios.ts';
import type { DashboardData, NavPage } from '../types.ts';

interface OverviewPageProps {
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (page: NavPage) => void;
  onOpenIncident: (incidentId: string) => void;
  onTrySample: (sample: DemoScenarioPreset) => void;
  onRunSample: (sample: DemoScenarioPreset) => void;
  onResetDemo: () => Promise<void>;
}

export function OverviewPage({
  data,
  loading,
  onNavigate,
  onOpenIncident,
  onTrySample,
  onRunSample,
  onResetDemo,
}: OverviewPageProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-72 rounded-xl bg-[#0D182C]" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#0D182C]" />
          ))}
        </div>
        <div className="h-44 rounded-2xl bg-[#0D182C]" />
        <div className="h-72 rounded-2xl bg-[#0D182C]" />
      </div>
    );
  }

  const metrics = data?.metrics;
  const recentIncidents = data?.recentIncidents || [];
  const recentMemories = data?.recentMemories || [];
  const latestInsight = data?.latestInsight;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Incident Intelligence
          </h1>
          <p className="mt-1 text-sm text-cyan-300/90 font-medium">
            Investigate. Learn. Prevent.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('investigate')}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_0_24px_-8px_rgba(34,211,238,0.8)] transition-colors hover:bg-cyan-400 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Investigate Incident
        </button>
      </div>

      {/* Honest Demo Mode Notice */}
      {data?.status.mode !== 'live' && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              <strong>
                {data?.status.mode === 'hybrid' ? 'Hybrid Mode:' : 'DEMO MODE Active:'}
              </strong>{' '}
              {!data?.status.groq.configured && 'GROQ_API_KEY unset (local evidence analyzer). '}
              {!data?.status.hindsight.configured &&
                'HINDSIGHT_API_KEY unset (local demo memory bank "sentinel-operations"). '}
              Synthetic baseline records are labeled <span className="font-semibold">DEMO DATA</span>.
            </span>
          </div>
        </div>
      )}

      {/* 3 Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#182944] bg-gradient-to-b from-[#0D182D] to-[#091222] p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span>Session Incidents</span>
            <SearchCheck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-white tabular-nums font-display">
            {metrics?.sessionIncidents ?? 0}
          </div>
          <div className="mt-2 text-xs text-slate-400 tabular-nums">
            {metrics?.discoveryCount ?? 0} discovery · {metrics?.memoryAssistedCount ?? 0} memory-assisted
          </div>
        </div>

        <div className="rounded-2xl border border-[#182944] bg-gradient-to-b from-[#0D182D] to-[#091222] p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span>Verified Outcomes</span>
            <CheckCircle2 className="h-4 w-4 text-teal-400" />
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-white tabular-nums font-display">
            {metrics?.verifiedOutcomes ?? 0}
          </div>
          <div className="mt-2 text-xs text-slate-400 tabular-nums">
            {metrics?.verifiedSuccessCount ?? 0} success · {metrics?.verifiedFailureCount ?? 0} failed fixes retained
          </div>
        </div>

        <div className="rounded-2xl border border-[#182944] bg-gradient-to-b from-[#0D182D] to-[#091222] p-5">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-400">
            <span>Hindsight Memories</span>
            <Brain className="h-4 w-4 text-cyan-300" />
          </div>
          <div className="mt-3 text-3xl font-bold tracking-tight text-white tabular-nums font-display">
            {metrics?.hindsightMemories ?? 0}
          </div>
          <div className="mt-2 text-xs text-slate-400 tabular-nums">
            {metrics?.liveRetainedCount ?? 0} session retained · {metrics?.demoMemoriesCount ?? 0} demo baseline
          </div>
        </div>
      </div>

      {/* Investigation Workflow Visualization */}
      <InvestigationWorkflow
        activeStage={recentIncidents[0]?.workflowStage || 5}
        onStageClick={(stage) => {
          if (stage <= 3) onNavigate('investigate');
          else if (stage === 4) onNavigate('history');
          else onNavigate('memory');
        }}
      />

      {/* SENTINEL Sample Incident Library */}
      <SampleIncidentLibrary
        onTrySample={onTrySample}
        onRunInvestigation={onRunSample}
        onResetDemo={onResetDemo}
        compact
      />

      {/* Main Content Split: Recent Incidents Table (2/3) + Memory & Insight Panels (1/3) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Left: Recent Incidents Table */}
        <section className="xl:col-span-2 rounded-2xl border border-[#172640] bg-[#0A1324] overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#16243B]">
            <div>
              <h2 className="text-sm font-semibold text-white">Recent Incidents</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select any row to open the full structured report and verification controls.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#15233A] bg-[#070E1B] text-slate-400">
                  <th className="py-3 pl-5 pr-3 font-medium">Incident</th>
                  <th className="py-3 px-3 font-medium">Service</th>
                  <th className="py-3 px-3 font-medium">Env</th>
                  <th className="py-3 px-3 font-medium">Severity</th>
                  <th className="py-3 px-3 font-medium">Verification</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#13223A]">
                {recentIncidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onOpenIncident(inc.id)}
                    className="cursor-pointer transition-colors hover:bg-[#101E36]"
                  >
                    <td className="py-3 pl-5 pr-3 max-w-[260px]">
                      <div className="flex items-center gap-2 font-mono text-[11px] text-cyan-400">
                        <span>{inc.id}</span>
                        {inc.isDemo && (
                          <span className="font-sans text-[10px] font-semibold text-amber-300">
                            DEMO
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-100 truncate mt-0.5">{inc.title}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap font-mono text-[11px]">
                      {inc.service}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {inc.environment}
                    </td>
                    <td className="py-3 px-3">
                      <SeverityLabel severity={inc.severity} />
                    </td>
                    <td className="py-3 px-3">
                      <VerificationLabel status={inc.verificationStatus} />
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                      {formatShortTime(inc.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Hindsight Memory Panel + Insight Panel */}
        <div className="space-y-6">
          <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                <Brain className="h-4 w-4 text-cyan-400" />
                Hindsight Memory
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('memory')}
                className="text-xs text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
              >
                Explore
              </button>
            </div>
            <div className="text-[11px] font-mono text-slate-400 mb-3">
              Bank: {data?.status.hindsight.bankId || 'sentinel-operations'}
            </div>

            <div className="space-y-3 divide-y divide-[#142238]">
              {recentMemories.map((mem) => (
                <div key={mem.id} className="pt-3 first:pt-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="font-mono text-cyan-400">
                      {mem.incidentId}
                      {mem.isDemo ? ' · DEMO' : ''}
                    </span>
                    <VerificationLabel status={mem.outcome} />
                  </div>
                  <div className="text-xs font-medium text-slate-100 mt-1 line-clamp-2">
                    {mem.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                    {mem.lessonsLearned}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-[#0B1C31] to-[#081224] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-2">
              <Lightbulb className="h-4 w-4 text-cyan-400" />
              Operational Insight
            </div>
            <h3 className="text-sm font-semibold text-white">{latestInsight?.title}</h3>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">{latestInsight?.body}</p>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#182B47] pt-3">
              <span className="text-[11px] text-slate-400 tabular-nums">
                {latestInsight?.failedFixCount ?? 0} negative memories tracked
              </span>
              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
              >
                View Analytics
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
