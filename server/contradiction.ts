import type {
  ContradictionAnalysis,
  ContradictionClassification,
  FieldComparison,
  InfrastructureContext,
  MemoryRecord,
  VerificationStatus,
} from './types.ts';

interface CurrentIncidentInput {
  title: string;
  description: string;
  service: string;
  environment: string;
  severity: string;
  metadata: InfrastructureContext;
  redactedLogs: string;
}

export function analyzeContradictions(
  current: CurrentIncidentInput,
  memories: MemoryRecord[],
): ContradictionAnalysis[] {
  return memories.map((memory) => evaluateMemoryContradiction(current, memory));
}

function evaluateMemoryContradiction(
  current: CurrentIncidentInput,
  memory: MemoryRecord,
): ContradictionAnalysis {
  const comparisons: FieldComparison[] = [];
  const reasons: string[] = [];
  let hardMismatchCount = 0;
  let warningCount = 0;
  let missingCount = 0;
  let warning: string | undefined;

  // Determine effective verification status (never treat unverified as verified)
  const effectiveVerification: VerificationStatus =
    memory.verificationStatus === 'Not Yet Verified' || memory.outcome === 'Not Yet Verified'
      ? 'Not Yet Verified'
      : memory.outcome === 'Verified Failure' || memory.verificationStatus === 'Verified Failure'
        ? 'Verified Failure'
        : 'Verified Success';
  const isUnverified = effectiveVerification === 'Not Yet Verified';
  const failedPreviously = effectiveVerification === 'Verified Failure';

  // 1. Service comparison
  const serviceMatch =
    current.service.trim().toLowerCase() === memory.service.trim().toLowerCase();
  comparisons.push({
    field: 'Service / Component',
    currentValue: current.service,
    historicalValue: memory.service,
    impact: serviceMatch ? 'Match' : 'Mismatch',
    note: serviceMatch
      ? 'Same target service.'
      : 'Different service — verify architectural equivalence before adapting fix.',
  });
  if (!serviceMatch) {
    hardMismatchCount += 1;
    reasons.push(`Service differs (${current.service} vs ${memory.service}).`);
  }

  // 2. Environment comparison (Production vs Staging vs Development)
  const envMatch = current.environment === memory.environment;
  const prodVsNonProd =
    current.environment === 'Production' && memory.environment !== 'Production';
  comparisons.push({
    field: 'Environment',
    currentValue: current.environment,
    historicalValue: memory.environment,
    impact: envMatch ? 'Match' : prodVsNonProd ? 'Warning' : 'Mismatch',
    note: envMatch
      ? `Both incidents occurred in ${current.environment}.`
      : prodVsNonProd
        ? `Historical record is from ${memory.environment}, NOT Production. Production load, blast radius, and headroom differ materially.`
        : `Historical incident was in ${memory.environment}, current is ${current.environment}.`,
  });
  if (prodVsNonProd) {
    warningCount += 1;
    reasons.push(
      `Environment mismatch: historical record originated in ${memory.environment}, whereas the active incident is in Production.`,
    );
  } else if (!envMatch) {
    warningCount += 1;
    reasons.push(`Environment differs (${current.environment} vs ${memory.environment}).`);
  }

  // 3. Deployment version comparison
  const curVer = current.metadata.deploymentVersion || 'Not provided';
  const histVer = memory.deploymentVersion || 'Not provided';
  const verMissing = curVer === 'Not provided' || histVer === 'Not provided';
  const verMatch = !verMissing && curVer === histVer;
  comparisons.push({
    field: 'Deployment Version',
    currentValue: curVer,
    historicalValue: histVer,
    impact: verMissing ? 'Missing' : verMatch ? 'Match' : 'Warning',
    note: verMissing
      ? 'Version metadata missing on one or both sides; behavioral parity cannot be confirmed.'
      : verMatch
        ? 'Identical software version.'
        : `Version drift detected (${histVer} → ${curVer}). Code or dependency changes may invalidate the old fix.`,
  });
  if (verMissing) {
    missingCount += 1;
  } else if (!verMatch) {
    warningCount += 1;
    reasons.push(`Software version changed from ${histVer} to ${curVer}.`);
  }

  // 4. Configuration profile comparison
  if (current.metadata.configProfile || memory.configProfile) {
    const curCfg = current.metadata.configProfile || 'Not provided';
    const histCfg = memory.configProfile || 'Not provided';
    const cfgMissing = curCfg === 'Not provided' || histCfg === 'Not provided';
    const cfgMatch = !cfgMissing && curCfg === histCfg;
    comparisons.push({
      field: 'Configuration Profile',
      currentValue: curCfg,
      historicalValue: histCfg,
      impact: cfgMissing ? 'Missing' : cfgMatch ? 'Match' : 'Warning',
      note: cfgMissing
        ? 'Config profile not provided on one side.'
        : cfgMatch
          ? 'Matching configuration profile.'
          : `Configuration differs (${histCfg} vs ${curCfg}).`,
    });
    if (cfgMissing) {
      missingCount += 1;
    } else if (!cfgMatch) {
      warningCount += 1;
      reasons.push(`Configuration differs (${curCfg} vs ${histCfg}).`);
    }
  }

  // 5. Region comparison (only report match/mismatch when provided; show Not provided otherwise)
  if (current.metadata.region || memory.region) {
    const curRegion = current.metadata.region || 'Not provided';
    const histRegion = memory.region || 'Not provided';
    const regionMissing = curRegion === 'Not provided' || histRegion === 'Not provided';
    const regionMatch =
      !regionMissing && curRegion.toLowerCase() === histRegion.toLowerCase();
    comparisons.push({
      field: 'Region',
      currentValue: curRegion,
      historicalValue: histRegion,
      impact: regionMissing ? 'Missing' : regionMatch ? 'Match' : 'Warning',
      note: regionMissing
        ? 'Region was not provided on one side; regional topology parity is unconfirmed.'
        : regionMatch
          ? 'Same region.'
          : `Different region (${curRegion} vs ${histRegion}); verify regional failover or latency differences.`,
    });
    if (regionMissing) {
      missingCount += 1;
    } else if (!regionMatch) {
      warningCount += 1;
      reasons.push(`Region differs (${curRegion} vs ${histRegion}).`);
    }
  }

  // 6. Database / infrastructure capacity check
  const logIndicatesHighDb =
    /(?:db[_\s-]?cpu|cpu)\s*[:=]\s*(?:8\d|9\d|100)%|near capacity|connection limit|max_connections reached|9[0-9]%/i.test(
      `${current.description}\n${current.redactedLogs}`,
    );
  const curDbCpu = current.metadata.dbCpuPct;
  const histDbCpu = memory.dbCpuPct;
  const poolFixMentioned = /pool[_\s-]?size|increase.*pool|connection pool/i.test(
    memory.attemptedResolution,
  );

  if (curDbCpu !== undefined || histDbCpu !== undefined || logIndicatesHighDb) {
    const curCpuHigh = (curDbCpu !== undefined && curDbCpu >= 80) || logIndicatesHighDb;
    const histCpuLow = histDbCpu !== undefined && histDbCpu < 60;
    const capacityContradiction = curCpuHigh && (histCpuLow || poolFixMentioned);

    comparisons.push({
      field: 'Database CPU / Capacity',
      currentValue:
        curDbCpu !== undefined
          ? `${curDbCpu}%`
          : logIndicatesHighDb
            ? 'Near capacity (extracted from logs)'
            : 'Not provided',
      historicalValue: histDbCpu !== undefined ? `${histDbCpu}%` : 'Not provided',
      impact: capacityContradiction
        ? 'Mismatch'
        : curDbCpu === undefined && !logIndicatesHighDb
          ? 'Missing'
          : curCpuHigh
            ? 'Warning'
            : 'Match',
      note: capacityContradiction
        ? 'CRITICAL: Current database is already operating near saturation while the historical fix assumed spare DB headroom.'
        : curDbCpu === undefined && !logIndicatesHighDb
          ? 'Current DB CPU was not provided; confirm live headroom before tuning pools.'
          : curDbCpu !== undefined
            ? 'Database utilization is within comparable range.'
            : 'Confirm live database headroom before tuning connection pools.',
    });

    if (curDbCpu === undefined && !logIndicatesHighDb) {
      missingCount += 1;
    }

    if (capacityContradiction) {
      hardMismatchCount += 2;
      warning =
        poolFixMentioned
          ? 'Do NOT blindly increase connection pool size. Current DB is near saturation; adding connections can worsen lock contention and trigger cascading outages.'
          : 'Current infrastructure is operating near saturation, contradicting the historical capacity baseline.';
      reasons.push(
        `Infrastructure capacity contradiction: current DB utilization (${curDbCpu !== undefined ? `${curDbCpu}%` : 'near capacity in logs'}) leaves no headroom compared to historical ${histDbCpu !== undefined ? `${histDbCpu}%` : 'baseline'}.`,
      );
    }
  }

  // 7. Traffic / workload comparison
  if (current.metadata.trafficLoad || memory.trafficLoad) {
    const curLoad = current.metadata.trafficLoad || 'Not provided';
    const histLoad = memory.trafficLoad || 'Not provided';
    const loadMissing = curLoad === 'Not provided' || histLoad === 'Not provided';
    const spikeMismatch =
      !loadMissing &&
      ((curLoad === 'Spike' && histLoad !== 'Spike') ||
        (curLoad === 'High' && histLoad === 'Low'));
    comparisons.push({
      field: 'Traffic / Workload',
      currentValue: curLoad,
      historicalValue: histLoad,
      impact: loadMissing ? 'Missing' : spikeMismatch ? 'Warning' : 'Match',
      note: loadMissing
        ? 'Traffic load was not provided on one or both sides; workload parity cannot be assumed.'
        : spikeMismatch
          ? 'Higher workload intensity than historical baseline may amplify retries or saturation.'
          : 'Workload conditions are comparable.',
    });
    if (loadMissing) {
      missingCount += 1;
    } else if (spikeMismatch) {
      warningCount += 1;
      reasons.push(`Workload intensity differs (${curLoad} vs historical ${histLoad}).`);
    }
  }

  // 8. Historical verification status check (strictly separate unverified vs verified success vs verified failure)
  comparisons.push({
    field: 'Verification Status',
    currentValue: 'Pending Investigation',
    historicalValue: isUnverified ? 'Not Yet Verified (Unverified)' : effectiveVerification,
    impact: failedPreviously ? 'Mismatch' : isUnverified ? 'Warning' : 'Match',
    note: failedPreviously
      ? `The previous fix FAILED in ${memory.environment}. Retained specifically to prevent repeating it.`
      : isUnverified
        ? 'UNVERIFIED historical record — usable as supporting context only. Do NOT treat as a confirmed or reusable fix.'
        : `Historical resolution was marked ${effectiveVerification} (${memory.isDemo ? 'synthetic demo record' : 'real operational record'}).`,
  });

  if (failedPreviously) {
    hardMismatchCount += 2;
    warning =
      warning ||
      `Historical attempt ("${memory.attemptedResolution}") previously FAILED in ${memory.environment}. Do not repeat this approach without addressing root causes.`;
    reasons.push(`Historical resolution was marked Verified Failure: ${memory.lessonsLearned}`);
  } else if (isUnverified) {
    warningCount += 1;
    warning =
      warning ||
      `Historical incident ${memory.incidentId} is UNVERIFIED. Treat it strictly as supporting context — never blindly apply an unverified fix.`;
    reasons.push(
      `Historical record ${memory.incidentId} has NOT been human-verified (${effectiveVerification}) and cannot be treated as a verified resolution.`,
    );
  }

  if (memory.isDemo) {
    reasons.push(
      `Origin notice: ${memory.incidentId} is SYNTHETIC DEMO DATA, not a real verified production incident.`,
    );
  }

  // Assessment 1: Historical Similarity (independent of verification & applicability!)
  const score = memory.relevanceScore;
  const similarityLevel: 'High' | 'Medium' | 'Low' =
    score !== undefined
      ? score >= 65
        ? 'High'
        : score >= 45
          ? 'Medium'
          : 'Low'
      : serviceMatch
        ? 'Medium'
        : 'Low';
  const similarityExplanation = serviceMatch
    ? score !== undefined
      ? `Same service (${memory.service}) with keyword relevance score ${score}. Similarity measures symptom overlap only — it does not prove verification or safe applicability.`
      : `Matches target service (${memory.service}). Similarity measures symptom overlap only — it does not prove verification or safe applicability.`
    : `Different service (${memory.service} vs ${current.service}); limited contextual similarity.`;

  // Assessment 2: Verification Status (independent of similarity & applicability!)
  const originLabel = memory.isDemo ? 'Synthetic Demo Record' : 'Real Operational Record';
  const verificationAssessment = {
    status: effectiveVerification,
    isVerified: !isUnverified,
    label: isUnverified ? 'Unverified — supporting context only' : effectiveVerification,
    originLabel: originLabel as 'Synthetic Demo Record' | 'Real Operational Record',
    explanation: isUnverified
      ? `This record (${memory.incidentId}) has not been verified by a human operator and must not be relied upon as a proven resolution.`
      : failedPreviously
        ? `Confirmed failure (${originLabel}). Retained as negative memory to prevent repeating an ineffective fix.`
        : memory.isDemo
          ? `Marked Verified Success within SYNTHETIC DEMO DATA — illustrates the workflow, but is not a real production incident.`
          : `Confirmed successful resolution by human verification (${originLabel}).`,
  };

  // Assessment 3: Applicability (deterministic classification combining conditions + verification)
  let classification: ContradictionClassification;
  let summary: string;
  let safeToApplyDirectly = false;

  if (hardMismatchCount >= 2) {
    classification = 'Not applicable';
    summary = failedPreviously
      ? `Historical approach in ${memory.incidentId} FAILED previously and must NOT be repeated blindly.`
      : `Critical contradictions detected between current conditions and historical incident ${memory.incidentId}. Blindly reusing the old fix risks worsening the outage.`;
  } else if (isUnverified) {
    // CRITICAL: An unverified record can NEVER be classified Applicable!
    classification = 'Insufficient evidence';
    summary = `Historical record ${memory.incidentId} is similar in symptom, but it is UNVERIFIED. It may only be reviewed as supporting context — do NOT blindly apply its attempted resolution.`;
  } else if (missingCount >= 2 && warningCount === 0 && hardMismatchCount === 0) {
    classification = 'Insufficient evidence';
    summary = `Too many environment, version, region, or workload fields are missing ("Not provided") to confirm parity with ${memory.incidentId}. Run diagnostics first.`;
  } else if (warningCount >= 1 || hardMismatchCount === 1) {
    classification = 'Partially applicable';
    summary = `Core symptom resembles ${memory.incidentId}, but environment, version, region, or workload differences require targeted diagnostics before applying the historical fix.`;
  } else {
    classification = 'Applicable';
    safeToApplyDirectly = false; // Human verification and approval are always required in production
    summary = memory.isDemo
      ? `Conditions align with ${memory.incidentId} (SYNTHETIC DEMO DATA). Treat as a guided reference only — confirm live telemetry and obtain human approval before production changes.`
      : `Structured conditions align closely with verified incident ${memory.incidentId}. Still confirm live evidence and obtain human approval before production changes.`;
  }

  if (reasons.length === 0) {
    reasons.push(
      'Service, environment, verification outcome, and available metadata align closely with the historical record.',
    );
  }

  return {
    memoryId: memory.id,
    historicalIncidentId: memory.incidentId,
    historicalTitle: memory.title,
    classification,
    summary,
    reasons,
    fieldComparisons: comparisons,
    historicalOutcome: effectiveVerification,
    similarity: {
      level: similarityLevel,
      score,
      explanation: similarityExplanation,
    },
    verificationAssessment,
    applicability: {
      classification,
      safeToApplyDirectly,
      explanation: summary,
    },
    isDemo: memory.isDemo,
    warning,
  };
}
