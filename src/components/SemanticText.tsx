import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  XCircle,
} from 'lucide-react';
import type {
  ContradictionClassification,
  Severity,
  VerificationStatus,
} from '../types.ts';

export function SeverityLabel({ severity }: { severity: Severity }) {
  if (severity === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
        <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
        Critical
      </span>
    );
  }
  if (severity === 'High') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        High
      </span>
    );
  }
  if (severity === 'Medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 whitespace-nowrap">
        <Info className="h-3.5 w-3.5 shrink-0" />
        Medium
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 whitespace-nowrap">
      Low
    </span>
  );
}

export function VerificationLabel({ status }: { status: VerificationStatus }) {
  if (status === 'Verified Success') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Verified Success
      </span>
    );
  }
  if (status === 'Verified Failure') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        Verified Failure
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap">
      <Clock className="h-3.5 w-3.5 shrink-0" />
      Not Yet Verified
    </span>
  );
}

export function ContradictionBadge({
  classification,
}: {
  classification: ContradictionClassification;
}) {
  if (classification === 'Applicable') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Applicable
      </span>
    );
  }
  if (classification === 'Partially applicable') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Partially applicable
      </span>
    );
  }
  if (classification === 'Not applicable') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-400 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 shrink-0" />
        Not applicable
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 whitespace-nowrap">
      <HelpCircle className="h-3.5 w-3.5 shrink-0" />
      Insufficient evidence
    </span>
  );
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
