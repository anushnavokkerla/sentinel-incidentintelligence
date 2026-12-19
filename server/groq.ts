import { z } from 'zod';
import type {
  ContradictionAnalysis,
  DiagnosticStep,
  Hypothesis,
  InfrastructureContext,
  InvestigationMode,
  InvestigationReport,
  MemoryRecord,
  Recommendation,
} from './types.ts';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

function getGroqConfig() {
  const apiKey = process.env.GROQ_API_KEY?.trim() || '';
  const model = process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile';
  return {
    apiKey,
    model,
    configured: Boolean(apiKey),
  };
}

export function getGroqStatus() {
  const cfg = getGroqConfig();
  return {
    configured: cfg.configured,
    model: cfg.model,
    status: cfg.configured ? ('connected' as const) : ('demo-mode' as const),
    detail: cfg.configured
      ? `Groq API configured (${cfg.model})`
      : `GROQ_API_KEY not set — using deterministic DEMO MODE evidence engine`,
  };
}

const ConfidenceEnum = z.enum(['High', 'Medium', 'Low']).catch('Medium');

const GroqStructuredSchema = z.object({
  overview: z.string().default('Evidence-based incident summary generated from submitted details.'),
  verifiedFacts: z.array(z.string()).default([]),
  hypotheses: z
    .array(
      z.object({
        title: z.string(),
        description: z.string(),
        confidence: ConfidenceEnum,
        supportingEvidence: z.array(z.string()).default([]),
        contradictingEvidence: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  diagnosticSteps: z
    .array(
      z.object({
        step: z.string(),
        purpose: z.string(),
        commandOrCheck: z
          .string()
          .nullish()
          .transform((v) => (v && v.trim() ? v : undefined)),
      }),
    )
    .default([]),
  recommendations: z
    .array(
      z.object({
        title: z.string(),
        suggestedAction: z.string(),
        supportingEvidence: z.array(z.string()).default([]),
        expectedBenefit: z.string(),
        potentialRisks: z.array(z.string()).default([]),
        confidenceLevel: ConfidenceEnum,
        diagnosticSteps: z.array(z.string()).default([]),
        humanApprovalRequired: z.boolean().default(true),
      }),
    )
    .default([]),
  risksAndLimitations: z.array(z.string()).default([]),
  confidenceLevel: ConfidenceEnum,
  confidenceRationale: z.string().default('Confidence reflects available telemetry and memory verification status.'),
  missingEvidence: z.array(z.string()).default([]),
  humanVerificationRequirements: z.array(z.string()).default([]),
});

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    return candidate.slice(start, end + 1);
  }
  return candidate;
}

interface InvestigationInput {
  incidentId: string;
  title: string;
  description: string;
  service: string;
  environment: string;
  severity: string;
  redactedLogs: string;
  metadata: InfrastructureContext;
  reportedTimestamp?: string;
  mode: InvestigationMode;
  relevantMemories: MemoryRecord[];
  contradictions: ContradictionAnalysis[];
  memorySource: 'hindsight-live' | 'demo-local';
  memoryWarning?: string;
}

function buildEvidenceSeparation(input: InvestigationInput) {
  const hasLogs = input.redactedLogs.trim().length > 0;
  const logEvidence = extractLogEvidence(input.redactedLogs);
  const lineCount = hasLogs ? input.redactedLogs.split(/\r?\n/).length : 0;

  const userProvidedFacts: string[] = [
    `Incident ID: ${input.incidentId}`,
    `Service: ${input.service} | Environment: ${input.environment} | Severity: ${input.severity}`,
    `Incident Timestamp: ${input.reportedTimestamp?.trim() ? input.reportedTimestamp.trim() : 'Not provided'}`,
    `Region: ${input.metadata.region || 'Not provided'}`,
    `Traffic / Workload: ${input.metadata.trafficLoad || 'Not provided'}`,
    `Deployment Version: ${input.metadata.deploymentVersion || 'Not provided'}`,
    `Config Profile: ${input.metadata.configProfile || 'Not provided'}`,
    `DB CPU Utilization: ${input.metadata.dbCpuPct !== undefined ? `${input.metadata.dbCpuPct}%` : 'Not provided'}`,
    `DB Pool Utilization: ${input.metadata.dbPoolUtilizationPct !== undefined ? `${input.metadata.dbPoolUtilizationPct}%` : 'Not provided'}`,
  ];

  const extractedEvidence: string[] = hasLogs
    ? logEvidence.length > 0
      ? [
          `Ingested ${lineCount} redacted log line(s); extracted key signals:`,
          ...logEvidence,
        ]
      : [
          `Ingested ${lineCount} redacted log line(s); no ERROR/WARN/FATAL/Timeout signatures matched.`,
        ]
    : ['Not provided — no log lines were submitted.'];

  const historicalEvidenceSummary = input.contradictions.map((c) => {
    const origin = c.isDemo ? 'SYNTHETIC DEMO DATA' : 'Real Operational Record';
    const verLabel =
      c.verificationAssessment?.label ||
      (c.historicalOutcome === 'Not Yet Verified'
        ? 'Unverified — supporting context only'
        : c.historicalOutcome);
    const simLevel = c.similarity?.level || 'Unknown';
    return `${c.historicalIncidentId} [${origin}] — Similarity: ${simLevel} | Verification: ${verLabel} | Applicability: ${c.classification}. ${c.summary}`;
  });

  const missingEvidence: string[] = [];
  if (!hasLogs) missingEvidence.push('Logs: Not provided (no raw log lines attached).');
  if (!input.reportedTimestamp?.trim())
    missingEvidence.push('Incident timestamp: Not provided.');
  if (!input.metadata.region) missingEvidence.push('Region: Not provided.');
  if (!input.metadata.trafficLoad) missingEvidence.push('Traffic / Workload: Not provided.');
  if (!input.metadata.deploymentVersion)
    missingEvidence.push('Deployment version / commit SHA: Not provided.');

  return {
    hasLogs,
    logEvidence,
    userProvidedFacts,
    extractedEvidence,
    verifiedFacts: [...userProvidedFacts, ...extractedEvidence],
    historicalEvidenceSummary,
    missingEvidence,
  };
}

export async function runInvestigationEngine(
  input: InvestigationInput,
): Promise<InvestigationReport> {
  const cfg = getGroqConfig();
  const modeMessage =
    input.mode === 'Discovery Mode'
      ? 'No relevant historical memory found. Starting evidence-based discovery.'
      : `Recalled ${input.relevantMemories.length} historical memory record(s) from sentinel-operations and ran deterministic contradiction checks.`;

  const warnings: string[] = [];
  if (input.memoryWarning) {
    warnings.push(input.memoryWarning);
  }

  if (cfg.configured) {
    try {
      const systemPrompt = [
        'You are SENTINEL, an enterprise incident investigation engine.',
        'STRICT RULES:',
        '1. Never invent historical incidents, traffic load, region, timestamps, versions, metrics, logs, or other incident details.',
        '2. If any incident detail is missing from the input payload, explicitly treat and display it as "Not provided".',
        '3. Clearly separate user-provided facts, extracted log evidence, historical evidence, and AI-generated hypotheses.',
        '4. Every AI hypothesis must remain unconfirmed until independently verified by a human engineer.',
        '5. Unverified historical records (Not Yet Verified) may ONLY be referenced as unverified supporting context — NEVER recommend blindly applying an unverified historical fix.',
        '6. Respect contradiction detections — NEVER recommend blindly repeating a historical fix flagged as "Not applicable", "Insufficient evidence", or "Verified Failure".',
        '7. Distinguish synthetic demo records (isDemo: true) from real operational incidents.',
        '8. Keep humanApprovalRequired: true for any production-changing action.',
        '9. Keep text values concise, avoid raw unescaped newlines or quotes inside strings, and output ONLY a single valid JSON object matching outputSchema (no markdown fences, no commentary).',
      ].join('\n');

      const userPayload = {
        incident: {
          id: input.incidentId,
          title: input.title,
          description: input.description,
          service: input.service,
          environment: input.environment,
          severity: input.severity,
          reportedTimestamp: input.reportedTimestamp || 'Not provided',
          metadata: {
            deploymentVersion: input.metadata.deploymentVersion || 'Not provided',
            configProfile: input.metadata.configProfile || 'Not provided',
            dbPoolUtilizationPct: input.metadata.dbPoolUtilizationPct ?? 'Not provided',
            dbCpuPct: input.metadata.dbCpuPct ?? 'Not provided',
            trafficLoad: input.metadata.trafficLoad || 'Not provided',
            region: input.metadata.region || 'Not provided',
          },
        },
        investigationMode: input.mode,
        redactedLogs: input.redactedLogs.slice(0, 6000) || 'Not provided',
        recalledMemories: input.relevantMemories.map((m) => ({
          incidentId: m.incidentId,
          service: m.service,
          environment: m.environment,
          isDemo: m.isDemo,
          rootCause: m.rootCause,
          attemptedResolution: m.attemptedResolution,
          outcome: m.outcome,
          verificationStatus: m.verificationStatus,
          lessonsLearned: m.lessonsLearned,
        })),
        contradictions: input.contradictions.map((c) => ({
          historicalIncidentId: c.historicalIncidentId,
          similarity: c.similarity?.level || 'Unknown',
          verificationStatus: c.verificationAssessment?.label || c.historicalOutcome,
          applicability: c.classification,
          isDemo: Boolean(c.isDemo),
          summary: c.summary,
          reasons: c.reasons,
          warning: c.warning,
        })),
        outputSchema: {
          overview: 'string',
          verifiedFacts: ['string'],
          hypotheses: [
            {
              title: 'string',
              description: 'string',
              confidence: 'High|Medium|Low',
              supportingEvidence: ['string'],
              contradictingEvidence: ['string'],
            },
          ],
          diagnosticSteps: [
            {
              step: 'string',
              purpose: 'string',
              commandOrCheck: 'string optional',
            },
          ],
          recommendations: [
            {
              title: 'string',
              suggestedAction: 'string',
              supportingEvidence: ['string'],
              expectedBenefit: 'string',
              potentialRisks: ['string'],
              confidenceLevel: 'High|Medium|Low',
              diagnosticSteps: ['string'],
              humanApprovalRequired: true,
            },
          ],
          risksAndLimitations: ['string'],
          confidenceLevel: 'High|Medium|Low',
          confidenceRationale: 'string',
          missingEvidence: ['string'],
          humanVerificationRequirements: ['string'],
        },
      };

      const isReasoningModel = /gpt-oss|o1|o3|r1|qwen.*thinking/i.test(cfg.model);

      const requestGroq = async (useJsonObjectMode: boolean, extraReminder?: string) => {
        const requestBody: Record<string, unknown> = {
          model: cfg.model,
          temperature: 0.2,
          max_completion_tokens: 4096,
          messages: [
            {
              role: 'system',
              content: extraReminder ? `${systemPrompt}\n${extraReminder}` : systemPrompt,
            },
            { role: 'user', content: JSON.stringify(userPayload) },
          ],
        };
        if (useJsonObjectMode) {
          requestBody.response_format = { type: 'json_object' };
        }
        if (isReasoningModel && /gpt-oss/i.test(cfg.model)) {
          requestBody.reasoning_effort = 'low';
        }

        const res = await fetch(GROQ_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(30000),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const err = new Error(`Groq HTTP ${res.status}: ${errText.slice(0, 200)}`) as Error & {
            isJsonValidateError?: boolean;
          };
          if (errText.includes('json_validate_failed') || errText.includes('Failed to generate JSON')) {
            err.isJsonValidateError = true;
          }
          throw err;
        }

        const body = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawContent = body.choices?.[0]?.message?.content;
        if (!rawContent) {
          throw new Error('Groq returned an empty response payload.');
        }
        return rawContent;
      };

      let rawContent: string;
      try {
        rawContent = await requestGroq(true);
      } catch (firstErr) {
        const isJsonErr = Boolean(
          (firstErr as { isJsonValidateError?: boolean })?.isJsonValidateError,
        );
        if (!isJsonErr) throw firstErr;
        rawContent = await requestGroq(
          false,
          'CRITICAL: Your previous attempt failed JSON validation. Return ONLY a compact, strictly valid JSON object starting with { and ending with }. Properly escape all double quotes.',
        );
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(extractJsonObject(rawContent));
      } catch {
        const retryContent = await requestGroq(
          false,
          'CRITICAL: Return ONLY a single strictly valid JSON object starting with { and ending with }. No prose, no markdown fences, properly escaped quotes.',
        );
        parsedJson = JSON.parse(extractJsonObject(retryContent));
      }

      const validated = GroqStructuredSchema.parse(parsedJson);

      const evidence = buildEvidenceSeparation(input);

      return {
        id: `INV-${input.incidentId.replace('INC-', '')}`,
        incidentId: input.incidentId,
        generatedAt: new Date().toISOString(),
        mode: input.mode,
        modeMessage,
        engineSource: 'groq-live',
        engineModel: cfg.model,
        memorySource: input.memorySource,
        summary: {
          overview: validated.overview,
          userProvidedFacts: evidence.userProvidedFacts,
          extractedEvidence: evidence.extractedEvidence,
          verifiedFacts: evidence.verifiedFacts,
          aiHypothesesSummary: validated.hypotheses.map((h) => h.title),
          historicalEvidenceSummary: evidence.historicalEvidenceSummary,
        },
        hypotheses: validated.hypotheses.map((h, i) => ({
          id: `hyp-${input.incidentId}-${i + 1}`,
          title: h.title,
          description: h.description,
          status: 'Hypothesis (Unconfirmed)',
          confidence: h.confidence,
          supportingEvidence: h.supportingEvidence,
          contradictingEvidence: h.contradictingEvidence,
        })),
        relevantMemories: input.relevantMemories,
        contradictions: input.contradictions,
        diagnosticSteps: validated.diagnosticSteps.map((d, i) => ({
          id: `diag-${input.incidentId}-${i + 1}`,
          step: d.step,
          purpose: d.purpose,
          commandOrCheck: d.commandOrCheck,
        })),
        recommendations: validated.recommendations.map((r, i) => ({
          id: `rec-${input.incidentId}-${i + 1}`,
          title: r.title,
          suggestedAction: r.suggestedAction,
          supportingEvidence: r.supportingEvidence,
          expectedBenefit: r.expectedBenefit,
          potentialRisks: r.potentialRisks,
          confidenceLevel: r.confidenceLevel,
          diagnosticSteps: r.diagnosticSteps,
          humanApprovalRequired: true,
          basis:
            input.mode === 'Discovery Mode'
              ? 'Current Evidence'
              : input.contradictions.some((c) => c.verificationAssessment?.isVerified)
                ? 'Combined Evidence & Memory'
                : 'Current Evidence',
        })),
        risksAndLimitations: validated.risksAndLimitations,
        confidenceAndUncertainty: {
          overallLevel: validated.confidenceLevel,
          rationale: validated.confidenceRationale,
          missingEvidence: Array.from(
            new Set([...evidence.missingEvidence, ...validated.missingEvidence]),
          ),
        },
        humanVerificationRequirements: validated.humanVerificationRequirements,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[SENTINEL Groq] Live investigation failed:', msg);
      warnings.push(
        `Groq API call failed (${msg}). Generated deterministic DEMO MODE evidence report instead.`,
      );
    }
  }

  return buildDemoInvestigationReport(input, modeMessage, warnings);
}

function extractLogEvidence(logs: string): string[] {
  if (!logs.trim()) return [];
  const lines = logs
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /ERROR|WARN|FATAL|CRITICAL|Exception|Timeout|502|503|429|OOM|killed|memory/i.test(l));
  return lines.slice(0, 4).map((l) => (l.length > 150 ? `${l.slice(0, 147)}...` : l));
}

function buildDemoInvestigationReport(
  input: InvestigationInput,
  modeMessage: string,
  warnings: string[],
): InvestigationReport {
  const combined = `${input.title}\n${input.description}\n${input.redactedLogs}`.toLowerCase();
  const evidence = buildEvidenceSeparation(input);
  const { hasLogs, logEvidence, userProvidedFacts, extractedEvidence, verifiedFacts, historicalEvidenceSummary } =
    evidence;
  const hasContradiction = input.contradictions.some(
    (c) => c.classification === 'Not applicable',
  );
  const hasUnverifiedMemory = input.contradictions.some(
    (c) => c.historicalOutcome === 'Not Yet Verified',
  );
  const hasPartial = input.contradictions.some(
    (c) => c.classification === 'Partially applicable',
  );
  const applicableVerifiedMemory = input.contradictions.find(
    (c) =>
      c.classification === 'Applicable' &&
      c.historicalOutcome === 'Verified Success',
  );
  const contradictedMemory = input.contradictions.find(
    (c) => c.classification === 'Not applicable',
  );

  let hypotheses: Hypothesis[] = [];
  let diagnosticSteps: DiagnosticStep[] = [];
  let recommendations: Recommendation[] = [];
  const missingEvidence: string[] = [...evidence.missingEvidence];

  // Case 1: Production DB pool exhaustion contradicting staging fix
  if (combined.includes('pool') || combined.includes('connection') && combined.includes('db') || input.service === 'orders-db') {
    const dbNearLimit =
      (input.metadata.dbCpuPct !== undefined && input.metadata.dbCpuPct >= 80) ||
      /cpu\s*[:=]?\s*(?:8\d|9\d|100)|near capacity/i.test(combined);

    const leakDetected = /client\.release|unclosed|leak|unhandled error inside transaction/i.test(combined);
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: dbNearLimit
          ? 'Database compute saturation causing slow query checkout and pool starvation'
          : leakDetected
            ? 'Application connection leak (missing release on exception path)'
            : 'Connection pool sizing bottleneck or unclosed transactions',
        description: dbNearLimit
          ? 'Queries are queuing because the database itself is CPU-bound, making active connections stay checked out far longer than normal.'
          : leakDetected
            ? 'Database clients checked out for transactions appear not to be released inside a finally block when errors occur, rapidly exhausting all 15 slots despite healthy DB CPU.'
            : 'Burst traffic or leaked DB sessions may have exhausted the available client pool.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: hasLogs ? 'High' : 'Medium',
        supportingEvidence: [
          ...logEvidence,
          ...(input.metadata.dbCpuPct !== undefined
            ? [`DB CPU reported at ${input.metadata.dbCpuPct}%`]
            : []),
        ].slice(0, 4),
        contradictingEvidence:
          dbNearLimit && contradictedMemory
            ? [
                `Prior incident ${contradictedMemory.historicalIncidentId} was flagged ${contradictedMemory.classification} under current DB utilization.`,
              ]
            : ['No active query lock dump provided yet.'],
      },
      {
        id: `hyp-${input.incidentId}-2`,
        title: 'Long-running unindexed query or lock contention holding pool slots',
        description:
          'A single slow query or idle-in-transaction session can monopolize the pool even without application errors.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: 'Medium',
        supportingEvidence: ['Pool wait queue grows rapidly when average query duration increases.'],
        contradictingEvidence: ['pg_stat_activity / slow-query telemetry has not been supplied.'],
      },
    ];

    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: 'Inspect active vs idle-in-transaction database sessions and top wait events',
        purpose: 'Distinguish query lock/CPU saturation from simple pool undersizing before changing limits.',
        commandOrCheck: 'SELECT state, wait_event_type, count(*) FROM pg_stat_activity GROUP BY 1,2;',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Check slow query logs for queries exceeding 500ms',
        purpose: 'Identify any regression or full-table scan driving DB CPU upward.',
      },
      {
        id: `diag-${input.incidentId}-3`,
        step: 'Verify PgBouncer / DB max_connections headroom before modifying pool_size',
        purpose: 'Ensure connection expansion will not crash PostgreSQL or exhaust memory.',
      },
    ];

    recommendations = dbNearLimit
      ? [
          {
            id: `rec-${input.incidentId}-1`,
            title: 'Do NOT blindly increase connection pool size — relieve DB saturation first',
            suggestedAction: contradictedMemory
              ? `HOLD off on applying the historical fix from ${contradictedMemory.historicalIncidentId}. Inspect active locks, terminate runaway queries, and shed non-critical read traffic or route reads to a replica while profiling top SQL queries.`
              : 'Do NOT blindly increase connection pool size. Inspect active locks, terminate runaway queries, and shed non-critical read traffic or route reads to a replica while profiling top SQL queries.',
            supportingEvidence: [
              ...(contradictedMemory
                ? [
                    `Contradiction Engine flagged ${contradictedMemory.historicalIncidentId} as ${contradictedMemory.classification} to current conditions.`,
                  ]
                : []),
              ...(input.metadata.dbCpuPct !== undefined
                ? [`Current DB CPU is ${input.metadata.dbCpuPct}%, leaving minimal headroom for extra concurrent connections.`]
                : logEvidence.slice(0, 1)),
            ],
            expectedBenefit: 'Prevents cascading connection thrashing and protects primary database availability.',
            potentialRisks: ['Rate limiting non-critical endpoints may temporarily degrade secondary features.'],
            confidenceLevel: 'High',
            diagnosticSteps: ['Capture pg_stat_activity snapshot.', 'Confirm replica replication lag before shifting reads.'],
            humanApprovalRequired: true,
            basis: contradictedMemory ? 'Combined Evidence & Memory' : 'Current Evidence',
          },
          {
            id: `rec-${input.incidentId}-2`,
            title: 'Enforce strict query statement_timeout and connection-hold limits',
            suggestedAction: 'Add bounded statement_timeout for interactive endpoints so stuck queries release connections predictably.',
            supportingEvidence: ['Eliminates unbounded wait queues during partial DB degradation.'],
            expectedBenefit: 'Improves fault isolation during CPU spikes.',
            potentialRisks: ['Legitimate slow batch reports may fail if placed on the same role.'],
            confidenceLevel: 'Medium',
            diagnosticSteps: ['Separate batch/analytics DB user role from transactional traffic.'],
            humanApprovalRequired: true,
            basis: 'Current Evidence',
          },
        ]
      : [
          {
            id: `rec-${input.incidentId}-1`,
            title: 'Validate DB headroom before adjusting pool size',
            suggestedAction: 'Confirm DB CPU < 60% and max_connections margin before gradually increasing pool size.',
            supportingEvidence: logEvidence.slice(0, 2),
            expectedBenefit: 'Safely relieves client wait queue if bottleneck is purely client-side.',
            potentialRisks: ['Increasing pool size under hidden lock contention can spike DB CPU.'],
            confidenceLevel: 'Medium',
            diagnosticSteps: ['Record baseline DB CPU and active connection count.'],
            humanApprovalRequired: true,
            basis: input.relevantMemories.length > 0 ? 'Combined Evidence & Memory' : 'Current Evidence',
          },
        ];

    if (input.metadata.dbCpuPct === undefined) {
      missingEvidence.push('Exact live DB CPU% and active/max connection ratio: Not provided.');
    }
  } else if (combined.includes('502') || combined.includes('gateway') || combined.includes('keepalive')) {
    // Case 2: Repeated API Gateway 502 error spike
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: 'Keep-alive timeout mismatch or abrupt pod termination during deploy',
        description:
          'Upstream gateway reuses idle TCP connections at the same moment backend workers close them, emitting HTTP 502 reset errors.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: input.relevantMemories.length > 0 ? 'High' : 'Medium',
        supportingEvidence: [
          ...logEvidence,
          ...(applicableVerifiedMemory
            ? [`Matches verified incident ${applicableVerifiedMemory.historicalIncidentId} (${applicableVerifiedMemory.historicalOutcome}).`]
            : hasUnverifiedMemory
              ? ['Similar historical record exists, but it is UNVERIFIED — treat as supporting context only.']
              : []),
        ].slice(0, 4),
        contradictingEvidence: [
          'Confirm current gateway and backend timeout settings match active deployment configuration.',
        ],
      },
      {
        id: `hyp-${input.incidentId}-2`,
        title: 'Backend crash or readiness probe flapping under traffic',
        description: 'New pods may fail health checks or restart mid-request, causing connection resets.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: 'Low',
        supportingEvidence: ['HTTP 502 responses can also occur when upstream processes exit abruptly.'],
        contradictingEvidence: ['No OOMKill or exit code 137 detected in supplied log snippet.'],
      },
    ];

    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: 'Compare gateway idle keepalive_timeout against backend server keepalive setting',
        purpose: 'Confirm backend timeout strictly exceeds gateway timeout (recommended +5s margin).',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Inspect Kubernetes deployment spec for preStop graceful drain hook',
        purpose: 'Verify endpoints are deregistered before SIGTERM stops listening sockets.',
      },
      {
        id: `diag-${input.incidentId}-3`,
        step: 'Correlate 502 timestamps against pod termination events',
        purpose: 'Confirm error window aligns exclusively with rolling deploy transitions.',
      },
    ];

    recommendations = applicableVerifiedMemory
      ? [
          {
            id: `rec-${input.incidentId}-1`,
            title: 'Evaluate aligning backend keep-alive timeout above gateway timeout and adding preStop drain',
            suggestedAction: applicableVerifiedMemory.isDemo
              ? `Similar to synthetic demo record ${applicableVerifiedMemory.historicalIncidentId}, evaluate raising backend idle keep-alive timeout above the gateway timeout and adding a preStop sleep hook before SIGTERM — verify against live production metrics and obtain human approval first.`
              : `Aligned with verified incident ${applicableVerifiedMemory.historicalIncidentId}, raise backend idle keep-alive timeout above the gateway timeout and configure a preStop sleep hook before SIGTERM after confirming live conditions and obtaining human approval.`,
            supportingEvidence: [
              `Verified Success in ${applicableVerifiedMemory.historicalIncidentId} (${applicableVerifiedMemory.isDemo ? 'SYNTHETIC DEMO DATA' : 'Real Operational Record'}).`,
              ...logEvidence.slice(0, 2),
            ],
            expectedBenefit: 'Eliminates deployment-induced HTTP 502 connection-reset spikes.',
            potentialRisks: ['Slightly longer deployment rollout duration (+15s per batch).', 'Marginally higher open socket count.'],
            confidenceLevel: applicableVerifiedMemory.isDemo ? 'Medium' : 'High',
            diagnosticSteps: ['Verify current memory/fd limits on backend pods.', 'Roll out to Canary/Staging first if time permits.'],
            humanApprovalRequired: true,
            basis: 'Combined Evidence & Memory',
          },
        ]
      : [
          {
            id: `rec-${input.incidentId}-1`,
            title: 'Collect live timeout & pod-drain diagnostics before applying any historical fix',
            suggestedAction: hasUnverifiedMemory
              ? 'A similar historical record was recalled, but it is NOT verified. Do NOT blindly apply its attempted resolution. Verify gateway vs backend keep-alive timeouts, pod termination events, and deployment diffs directly from live telemetry first.'
              : 'Verify gateway vs backend keep-alive timeouts, pod termination events, and deployment diffs directly from live telemetry before making production changes.',
            supportingEvidence: [
              ...(hasUnverifiedMemory
                ? ['Recalled historical record is UNVERIFIED (supporting context only).']
                : []),
              ...logEvidence.slice(0, 2),
            ],
            expectedBenefit: 'Prevents blindly applying an unverified or mismatched timeout change in production.',
            potentialRisks: ['Requires brief diagnostic verification prior to mitigation.'],
            confidenceLevel: 'Low',
            diagnosticSteps: ['Inspect live gateway keepalive_timeout and backend keepAliveTimeout values.', 'Check pod restart/termination events.'],
            humanApprovalRequired: true,
            basis: 'Current Evidence',
          },
        ];
  } else if (combined.includes('poison') || combined.includes('offset') || combined.includes('partition') || input.service === 'checkout-event-queue') {
    // Case 4: Message Queue Backlog — Root Cause Analysis (poison-pill message)
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: 'Poison-pill malformed message stalling single consumer partition',
        description:
          'One unparseable event repeatedly throws a runtime exception before acknowledgement, causing infinite broker requeues and head-of-line blocking while other partitions stay healthy.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: hasLogs ? 'High' : 'Medium',
        supportingEvidence:
          logEvidence.length > 0
            ? logEvidence
            : ['Description indicates lag isolated to a single consumer partition.'],
        contradictingEvidence: ['Full payload schema validation dump from the failing message offset is not yet attached.'],
      },
      {
        id: `hyp-${input.incidentId}-2`,
        title: 'Missing Dead-Letter Queue (DLQ) and retry cap amplifying lag',
        description:
          'Because dlq_enabled=false and manual acknowledgment requeues indefinitely, a single bad message halts forward progress for all subsequent valid events.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: 'High',
        supportingEvidence: ['Logs show repeated delivery attempts on the exact same offset without dead-letter routing.'],
        contradictingEvidence: ['Verify whether broker retry-limit policy is configured at cluster level.'],
      },
    ];

    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: 'Inspect the payload of the repeatedly crashing offset in a read-only viewer',
        purpose: 'Confirm malformed or null field triggering the parser exception.',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Compare consumer lag and error counts across all partitions (0–3)',
        purpose: 'Verify whether stall is strictly isolated to one partition rather than downstream saturation.',
      },
      {
        id: `diag-${input.incidentId}-3`,
        step: 'Review dead-letter queue routing and max-delivery-attempt thresholds',
        purpose: 'Prevent future schema mismatches from blocking live queues.',
      },
    ];

    recommendations = [
      {
        id: `rec-${input.incidentId}-1`,
        title: 'Quarantine poison-pill message to DLQ and deploy null-safe schema guard',
        suggestedAction:
          'With human approval, capture the failing message for replay, advance past or dead-letter the offending offset so partition lag drains, and deploy defensive payload validation with a bounded retry count.',
        supportingEvidence: logEvidence.slice(0, 3),
        expectedBenefit: 'Immediately unblocks queued events on the stalled partition without losing the failing record.',
        potentialRisks: ['Downstream reconciliation needed for the quarantined message.', 'Skipping offsets manually requires exact audit logging.'],
        confidenceLevel: 'High',
        diagnosticSteps: ['Back up failing event payload.', 'Verify healthy consumer commit rate immediately after quarantine.'],
        humanApprovalRequired: true,
        basis: 'Current Evidence',
      },
    ];
    missingEvidence.push('Upstream producer schema diff explaining how a null currency field was emitted.');
  } else if (combined.includes('429') || combined.includes('retry') || input.service === 'notification-worker') {
    // Case 5: Failed Previous Resolution — Learning from Failure (HTTP 429 retry storm)
    const failedMem = input.relevantMemories.find((m) => m.outcome === 'Verified Failure');
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: 'Synchronized fixed-interval retries amplifying downstream HTTP 429 throttling',
        description:
          'Workers retry rate-limited requests on a fixed 2s interval without jitter or Retry-After honoring, continuously exhausting the downstream quota and inflating queue depth.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: 'High',
        supportingEvidence: [
          ...logEvidence,
          ...(failedMem
            ? [`Historical Verified Failure ${failedMem.incidentId}: scaling replicas 4→16 multiplied 429 pressure by 4x.`]
            : []),
        ].slice(0, 4),
        contradictingEvidence: ['Confirm current provider rate-limit quota and whether an upstream burst occurred.'],
      },
    ];

    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: 'Check downstream HTTP 429 response headers (Retry-After & quota window)',
        purpose: 'Measure actual available request budget before adjusting concurrency.',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Verify worker retry policy configuration for backoff and jitter',
        purpose: 'Confirm fixed-interval retries are driving self-inflicted traffic spikes.',
      },
    ];

    recommendations = [
      {
        id: `rec-${input.incidentId}-1`,
        title: 'Do NOT scale worker replicas — enable exponential backoff with jitter & honor Retry-After',
        suggestedAction: failedMem
          ? `Avoid the failed historical fix from ${failedMem.incidentId} (${failedMem.attemptedResolution}). Instead, throttle outbound concurrency below the provider quota, honor Retry-After headers, and switch retries to exponential backoff with full jitter.`
          : 'Do NOT blindly scale worker replicas. Throttle outbound concurrency below the provider quota, honor Retry-After headers, and switch retries to exponential backoff with full jitter.',
        supportingEvidence: [
          ...(failedMem ? [`Verified Failure warning from ${failedMem.incidentId}: ${failedMem.lessonsLearned}`] : []),
          ...logEvidence.slice(0, 2),
        ],
        expectedBenefit: 'Drops 429 error rate sharply so the queue drains steadily within provider limits.',
        potentialRisks: ['Temporary delivery delay while backlog drains under rate cap.'],
        confidenceLevel: 'High',
        diagnosticSteps: ['Monitor 429 ratio and oldest message age during rollout.'],
        humanApprovalRequired: true,
        basis: failedMem ? 'Combined Evidence & Memory' : 'Current Evidence',
      },
    ];
  } else if (combined.includes('oom') || combined.includes('memory') || combined.includes('pdf') || combined.includes('heap')) {
    // Case 3: First-time Discovery Mode scenario (e.g. Billing PDF Worker OOM)
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: 'Unbounded in-memory buffering while rendering large payloads',
        description:
          'The worker likely loads entire document payloads or rendered asset buffers into heap memory before flushing to object storage, triggering container OOM termination.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: hasLogs ? 'High' : 'Medium',
        supportingEvidence:
          logEvidence.length > 0
            ? logEvidence
            : ['Incident description indicates memory exhaustion in a document worker.'],
        contradictingEvidence: ['Heap snapshot or GC trace is not yet attached to isolate the retaining object type.'],
      },
      {
        id: `hyp-${input.incidentId}-2`,
        title: 'Memory leak across reused headless rendering contexts',
        description:
          'Worker processes reusing shared Chromium/PDF contexts without recycling after N jobs can steadily accumulate orphaned DOM/font caches.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: 'Medium',
        supportingEvidence: ['Long-lived worker containers commonly exhibit saw-tooth RSS growth before OOMKill.'],
        contradictingEvidence: ['Cannot confirm monotonic growth without time-series RSS chart.'],
      },
    ];

    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: 'Capture container RSS/heap profile and inspect last OOMKilled job payload size',
        purpose: 'Differentiate a single oversized payload spike from a cumulative memory leak.',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Check concurrency per worker pod and container memory limits',
        purpose: 'Verify whether parallel jobs simultaneously push RSS past cgroup limit.',
      },
      {
        id: `diag-${input.incidentId}-3`,
        step: 'Inspect worker teardown logic for unclosed streams or rendering contexts',
        purpose: 'Confirm buffers and temporary browser tabs are released in finally blocks.',
      },
    ];

    recommendations = [
      {
        id: `rec-${input.incidentId}-1`,
        title: 'Bound worker concurrency and stream output rather than buffering full files',
        suggestedAction:
          'Temporarily lower per-pod job concurrency (e.g., to 1–2 jobs), enforce a max input payload safeguard, and recycle worker contexts after fixed job batches while streaming outputs to storage.',
        supportingEvidence: logEvidence.length > 0 ? logEvidence : ['Current incident evidence suggests heap pressure during rendering.'],
        expectedBenefit: 'Stops crash-looping OOMKills immediately while preserving queue throughput via horizontal pods if needed.',
        potentialRisks: ['Slightly higher tail latency for queued jobs while concurrency is capped.'],
        confidenceLevel: 'Medium',
        diagnosticSteps: ['Inspect pod restart count and exit code 137.', 'Validate single-job peak RSS in metrics.'],
        humanApprovalRequired: true,
        basis: 'Current Evidence',
      },
      {
        id: `rec-${input.incidentId}-2`,
        title: 'Route oversized jobs to a dedicated high-memory dead-letter queue',
        suggestedAction: 'Prevent poison-pill large payloads from repeatedly crashing general worker pods.',
        supportingEvidence: ['No prior historical memory exists; isolating oversized inputs limits blast radius safely.'],
        expectedBenefit: 'Unblocks normal traffic while engineering analyzes the largest invoice/report payload.',
        potentialRisks: ['Requires manual replay once dedicated memory class is tuned.'],
        confidenceLevel: 'Medium',
        diagnosticSteps: ['Inspect payload size distribution of queued jobs.'],
        humanApprovalRequired: true,
        basis: 'Current Evidence',
      },
    ];
    missingEvidence.push('Heap snapshot / RSS time-series metrics for the failing worker pod.');
  } else {
    // Generic evidence-based analysis for arbitrary user incidents
    hypotheses = [
      {
        id: `hyp-${input.incidentId}-1`,
        title: `Transient fault or resource bottleneck inside ${input.service}`,
        description:
          'Based on current evidence, investigate recent configuration/deployment changes and downstream dependency timeouts.',
        status: 'Hypothesis (Unconfirmed)',
        confidence: hasLogs ? 'Medium' : 'Low',
        supportingEvidence:
          logEvidence.length > 0
            ? logEvidence
            : ['Insufficient log lines provided — relying solely on incident narrative.'],
        contradictingEvidence: ['Full trace and metrics timeline not yet supplied.'],
      },
    ];
    diagnosticSteps = [
      {
        id: `diag-${input.incidentId}-1`,
        step: `Inspect recent deployments and config diffs for ${input.service} (${input.environment})`,
        purpose: 'Correlate symptom onset with recent changes.',
      },
      {
        id: `diag-${input.incidentId}-2`,
        step: 'Capture full error traces, latency percentiles, and dependency health checks',
        purpose: 'Establish sufficient evidence before selecting a remediation.',
      },
    ];
    recommendations = [
      {
        id: `rec-${input.incidentId}-1`,
        title: 'Collect targeted diagnostics before executing remediation',
        suggestedAction:
          'Evidence is currently insufficient for an aggressive fix. Gather traces, resource saturation metrics, and recent deploy diffs before applying changes.',
        supportingEvidence: ['Evidence-first discovery policy prevents speculative production mutations.'],
        expectedBenefit: 'Avoids compounding the outage with an unverified change.',
        potentialRisks: ['Requires brief triage time before mitigation.'],
        confidenceLevel: 'Low',
        diagnosticSteps: ['Confirm error rate trend and blast radius.'],
        humanApprovalRequired: true,
        basis: 'Current Evidence',
      },
    ];
    if (logEvidence.length === 0) {
      missingEvidence.push('Structured error logs or stack traces matching the incident timestamp.');
    }
  }

  const risksAndLimitations = [
    'DEMO MODE: GROQ_API_KEY is not configured. This structured report was generated by SENTINEL’s deterministic local evidence analyzer rather than a live LLM call.',
    'All AI-generated root-cause hypotheses are unconfirmed until verified by an engineer against live telemetry.',
    'SENTINEL is a decision-support tool and never executes autonomous production changes.',
  ];

  if (hasContradiction) {
    risksAndLimitations.unshift(
      'One or more historical memories were flagged as NOT APPLICABLE due to environment, capacity, or past failure contradictions. Do not blindly apply historical fixes.',
    );
  }
  if (hasUnverifiedMemory) {
    risksAndLimitations.unshift(
      'One or more recalled historical records are UNVERIFIED. They are included as supporting context only and must NOT be treated as verified resolutions.',
    );
  }

  const overallConfidence: 'High' | 'Medium' | 'Low' =
    !hasLogs
      ? 'Low'
      : hasUnverifiedMemory
        ? 'Low'
        : hasContradiction
          ? 'Medium'
          : hasPartial
            ? 'Medium'
            : applicableVerifiedMemory && !applicableVerifiedMemory.isDemo
              ? 'High'
              : 'Medium';

  return {
    id: `INV-${input.incidentId.replace('INC-', '')}`,
    incidentId: input.incidentId,
    generatedAt: new Date().toISOString(),
    mode: input.mode,
    modeMessage,
    engineSource: 'demo-simulation',
    engineModel: 'demo-evidence-analyzer (no GROQ_API_KEY)',
    memorySource: input.memorySource,
    summary: {
      overview:
        input.mode === 'Discovery Mode'
          ? `No matching historical incidents were found in sentinel-operations. SENTINEL entered Discovery Mode to evaluate ${input.service} (${input.environment}) strictly from current evidence.`
          : `Recalled ${input.relevantMemories.length} related incident(s) from sentinel-operations and assessed similarity, verification status, and applicability separately. ${hasUnverifiedMemory ? 'At least one recalled record is UNVERIFIED — treat as supporting context only.' : hasContradiction ? 'Contradictions were detected — review flagged warnings before acting.' : 'Review the separate verification and applicability assessments below before acting.'}`,
      userProvidedFacts,
      extractedEvidence,
      verifiedFacts,
      aiHypothesesSummary: hypotheses.map((h) => h.title),
      historicalEvidenceSummary,
    },
    hypotheses,
    relevantMemories: input.relevantMemories,
    contradictions: input.contradictions,
    diagnosticSteps,
    recommendations,
    risksAndLimitations,
    confidenceAndUncertainty: {
      overallLevel: overallConfidence,
      rationale:
        !hasLogs
          ? 'Logs were not provided, limiting factual evidence to explicitly supplied form fields and description.'
          : hasUnverifiedMemory
            ? 'Recalled historical context is unverified; confidence stays Low until verified against live telemetry.'
            : input.mode === 'Discovery Mode'
              ? 'Confidence is bounded because no verified historical memory exists yet for this incident class.'
              : hasContradiction
                ? 'Contradictions reduce direct transferability of the historical fix; verify live diagnostics first.'
                : applicableVerifiedMemory?.isDemo
                  ? 'Matching record is SYNTHETIC DEMO DATA; verify live telemetry before taking production action.'
                  : 'Current log evidence aligns with verified historical operational memory.',
      missingEvidence,
    },
    humanVerificationRequirements: [
      'Confirm the root cause against live telemetry before executing remediation.',
      'Obtain human approval before any production configuration or deployment change.',
      'Record outcome as Verified Success or Verified Failure so Hindsight only retains trusted learning.',
    ],
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}
