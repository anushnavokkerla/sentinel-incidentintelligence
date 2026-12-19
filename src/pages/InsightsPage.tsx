import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VerificationLabel, formatShortTime } from '../components/SemanticText.tsx';
import { api } from '../lib/api.ts';
import type { InsightsData } from '../types.ts';

const MODE_COLORS = ['#22D3EE', '#14B8A6'];
const OUTCOME_COLORS = ['#14B8A6', '#F43F5E', '#F59E0B'];

interface InsightsPageProps {
  refreshToken: number;
  onOpenIncident: (incidentId: string) => void;
}

export function InsightsPage({ refreshToken, onOpenIncident }: InsightsPageProps) {
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getInsights()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [refreshToken]);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-64 rounded-xl bg-[#0D182C]" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl bg-[#0D182C]" />
          <div className="h-72 rounded-2xl bg-[#0D182C]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Learning Insights</h1>
        <p className="mt-1 text-sm text-slate-400">
          Operational analytics computed directly from stored incidents, human verifications, and
          retained Hindsight memories.
        </p>
      </div>

      {/* Summary Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Incidents', val: data.totals.incidents, color: 'text-white' },
          { label: 'Retained Memories', val: data.totals.memories, color: 'text-cyan-300' },
          { label: 'Verified Successes', val: data.totals.verifiedSuccess, color: 'text-teal-400' },
          { label: 'Verified Failures', val: data.totals.verifiedFailure, color: 'text-rose-400' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-[#172640] bg-[#0A1324] p-4"
          >
            <div className="text-xs text-slate-400">{item.label}</div>
            <div
              className={`mt-2 text-2xl font-bold tabular-nums font-display ${item.color}`}
            >
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Stacked Bar: Outcomes by Service */}
        <section className="xl:col-span-2 rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-1">
            Successful vs Failed Resolutions by Service
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Tracks both verified fixes and failed approaches retained to prevent repeat errors.
          </p>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.serviceStats} margin={{ top: 8, right: 16, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#16243B" vertical={false} />
                <XAxis
                  dataKey="service"
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={{ stroke: '#1B2C47' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#94A3B8', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#1E3354',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="success" name="Verified Success" stackId="a" fill="#14B8A6" radius={[0, 0, 0, 0]} />
                <Bar dataKey="failure" name="Verified Failure" stackId="a" fill="#F43F5E" />
                <Bar dataKey="pending" name="Pending Verification" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Donut: Verification Outcomes */}
        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-1">Verification Outcomes</h2>
          <p className="text-xs text-slate-400 mb-4">
            Human confirmation gate before retaining lessons.
          </p>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.outcomeDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={84}
                  paddingAngle={3}
                  stroke="#0A1324"
                  strokeWidth={2}
                >
                  {data.outcomeDistribution.map((_entry, idx) => (
                    <Cell key={idx} fill={OUTCOME_COLORS[idx % OUTCOME_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#1E3354',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Second Charts Row: Severity + Investigation Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Incidents by Severity</h2>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.severityCounts} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#16243B" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#1E3354',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Incidents" fill="#22D3EE" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Investigation Mode Breakdown</h2>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.modeDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={4}
                  stroke="#0A1324"
                >
                  {data.modeDistribution.map((_e, idx) => (
                    <Cell key={idx} fill={MODE_COLORS[idx % MODE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#1E3354',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Recurring Service Problems & Learning Timeline */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Recurring Service Patterns</h2>
          <div className="divide-y divide-[#142238]">
            {data.patterns.map((p) => (
              <div key={p.service} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold text-cyan-300">{p.service}</span>
                  <span className="text-slate-400 tabular-nums">
                    {p.incidentCount} incidents ·{' '}
                    <span className="text-teal-400">{p.successCount} ok</span> ·{' '}
                    <span className="text-rose-400">{p.failureCount} failed</span>
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">{p.latestLesson}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Continuous Learning Timeline</h2>
          <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
            {data.learningTimeline.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#162744] bg-[#070E1B] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-slate-400">
                    <button
                      type="button"
                      onClick={() => onOpenIncident(item.incidentId)}
                      className="font-mono text-cyan-400 hover:underline"
                    >
                      {item.incidentId}
                    </button>
                    <span aria-hidden="true">·</span>
                    <span>{item.environment}</span>
                    {item.isDemo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-300">DEMO</span>
                      </>
                    )}
                  </div>
                  <VerificationLabel status={item.outcome} />
                </div>
                <div className="text-xs font-medium text-slate-100 mt-1">{item.title}</div>
                <div className="text-[11px] text-slate-400 mt-1">{item.lesson}</div>
                <div className="text-[10px] font-mono text-slate-500 mt-1.5 tabular-nums">
                  {formatShortTime(item.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
