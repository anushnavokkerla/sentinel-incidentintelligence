import { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Compass,
  FileWarning,
  FlaskConical,
  ShieldAlert,
  Square,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { getSampleByScenarioTag } from '../lib/demoScenarios.ts';
import type {
  IncidentRecord,
  InvestigationReport,
  VerificationRecord,
  VerificationStatus,
} from '../types.ts';
import {
  ContradictionBadge,
  SeverityLabel,
  VerificationLabel,
  formatShortTime,
} from './SemanticText.tsx';

interface InvestigationReportViewProps {
  incident: IncidentRecord;
  report: InvestigationReport;
  verification: VerificationRecord | null;
  onVerified: (updatedIncident: IncidentRecord, verification: VerificationRecord) => void;
  onOpenMemory?: () => void;
}

export function InvestigationReportView({
  incident,
  report,
  verification,
  onVerified,
  onOpenMemory,
}: InvestigationReportViewProps) {
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [verifyStatus, setVerifyStatus] = useState<VerificationStatus>(
    verification?.status || 'Not Yet Verified',
  );
  const [verifyNotes, setVerifyNotes] = useState(verification?.notes || '');
  const [confirmedRootCause, setConfirmedRootCause] = useState(
    verification?.confirmedRootCause || incident.primaryRootCause,
  );
  const [appliedResolution, setAppliedResolution] = useState(
    verification?.appliedResolution || incident.proposedResolution,
  );
  const [submitting, setSubmitting] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifySuccessMsg, setVerifySuccessMsg] = useState<string | null>(null);
  const demoPreset = incident.isDemo
    ? getSampleByScenarioTag(incident.scenarioTag)?.verificationDemo
    : undefined;

  const loadSyntheticPreset = () => {
    if (!demoPreset) return;
    setVerifyStatus(demoPreset.suggestedStatus);
    setConfirmedRootCause(demoPreset.confirmedRootCause);
    setAppliedResolution(demoPreset.appliedResolution);
    setVerifyNotes(demoPreset.notes);
    setVerifyError(null);
    setVerifySuccessMsg(null);
  };

  const toggleStep = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setVerifySuccessMsg(null);

    if (verifyStatus !== 'Not Yet Verified' && verifyNotes.trim().length < 5) {
      setVerifyError(
        'Verification notes are required (at least 5 characters) before retaining a verified outcome in Hindsight.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.verifyIncident(incident.id, {
        status: verifyStatus,
        notes: verifyNotes.trim(),
        confirmedRootCause,
        appliedResolution,
      });
      setVerifySuccessMsg(res.message);
      onVerified(res.incident, res.verification);
    } catch (err) {
      const e2 = err as Error & {
        details?: string[];
        payload?: { incident?: IncidentRecord; verification?: VerificationRecord };
      };
      if (e2.payload?.incident && e2.payload?.verification) {
        onVerified(e2.payload.incident, e2.payload.verification);
      }
      const detailText =
        Array.isArray(e2.details) && e2.details.length > 0
          ? ` (${e2.details.join(' ')})`
          : '';
      setVerifyError(
        `${e2.message || 'Verification failed and was NOT retained in Hindsight.'}${detailText}`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isDiscovery = report.mode === 'Discovery Mode';

  return (
    <div className="space-y-6">
      {/* Header Banner: Mode & Source Honesty */}
      <div
        className={`rounded-2xl border p-5 ${
          isDiscovery
            ? 'border-cyan-500/35 bg-cyan-500/8'
            : 'border-teal-500/35 bg-teal-500/8'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="font-mono font-semibold text-cyan-300">{incident.id}</span>
              <span aria-hidden="true">·</span>
              <span>{incident.service}</span>
              <span aria-hidden="true">·</span>
              <span>{incident.environment}</span>
              <span aria-hidden="true">·</span>
              <SeverityLabel severity={incident.severity} />
              <span aria-hidden="true">·</span>
              <VerificationLabel status={verification?.status || incident.verificationStatus} />
              {incident.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-300">SYNTHETIC DEMO DATA</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-semibold text-white">{incident.title}</h2>
            <p className="text-sm text-slate-300 flex items-center gap-2">
              {isDiscovery ? (
                <Compass className="h-4 w-4 text-cyan-400 shrink-0" />
              ) : (
                <Brain className="h-4 w-4 text-teal-400 shrink-0" />
              )}
              <span>
                <strong className={isDiscovery ? 'text-cyan-300' : 'text-teal-300'}>
                  {report.mode}:
                </strong>{' '}
                {report.modeMessage}
              </span>
            </p>
          </div>

          <div className="text-right text-xs space-y-1 shrink-0">
            <div className="text-slate-300 font-medium">
              {report.engineSource === 'groq-live'
                ? `Groq Live (${report.engineModel})`
                : 'DEMO MODE · Local Analyzer'}
            </div>
            <div className="text-slate-400">
              {report.memorySource === 'hindsight-live'
                ? 'Hindsight Cloud · sentinel-operations'
                : 'Local Demo Memory Bank'}
            </div>
            <div className="font-mono text-[11px] text-slate-500 tabular-nums">
              Occurred: {incident.reportedTimestamp || 'Not provided'}
            </div>
            <div className="font-mono text-[11px] text-slate-500 tabular-nums">
              Report: {formatShortTime(report.generatedAt)}
            </div>
          </div>
        </div>

        {report.warnings && report.warnings.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-[#1F3452] pt-3">
            {report.warnings.map((w, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Incident Summary (Fact vs Hypothesis vs Memory separation) */}
      <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
        <h3 className="text-sm font-semibold text-white mb-2">
          1. Incident Summary & Evidence Separation
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed mb-4">{report.summary.overview}</p>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 pt-3 border-t border-[#15233A]">
          <div>
            <div className="text-xs font-semibold text-teal-400 mb-2">User-Provided Facts</div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {(report.summary.userProvidedFacts && report.summary.userProvidedFacts.length > 0
                ? report.summary.userProvidedFacts
                : report.summary.verifiedFacts
              ).map((fact, idx) => (
                <li key={idx} className="leading-relaxed">
                  · {fact}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-300 mb-2">
              Extracted Log Evidence
            </div>
            {report.summary.extractedEvidence && report.summary.extractedEvidence.length > 0 ? (
              <ul className="space-y-1.5 text-xs text-slate-300 font-mono text-[11px]">
                {report.summary.extractedEvidence.map((item, idx) => (
                  <li key={idx} className="leading-relaxed break-words">
                    · {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400 italic">
                Not provided — no extracted log evidence attached to this record.
              </p>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-amber-300 mb-2">Historical Evidence</div>
            {report.summary.historicalEvidenceSummary.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                None recalled. Operating strictly on current evidence (Discovery Mode).
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-300">
                {report.summary.historicalEvidenceSummary.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    · {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-cyan-300 mb-2">
              AI Hypotheses (Unconfirmed)
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {report.summary.aiHypothesesSummary.map((h, idx) => (
                <li key={idx} className="leading-relaxed">
                  · {h}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Section 3: Root-Cause Hypotheses with Supporting / Contradicting Evidence */}
      <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-white">
            2. Leading Root-Cause Hypotheses
          </h3>
          <span className="text-xs text-slate-400">
            Hypotheses are never presented as confirmed facts until human verification.
          </span>
        </div>

        <div className="space-y-4">
          {report.hypotheses.map((hyp, i) => (
            <div
              key={hyp.id}
              className="rounded-xl border border-[#162744] bg-[#070E1B] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-100">
                  Hypothesis {i + 1}: {hyp.title}
                </h4>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{hyp.status}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      hyp.confidence === 'High'
                        ? 'text-cyan-300 font-medium'
                        : hyp.confidence === 'Medium'
                          ? 'text-amber-300 font-medium'
                          : 'text-slate-300 font-medium'
                    }
                  >
                    {hyp.confidence} confidence
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{hyp.description}</p>

              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#142238]">
                <div>
                  <div className="text-[11px] font-semibold text-teal-400 mb-1.5">
                    Evidence Supporting
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {hyp.supportingEvidence.length === 0 ? (
                      <li className="text-slate-500">None provided.</li>
                    ) : (
                      hyp.supportingEvidence.map((ev, k) => (
                        <li key={k} className="font-mono text-[11px] text-slate-300 break-words">
                          + {ev}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-amber-300 mb-1.5">
                    Evidence Against / Gaps
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {hyp.contradictingEvidence.length === 0 ? (
                      <li className="text-slate-500">No direct contradicting evidence logged.</li>
                    ) : (
                      hyp.contradictingEvidence.map((ev, k) => (
                        <li key={k} className="text-xs text-slate-300">
                          − {ev}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Contradiction Intelligence */}
      <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold text-white">
            3. Historical Memory & Contradiction Detection
          </h3>
          {onOpenMemory && (
            <button
              type="button"
              onClick={onOpenMemory}
              className="text-xs text-cyan-400 hover:text-cyan-300 underline-offset-4 hover:underline"
            >
              Open Memory Intelligence
            </button>
          )}
        </div>

        {report.contradictions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#203657] bg-[#070E1B] p-5 text-sm text-slate-400">
            No relevant historical memory found. Contradiction comparison will activate once a
            related incident has been verified and retained in Hindsight.
          </div>
        ) : (
          <div className="space-y-4">
            {report.contradictions.map((c) => {
              const mem = report.relevantMemories.find((m) => m.id === c.memoryId);
              return (
                <div
                  key={c.memoryId}
                  className={`rounded-xl border p-4 ${
                    c.classification === 'Not applicable'
                      ? 'border-rose-500/40 bg-rose-950/15'
                      : c.classification === 'Partially applicable'
                        ? 'border-amber-500/35 bg-amber-950/12'
                        : 'border-[#1B3152] bg-[#070E1B]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono text-cyan-400">{c.historicalIncidentId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-300">
                          {c.isDemo ?? mem?.isDemo
                            ? 'SYNTHETIC DEMO DATA'
                            : 'Real Operational Record'}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white mt-1">
                        {c.historicalTitle}
                      </h4>
                    </div>
                    <ContradictionBadge classification={c.classification} />
                  </div>

                  {/* Three Separate Assessments: Similarity, Verification Status, Applicability */}
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="rounded-lg border border-[#192C4A] bg-[#060D1A] p-3">
                      <div className="text-[11px] font-medium text-slate-400">
                        1. Historical Similarity
                      </div>
                      <div className="mt-1 text-xs font-semibold text-cyan-300">
                        {c.similarity?.level || 'Unknown'}
                        {c.similarity?.score !== undefined ? ` (score ${c.similarity.score})` : ''}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                        {c.similarity?.explanation ||
                          'Measures symptom and service overlap only — does not prove verification or applicability.'}
                      </p>
                    </div>

                    <div className="rounded-lg border border-[#192C4A] bg-[#060D1A] p-3">
                      <div className="text-[11px] font-medium text-slate-400">
                        2. Verification Status
                      </div>
                      <div className="mt-1 text-xs font-semibold">
                        <VerificationLabel status={c.historicalOutcome} />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                        {c.verificationAssessment?.explanation ||
                          (c.historicalOutcome === 'Not Yet Verified'
                            ? 'Unverified supporting context only — do not blindly apply.'
                            : `Marked ${c.historicalOutcome}.`)}
                      </p>
                    </div>

                    <div className="rounded-lg border border-[#192C4A] bg-[#060D1A] p-3">
                      <div className="text-[11px] font-medium text-slate-400">
                        3. Applicability
                      </div>
                      <div className="mt-1 text-xs font-semibold text-slate-100">
                        {c.applicability?.classification || c.classification}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                        {c.applicability?.explanation || c.summary}
                      </p>
                    </div>
                  </div>

                  {c.warning && (
                    <div className="mt-3 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-start gap-2">
                      <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                      <span>{c.warning}</span>
                    </div>
                  )}

                  {/* Deterministic Field Comparison Table */}
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#182944] text-slate-400">
                          <th className="py-2 pr-3 font-medium">Condition</th>
                          <th className="py-2 pr-3 font-medium">Current</th>
                          <th className="py-2 pr-3 font-medium">Historical</th>
                          <th className="py-2 font-medium">Assessment</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#13223A]">
                        {c.fieldComparisons.map((fc, idx) => (
                          <tr key={idx}>
                            <td className="py-2 pr-3 font-medium text-slate-200 whitespace-nowrap">
                              {fc.field}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-200">
                              {fc.currentValue}
                            </td>
                            <td className="py-2 pr-3 font-mono text-[11px] text-slate-400">
                              {fc.historicalValue}
                            </td>
                            <td className="py-2 text-slate-300">
                              <span
                                className={
                                  fc.impact === 'Mismatch'
                                    ? 'text-rose-400 font-semibold mr-2'
                                    : fc.impact === 'Warning'
                                      ? 'text-amber-300 font-semibold mr-2'
                                      : fc.impact === 'Match'
                                        ? 'text-teal-400 font-semibold mr-2'
                                        : 'text-slate-400 font-semibold mr-2'
                                }
                              >
                                {fc.impact}
                              </span>
                              <span className="text-[11px] text-slate-400">{fc.note}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 5: Diagnostic Steps & Recommendations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <h3 className="text-sm font-semibold text-white mb-3">
            4. Recommended Diagnostic Steps
          </h3>
          <div className="space-y-2.5">
            {report.diagnosticSteps.map((step) => {
              const checked = Boolean(checkedSteps[step.id]);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="flex w-full items-start gap-3 rounded-xl border border-[#162744] bg-[#070E1B] p-3.5 text-left transition-colors hover:border-cyan-500/35"
                >
                  {checked ? (
                    <CheckSquare className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-medium ${
                        checked ? 'text-slate-400 line-through' : 'text-slate-100'
                      }`}
                    >
                      {step.step}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{step.purpose}</div>
                    {step.commandOrCheck && (
                      <div className="mt-2 rounded-md bg-[#040811] border border-[#142238] px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 break-all">
                        {step.commandOrCheck}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-white">5. Evidence-Based Recommendations</h3>
            <span className="text-[11px] text-amber-300">Decision-Support Only</span>
          </div>
          <div className="space-y-3">
            {report.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-[#162744] bg-[#070E1B] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-100">{rec.title}</h4>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {rec.confidenceLevel} confidence · {rec.basis}
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{rec.suggestedAction}</p>
                <div className="text-[11px] text-slate-400 space-y-1 pt-2 border-t border-[#142238]">
                  <div>
                    <strong className="text-teal-400">Expected benefit:</strong>{' '}
                    {rec.expectedBenefit}
                  </div>
                  <div>
                    <strong className="text-amber-300">Risks:</strong>{' '}
                    {rec.potentialRisks.join(' ')}
                  </div>
                  <div>
                    <strong className="text-cyan-300">Approval:</strong>{' '}
                    {rec.humanApprovalRequired
                      ? 'Human approval required before any production action.'
                      : 'Read-only diagnostic action.'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Section 6: Risks, Limitations, Confidence & Missing Evidence */}
      <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-amber-400" />
              6. Risks & Limitations
            </h3>
            <ul className="space-y-1.5 text-xs text-slate-300">
              {report.risksAndLimitations.map((item, i) => (
                <li key={i} className="leading-relaxed">
                  · {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-white mb-2">
              7. Confidence & Uncertainty ({report.confidenceAndUncertainty.overallLevel})
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed mb-2">
              {report.confidenceAndUncertainty.rationale}
            </p>
            {report.confidenceAndUncertainty.missingEvidence.length > 0 && (
              <div className="text-xs text-amber-200 mt-2">
                <div className="font-semibold mb-1">Missing Evidence:</div>
                <ul className="space-y-1 text-amber-200/90">
                  {report.confidenceAndUncertainty.missingEvidence.map((m, i) => (
                    <li key={i}>· {m}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 7: Redacted Log Evidence */}
      {incident.redactedLogs && (
        <section className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-cyan-400" />
              Redacted Log Evidence
            </h3>
            <span className="text-xs text-slate-400 tabular-nums">
              {incident.redactionSummary.totalRedacted > 0
                ? `${incident.redactionSummary.totalRedacted} sensitive token(s) redacted prior to storage & AI`
                : 'No common secret patterns detected'}
            </span>
          </div>
          <pre className="max-h-56 overflow-auto rounded-xl border border-[#142238] bg-[#040811] p-4 font-mono text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap break-words">
            {incident.redactedLogs}
          </pre>
        </section>
      )}

      {/* Section 8: Human Verification & Hindsight Retain */}
      <section className="rounded-2xl border border-cyan-500/35 bg-[#091529] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-cyan-400" />
              8. Human Verification & Continuous Learning
            </h3>
            <p className="text-xs text-slate-300 mt-1">
              Only outcomes confirmed as Verified Success or Verified Failure are retained in
              Hindsight (<span className="font-mono text-cyan-300">sentinel-operations</span>).
              Unverified suggestions never enter trusted memory.
            </p>
            {incident.isDemo && (
              <p className="text-xs text-amber-200 mt-1.5 font-medium">
                SYNTHETIC DEMO DATA: This sample run is NOT automatically retained. If you
                manually verify it for demo purposes, it stays isolated and tagged as synthetic
                demo data.
              </p>
            )}
          </div>
          {verification?.retainedInHindsight && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-400">
              <CheckCircle2 className="h-4 w-4" />
              Retained ({verification.hindsightSource === 'hindsight-live' ? 'Hindsight Live' : 'Demo Local'})
            </span>
          )}
        </div>

        <form onSubmit={handleVerifySubmit} noValidate className="space-y-4">
          {demoPreset && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <FlaskConical className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>
                    SYNTHETIC DEMO DATA — Verification Preset ({demoPreset.suggestedStatus})
                  </span>
                </div>
                <p className="text-[11px] text-amber-100/85 leading-relaxed">
                  {demoPreset.workflowPurpose} Pre-filling does not submit or bypass verification
                  rules.
                </p>
              </div>
              <button
                type="button"
                onClick={loadSyntheticPreset}
                className="rounded-lg border border-amber-400/50 bg-[#0B1528] px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
              >
                Load Synthetic Preset
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  val: 'Verified Success',
                  desc: 'Fix worked — retain as trusted lesson',
                  icon: CheckCircle2,
                  activeClass: 'border-teal-400/60 bg-teal-500/15 text-teal-200',
                },
                {
                  val: 'Verified Failure',
                  desc: 'Fix failed — retain as warning memory',
                  icon: XCircle,
                  activeClass: 'border-rose-400/60 bg-rose-500/15 text-rose-200',
                },
                {
                  val: 'Not Yet Verified',
                  desc: 'Keep pending — do NOT retain',
                  icon: AlertTriangle,
                  activeClass: 'border-amber-400/60 bg-amber-500/15 text-amber-200',
                },
              ] as const
            ).map(({ val, desc, icon: Icon, activeClass }) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setVerifyStatus(val);
                  setVerifyError(null);
                  setVerifySuccessMsg(null);
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  verifyStatus === val
                    ? activeClass
                    : 'border-[#1B2F4E] bg-[#070E1B] text-slate-300 hover:border-[#2C4773]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{val}</span>
                </div>
                <div className="text-[11px] opacity-80 mt-1">{desc}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Confirmed Root Cause</span>
              <input
                type="text"
                value={confirmedRootCause}
                onChange={(e) => setConfirmedRootCause(e.target.value)}
                className="w-full rounded-lg border border-[#1E3354] bg-[#060D1A] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Applied / Attempted Resolution</span>
              <input
                type="text"
                value={appliedResolution}
                onChange={(e) => setAppliedResolution(e.target.value)}
                className="w-full rounded-lg border border-[#1E3354] bg-[#060D1A] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Verification Notes / Operational Lesson{' '}
              {verifyStatus !== 'Not Yet Verified' && (
                <span className="text-amber-300">(required to retain)</span>
              )}
            </span>
            <textarea
              rows={2}
              value={verifyNotes}
              onChange={(e) => {
                setVerifyNotes(e.target.value);
                if (verifyError) setVerifyError(null);
              }}
              placeholder="Summarize what telemetry confirmed whether the resolution succeeded or failed (min 5 characters to retain)..."
              className="w-full rounded-lg border border-[#1E3354] bg-[#060D1A] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            {verifyStatus !== 'Not Yet Verified' && verifyNotes.trim().length < 5 && (
              <span className="block text-[11px] text-amber-300/90">
                Enter at least 5 characters in verification notes before retaining in Hindsight.
              </span>
            )}
          </label>

          {!verifyError && verification && !verification.retainedInHindsight && verification.retainError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {verification.retainError}
            </div>
          )}
          {verifyError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {verifyError}
            </div>
          )}
          {verifySuccessMsg && (
            <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-3 text-xs text-teal-200">
              {verifySuccessMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-400">
              Verified outcomes immediately improve future Recall and Contradiction checks.
            </span>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting
                ? 'Saving Verification...'
                : verifyStatus === 'Not Yet Verified'
                  ? 'Save Pending Status'
                  : 'Verify & Retain in Hindsight'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
