import type {
  IncidentRecord,
  InvestigationReport,
  MemoryRecord,
  VerificationRecord,
} from './types.ts';

export interface SeedBundle {
  incidents: IncidentRecord[];
  investigations: InvestigationReport[];
  memories: MemoryRecord[];
  verifications: VerificationRecord[];
}

export function createSeedBundle(): SeedBundle {
  const incidents: IncidentRecord[] = [
    {
      id: 'INC-2401',
      title: 'Database connection pool exhaustion during load test',
      description:
        'Staging orders service experienced connection acquisition timeouts (p99 > 5000ms) under synthetic load test. Raising pool size from 20 to 60 restored throughput immediately because staging RDS CPU remained under 34%.',
      service: 'orders-db',
      environment: 'Staging',
      severity: 'High',
      rawLogFileName: 'orders-db-staging.log',
      redactedLogs:
        '2026-12-10T14:22:01Z WARN [pg-pool] waiting clients=38 active=20 max=20\n2026-12-10T14:22:04Z ERROR [orders-service] ConnectionAcquireTimeoutError after 5000ms\n2026-12-10T14:25:10Z INFO [rds-metrics] db_cpu=32% max_connections=200 active_connections=24\n2026-12-10T14:31:40Z INFO [ops] applied pool_size=60 via config profile staging-loadtest-v2',
      redactionSummary: { totalRedacted: 0, categories: {} },
      metadata: {
        deploymentVersion: 'v2.4.1',
        configProfile: 'staging-pool-20',
        dbPoolUtilizationPct: 100,
        dbCpuPct: 32,
        trafficLoad: 'High',
        region: 'us-east-1',
      },
      timestamp: '2026-12-10T14:22:00Z',
      updatedAt: '2026-12-10T14:48:00Z',
      investigationMode: 'Discovery Mode',
      primaryRootCause: 'Insufficient application-side connection pool size (max=20) under burst load while DB capacity had headroom.',
      proposedResolution: 'Increase application connection pool max from 20 to 60 and add pool saturation alerting.',
      verificationStatus: 'Verified Success',
      isDemo: true,
      scenarioTag: 'contradiction-demo',
      workflowStage: 5,
    },
    {
      id: 'INC-2402',
      title: 'Authentication latency spike after token signing rotation',
      description:
        'Auth service p95 latency climbed from 45ms to 920ms across login and token introspection endpoints following a key rotation rollout.',
      service: 'auth-service',
      environment: 'Production',
      severity: 'High',
      rawLogFileName: 'auth-service-prod.log',
      redactedLogs:
        '2026-12-12T09:11:02Z WARN [jwks-fetcher] cache miss for kid=rot-2026-12\n2026-12-12T09:11:03Z ERROR [auth-api] upstream IdP JWKS endpoint timeout after 800ms\n2026-12-12T09:14:22Z INFO [ops] attempted workaround: raised session TTL from 15m to 60m\n2026-12-12T09:20:05Z WARN [auth-api] p95 latency remained elevated at 890ms for new logins',
      redactionSummary: { totalRedacted: 0, categories: {} },
      metadata: {
        deploymentVersion: 'v3.1.0',
        configProfile: 'prod-auth-strict',
        dbCpuPct: 28,
        trafficLoad: 'Moderate',
        region: 'us-east-1',
      },
      timestamp: '2026-12-12T09:10:00Z',
      updatedAt: '2026-12-12T09:45:00Z',
      investigationMode: 'Discovery Mode',
      primaryRootCause: 'Uncached JWKS public key lookup triggered on every unknown key ID during key rotation.',
      proposedResolution: 'Increase session TTL to 60m to reduce token refreshes (attempted fix failed to resolve new-login latency).',
      verificationStatus: 'Verified Failure',
      isDemo: true,
      workflowStage: 5,
    },
    {
      id: 'INC-2403',
      title: 'Cache synchronization failure between regional Redis nodes',
      description:
        'Users intermittently observed stale feature flags and pricing rules after a failover event caused read replicas to drift behind the primary Redis cluster.',
      service: 'cache-cluster',
      environment: 'Production',
      severity: 'Medium',
      rawLogFileName: 'redis-sync-prod.log',
      redactedLogs:
        '2026-12-14T16:04:12Z WARN [redis-replica] master_link_status:down offset_lag=1482931\n2026-12-14T16:04:18Z ERROR [pricing-api] stale cache read detected key=tier_matrix:v4\n2026-12-14T16:12:40Z INFO [ops] triggered controlled REPLICAOF resync and bumped repl-backlog-size to 256MB\n2026-12-14T16:18:00Z INFO [redis-replica] master_link_status:up offset_lag=0',
      redactionSummary: { totalRedacted: 0, categories: {} },
      metadata: {
        deploymentVersion: 'v1.9.4',
        configProfile: 'redis-ha-256m',
        dbCpuPct: 44,
        trafficLoad: 'Moderate',
        region: 'eu-west-1',
      },
      timestamp: '2026-12-14T16:03:00Z',
      updatedAt: '2026-12-14T16:25:00Z',
      investigationMode: 'Discovery Mode',
      primaryRootCause: 'Replication backlog buffer overflow during brief network partition prevented partial resynchronization.',
      proposedResolution: 'Expand repl-backlog-size from 64MB to 256MB and execute controlled replica resync.',
      verificationStatus: 'Verified Success',
      isDemo: true,
      workflowStage: 5,
    },
    {
      id: 'INC-2404',
      title: 'API gateway 502 error spike during rolling deployment',
      description:
        'Production edge gateway returned elevated HTTP 502 responses (4.2% error rate) for 6 minutes whenever backend pods rotated during blue-green deploys.',
      service: 'api-gateway',
      environment: 'Production',
      severity: 'Critical',
      rawLogFileName: 'edge-gateway-502.log',
      redactedLogs:
        '2026-12-16T11:30:14Z ERROR [envoy] upstream connect error or disconnect/reset before headers. reset reason: connection termination\n2026-12-16T11:30:15Z WARN [k8s-events] pod/checkout-api-7f8d terminating immediately (preStop missing)\n2026-12-16T11:30:18Z INFO [alb] keepalive_timeout=65s backend_keepalive=5s\n2026-12-16T11:36:02Z INFO [ops] aligned backend keepalive to 70s and added 15s preStop sleep hook',
      redactionSummary: { totalRedacted: 0, categories: {} },
      metadata: {
        deploymentVersion: 'v4.2.0',
        configProfile: 'prod-edge-default',
        dbCpuPct: 39,
        trafficLoad: 'High',
        region: 'us-east-1',
      },
      timestamp: '2026-12-16T11:29:00Z',
      updatedAt: '2026-12-16T11:52:00Z',
      investigationMode: 'Discovery Mode',
      primaryRootCause: 'Keep-alive timeout mismatch (gateway 65s > backend 5s) combined with missing preStop graceful drain hook.',
      proposedResolution: 'Set backend idle keep-alive timeout to 70s (> gateway timeout) and add 15s preStop drain delay before SIGTERM.',
      verificationStatus: 'Verified Success',
      isDemo: true,
      scenarioTag: 'repeated-demo',
      workflowStage: 5,
    },
    {
      id: 'INC-2405',
      title: 'Worker queue backlog growing after retry storm',
      description:
        'Notification worker queue depth climbed past 85,000 messages after a downstream email webhook briefly returned HTTP 429 rate limits.',
      service: 'notification-worker',
      environment: 'Production',
      severity: 'High',
      rawLogFileName: 'worker-queue-prod.log',
      redactedLogs:
        '2026-12-17T20:15:02Z WARN [worker] queue_depth=85420 oldest_msg_age=42m\n2026-12-17T20:15:04Z ERROR [smtp-adapter] 429 Too Many Requests retry_after=30s\n2026-12-17T20:21:11Z INFO [ops] attempted fix: scaled worker replicas from 4 to 16\n2026-12-17T20:22:45Z ERROR [smtp-adapter] 429 rate limit saturation worsened by 4x concurrent retries',
      redactionSummary: { totalRedacted: 0, categories: {} },
      metadata: {
        deploymentVersion: 'v2.8.3',
        configProfile: 'worker-fixed-retry',
        dbCpuPct: 51,
        trafficLoad: 'Spike',
        region: 'us-east-1',
      },
      timestamp: '2026-12-17T20:14:00Z',
      updatedAt: '2026-12-17T20:48:00Z',
      investigationMode: 'Discovery Mode',
      primaryRootCause: 'Immediate fixed-interval retries without exponential backoff amplified downstream HTTP 429 throttling.',
      proposedResolution: 'Scale worker replicas from 4 to 16 (failed approach — increased 429 pressure and worsened backlog).',
      verificationStatus: 'Verified Failure',
      isDemo: true,
      workflowStage: 5,
    },
  ];

  const memories: MemoryRecord[] = [
    {
      id: 'MEM-9001',
      incidentId: 'INC-2401',
      title: 'Staging orders-db connection pool exhaustion resolved by scaling pool',
      description:
        'Staging orders service hit ConnectionAcquireTimeoutError with max=20 connections while RDS CPU stayed low at 32%.',
      service: 'orders-db',
      environment: 'Staging',
      severity: 'High',
      rootCause: 'Application connection pool limit (max=20) was too low for synthetic load test concurrency.',
      evidence: [
        '38 waiting clients with active=20/max=20',
        'Staging RDS CPU measured at 32% with 200 max_connections available',
      ],
      attemptedResolution: 'Increased application connection pool max from 20 to 60 in staging-loadtest-v2.',
      outcome: 'Verified Success',
      verificationStatus: 'Verified Success',
      deploymentVersion: 'v2.4.1',
      configProfile: 'staging-pool-20',
      dbPoolUtilizationPct: 100,
      dbCpuPct: 32,
      trafficLoad: 'High',
      region: 'us-east-1',
      timestamp: '2026-12-10T14:48:00Z',
      source: 'demo-local',
      isDemo: true,
      lessonsLearned:
        'Increasing pool size is safe only when database CPU and max_connections headroom are verified. Do NOT blindly apply in Production when DB CPU is near saturation.',
      tags: ['database', 'connection-pool', 'staging', 'timeout', 'orders-db'],
    },
    {
      id: 'MEM-9002',
      incidentId: 'INC-2402',
      title: 'Auth latency after key rotation: session TTL bump FAILED',
      description:
        'Auth API p95 latency spiked to 920ms after signing key rotation due to repeated uncached JWKS fetches.',
      service: 'auth-service',
      environment: 'Production',
      severity: 'High',
      rootCause: 'Missing negative/fallback cache for newly rotated JWKS key IDs.',
      evidence: [
        'Repeated cache misses for kid=rot-2026-12 in logs',
        'Upstream IdP JWKS endpoint timed out at 800ms per uncached login',
      ],
      attemptedResolution: 'Increased session TTL from 15m to 60m to reduce refresh volume.',
      outcome: 'Verified Failure',
      verificationStatus: 'Verified Failure',
      deploymentVersion: 'v3.1.0',
      configProfile: 'prod-auth-strict',
      dbCpuPct: 28,
      trafficLoad: 'Moderate',
      region: 'us-east-1',
      timestamp: '2026-12-12T09:45:00Z',
      source: 'demo-local',
      isDemo: true,
      lessonsLearned:
        'Raising session TTL does NOT help cold login requests missing JWKS cache entries and weakens security posture. Fix key-rotation caching directly.',
      tags: ['auth', 'latency', 'jwks', 'key-rotation', 'failed-fix'],
    },
    {
      id: 'MEM-9003',
      incidentId: 'INC-2403',
      title: 'Regional Redis replication drift resolved by larger backlog buffer',
      description:
        'Read replicas fell behind master by 1.48M offsets after transient network split, serving stale pricing keys.',
      service: 'cache-cluster',
      environment: 'Production',
      severity: 'Medium',
      rootCause: 'repl-backlog-size (64MB) overflowed during brief network partition.',
      evidence: [
        'master_link_status:down with offset_lag=1482931',
        'Stale cache read alerts correlated with failover timestamp',
      ],
      attemptedResolution: 'Increased repl-backlog-size to 256MB and ran controlled replica resync.',
      outcome: 'Verified Success',
      verificationStatus: 'Verified Success',
      deploymentVersion: 'v1.9.4',
      configProfile: 'redis-ha-256m',
      dbCpuPct: 44,
      trafficLoad: 'Moderate',
      region: 'eu-west-1',
      timestamp: '2026-12-14T16:25:00Z',
      source: 'demo-local',
      isDemo: true,
      lessonsLearned:
        'Sizing replication backlog to cover peak write bursts during 10-minute network partitions avoids full resynchronization storms.',
      tags: ['redis', 'cache', 'replication', 'failover', 'stale-read'],
    },
    {
      id: 'MEM-9004',
      incidentId: 'INC-2404',
      title: 'API gateway 502 spike fixed by keep-alive alignment and preStop drain',
      description:
        'Production Envoy gateway emitted 4.2% HTTP 502 responses during rolling deployments due to abrupt upstream resets.',
      service: 'api-gateway',
      environment: 'Production',
      severity: 'Critical',
      rootCause: 'Gateway idle keepalive (65s) exceeded backend timeout (5s) and pods lacked preStop graceful drain hooks.',
      evidence: [
        'Envoy reset reason: connection termination during pod shutdown',
        'alb keepalive_timeout=65s vs backend_keepalive=5s',
        'k8s-events showed immediate pod termination without preStop sleep',
      ],
      attemptedResolution: 'Aligned backend keep-alive to 70s (> gateway 65s) and added 15s preStop sleep before SIGTERM.',
      outcome: 'Verified Success',
      verificationStatus: 'Verified Success',
      deploymentVersion: 'v4.2.0',
      configProfile: 'prod-edge-default',
      dbCpuPct: 39,
      trafficLoad: 'High',
      region: 'us-east-1',
      timestamp: '2026-12-16T11:52:00Z',
      source: 'demo-local',
      isDemo: true,
      lessonsLearned:
        'Backend idle keep-alive timeouts must always exceed upstream load balancer/gateway timeouts, paired with graceful Kubernetes preStop draining.',
      tags: ['api-gateway', '502', 'envoy', 'keepalive', 'kubernetes', 'deployment'],
    },
    {
      id: 'MEM-9005',
      incidentId: 'INC-2405',
      title: 'Worker retry storm: scaling replicas worsened HTTP 429 backlog (FAILED)',
      description:
        'Notification worker queue reached 85,420 messages during downstream SMTP 429 throttling; horizontal scaling backfired.',
      service: 'notification-worker',
      environment: 'Production',
      severity: 'High',
      rootCause: 'Missing exponential backoff with jitter created synchronized retry storms against rate-limited downstream API.',
      evidence: [
        'SMTP adapter logged 429 Too Many Requests with retry_after=30s',
        'Scaling replicas 4→16 multiplied 429 rate errors by 4x',
      ],
      attemptedResolution: 'Scaled worker replicas from 4 to 16.',
      outcome: 'Verified Failure',
      verificationStatus: 'Verified Failure',
      deploymentVersion: 'v2.8.3',
      configProfile: 'worker-fixed-retry',
      dbCpuPct: 51,
      trafficLoad: 'Spike',
      region: 'us-east-1',
      timestamp: '2026-12-17T20:48:00Z',
      source: 'demo-local',
      isDemo: true,
      lessonsLearned:
        'Never scale out workers blindly when blocked by downstream HTTP 429 rate limits; implement exponential backoff with jitter and respect Retry-After headers.',
      tags: ['worker', 'queue', 'backlog', '429', 'retry-storm', 'failed-fix'],
    },
  ];

  const verifications: VerificationRecord[] = incidents.map((inc) => ({
    incidentId: inc.id,
    status: inc.verificationStatus,
    notes:
      inc.verificationStatus === 'Verified Success'
        ? `DEMO DATA: Verified effective in ${inc.environment}. Outcome retained in local demo memory bank.`
        : `DEMO DATA: Attempted fix did not resolve root symptoms. Retained as failed-fix warning.`,
    confirmedRootCause: inc.primaryRootCause,
    appliedResolution: inc.proposedResolution,
    verifiedBy: 'Alex Rivera (Demo SRE)',
    verifiedAt: inc.updatedAt,
    retainedInHindsight: true,
    hindsightSource: 'demo-local',
  }));

  const investigations: InvestigationReport[] = incidents.map((inc) => {
    const matchedMem = memories.find((m) => m.incidentId === inc.id);
    return {
      id: `INV-${inc.id.replace('INC-', '')}`,
      incidentId: inc.id,
      generatedAt: inc.timestamp,
      mode: 'Discovery Mode',
      modeMessage:
        'DEMO DATA: Seeded historical baseline incident created before subsequent memory-assisted investigations.',
      engineSource: 'demo-simulation',
      engineModel: 'demo-evidence-analyzer',
      memorySource: 'demo-local',
      summary: {
        overview: inc.description,
        verifiedFacts: [
          `Service: ${inc.service} (${inc.environment})`,
          `Severity: ${inc.severity}`,
          `Recorded version: ${inc.metadata.deploymentVersion || 'Not specified'}`,
          `Human verification outcome: ${inc.verificationStatus}`,
        ],
        aiHypothesesSummary: [inc.primaryRootCause],
        historicalEvidenceSummary: matchedMem ? [matchedMem.lessonsLearned] : [],
      },
      hypotheses: [
        {
          id: `hyp-${inc.id}-1`,
          title: inc.primaryRootCause,
          description: matchedMem?.lessonsLearned || inc.description,
          status: 'Hypothesis (Unconfirmed)',
          confidence: 'High',
          supportingEvidence: matchedMem?.evidence || ['Derived from incident logs.'],
          contradictingEvidence: ['None recorded during initial triage.'],
        },
      ],
      relevantMemories: [],
      contradictions: [],
      diagnosticSteps: [
        {
          id: `diag-${inc.id}-1`,
          step: `Inspect ${inc.service} metrics and logs around ${inc.timestamp}`,
          purpose: 'Confirm correlation between error spike and resource/config changes.',
        },
      ],
      recommendations: [
        {
          id: `rec-${inc.id}-1`,
          title:
            inc.verificationStatus === 'Verified Failure'
              ? 'Recorded Attempted Resolution (Failed)'
              : 'Verified Remediation',
          suggestedAction: inc.proposedResolution,
          supportingEvidence: matchedMem?.evidence || ['Seeded demo incident evidence.'],
          expectedBenefit:
            inc.verificationStatus === 'Verified Success'
              ? 'Restores service stability and prevents recurrence.'
              : 'Did NOT yield expected stability; retained as cautionary negative memory.',
          potentialRisks: ['Must validate against current environment capacity before applying.'],
          confidenceLevel: inc.verificationStatus === 'Verified Success' ? 'High' : 'Low',
          diagnosticSteps: ['Verify current metrics and environment parity first.'],
          humanApprovalRequired: true,
          basis: 'Current Evidence',
        },
      ],
      risksAndLimitations: [
        'This is a synthetic DEMO DATA record seeded to demonstrate Hindsight recall and contradiction detection.',
      ],
      confidenceAndUncertainty: {
        overallLevel: inc.verificationStatus === 'Verified Success' ? 'High' : 'Medium',
        rationale: 'Outcome was verified in the seeded demo history.',
        missingEvidence: [],
      },
      humanVerificationRequirements: [
        'Confirm metric recovery after change.',
        'Retain verified lesson only after human sign-off.',
      ],
    };
  });

  return { incidents, investigations, memories, verifications };
}
