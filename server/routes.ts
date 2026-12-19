import { Router } from 'express';
import { z } from 'zod';
import { analyzeContradictions } from './contradiction.ts';
import { db } from './db.ts';
import { getGroqStatus, runInvestigationEngine } from './groq.ts';
import {
  getHindsightStatus,
  recallMemories,
  reflectMemories,
  retainMemory,
} from './hindsight.ts';
import { redactSecrets } from './redaction.ts';
import type { IncidentRecord, IntegrationStatus, MemoryRecord, VerificationRecord } from './types.ts';

const apiRouter = Router();

const RedactPreviewSchema = z.object({
  logs: z.string().max(150000),
});

const InvestigateSchema = z.object({
  title: z.string().trim().min(5, 'Incident title must be at least 5 characters.').max(180),
  description: z.string().trim().min(10, 'Incident description must be at least 10 characters.').max(4000),
  service: z.string().trim().min(2, 'Service or component is required.').max(80),
  environment: z.enum(['Production', 'Staging', 'Development']),
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  logs: z.string().max(150000).optional().default(''),
  rawLogFileName: z.string().max(180).optional(),
  timestamp: z.string().optional(),
  reportedTimestamp: z.string().trim().max(80).optional(),
  excludeIncidentId: z.string().trim().max(40).optional(),
  deploymentVersion: z.string().trim().max(60).optional(),
  configProfile: z.string().trim().max(80).optional(),
  dbPoolUtilizationPct: z.number().min(0).max(100).optional(),
  dbCpuPct: z.number().min(0).max(100).optional(),
  trafficLoad: z.enum(['Low', 'Moderate', 'High', 'Spike']).optional(),
  region: z.string().trim().max(60).optional(),
  scenarioTag: z
    .enum([
      'discovery-demo',
      'repeated-demo',
      'contradiction-demo',
      'queue-rca-demo',
      'failed-fix-demo',
      'unverified-retention-demo',
      'verified-success-demo',
      'verified-failure-demo',
    ])
    .optional(),
  isSyntheticDemo: z.boolean().optional(),
});

const VerifySchema = z.object({
  status: z.enum(['Verified Success', 'Verified Failure', 'Not Yet Verified']),
  notes: z.string().trim().max(2000).optional().default(''),
  confirmedRootCause: z.string().trim().max(1000).optional(),
  appliedResolution: z.string().trim().max(2000).optional(),
  verifiedBy: z.string().trim().min(2).max(100).optional(),
});

const ProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(60, 'Display name must be 60 characters or fewer.'),
  role: z
    .string()
    .trim()
    .min(2, 'Job title / role must be at least 2 characters.')
    .max(60, 'Job title / role must be 60 characters or fewer.'),
});

const RecallSchema = z.object({
  query: z.string().trim().max(500).default(''),
  service: z.string().trim().max(80).optional().default(''),
  limit: z.number().int().min(1).max(20).optional().default(10),
});

const ReflectSchema = z.object({
  query: z.string().trim().max(500).optional(),
});

function buildIntegrationStatus(): IntegrationStatus {
  const groq = getGroqStatus();
  const hindsight = getHindsightStatus();
  const counts = db.getCounts();
  const mode =
    groq.configured && hindsight.configured
      ? 'live'
      : groq.configured || hindsight.configured
        ? 'hybrid'
        : 'demo';

  return {
    mode,
    groq,
    hindsight,
    database: {
      type: process.env.DATABASE_URL?.trim() ? 'external-url-configured' : 'local-persistent',
      status: 'connected',
      detail: process.env.DATABASE_URL?.trim()
        ? 'DATABASE_URL detected; structured store active locally with Postgres config ready'
        : 'Persistent atomic file store (data/sentinel-store.json)',
      recordCounts: counts,
    },
  };
}

// GET /api/status
apiRouter.get('/status', (_req, res) => {
  res.json(buildIntegrationStatus());
});

// GET /api/dashboard
apiRouter.get('/dashboard', (_req, res) => {
  const incidents = db.getAllIncidents();
  const memories = db.getAllMemories();
  const verifications = db.getAllVerifications();

  const verifiedSuccessCount = verifications.filter((v) => v.status === 'Verified Success').length;
  const verifiedFailureCount = verifications.filter((v) => v.status === 'Verified Failure').length;
  const discoveryCount = incidents.filter((i) => i.investigationMode === 'Discovery Mode').length;
  const memoryAssistedCount = incidents.filter(
    (i) => i.investigationMode === 'Memory-Assisted Mode',
  ).length;
  const pendingVerificationCount = incidents.filter(
    (i) => i.verificationStatus === 'Not Yet Verified',
  ).length;

  const contradictionAlerts = incidents.filter((inc) => {
    const report = db.getInvestigationByIncidentId(inc.id);
    return report?.contradictions.some(
      (c) => c.classification === 'Not applicable' || c.classification === 'Partially applicable',
    );
  }).length;

  const latestInsight = {
    title:
      contradictionAlerts > 0
        ? 'Environment Contradiction Safeguard Active'
        : 'Negative Memory Protects Production Triage',
    body:
      memories.find((m) => m.outcome === 'Verified Failure')?.lessonsLearned ||
      'Verify database capacity and environment parity before applying historical fixes.',
    memoryCount: memories.length,
    failedFixCount: memories.filter((m) => m.outcome === 'Verified Failure').length,
  };

  res.json({
    metrics: {
      sessionIncidents: incidents.length,
      discoveryCount,
      memoryAssistedCount,
      verifiedOutcomes: verifiedSuccessCount + verifiedFailureCount,
      verifiedSuccessCount,
      verifiedFailureCount,
      pendingVerificationCount,
      hindsightMemories: memories.length,
      demoMemoriesCount: memories.filter((m) => m.isDemo).length,
      liveRetainedCount: memories.filter((m) => !m.isDemo).length,
      contradictionAlerts,
    },
    recentIncidents: incidents.slice(0, 6),
    recentMemories: memories.slice(0, 4),
    latestInsight,
    status: buildIntegrationStatus(),
  });
});

// POST /api/incidents/redact-preview
apiRouter.post('/incidents/redact-preview', (req, res) => {
  const parsed = RedactPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid log payload for redaction preview.' });
    return;
  }
  const result = redactSecrets(parsed.data.logs);
  res.json(result);
});

// GET /api/incidents
apiRouter.get('/incidents', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const service = typeof req.query.service === 'string' ? req.query.service.trim() : '';
  const environment =
    typeof req.query.environment === 'string' ? req.query.environment.trim() : '';
  const severity = typeof req.query.severity === 'string' ? req.query.severity.trim() : '';
  const verification =
    typeof req.query.verification === 'string' ? req.query.verification.trim() : '';
  const mode = typeof req.query.mode === 'string' ? req.query.mode.trim() : '';
  const origin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';

  let list = db.getAllIncidents();

  if (q) {
    list = list.filter((i) =>
      [i.id, i.title, i.description, i.service, i.primaryRootCause, i.proposedResolution]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }
  if (service && service !== 'All') {
    list = list.filter((i) => i.service === service);
  }
  if (environment && environment !== 'All') {
    list = list.filter((i) => i.environment === environment);
  }
  if (severity && severity !== 'All') {
    list = list.filter((i) => i.severity === severity);
  }
  if (verification && verification !== 'All') {
    list = list.filter((i) => i.verificationStatus === verification);
  }
  if (mode && mode !== 'All') {
    list = list.filter((i) => i.investigationMode === mode);
  }
  if (origin === 'demo') {
    list = list.filter((i) => i.isDemo);
  } else if (origin === 'real') {
    list = list.filter((i) => !i.isDemo);
  }

  res.json({ incidents: list });
});

// GET /api/incidents/:id
apiRouter.get('/incidents/:id', (req, res) => {
  const id = req.params.id.trim();
  const incident = db.getIncidentById(id);
  if (!incident) {
    res.status(404).json({ error: `Incident "${id}" not found.` });
    return;
  }
  const report = db.getInvestigationByIncidentId(id) || null;
  const verification = db.getVerificationByIncidentId(id) || null;
  res.json({ incident, report, verification });
});

// POST /api/incidents/investigate
apiRouter.post('/incidents/investigate', async (req, res) => {
  const parsed = InvestigateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed. Please review the highlighted fields.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  const input = parsed.data;
  try {
    // Step 1: Redact sensitive data BEFORE memory lookup, AI calls, or storage
    const redaction = redactSecrets(input.logs || '');

    // Determine incident ID BEFORE recall so the current incident is never retrieved as its own history
    const incidentId = db.nextIncidentId();
    const excludeId = input.excludeIncidentId?.trim() || incidentId;
    const reportedTimestamp =
      input.reportedTimestamp?.trim() || input.timestamp?.trim() || undefined;
    const ingestionTimestamp = new Date().toISOString();

    // Step 2: Query Hindsight persistent memory bank ("sentinel-operations")
    const recall = await recallMemories(
      `${input.title} ${input.description}`,
      input.service,
      5,
      { excludeIncidentId: excludeId },
    );
    const hasRelevantMemory = recall.memories.length > 0;
    const mode = hasRelevantMemory ? 'Memory-Assisted Mode' : 'Discovery Mode';

    const metadata = {
      deploymentVersion: input.deploymentVersion || undefined,
      configProfile: input.configProfile || undefined,
      dbPoolUtilizationPct: input.dbPoolUtilizationPct,
      dbCpuPct: input.dbCpuPct,
      trafficLoad: input.trafficLoad,
      region: input.region || undefined,
    };

    // Step 3: Run deterministic contradiction analysis
    const contradictions = hasRelevantMemory
      ? analyzeContradictions(
          {
            title: input.title,
            description: input.description,
            service: input.service,
            environment: input.environment,
            severity: input.severity,
            metadata,
            redactedLogs: redaction.redactedText,
          },
          recall.memories,
        )
      : [];

    // Step 4: Run AI investigation engine (Groq live if configured, honest DEMO MODE otherwise)
    const report = await runInvestigationEngine({
      incidentId,
      title: input.title,
      description: input.description,
      service: input.service,
      environment: input.environment,
      severity: input.severity,
      redactedLogs: redaction.redactedText,
      metadata,
      reportedTimestamp,
      mode,
      relevantMemories: recall.memories,
      contradictions,
      memorySource: recall.source,
      memoryWarning: recall.warning,
    });

    const incident: IncidentRecord = {
      id: incidentId,
      title: input.title,
      description: input.description,
      service: input.service,
      environment: input.environment,
      severity: input.severity,
      rawLogFileName: input.rawLogFileName,
      redactedLogs: redaction.redactedText,
      redactionSummary: redaction.summary,
      metadata,
      reportedTimestamp,
      timestamp: ingestionTimestamp,
      updatedAt: ingestionTimestamp,
      investigationMode: mode,
      primaryRootCause: report.hypotheses[0]?.title || 'Pending deeper diagnostics',
      proposedResolution:
        report.recommendations[0]?.suggestedAction || 'Gather additional diagnostic evidence.',
      verificationStatus: 'Not Yet Verified',
      isDemo: Boolean(input.isSyntheticDemo),
      scenarioTag: input.scenarioTag,
      workflowStage: 4, // Ready for Human Verification
    };

    db.saveIncidentAndReport(incident, report);

    res.status(201).json({
      incident,
      report,
      verification: null,
      redactionSummary: redaction.summary,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[SENTINEL API] Investigation error:', msg);
    res.status(500).json({
      error: `Investigation failed safely: ${msg}`,
    });
  }
});

// POST /api/incidents/:id/verify
apiRouter.post('/incidents/:id/verify', async (req, res) => {
  const id = req.params.id.trim();
  const incident = db.getIncidentById(id);
  if (!incident) {
    res.status(404).json({ error: `Incident "${id}" not found.` });
    return;
  }

  const parsed = VerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid verification submission.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }

  const { status, notes, confirmedRootCause, appliedResolution } = parsed.data;
  const verifiedBy = parsed.data.verifiedBy || db.getUserProfile().displayName;
  const now = new Date().toISOString();

  // Only Verified Success or Verified Failure should be retained in Hindsight!
  if (status === 'Not Yet Verified') {
    const verification: VerificationRecord = {
      incidentId: id,
      status,
      notes,
      confirmedRootCause: confirmedRootCause || incident.primaryRootCause,
      appliedResolution: appliedResolution || incident.proposedResolution,
      verifiedBy,
      verifiedAt: now,
      retainedInHindsight: false,
      hindsightSource: 'not-retained',
    };
    const updatedIncident = db.saveVerification(verification, 4);
    res.json({
      incident: updatedIncident,
      verification,
      message: 'Verification status saved as Not Yet Verified. No learning was retained in Hindsight.',
    });
    return;
  }

  // Require explicit verification notes before retaining a verified outcome
  if (notes.trim().length < 5) {
    res.status(400).json({
      error:
        'Verification notes are required (at least 5 characters) before retaining a verified outcome in Hindsight.',
    });
    return;
  }

  const memoryRecord: MemoryRecord = {
    id: `MEM-${Date.now().toString().slice(-6)}`,
    incidentId: incident.id,
    title: incident.title,
    description: incident.description,
    service: incident.service,
    environment: incident.environment,
    severity: incident.severity,
    rootCause: confirmedRootCause || incident.primaryRootCause,
    evidence: [
      ...(incident.redactedLogs
        ? incident.redactedLogs
            .split(/\r?\n/)
            .filter((l) => l.trim().length > 0)
            .slice(0, 3)
        : []),
      ...(notes ? [`Human verification note: ${notes}`] : []),
    ],
    attemptedResolution: appliedResolution || incident.proposedResolution,
    outcome: status,
    verificationStatus: status,
    deploymentVersion: incident.metadata.deploymentVersion,
    configProfile: incident.metadata.configProfile,
    dbPoolUtilizationPct: incident.metadata.dbPoolUtilizationPct,
    dbCpuPct: incident.metadata.dbCpuPct,
    trafficLoad: incident.metadata.trafficLoad,
    region: incident.metadata.region,
    timestamp: now,
    source: getHindsightStatus().configured ? 'hindsight-live' : 'demo-local',
    isDemo: incident.isDemo,
    lessonsLearned:
      notes ||
      (status === 'Verified Success'
        ? `Confirmed resolution worked for ${incident.service} in ${incident.environment}.`
        : `Confirmed attempted resolution FAILED for ${incident.service} in ${incident.environment}; avoid repeating without new evidence.`),
    tags: [
      incident.service.toLowerCase(),
      incident.environment.toLowerCase(),
      status === 'Verified Failure' ? 'failed-fix' : 'verified-fix',
      ...incident.title
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4)
        .slice(0, 4),
    ],
  };

  const retainResult = await retainMemory(memoryRecord);

  const verification: VerificationRecord = {
    incidentId: id,
    status,
    notes,
    confirmedRootCause: memoryRecord.rootCause,
    appliedResolution: memoryRecord.attemptedResolution,
    verifiedBy,
    verifiedAt: now,
    retainedInHindsight: retainResult.success,
    hindsightSource: retainResult.success ? retainResult.source : 'not-retained',
    retainError: retainResult.error,
  };

  const updatedIncident = db.saveVerification(verification, retainResult.success ? 5 : 4);

  if (!retainResult.success) {
    res.status(502).json({
      incident: updatedIncident,
      verification,
      error: retainResult.error || 'Outcome verified locally, but Hindsight Retain failed.',
    });
    return;
  }

  const bankId = getHindsightStatus().bankId;
  const confirmedCountLabel =
    typeof retainResult.itemsCount === 'number' ? ` (${retainResult.itemsCount} item confirmed)` : '';

  res.json({
    incident: updatedIncident,
    verification,
    retainedMemory: retainResult.duplicate ? undefined : memoryRecord,
    duplicatePrevented: Boolean(retainResult.duplicate),
    message: retainResult.duplicate
      ? retainResult.source === 'hindsight-live'
        ? `Duplicate retention prevented: ${incident.id} (${status}) is already confirmed in Hindsight bank "${bankId}" (${retainResult.existingMemoryId}).`
        : `Duplicate retention prevented: ${incident.id} (${status}) is already stored in local demo memory (${retainResult.existingMemoryId}).`
      : retainResult.source === 'hindsight-live'
        ? `Successfully retained in Hindsight bank "${bankId}"${confirmedCountLabel}${incident.isDemo ? ' (tagged SYNTHETIC DEMO DATA)' : ''}.`
        : `Outcome verified and saved in local DEMO MODE memory bank ("${bankId}")${incident.isDemo ? ' (tagged SYNTHETIC DEMO DATA)' : ''}. External Hindsight cloud is not configured.`,
  });
});

// GET /api/memory
apiRouter.get('/memory', (_req, res) => {
  res.json({
    memories: db.getAllMemories(),
    hindsight: getHindsightStatus(),
  });
});

// POST /api/memory/recall
apiRouter.post('/memory/recall', async (req, res) => {
  const parsed = RecallSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recall search query.' });
    return;
  }

  const { query, service, limit } = parsed.data;
  if (!query && !service) {
    res.json({
      memories: db.getAllMemories(),
      source: getHindsightStatus().configured ? 'hindsight-live' : 'demo-local',
    });
    return;
  }

  const result = await recallMemories(query, service, limit);
  res.json(result);
});

// POST /api/memory/reflect
apiRouter.post('/memory/reflect', async (req, res) => {
  const parsed = ReflectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reflect request.' });
    return;
  }
  const insight = await reflectMemories(parsed.data.query);
  res.json({ insight });
});

// GET /api/insights
apiRouter.get('/insights', (_req, res) => {
  const incidents = db.getAllIncidents();
  const memories = db.getAllMemories();
  const verifications = db.getAllVerifications();

  // Outcomes by service
  const serviceStatsMap = new Map<
    string,
    { service: string; success: number; failure: number; pending: number; total: number }
  >();
  for (const inc of incidents) {
    const entry = serviceStatsMap.get(inc.service) || {
      service: inc.service,
      success: 0,
      failure: 0,
      pending: 0,
      total: 0,
    };
    entry.total += 1;
    if (inc.verificationStatus === 'Verified Success') entry.success += 1;
    else if (inc.verificationStatus === 'Verified Failure') entry.failure += 1;
    else entry.pending += 1;
    serviceStatsMap.set(inc.service, entry);
  }

  // Severity distribution
  const severityCounts = ['Critical', 'High', 'Medium', 'Low'].map((severity) => ({
    name: severity,
    count: incidents.filter((i) => i.severity === severity).length,
  }));

  // Mode distribution
  const modeDistribution = [
    {
      name: 'Discovery Mode',
      value: incidents.filter((i) => i.investigationMode === 'Discovery Mode').length,
    },
    {
      name: 'Memory-Assisted',
      value: incidents.filter((i) => i.investigationMode === 'Memory-Assisted Mode').length,
    },
  ];

  // Environment distribution
  const environmentCounts = ['Production', 'Staging', 'Development'].map((env) => ({
    name: env,
    count: incidents.filter((i) => i.environment === env).length,
  }));

  // Outcome distribution
  const outcomeDistribution = [
    {
      name: 'Verified Success',
      value: verifications.filter((v) => v.status === 'Verified Success').length,
    },
    {
      name: 'Verified Failure',
      value: verifications.filter((v) => v.status === 'Verified Failure').length,
    },
    {
      name: 'Not Yet Verified',
      value: incidents.filter((i) => i.verificationStatus === 'Not Yet Verified').length,
    },
  ];

  // Recurring patterns
  const patterns = Array.from(serviceStatsMap.values())
    .sort((a, b) => b.total - a.total)
    .map((s) => {
      const latestMem = memories.find((m) => m.service === s.service);
      return {
        service: s.service,
        incidentCount: s.total,
        successCount: s.success,
        failureCount: s.failure,
        latestLesson: latestMem?.lessonsLearned || 'No retained verified lesson yet.',
      };
    });

  // Learning timeline (chronological)
  const learningTimeline = memories
    .slice()
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .map((m) => ({
      id: m.id,
      incidentId: m.incidentId,
      title: m.title,
      service: m.service,
      environment: m.environment,
      outcome: m.outcome,
      lesson: m.lessonsLearned,
      timestamp: m.timestamp,
      isDemo: m.isDemo,
    }));

  res.json({
    serviceStats: Array.from(serviceStatsMap.values()),
    severityCounts,
    modeDistribution,
    environmentCounts,
    outcomeDistribution,
    patterns,
    learningTimeline,
    totals: {
      incidents: incidents.length,
      memories: memories.length,
      verifiedSuccess: outcomeDistribution[0].value,
      verifiedFailure: outcomeDistribution[1].value,
    },
  });
});

// GET /api/profile
apiRouter.get('/profile', (_req, res) => {
  res.json({ profile: db.getUserProfile() });
});

// PUT /api/profile
apiRouter.put('/profile', (req, res) => {
  const parsed = ProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid profile details.',
      details: parsed.error.issues.map((i) => i.message),
    });
    return;
  }
  const profile = db.saveUserProfile(parsed.data.displayName, parsed.data.role);
  res.json({ profile, message: 'Profile saved.' });
});

// POST /api/profile/reset
apiRouter.post('/profile/reset', (_req, res) => {
  const profile = db.resetUserProfile();
  res.json({ profile, message: 'Profile reset to default Demo User.' });
});

// POST /api/demo/reset
apiRouter.post('/demo/reset', (_req, res) => {
  db.resetToDemoSeed();
  res.json({ ok: true, message: 'Demo data restored to initial seeded state.' });
});

export { apiRouter };
