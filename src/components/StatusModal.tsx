import { Brain, CheckCircle2, Clock, Database, RotateCcw, Server, X } from 'lucide-react';
import { useState } from 'react';
import type { IntegrationStatus } from '../types.ts';

interface StatusModalProps {
  open: boolean;
  onClose: () => void;
  status: IntegrationStatus | null;
  onResetDemo: () => Promise<void>;
}

export function StatusModal({ open, onClose, status, onResetDemo }: StatusModalProps) {
  const [resetting, setResetting] = useState(false);

  if (!open) return null;

  const handleReset = async () => {
    setResetting(true);
    try {
      await onResetDemo();
      onClose();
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
      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-[#1E314F] bg-[#0A1324] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#16243B] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Integration & System Readiness</h2>
            <p className="text-xs text-slate-400 mt-1">
              All API credentials are configured strictly via server-side environment variables.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#13223A] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5">
          {/* Groq */}
          <div className="rounded-xl border border-[#182944] bg-[#070E1B] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Server className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-semibold text-slate-100">
                  Groq AI Investigation Engine
                </span>
              </div>
              <span
                className={`flex items-center gap-1.5 text-xs font-medium ${
                  status?.groq.configured ? 'text-teal-400' : 'text-amber-300'
                }`}
              >
                {status?.groq.configured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5" /> Demo Mode
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-2">{status?.groq.detail}</p>
            <div className="mt-2 font-mono text-[11px] text-slate-400">
              Env vars: GROQ_API_KEY · GROQ_MODEL ({status?.groq.model || 'llama-3.3-70b-versatile'})
            </div>
          </div>

          {/* Hindsight */}
          <div className="rounded-xl border border-[#182944] bg-[#070E1B] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Brain className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-semibold text-slate-100">
                  Hindsight Persistent Memory
                </span>
              </div>
              <span
                className={`flex items-center gap-1.5 text-xs font-medium ${
                  status?.hindsight.configured ? 'text-teal-400' : 'text-amber-300'
                }`}
              >
                {status?.hindsight.configured ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5" /> Local Demo Bank
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-2">{status?.hindsight.detail}</p>
            <div className="mt-2 font-mono text-[11px] text-slate-400">
              Bank: {status?.hindsight.bankId || 'sentinel-operations'} · HINDSIGHT_API_KEY ·
              HINDSIGHT_BASE_URL
            </div>
          </div>

          {/* Database */}
          <div className="rounded-xl border border-[#182944] bg-[#070E1B] p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Database className="h-4 w-4 text-cyan-400" />
                <span className="text-sm font-semibold text-slate-100">
                  Incident Records Database
                </span>
              </div>
              <span className="flex items-center gap-1.5 text-xs font-medium text-teal-400">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-2">{status?.database.detail}</p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300 tabular-nums font-mono">
              <span>Incidents: {status?.database.recordCounts.incidents ?? 0}</span>
              <span>Memories: {status?.database.recordCounts.memories ?? 0}</span>
              <span>Verified: {status?.database.recordCounts.verifications ?? 0}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#16243B] pt-4">
          <button
            type="button"
            disabled={resetting}
            onClick={handleReset}
            className="flex items-center gap-2 rounded-lg border border-[#24395C] bg-[#0D182C] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {resetting ? 'Resetting...' : 'Reset Demo Data'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
