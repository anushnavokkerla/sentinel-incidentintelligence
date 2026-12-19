import {
  Brain,
  CheckCircle2,
  ChevronRight,
  DatabaseZap,
  FileSearch,
  UserCheck,
} from 'lucide-react';

const STAGES = [
  {
    step: 1,
    title: 'Ingest Incident & Logs',
    caption: 'Validate & redact secrets',
    icon: FileSearch,
  },
  {
    step: 2,
    title: 'Recall Historical Memory',
    caption: 'Query sentinel-operations',
    icon: Brain,
  },
  {
    step: 3,
    title: 'Investigate with Evidence',
    caption: 'Discovery & contradictions',
    icon: DatabaseZap,
  },
  {
    step: 4,
    title: 'Human Verification',
    caption: 'Confirm fix succeeded/failed',
    icon: UserCheck,
  },
  {
    step: 5,
    title: 'Retain Verified Learning',
    caption: 'Update Hindsight bank',
    icon: CheckCircle2,
  },
] as const;

interface InvestigationWorkflowProps {
  activeStage?: 1 | 2 | 3 | 4 | 5;
  onStageClick?: (stage: number) => void;
}

export function InvestigationWorkflow({
  activeStage = 5,
  onStageClick,
}: InvestigationWorkflowProps) {
  return (
    <section
      aria-label="Investigation Workflow"
      className="rounded-2xl border border-[#172640] bg-[#0A1324]/90 p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Investigation Workflow</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Every incident flows through secret redaction, memory recall, contradiction analysis,
            and human sign-off before retention.
          </p>
        </div>
        <span className="text-xs font-mono text-cyan-400 tabular-nums whitespace-nowrap">
          5-Stage Loop
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const completed = stage.step < activeStage;
          const current = stage.step === activeStage;

          return (
            <div key={stage.step} className="relative flex items-center">
              <button
                type="button"
                onClick={() => onStageClick?.(stage.step)}
                className={`group flex h-full w-full flex-col items-start rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  current
                    ? 'border-cyan-400/50 bg-cyan-500/10 shadow-[0_0_24px_-12px_rgba(34,211,238,0.65)]'
                    : completed
                      ? 'border-[#1E3554] bg-[#0C172B] hover:border-cyan-500/35'
                      : 'border-[#15243C] bg-[#081020] hover:border-[#22395C]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2 mb-2.5">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border ${
                      current
                        ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-300'
                        : completed
                          ? 'border-teal-500/30 bg-teal-500/10 text-teal-300'
                          : 'border-[#1B2C47] bg-[#0B1528] text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    0{stage.step}
                  </span>
                </div>

                <div
                  className={`text-xs font-semibold leading-snug ${
                    current ? 'text-cyan-200' : 'text-slate-100'
                  }`}
                >
                  {stage.title}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                  {stage.caption}
                </div>
              </button>

              {idx < STAGES.length - 1 && (
                <ChevronRight
                  aria-hidden="true"
                  className="hidden lg:block absolute -right-2.5 z-10 h-4 w-4 text-cyan-500/50 pointer-events-none"
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
