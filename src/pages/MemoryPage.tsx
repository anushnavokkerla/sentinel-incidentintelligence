import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { VerificationLabel, formatShortTime } from '../components/SemanticText.tsx';
import { api } from '../lib/api.ts';
import type { IntegrationStatus, MemoryRecord, ReflectInsight } from '../types.ts';

type MemoryFilter = 'all' | 'success' | 'failure' | 'demo' | 'live';

interface MemoryPageProps {
  refreshToken: number;
  onOpenIncident: (incidentId: string) => void;
}

export function MemoryPage({ refreshToken, onOpenIncident }: MemoryPageProps) {
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [hindsightStatus, setHindsightStatus] = useState<IntegrationStatus['hindsight'] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [recallQuery, setRecallQuery] = useState('');
  const [recallActive, setRecallActive] = useState(false);
  const [recallWarning, setRecallWarning] = useState<string | null>(null);
  const [filter, setFilter] = useState<MemoryFilter>('all');

  const [reflecting, setReflecting] = useState(false);
  const [insight, setInsight] = useState<ReflectInsight | null>(null);
  const [reflectError, setReflectError] = useState<string | null>(null);

  const loadMemories = async () => {
    setLoading(true);
    try {
      const data = await api.getMemories();
      setMemories(data.memories);
      setHindsightStatus(data.hindsight);
      setRecallActive(false);
      setRecallWarning(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMemories();
  }, [refreshToken]);

  const handleRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setRecallWarning(null);
    try {
      const res = await api.recallMemories(recallQuery.trim());
      setMemories(res.memories);
      setRecallActive(recallQuery.trim().length > 0);
      if (res.warning) setRecallWarning(res.warning);
    } finally {
      setLoading(false);
    }
  };

  const handleReflect = async () => {
    setReflecting(true);
    setReflectError(null);
    try {
      const res = await api.reflectMemories();
      setInsight(res.insight);
    } catch (err) {
      setReflectError(err instanceof Error ? err.message : 'Reflect operation failed.');
    } finally {
      setReflecting(false);
    }
  };

  const filteredMemories = useMemo(() => {
    return memories.filter((m) => {
      if (filter === 'success') return m.outcome === 'Verified Success';
      if (filter === 'failure') return m.outcome === 'Verified Failure';
      if (filter === 'demo') return m.isDemo;
      if (filter === 'live') return !m.isDemo;
      return true;
    });
  }, [memories, filter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Memory Intelligence</h1>
          <p className="mt-1 text-sm text-slate-400">
            Hindsight bank{' '}
            <span className="font-mono text-cyan-300">
              {hindsightStatus?.bankId || 'sentinel-operations'}
            </span>{' '}
            · Recall verified successes, failed approaches, and cross-incident lessons.
          </p>
        </div>

        <button
          type="button"
          disabled={reflecting}
          onClick={handleReflect}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap"
        >
          {reflecting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running Reflect...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Run Hindsight Reflect
            </>
          )}
        </button>
      </div>

      {/* Honest status banner */}
      {hindsightStatus && !hindsightStatus.configured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          <span>
            HINDSIGHT_API_KEY is not configured. Operating against the local demo memory store.
            Synthetic baseline records are labeled <strong className="font-semibold">DEMO DATA</strong>.
          </span>
        </div>
      )}

      {/* Reflect Output Panel */}
      {reflectError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
          {reflectError}
        </div>
      )}
      {insight && (
        <section className="rounded-2xl border border-cyan-500/35 bg-gradient-to-br from-[#0A1B30] to-[#081224] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <Brain className="h-4 w-4 text-cyan-400" />
                Hindsight Reflect Synthesis
              </div>
              <p className="text-sm text-white mt-1.5 leading-relaxed">{insight.summary}</p>
            </div>
            <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
              {insight.source === 'hindsight-live' ? 'Hindsight Live' : 'Local Synthesis'} ·{' '}
              {formatShortTime(insight.generatedAt)}
            </span>
          </div>

          {insight.warning && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-200">
              {insight.warning}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-[#182B47]">
            <div>
              <h3 className="text-xs font-semibold text-teal-400 mb-2">Recurring Patterns</h3>
              <div className="space-y-2.5">
                {insight.recurringPatterns.map((pat, i) => (
                  <div key={i} className="rounded-lg bg-[#060D1A] border border-[#15243C] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-100">
                      <span>{pat.title}</span>
                      <span className="font-mono text-[11px] text-cyan-400 tabular-nums">
                        {pat.frequency}x
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{pat.lesson}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-semibold text-amber-300 mb-2">Contradiction Risks</h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {insight.contradictionRisks.map((r, i) => (
                    <li key={i} className="leading-relaxed">
                      · {r}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-cyan-300 mb-2">
                  Operational Recommendations
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {insight.recommendations.map((r, i) => (
                    <li key={i} className="leading-relaxed">
                      · {r}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Recall Search & Filter Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <form onSubmit={handleRecall} className="flex flex-1 max-w-xl items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="Recall memories (e.g., connection pool, 502, JWKS, retry)..."
              className="w-full rounded-lg border border-[#1B2C47] bg-[#0A1324] py-2 pl-10 pr-4 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
          >
            Recall
          </button>
          {recallActive && (
            <button
              type="button"
              onClick={() => {
                setRecallQuery('');
                loadMemories();
              }}
              className="rounded-lg border border-[#203657] px-3 py-2 text-xs text-slate-300 hover:text-white whitespace-nowrap"
            >
              Clear
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0A1324] border border-[#172640] p-1">
          {(
            [
              ['all', 'All'],
              ['success', 'Successful'],
              ['failure', 'Failed Fixes'],
              ['live', 'Session Retained'],
              ['demo', 'Demo Data'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                filter === id
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {recallWarning && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200">
          {recallWarning}
        </div>
      )}

      {/* Memory Records Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-56 rounded-2xl bg-[#0D182C]" />
          ))}
        </div>
      ) : filteredMemories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#203657] bg-[#0A1324] p-10 text-center">
          <div className="text-sm font-medium text-slate-200">No matching memories found.</div>
          <p className="text-xs text-slate-400 mt-1">
            Try a different Recall query or verify a new incident investigation to retain fresh
            learning.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredMemories.map((mem) => (
            <article
              key={mem.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                mem.outcome === 'Verified Failure'
                  ? 'border-rose-500/30 bg-[#0A1324]'
                  : 'border-[#172640] bg-[#0A1324]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-400">
                    <button
                      type="button"
                      onClick={() => onOpenIncident(mem.incidentId)}
                      className="font-mono font-semibold text-cyan-400 hover:underline"
                    >
                      {mem.incidentId}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">{mem.service}</span>
                    <span aria-hidden="true">·</span>
                    <span>{mem.environment}</span>
                    {mem.isDemo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-300">SYNTHETIC DEMO DATA</span>
                      </>
                    )}
                  </div>
                  <VerificationLabel status={mem.outcome} />
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-white">{mem.title}</h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{mem.description}</p>
                </div>

                <div className="space-y-2 text-xs pt-2 border-t border-[#15233A]">
                  <div>
                    <span className="text-slate-400 font-medium">Root cause: </span>
                    <span className="text-slate-200">{mem.rootCause}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 font-medium">Attempted fix: </span>
                    <span className="text-slate-200">{mem.attemptedResolution}</span>
                  </div>
                  <div>
                    <span className="text-cyan-300 font-medium">Retained lesson: </span>
                    <span className="text-slate-200">{mem.lessonsLearned}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#142238] text-[11px] text-slate-400 font-mono">
                <span>
                  {mem.deploymentVersion ? `ver:${mem.deploymentVersion}` : 'ver:n/a'}
                  {mem.dbCpuPct !== undefined ? ` · db_cpu:${mem.dbCpuPct}%` : ''}
                  {mem.trafficLoad ? ` · load:${mem.trafficLoad}` : ''}
                </span>
                <span className="tabular-nums">{formatShortTime(mem.timestamp)}</span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
