import { db } from './db.ts';
import type { MemoryRecord, ReflectInsight } from './types.ts';

const DEFAULT_BASE_URL = 'https://api.hindsight.vectorize.io';
const DEFAULT_BANK_ID = 'sentinel-operations';

function getConfig() {
  const apiKey = process.env.HINDSIGHT_API_KEY?.trim() || '';
  const baseUrl = (process.env.HINDSIGHT_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const bankId = process.env.HINDSIGHT_BANK_ID?.trim() || DEFAULT_BANK_ID;
  return {
    apiKey,
    baseUrl,
    bankId,
    configured: Boolean(apiKey),
  };
}

export function getHindsightStatus() {
  const cfg = getConfig();
  return {
    configured: cfg.configured,
    bankId: cfg.bankId,
    baseUrl: cfg.baseUrl,
    status: cfg.configured ? ('connected' as const) : ('demo-mode' as const),
    detail: cfg.configured
      ? `Hindsight API configured for bank "${cfg.bankId}"`
      : `HINDSIGHT_API_KEY not set — using local demo memory bank ("${cfg.bankId}")`,
  };
}

function scoreLocalRelevance(query: string, service: string, memory: MemoryRecord): number {
  const normalizedQuery = query.toLowerCase();
  const normalizedService = service.toLowerCase();
  const haystack = [
    memory.title,
    memory.description,
    memory.service,
    memory.rootCause,
    memory.attemptedResolution,
    memory.lessonsLearned,
    ...memory.tags,
  ]
    .join(' ')
    .toLowerCase();

  let score = 0;

  // Exact service match is a strong signal
  if (normalizedService && memory.service.toLowerCase() === normalizedService) {
    score += 45;
  } else if (
    normalizedService &&
    (memory.service.toLowerCase().includes(normalizedService) ||
      normalizedService.includes(memory.service.toLowerCase()))
  ) {
    score += 25;
  }

  // Meaningful keyword tokens (ignore very short/common words)
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'been', 'were',
    'after', 'during', 'under', 'when', 'into', 'error', 'issue', 'incident',
    'service', 'production', 'staging', 'development', 'high', 'medium', 'low',
    'critical', 'system', 'failed', 'spike', 'time', 'logs', 'metrics',
  ]);
  const tokens = Array.from(
    new Set(
      normalizedQuery
        .split(/[^a-z0-9_-]+/)
        .filter((t) => t.length >= 3 && !stopWords.has(t)),
    ),
  );

  for (const token of tokens) {
    if (haystack.includes(token)) {
      score += 12;
    }
  }

  return score;
}

export interface RecallResponse {
  memories: MemoryRecord[];
  source: 'hindsight-live' | 'demo-local';
  warning?: string;
}

export interface RecallOptions {
  excludeIncidentId?: string;
}

export async function recallMemories(
  query: string,
  service = '',
  limit = 5,
  options?: RecallOptions,
): Promise<RecallResponse> {
  const cfg = getConfig();
  const excludedId = options?.excludeIncidentId?.trim().toLowerCase() || '';

  const isExcluded = (incidentId: string) =>
    Boolean(excludedId) && incidentId.trim().toLowerCase() === excludedId;

  // Official Hindsight REST API: POST /v1/default/banks/{bank_id}/memories/recall
  if (cfg.configured) {
    try {
      const response = await fetch(
        `${cfg.baseUrl}/v1/default/banks/${encodeURIComponent(cfg.bankId)}/memories/recall`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            query: `${service ? `Service: ${service}. ` : ''}${query}`,
            budget: 'mid',
            max_tokens: 1500,
          }),
          signal: AbortSignal.timeout(10000),
        },
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Hindsight HTTP ${response.status}: ${errText.slice(0, 180)}`);
      }

      const data = (await response.json()) as {
        results?: Array<{
          id?: string;
          text?: string;
          content?: string;
          context?: string;
          document_id?: string;
          occurred_start?: string;
          metadata?: Record<string, unknown>;
        }>;
      };

      const rawResults = Array.isArray(data.results) ? data.results : [];
      const normalizedTargetService = service.trim().toLowerCase();
      const seenIncidentIds = new Set<string>();

      const extractIncidentIdFromText = (text: string, context: string): string => {
        const match = `${context} ${text}`.match(/\b(INC-\d+)\b/i);
        return match ? match[1].toUpperCase() : '';
      };

      const extractServiceFromText = (text: string, context: string): string => {
        const fromContext = context.match(/\bfor\s+([a-z0-9][a-z0-9_-]{1,60})\s+in\s+(?:Production|Staging|Development)\b/i);
        if (fromContext) return fromContext[1];
        const fromText = text.match(/\b(?:service[:\s]+|in the\s+)([a-z0-9][a-z0-9_-]{1,60})(?:\s+service|\s*\||\s+in\b)/i);
        if (fromText) return fromText[1];
        return '';
      };

      const mapped: MemoryRecord[] = [];
      for (let idx = 0; idx < rawResults.length; idx += 1) {
        const item = rawResults[idx];
        const text = item.text || item.content || '';
        const context = item.context || '';
        const resolvedIncidentId =
          item.document_id?.trim() ||
          extractIncidentIdFromText(text, context) ||
          `HS-DOC-${idx + 1}`;

        if (isExcluded(resolvedIncidentId)) continue;
        if (seenIncidentIds.has(resolvedIncidentId.toLowerCase())) continue;

        const localMatch = db
          .getAllMemories()
          .find((m) => m.incidentId.toLowerCase() === resolvedIncidentId.toLowerCase());

        if (localMatch) {
          if (normalizedTargetService) {
            const localSvc = localMatch.service.toLowerCase();
            const svcMatches =
              localSvc === normalizedTargetService ||
              localSvc.includes(normalizedTargetService) ||
              normalizedTargetService.includes(localSvc);
            if (!svcMatches) continue;
          }
          seenIncidentIds.add(resolvedIncidentId.toLowerCase());
          mapped.push({ ...localMatch, source: 'hindsight-live', isDemo: localMatch.isDemo });
          if (mapped.length >= limit) break;
          continue;
        }

        const resolvedService =
          (typeof item.metadata?.service === 'string' && item.metadata.service.trim()) ||
          extractServiceFromText(text, context) ||
          'Not provided';

        // Never stamp the queried service onto unrelated Hindsight memories.
        // During incident investigation (when service is provided), require service match so
        // first-time services enter genuine Discovery Mode.
        if (normalizedTargetService) {
          const recSvc = resolvedService.toLowerCase();
          const svcMatches =
            recSvc !== 'not provided' &&
            (recSvc === normalizedTargetService ||
              recSvc.includes(normalizedTargetService) ||
              normalizedTargetService.includes(recSvc));
          if (!svcMatches) continue;
        }

        const verifiedOutcome =
          item.metadata?.outcome === 'Verified Failure'
            ? 'Verified Failure'
            : item.metadata?.outcome === 'Verified Success'
              ? 'Verified Success'
              : 'Not Yet Verified';

        const isDemoMarked =
          item.metadata?.isDemo === true ||
          item.metadata?.isDemo === 'true' ||
          /\[SYNTHETIC DEMO DATA\]/i.test(`${context} ${text}`);

        seenIncidentIds.add(resolvedIncidentId.toLowerCase());
        mapped.push({
          id: item.id || `HS-${idx + 1}`,
          incidentId: resolvedIncidentId,
          title: context || text.slice(0, 72) || 'Recalled Hindsight Memory',
          description: text,
          service: resolvedService,
          environment:
            item.metadata?.environment === 'Staging' || item.metadata?.environment === 'Development'
              ? item.metadata.environment
              : 'Production',
          severity:
            item.metadata?.severity === 'Critical' ||
            item.metadata?.severity === 'High' ||
            item.metadata?.severity === 'Low'
              ? item.metadata.severity
              : 'Medium',
          rootCause:
            (typeof item.metadata?.rootCause === 'string' && item.metadata.rootCause) ||
            'See recalled memory description.',
          evidence: [],
          attemptedResolution:
            (typeof item.metadata?.attemptedResolution === 'string' &&
              item.metadata.attemptedResolution) ||
            'See recalled memory context.',
          outcome: verifiedOutcome,
          verificationStatus: verifiedOutcome,
          timestamp: item.occurred_start || '',
          source: 'hindsight-live',
          isDemo: isDemoMarked,
          lessonsLearned: text,
          tags: [],
        });

        if (mapped.length >= limit) break;
      }

      return { memories: mapped, source: 'hindsight-live' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[SENTINEL Hindsight] Recall failed:', msg);
      const localMatches = recallLocalMemories(query, service, limit, excludedId);
      return {
        memories: localMatches,
        source: 'demo-local',
        warning: `Hindsight live recall failed (${msg}). Showing local demo memory bank fallback.`,
      };
    }
  }

  // Honest DEMO MODE local recall
  return {
    memories: recallLocalMemories(query, service, limit, excludedId),
    source: 'demo-local',
  };
}

function recallLocalMemories(
  query: string,
  service: string,
  limit: number,
  excludedIncidentId = '',
): MemoryRecord[] {
  const all = db.getAllMemories();
  const normalizedService = service.trim().toLowerCase();
  const normalizedExcluded = excludedIncidentId.trim().toLowerCase();
  const scored = all
    .filter((m) => !normalizedExcluded || m.incidentId.trim().toLowerCase() !== normalizedExcluded)
    .map((m) => {
      const memService = m.service.toLowerCase();
      const serviceMatched =
        Boolean(normalizedService) &&
        (memService === normalizedService ||
          memService.includes(normalizedService) ||
          normalizedService.includes(memService));
      const score = scoreLocalRelevance(query, service, m);
      return {
        memory: { ...m, relevanceScore: score },
        score,
        serviceMatched,
      };
    })
    // When a specific service is supplied (incident investigation), require a service
    // match so first-time components (e.g., ledger-db-primary) enter genuine Discovery Mode.
    // When no service is supplied (free-text Recall search on Memory page), match by keywords.
    .filter((entry) =>
      normalizedService ? entry.serviceMatched && entry.score >= 30 : entry.score >= 12,
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map((s) => s.memory);
}

export interface RetainResult {
  success: boolean;
  source: 'hindsight-live' | 'demo-local';
  duplicate?: boolean;
  existingMemoryId?: string;
  itemsCount?: number;
  error?: string;
}

export async function retainMemory(memory: MemoryRecord): Promise<RetainResult> {
  // Never allow unverified records into trusted Hindsight memory
  if (
    memory.outcome === 'Not Yet Verified' ||
    memory.verificationStatus === 'Not Yet Verified'
  ) {
    return {
      success: false,
      source: getConfig().configured ? 'hindsight-live' : 'demo-local',
      error: 'Unverified incidents cannot be retained in Hindsight memory.',
    };
  }

  const cfg = getConfig();

  // Prevent duplicate retention of the exact same (incidentId, outcome) pair.
  // When Hindsight live is configured, only short-circuit if the existing record
  // was ACTUALLY confirmed by hindsight-live (never treat demo-local as cloud-retained).
  const existing = db.findMemoryByIncidentAndOutcome(memory.incidentId, memory.outcome);
  if (existing && (!cfg.configured || existing.source === 'hindsight-live')) {
    return {
      success: true,
      duplicate: true,
      existingMemoryId: existing.id,
      source: existing.source,
    };
  }

  if (cfg.configured) {
    try {
      const originLabel = memory.isDemo ? 'SYNTHETIC DEMO DATA' : 'Real Operational Record';
      const content = [
        `[${originLabel}] Incident ${memory.incidentId}: ${memory.title}`,
        `Service: ${memory.service} | Environment: ${memory.environment} | Severity: ${memory.severity}`,
        `Version: ${memory.deploymentVersion || 'Not provided'} | Config: ${memory.configProfile || 'Not provided'}`,
        `Region: ${memory.region || 'Not provided'} | DB CPU: ${memory.dbCpuPct !== undefined ? `${memory.dbCpuPct}%` : 'Not provided'} | Traffic: ${memory.trafficLoad || 'Not provided'}`,
        `Root Cause: ${memory.rootCause}`,
        `Attempted Resolution: ${memory.attemptedResolution}`,
        `Verified Outcome: ${memory.outcome}`,
        `Evidence: ${memory.evidence.join('; ')}`,
        `Lessons Learned: ${memory.lessonsLearned}`,
      ].join('\n');

      // Hindsight FastAPI schema requires metadata values to be strings (Record<string, string>).
      const metadata: Record<string, string> = {
        service: String(memory.service),
        environment: String(memory.environment),
        severity: String(memory.severity),
        outcome: String(memory.outcome),
        rootCause: String(memory.rootCause).slice(0, 500),
        attemptedResolution: String(memory.attemptedResolution).slice(0, 500),
        isDemo: String(Boolean(memory.isDemo)),
        incidentId: String(memory.incidentId),
      };

      // Official Hindsight REST API: POST /v1/default/banks/{bank_id}/memories
      const response = await fetch(
        `${cfg.baseUrl}/v1/default/banks/${encodeURIComponent(cfg.bankId)}/memories`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            items: [
              {
                content,
                context: `SENTINEL [${originLabel}] verified incident outcome (${memory.outcome}) for ${memory.service} in ${memory.environment}`,
                document_id: memory.incidentId,
                timestamp: memory.timestamp,
                metadata,
              },
            ],
            async: false,
          }),
          signal: AbortSignal.timeout(25000),
        },
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Hindsight HTTP ${response.status}: ${errText.slice(0, 300)}`);
      }

      const rawBody = await response.text().catch(() => '');
      let data: {
        success?: boolean;
        items_count?: number;
        bank_id?: string;
        error?: string;
        detail?: unknown;
      } | null = null;
      if (rawBody.trim()) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          throw new Error('Hindsight returned a non-JSON confirmation response.');
        }
      }

      if (!data) {
        throw new Error('Hindsight returned an empty response without retention confirmation.');
      }
      if (data.success === false) {
        throw new Error(
          `Hindsight rejected retention: ${data.error || JSON.stringify(data.detail || data)}`,
        );
      }
      if (data.error) {
        throw new Error(`Hindsight error: ${data.error}`);
      }
      if (typeof data.items_count === 'number' && data.items_count < 1) {
        throw new Error('Hindsight confirmed 0 retained items.');
      }

      const saved = db.saveMemory({ ...memory, source: 'hindsight-live', isDemo: memory.isDemo });
      if (!saved) {
        const freshExisting = db.findMemoryByIncidentAndOutcome(memory.incidentId, memory.outcome);
        return {
          success: true,
          duplicate: true,
          existingMemoryId: freshExisting?.id,
          source: 'hindsight-live',
          itemsCount: data.items_count,
        };
      }

      return {
        success: true,
        source: 'hindsight-live',
        itemsCount: typeof data.items_count === 'number' ? data.items_count : 1,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[SENTINEL Hindsight] Retain failed:', msg);
      return {
        success: false,
        source: 'hindsight-live',
        error: `Failed to retain in Hindsight cloud bank "${cfg.bankId}": ${msg}. Outcome was NOT saved to external Hindsight memory.`,
      };
    }
  }

  db.saveMemory({ ...memory, source: 'demo-local', isDemo: memory.isDemo });
  return { success: true, source: 'demo-local' };
}

export async function reflectMemories(query?: string): Promise<ReflectInsight> {
  const effectiveQuery =
    query?.trim() ||
    'Identify recurring incident patterns, common failure causes, failed fixes to avoid, and environment contradiction risks across retained operational memories.';
  const cfg = getConfig();
  const memories = db.getAllMemories();

  if (cfg.configured) {
    try {
      // Official Hindsight REST API: POST /v1/default/banks/{bank_id}/reflect
      const response = await fetch(
        `${cfg.baseUrl}/v1/default/banks/${encodeURIComponent(cfg.bankId)}/reflect`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.apiKey}`,
          },
          body: JSON.stringify({
            query: effectiveQuery,
            budget: 'mid',
          }),
          signal: AbortSignal.timeout(15000),
        },
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Hindsight HTTP ${response.status}: ${errText.slice(0, 180)}`);
      }

      const data = (await response.json()) as { text?: string; answer?: string };
      const localSummary = buildLocalReflect(effectiveQuery, memories);
      return {
        ...localSummary,
        source: 'hindsight-live',
        summary: data.text || data.answer || localSummary.summary,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[SENTINEL Hindsight] Reflect failed:', msg);
      const fallback = buildLocalReflect(effectiveQuery, memories);
      return {
        ...fallback,
        warning: `Hindsight live Reflect failed (${msg}). Displaying synthesis computed locally from stored memories.`,
      };
    }
  }

  return buildLocalReflect(effectiveQuery, memories);
}

function buildLocalReflect(query: string, memories: MemoryRecord[]): ReflectInsight {
  const serviceMap = new Map<string, MemoryRecord[]>();
  for (const m of memories) {
    const list = serviceMap.get(m.service) || [];
    list.push(m);
    serviceMap.set(m.service, list);
  }

  const failedFixes = memories.filter((m) => m.outcome === 'Verified Failure');
  const verifiedFixes = memories.filter((m) => m.outcome === 'Verified Success');
  const stagingFixes = memories.filter((m) => m.environment === 'Staging');

  const recurringPatterns = Array.from(serviceMap.entries()).map(([service, list]) => {
    const failCount = list.filter((m) => m.outcome === 'Verified Failure').length;
    const latest = list[0];
    return {
      title: `${service}: ${failCount > 0 ? 'Contains cautionary failed fixes' : 'Verified remediation baseline'}`,
      frequency: list.length,
      services: [service],
      lesson: latest.lessonsLearned,
    };
  });

  const contradictionRisks: string[] = [];
  if (stagingFixes.length > 0) {
    contradictionRisks.push(
      `${stagingFixes.length} retained lesson(s) originate from Staging environments (e.g., ${stagingFixes[0].service}) and must be checked against Production CPU, connection limits, and blast radius before reuse.`,
    );
  }
  if (failedFixes.length > 0) {
    contradictionRisks.push(
      `${failedFixes.length} verified failure(s) are tracked as negative memory (${failedFixes.map((f) => f.service).join(', ')}) to prevent repeating ineffective workarounds like blind replica scaling or session TTL bumps.`,
    );
  }

  const recommendations = [
    `Require capacity and environment-parity checks before applying fixes recalled from ${stagingFixes.length > 0 ? 'Staging records' : 'prior incidents'}.`,
    'Keep recording failed remediation attempts — negative memory eliminates repeat wild-goose chases during P1 triage.',
    `Prioritize graceful draining, exponential backoff with jitter, and key-rotation caching in platform hardening reviews.`,
  ];

  return {
    id: `REF-${Date.now()}`,
    generatedAt: new Date().toISOString(),
    source: 'demo-local',
    query,
    summary: `Synthesized ${memories.length} retained operational memories (${verifiedFixes.length} verified successes, ${failedFixes.length} verified failures) across ${serviceMap.size} services.`,
    recurringPatterns: recurringPatterns.slice(0, 5),
    contradictionRisks,
    recommendations,
  };
}
