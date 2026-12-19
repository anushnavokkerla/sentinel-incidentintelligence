import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Search } from 'lucide-react';
import { InvestigationReportView } from '../components/InvestigationReportView.tsx';
import {
  SeverityLabel,
  VerificationLabel,
  formatShortTime,
} from '../components/SemanticText.tsx';
import { api } from '../lib/api.ts';
import type {
  IncidentRecord,
  InvestigationReport,
  VerificationRecord,
} from '../types.ts';

interface HistoryPageProps {
  refreshToken: number;
  selectedIncidentId: string | null;
  onSelectIncidentId: (id: string | null) => void;
  onDataChanged: () => void;
  onOpenMemory: () => void;
}

export function HistoryPage({
  refreshToken,
  selectedIncidentId,
  onSelectIncidentId,
  onDataChanged,
  onOpenMemory,
}: HistoryPageProps) {
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [envFilter, setEnvFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [verifyFilter, setVerifyFilter] = useState('All');
  const [originFilter, setOriginFilter] = useState<'All' | 'real' | 'demo'>('All');

  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<{
    incident: IncidentRecord;
    report: InvestigationReport | null;
    verification: VerificationRecord | null;
  } | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getIncidents()
      .then((res) => {
        if (active) setIncidents(res.incidents);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshToken]);

  useEffect(() => {
    if (!selectedIncidentId) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    api
      .getIncidentDetail(selectedIncidentId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setDetailError(
            err instanceof Error ? err.message : 'Unable to load incident report.',
          );
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedIncidentId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((i) => {
      if (envFilter !== 'All' && i.environment !== envFilter) return false;
      if (severityFilter !== 'All' && i.severity !== severityFilter) return false;
      if (modeFilter !== 'All' && i.investigationMode !== modeFilter) return false;
      if (verifyFilter !== 'All' && i.verificationStatus !== verifyFilter) return false;
      if (originFilter === 'real' && i.isDemo) return false;
      if (originFilter === 'demo' && !i.isDemo) return false;
      if (q) {
        return [i.id, i.title, i.service, i.primaryRootCause, i.proposedResolution]
          .join(' ')
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [incidents, search, envFilter, severityFilter, modeFilter, verifyFilter, originFilter]);

  const exportCsv = () => {
    const header = [
      'Incident ID',
      'Title',
      'Service',
      'Environment',
      'Severity',
      'Mode',
      'Root Cause',
      'Resolution',
      'Verification',
      'Timestamp',
      'Demo Data',
    ];
    const rows = filtered.map((i) =>
      [
        i.id,
        i.title,
        i.service,
        i.environment,
        i.severity,
        i.investigationMode,
        i.primaryRootCause,
        i.proposedResolution,
        i.verificationStatus,
        i.timestamp,
        i.isDemo ? 'YES' : 'NO',
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel-incidents-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (selectedIncidentId) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => onSelectIncidentId(null)}
          className="inline-flex items-center gap-2 text-xs font-medium text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Incident History
        </button>

        {detailLoading && (
          <div className="h-64 rounded-2xl bg-[#0D182C] animate-pulse" />
        )}
        {detailError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200">
            {detailError}
          </div>
        )}
        {detail && detail.report && (
          <InvestigationReportView
            key={detail.incident.id}
            incident={detail.incident}
            report={detail.report}
            verification={detail.verification}
            onVerified={(updatedIncident, verification) => {
              setDetail((prev) =>
                prev ? { ...prev, incident: updatedIncident, verification } : prev,
              );
              setIncidents((prev) =>
                prev.map((i) => (i.id === updatedIncident.id ? updatedIncident : i)),
              );
              onDataChanged();
            }}
            onOpenMemory={onOpenMemory}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Incident History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Searchable persistent archive of investigated incidents, root causes, and human
            verification outcomes.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1E3354] bg-[#0A1324] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/45 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#172640] bg-[#0A1324] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, title, service, or root cause..."
            className="w-full rounded-lg border border-[#1B2C47] bg-[#060D1A] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <select
          value={envFilter}
          onChange={(e) => setEnvFilter(e.target.value)}
          className="rounded-lg border border-[#1B2C47] bg-[#060D1A] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="All">All Environments</option>
          <option value="Production">Production</option>
          <option value="Staging">Staging</option>
          <option value="Development">Development</option>
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-[#1B2C47] bg-[#060D1A] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="All">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="rounded-lg border border-[#1B2C47] bg-[#060D1A] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="All">All Modes</option>
          <option value="Discovery Mode">Discovery Mode</option>
          <option value="Memory-Assisted Mode">Memory-Assisted</option>
        </select>

        <select
          value={verifyFilter}
          onChange={(e) => setVerifyFilter(e.target.value)}
          className="rounded-lg border border-[#1B2C47] bg-[#060D1A] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="All">All Verifications</option>
          <option value="Verified Success">Verified Success</option>
          <option value="Verified Failure">Verified Failure</option>
          <option value="Not Yet Verified">Not Yet Verified</option>
        </select>

        <select
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value as 'All' | 'real' | 'demo')}
          className="rounded-lg border border-[#1B2C47] bg-[#060D1A] px-3 py-2 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        >
          <option value="All">All Origins</option>
          <option value="real">Real Incidents Only</option>
          <option value="demo">Synthetic Demo Data</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-[#172640] bg-[#0A1324] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 animate-pulse">
            Loading persistent incident records...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No incidents match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#15233A] bg-[#070E1B] text-slate-400">
                  <th className="py-3 pl-5 pr-3 font-medium">ID</th>
                  <th className="py-3 px-3 font-medium">Incident / Root Cause</th>
                  <th className="py-3 px-3 font-medium">Service</th>
                  <th className="py-3 px-3 font-medium">Env</th>
                  <th className="py-3 px-3 font-medium">Severity</th>
                  <th className="py-3 px-3 font-medium">Mode</th>
                  <th className="py-3 px-3 font-medium">Verification</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#13223A]">
                {filtered.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onSelectIncidentId(inc.id)}
                    className="cursor-pointer transition-colors hover:bg-[#101E36]"
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-[11px] text-cyan-400 whitespace-nowrap">
                      {inc.id}
                      {inc.isDemo && (
                        <div className="font-sans text-[10px] font-semibold text-amber-300">
                          SYNTHETIC DEMO
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[300px]">
                      <div className="font-medium text-slate-100 truncate">{inc.title}</div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {inc.primaryRootCause}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {inc.service}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {inc.environment}
                    </td>
                    <td className="py-3 px-3">
                      <SeverityLabel severity={inc.severity} />
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {inc.investigationMode === 'Discovery Mode' ? 'Discovery' : 'Memory'}
                    </td>
                    <td className="py-3 px-3">
                      <VerificationLabel status={inc.verificationStatus} />
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono text-[11px] text-slate-400 whitespace-nowrap tabular-nums">
                      {formatShortTime(inc.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
