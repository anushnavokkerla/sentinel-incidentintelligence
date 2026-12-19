import { useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Compass,
  FlaskConical,
  GitCompareArrows,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SAMPLE_INCIDENTS, type DemoScenarioPreset } from '../lib/demoScenarios.ts';
import { SeverityLabel, VerificationLabel } from './SemanticText.tsx';

interface SampleIncidentLibraryProps {
  onTrySample: (sample: DemoScenarioPreset) => void;
  onRunInvestigation: (sample: DemoScenarioPreset) => void;
  onResetDemo?: () => Promise<void>;
  runningSampleId?: string | null;
  compact?: boolean;
}

function ScenarioIcon({ tag }: { tag: DemoScenarioPreset['scenarioTag'] }) {
  switch (tag) {
    case 'discovery-demo':
      return <Compass className="h-4 w-4 text-cyan-400 shrink-0" />;
    case 'repeated-demo':
      return <Sparkles className="h-4 w-4 text-teal-400 shrink-0" />;
    case 'contradiction-demo':
      return <GitCompareArrows className="h-4 w-4 text-amber-400 shrink-0" />;
    case 'queue-rca-demo':
      return <Layers className="h-4 w-4 text-sky-400 shrink-0" />;
    case 'failed-fix-demo':
      return <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />;
    case 'unverified-retention-demo':
      return <Clock className="h-4 w-4 text-amber-300 shrink-0" />;
    case 'verified-success-demo':
      return <CheckCircle2 className="h-4 w-4 text-teal-400 shrink-0" />;
    case 'verified-failure-demo':
      return <XCircle className="h-4 w-4 text-rose-400 shrink-0" />;
  }
}

export function SampleIncidentLibrary({
  onTrySample,
  onRunInvestigation,
  onResetDemo,
  runningSampleId = null,
  compact = false,
}: SampleIncidentLibraryProps) {
  const [resetting, setResetting] = useState(false);

  const handleReset = async () => {
    if (!onResetDemo) return;
    setResetting(true);
    try {
      await onResetDemo();
    } finally {
      setResetting(false);
    }
  };

  return (
    <section
      aria-label="SENTINEL Sample Incident Library"
      className="rounded-2xl border border-[#172640] bg-[#0A1324]/95 p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FlaskConical className="h-4 w-4 text-cyan-400 shrink-0" />
            <h2 className="text-base font-semibold text-white">
              Sample Incident Library
            </h2>
            <span className="text-[11px] font-semibold tracking-wide text-amber-300">
              · SYNTHETIC DEMO DATA
            </span>
          </div>
          <p className="text-xs text-slate-400 max-w-2xl">
            Explore Discovery Mode, Hindsight memory recall, contradiction detection, root cause
            analysis, failed-fix warnings, and all three verification states (Not Yet Verified,
            Verified Success, Verified Failure). Sample runs stay tagged as synthetic demo records
            and never auto-retain or bypass server-side verification rules.
          </p>
        </div>

        {onResetDemo && (
          <button
            type="button"
            disabled={resetting}
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#22395C] bg-[#081224] px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/45 hover:text-amber-200 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
            {resetting ? 'Resetting...' : 'Reset Demo Data'}
          </button>
        )}
      </div>

      {/* Responsive Sample Card Grid */}
      <div
        className={`grid grid-cols-1 md:grid-cols-2 ${
          compact ? 'xl:grid-cols-3' : 'xl:grid-cols-3'
        } gap-4`}
      >
        {SAMPLE_INCIDENTS.map((sample) => {
          const isRunning = runningSampleId === sample.id;
          return (
            <article
              key={sample.id}
              className="group flex flex-col justify-between rounded-xl border border-[#192C4A] bg-[#070E1B] p-4 transition-all duration-150 hover:border-cyan-400/45 hover:bg-[#0B162A]"
            >
              <div className="space-y-2.5">
                {/* Top metadata line: unboxed, clean separators */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-cyan-400 whitespace-nowrap">
                    {sample.indexLabel}
                  </span>
                  <SeverityLabel severity={sample.severity} />
                </div>

                {/* Name + Scenario Type */}
                <div>
                  <h3 className="text-sm font-semibold text-white leading-snug">
                    {sample.name}
                  </h3>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-cyan-300/90">
                    <ScenarioIcon tag={sample.scenarioTag} />
                    <span>{sample.scenarioType}</span>
                  </div>
                </div>

                {/* Description */}
                <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                  {sample.description}
                </p>

                {/* Quiet verification preset indicator for Samples 06-08 */}
                {sample.verificationDemo && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                    <span>Demo preset:</span>
                    <VerificationLabel status={sample.verificationDemo.suggestedStatus} />
                    <span className="text-amber-300 font-semibold">· SYNTHETIC</span>
                  </div>
                )}

                {/* Quiet Metadata */}
                <div className="text-[11px] font-mono text-slate-400 pt-1">
                  {sample.service} · {sample.environment} · {sample.deploymentVersion}
                </div>
              </div>

              {/* Actions */}
              <div className="mt-4 pt-3 border-t border-[#15243C] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(runningSampleId)}
                  onClick={() => onTrySample(sample)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#223B60] bg-[#0B172B] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/45 hover:text-white disabled:opacity-50 whitespace-nowrap"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  Try Sample
                </button>
                <button
                  type="button"
                  disabled={Boolean(runningSampleId)}
                  onClick={() => onRunInvestigation(sample)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Run Investigation
                    </>
                  )}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
