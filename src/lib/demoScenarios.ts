import type { Environment, Severity, VerificationStatus } from '../types.ts';

export type SampleScenarioTag =
  | 'discovery-demo'
  | 'repeated-demo'
  | 'contradiction-demo'
  | 'queue-rca-demo'
  | 'failed-fix-demo'
  | 'unverified-retention-demo'
  | 'verified-success-demo'
  | 'verified-failure-demo';

export interface DemoVerificationPreset {
  suggestedStatus: VerificationStatus;
  confirmedRootCause: string;
  appliedResolution: string;
  notes: string;
  workflowPurpose: string;
}

export interface DemoScenarioPreset {
  id: string;
  scenarioTag: SampleScenarioTag;
  indexLabel: string;
  name: string;
  scenarioType: string;
  expectedOutcome: string;
  title: string;
  description: string;
  service: string;
  environment: Environment;
  severity: Severity;
  deploymentVersion: string;
  configProfile: string;
  dbPoolUtilizationPct?: number;
  dbCpuPct?: number;
  trafficLoad: 'Low' | 'Moderate' | 'High' | 'Spike';
  region: string;
  logs: string;
  isSyntheticDemo: true;
  verificationDemo?: DemoVerificationPreset;
}

export const SAMPLE_INCIDENTS: DemoScenarioPreset[] = [
  {
    id: 'sample-db-pool-discovery',
    scenarioTag: 'discovery-demo',
    indexLabel: 'Sample 01',
    name: 'Database Connection Pool Exhaustion',
    scenarioType: 'First-time Discovery Mode',
    expectedOutcome: 'No matching history — enters evidence-based Discovery Mode.',
    title: 'Ledger database connection pool exhaustion on newly launched service',
    description:
      'Newly deployed ledger-db-primary service began timing out on checkout writes with zero idle connections available in Hikari/pg-pool. No prior historical incidents exist for this component.',
    service: 'ledger-db-primary',
    environment: 'Production',
    severity: 'Critical',
    deploymentVersion: 'v1.0.2',
    configProfile: 'ledger-pool-15',
    dbPoolUtilizationPct: 100,
    dbCpuPct: 48,
    trafficLoad: 'Moderate',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T06:04:11Z WARN [ledger-pool] pool exhausted active=15 idle=0 awaiting=29',
      '2026-12-19T06:04:14Z ERROR [ledger-api] Unhandled error inside transaction block: missing client.release()',
      '2026-12-19T06:04:16Z ERROR [ledger-api] PoolAcquireTimeout after 3000ms during invoice posting',
      '2026-12-19T06:04:19Z INFO [ledger-rds] db_cpu=48% active_connections=15 max_connections=150',
      '2026-12-19T06:04:20Z DEBUG [ledger-api] api_key=sk-demoSyntheticSampleOnly9988776655',
    ].join('\n'),
  },
  {
    id: 'sample-api-latency-memory',
    scenarioTag: 'repeated-demo',
    indexLabel: 'Sample 02',
    name: 'API Latency Spike',
    scenarioType: 'Memory-assisted Investigation',
    expectedOutcome: 'Recalls verified incident INC-2404 from Hindsight memory.',
    title: 'API gateway latency spike and intermittent 502 resets during rolling deploy',
    description:
      'Edge api-gateway p95 latency jumped from 62ms to 1.8s alongside 3.6% HTTP 502 upstream resets whenever backend pods rotated during rollout. Matches verified operational memory INC-2404.',
    service: 'api-gateway',
    environment: 'Production',
    severity: 'High',
    deploymentVersion: 'v4.2.0',
    configProfile: 'prod-edge-default',
    dbCpuPct: 38,
    trafficLoad: 'High',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T06:22:03Z WARN [envoy] upstream_response_time=1842ms route=/api/v2/checkout',
      '2026-12-19T06:22:05Z ERROR [envoy] upstream connect error or disconnect/reset before headers. reset reason: connection termination',
      '2026-12-19T06:22:08Z INFO [alb] keepalive_timeout=65s backend_keepalive=5s',
      '2026-12-19T06:22:11Z WARN [k8s-events] pod/checkout-api-9c2a terminating immediately without preStop sleep',
    ].join('\n'),
  },
  {
    id: 'sample-prod-staging-conflict',
    scenarioTag: 'contradiction-demo',
    indexLabel: 'Sample 03',
    name: 'Production vs Staging Database Conflict',
    scenarioType: 'Contradiction Detection',
    expectedOutcome: 'Flags Staging pool-size fix (INC-2401) as unsafe in Production.',
    title: 'Production orders-db connection pool exhaustion under peak traffic',
    description:
      'Production orders-db is experiencing ConnectionAcquireTimeoutError with 74 waiting clients. Resembles Staging incident INC-2401, but Production DB CPU is already saturated at 93%.',
    service: 'orders-db',
    environment: 'Production',
    severity: 'Critical',
    deploymentVersion: 'v2.9.0',
    configProfile: 'prod-pool-40',
    dbPoolUtilizationPct: 100,
    dbCpuPct: 93,
    trafficLoad: 'Spike',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T06:35:02Z WARN [pg-pool] waiting clients=74 active=40 max=40',
      '2026-12-19T06:35:04Z ERROR [orders-service] ConnectionAcquireTimeoutError after 5000ms',
      '2026-12-19T06:35:06Z ERROR [rds-metrics] db_cpu=93% active_connections=188 max_connections=200',
      '2026-12-19T06:35:07Z INFO [app] DATABASE_URL=postgres://orders_app:SyntheticDemoPwd123@prod-db.internal:5432/orders',
    ].join('\n'),
  },
  {
    id: 'sample-queue-backlog-rca',
    scenarioTag: 'queue-rca-demo',
    indexLabel: 'Sample 04',
    name: 'Message Queue Backlog',
    scenarioType: 'Root Cause Analysis',
    expectedOutcome: 'Isolates poison-pill message stalling consumer partition.',
    title: 'Checkout event queue backlog growing rapidly on partition 3',
    description:
      'The checkout-event-queue consumer group stalled with lag climbing past 62,000 unacknowledged events. Partitions 0–2 remain healthy while partition 3 repeatedly crashes and redelivers the same offset.',
    service: 'checkout-event-queue',
    environment: 'Production',
    severity: 'High',
    deploymentVersion: 'v3.4.2',
    configProfile: 'queue-manual-ack',
    dbCpuPct: 42,
    trafficLoad: 'High',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T06:41:09Z WARN [consumer-group] partition=3 lag=62180 oldest_unacked_age=38m (p0=12 p1=9 p2=15)',
      '2026-12-19T06:41:11Z ERROR [event-parser] TypeError: Cannot read property "currency" of null at offset=9842104',
      '2026-12-19T06:41:12Z WARN [broker] nack/requeue triggered for msg_id=evt-9842104 attempt=47 dlq_enabled=false',
      '2026-12-19T06:41:15Z INFO [consumer-group] worker restarted and resumed from committed offset=9842104',
    ].join('\n'),
  },
  {
    id: 'sample-failed-fix-learning',
    scenarioTag: 'failed-fix-demo',
    indexLabel: 'Sample 05',
    name: 'Failed Previous Resolution',
    scenarioType: 'Learning from Failure',
    expectedOutcome: 'Surfaces Verified Failure memory INC-2405 to prevent repeat mistake.',
    title: 'Notification worker queue backlog during downstream HTTP 429 limits',
    description:
      'Notification delivery queue surged past 71,000 messages after the downstream email provider returned HTTP 429 rate limits. Previously scaling worker replicas from 4 to 16 worsened the outage (INC-2405).',
    service: 'notification-worker',
    environment: 'Production',
    severity: 'High',
    deploymentVersion: 'v2.8.3',
    configProfile: 'worker-fixed-retry',
    dbCpuPct: 49,
    trafficLoad: 'Spike',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T06:50:01Z WARN [worker] queue_depth=71240 oldest_msg_age=34m replicas=4',
      '2026-12-19T06:50:03Z ERROR [smtp-adapter] HTTP 429 Too Many Requests retry_after=30s',
      '2026-12-19T06:50:06Z WARN [retry-policy] fixed_interval=2s jitter=false backoff=none',
      '2026-12-19T06:50:08Z ERROR [smtp-adapter] 429 error rate=68% across active worker pods',
    ].join('\n'),
  },
  {
    id: 'sample-verification-not-yet-verified',
    scenarioTag: 'unverified-retention-demo',
    indexLabel: 'Sample 06',
    name: 'Pending Verification — Do Not Retain',
    scenarioType: 'Verification State: Not Yet Verified',
    expectedOutcome: 'Demonstrates saving pending status with ZERO memory retained in Hindsight.',
    title: 'SYNTHETIC DEMO: Search indexer shard rebalance latency spike (unverified)',
    description:
      'SYNTHETIC DEMO DATA — Synthetic search-indexer-demo latency spike observed during background segment merges. Root cause has not been independently confirmed yet; no learning should enter Hindsight until human verification.',
    service: 'search-indexer-demo',
    environment: 'Staging',
    severity: 'Medium',
    deploymentVersion: 'v1.6.0-demo',
    configProfile: 'staging-indexer-default',
    dbCpuPct: 54,
    trafficLoad: 'Moderate',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T07:10:02Z WARN [search-indexer-demo] query_p95=940ms baseline=160ms shard=2',
      '2026-12-19T07:10:05Z INFO [merge-worker] concurrent segment merge active on node-03',
      '2026-12-19T07:10:08Z WARN [search-indexer-demo] awaiting telemetry confirmation — root cause unverified',
    ].join('\n'),
    verificationDemo: {
      suggestedStatus: 'Not Yet Verified',
      confirmedRootCause:
        '[SYNTHETIC DEMO DATA] Unconfirmed — suspected segment merge I/O contention.',
      appliedResolution:
        '[SYNTHETIC DEMO DATA] Read-only diagnostics only; no production change applied.',
      notes:
        '[SYNTHETIC DEMO DATA] Still awaiting live confirmation. Saving as Not Yet Verified must NOT retain any record in Hindsight.',
      workflowPurpose:
        'Demonstrates that pending/unverified incidents stay out of trusted Hindsight memory.',
    },
  },
  {
    id: 'sample-verification-success',
    scenarioTag: 'verified-success-demo',
    indexLabel: 'Sample 07',
    name: 'Verified Success — Retain Resolution',
    scenarioType: 'Verification State: Verified Success',
    expectedOutcome: 'Demonstrates explicit Verified Success retention, deduplication, and recall.',
    title: 'SYNTHETIC DEMO: Payments webhook timeout fixed via bounded timeout & idempotency cache',
    description:
      'SYNTHETIC DEMO DATA — Synthetic payments-webhook-demo incident simulating outbound webhook delivery timeouts. Includes a synthetic Verified Success preset so you can test explicit Hindsight retention, duplicate prevention, and recall workflows.',
    service: 'payments-webhook-demo',
    environment: 'Production',
    severity: 'High',
    deploymentVersion: 'v2.4.1-demo',
    configProfile: 'prod-webhook-pool',
    dbCpuPct: 37,
    trafficLoad: 'High',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T07:20:01Z WARN [payments-webhook-demo] outbound webhook timeout=1000ms retry_count=4',
      '2026-12-19T07:20:04Z ERROR [webhook-dispatcher] ETIMEDOUT posting event_id=evt_demo_8821 to partner endpoint',
      '2026-12-19T07:20:07Z INFO [idempotency-cache] duplicate delivery suppressed rate=18% during retries',
    ].join('\n'),
    verificationDemo: {
      suggestedStatus: 'Verified Success',
      confirmedRootCause:
        '[SYNTHETIC DEMO DATA] Outbound HTTP client timeout (1s) was shorter than partner p99 response time (2.4s), triggering retry amplification.',
      appliedResolution:
        '[SYNTHETIC DEMO DATA] Raised outbound webhook timeout to 5s with exponential backoff and enabled idempotency key caching.',
      notes:
        '[SYNTHETIC DEMO DATA] Confirmed in synthetic demo walkthrough: timeouts dropped from 18% to 0.2% and duplicate webhook deliveries stopped.',
      workflowPurpose:
        'Use Load Synthetic Preset below and submit manually to test Verified Success retention, deduplication (submit twice), and recall.',
    },
  },
  {
    id: 'sample-verification-failure',
    scenarioTag: 'verified-failure-demo',
    indexLabel: 'Sample 08',
    name: 'Verified Failure — Retain Warning Memory',
    scenarioType: 'Verification State: Verified Failure',
    expectedOutcome: 'Demonstrates retaining a failed fix as cautionary negative memory.',
    title: 'SYNTHETIC DEMO: Session cache eviction storm worsened after increasing TTL',
    description:
      'SYNTHETIC DEMO DATA — Synthetic session-cache-demo incident simulating memory saturation and LRU eviction spikes. Includes a synthetic Verified Failure preset so you can test retaining a failed fix as warning memory without bypassing verification.',
    service: 'session-cache-demo',
    environment: 'Production',
    severity: 'High',
    deploymentVersion: 'v3.1.0-demo',
    configProfile: 'prod-redis-lru',
    dbCpuPct: 84,
    trafficLoad: 'Spike',
    region: 'us-east-1',
    isSyntheticDemo: true,
    logs: [
      '2026-12-19T07:32:10Z WARN [session-cache-demo] memory_used=96% maxmemory_policy=allkeys-lru',
      '2026-12-19T07:32:12Z ERROR [session-cache-demo] eviction_rate=4820/sec causing login session drops',
      '2026-12-19T07:32:15Z WARN [config-audit] TTL increased from 30m to 4h — memory pressure spiked immediately',
    ].join('\n'),
    verificationDemo: {
      suggestedStatus: 'Verified Failure',
      confirmedRootCause:
        '[SYNTHETIC DEMO DATA] Unbounded session payloads combined with a 4h TTL exhausted cache memory and triggered aggressive eviction.',
      appliedResolution:
        '[SYNTHETIC DEMO DATA] Increased session TTL from 30m to 4h (FAILED — worsened eviction rate and OOM risk).',
      notes:
        '[SYNTHETIC DEMO DATA] Verified Failure in synthetic demo walkthrough: raising TTL worsened eviction pressure from 1,900/sec to 4,820/sec. Retained strictly as negative warning memory — do NOT repeat.',
      workflowPurpose:
        'Use Load Synthetic Preset below and submit manually to test Verified Failure warning-memory retention, deduplication, and recall.',
    },
  },
];

// Keep alias exported for backwards compatibility with any existing imports
export const DEMO_SCENARIOS = SAMPLE_INCIDENTS;

export function getSampleByScenarioTag(
  tag?: string,
): DemoScenarioPreset | undefined {
  if (!tag) return undefined;
  return SAMPLE_INCIDENTS.find((s) => s.scenarioTag === tag);
}

export const SERVICE_OPTIONS = [
  'orders-db',
  'ledger-db-primary',
  'api-gateway',
  'auth-service',
  'cache-cluster',
  'checkout-event-queue',
  'notification-worker',
  'invoice-pdf-worker',
  'payments-service',
  'search-indexer',
  'search-indexer-demo',
  'payments-webhook-demo',
  'session-cache-demo',
];
