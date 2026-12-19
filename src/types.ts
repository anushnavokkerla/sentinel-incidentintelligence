export interface UserProfile {
  displayName: string;
  role: string;
  isDefault: boolean;
  updatedAt: string;
}

export type Environment = 'Production' | 'Staging' | 'Development';
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export type InvestigationMode = 'Discovery Mode' | 'Memory-Assisted Mode';
export type VerificationStatus = 'Verified Success' | 'Verified Failure' | 'Not Yet Verified';
export type ContradictionClassification =
  | 'Applicable'
  | 'Partially applicable'
  | 'Not applicable'
  | 'Insufficient evidence';

export type NavPage =
  | 'overview'
  | 'investigate'
  | 'memory'
  | 'history'
  | 'insights';

export interface InfrastructureContext {
  deploymentVersion?: string;
  configProfile?: string;
  dbPoolUtilizationPct?: number;
  dbCpuPct?: number;
  trafficLoad?: 'Low' | 'Moderate' | 'High' | 'Spike';
  region?: string;
}

export interface RedactionSummary {
  totalRedacted: number;
  categories: Record<string, number>;
}

export interface Hypothesis {
  id: string;
  title: string;
  description: string;
  status: 'Hypothesis (Unconfirmed)';
  confidence: 'High' | 'Medium' | 'Low';
  supportingEvidence: string[];
  contradictingEvidence: string[];
}

export interface FieldComparison {
  field: string;
  currentValue: string;
  historicalValue: string;
  impact: 'Match' | 'Mismatch' | 'Warning' | 'Missing';
  note: string;
}

export interface SimilarityAssessment {
  level: 'High' | 'Medium' | 'Low';
  score?: number;
  explanation: string;
}

export interface VerificationAssessment {
  status: VerificationStatus;
  isVerified: boolean;
  label: string;
  originLabel: 'Synthetic Demo Record' | 'Real Operational Record';
  explanation: string;
}

export interface ApplicabilityAssessment {
  classification: ContradictionClassification;
  safeToApplyDirectly: boolean;
  explanation: string;
}

export interface ContradictionAnalysis {
  memoryId: string;
  historicalIncidentId: string;
  historicalTitle: string;
  classification: ContradictionClassification;
  summary: string;
  reasons: string[];
  fieldComparisons: FieldComparison[];
  historicalOutcome: VerificationStatus;
  similarity?: SimilarityAssessment;
  verificationAssessment?: VerificationAssessment;
  applicability?: ApplicabilityAssessment;
  isDemo?: boolean;
  warning?: string;
}

export interface Recommendation {
  id: string;
  title: string;
  suggestedAction: string;
  supportingEvidence: string[];
  expectedBenefit: string;
  potentialRisks: string[];
  confidenceLevel: 'High' | 'Medium' | 'Low';
  diagnosticSteps: string[];
  humanApprovalRequired: boolean;
  basis: 'Current Evidence' | 'Verified Memory' | 'Combined Evidence & Memory';
}

export interface DiagnosticStep {
  id: string;
  step: string;
  purpose: string;
  commandOrCheck?: string;
}

export interface MemoryRecord {
  id: string;
  incidentId: string;
  title: string;
  description: string;
  service: string;
  environment: Environment;
  severity: Severity;
  rootCause: string;
  evidence: string[];
  attemptedResolution: string;
  outcome: VerificationStatus;
  verificationStatus: VerificationStatus;
  deploymentVersion?: string;
  configProfile?: string;
  dbPoolUtilizationPct?: number;
  dbCpuPct?: number;
  trafficLoad?: 'Low' | 'Moderate' | 'High' | 'Spike';
  region?: string;
  timestamp: string;
  source: 'hindsight-live' | 'demo-local';
  isDemo: boolean;
  lessonsLearned: string;
  tags: string[];
  relevanceScore?: number;
}

export interface InvestigationReport {
  id: string;
  incidentId: string;
  generatedAt: string;
  mode: InvestigationMode;
  modeMessage: string;
  engineSource: 'groq-live' | 'demo-simulation';
  engineModel: string;
  memorySource: 'hindsight-live' | 'demo-local';
  summary: {
    overview: string;
    userProvidedFacts?: string[];
    extractedEvidence?: string[];
    verifiedFacts: string[];
    aiHypothesesSummary: string[];
    historicalEvidenceSummary: string[];
  };
  hypotheses: Hypothesis[];
  relevantMemories: MemoryRecord[];
  contradictions: ContradictionAnalysis[];
  diagnosticSteps: DiagnosticStep[];
  recommendations: Recommendation[];
  risksAndLimitations: string[];
  confidenceAndUncertainty: {
    overallLevel: 'High' | 'Medium' | 'Low';
    rationale: string;
    missingEvidence: string[];
  };
  humanVerificationRequirements: string[];
  warnings?: string[];
}

export interface VerificationRecord {
  incidentId: string;
  status: VerificationStatus;
  notes: string;
  confirmedRootCause?: string;
  appliedResolution?: string;
  verifiedBy: string;
  verifiedAt: string;
  retainedInHindsight: boolean;
  hindsightSource: 'hindsight-live' | 'demo-local' | 'not-retained';
  retainError?: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  description: string;
  service: string;
  environment: Environment;
  severity: Severity;
  rawLogFileName?: string;
  redactedLogs: string;
  redactionSummary: RedactionSummary;
  metadata: InfrastructureContext;
  reportedTimestamp?: string;
  timestamp: string;
  updatedAt: string;
  investigationMode: InvestigationMode;
  primaryRootCause: string;
  proposedResolution: string;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  scenarioTag?:
    | 'discovery-demo'
    | 'repeated-demo'
    | 'contradiction-demo'
    | 'queue-rca-demo'
    | 'failed-fix-demo'
    | 'unverified-retention-demo'
    | 'verified-success-demo'
    | 'verified-failure-demo';
  workflowStage: 1 | 2 | 3 | 4 | 5;
}

export interface ReflectInsight {
  id: string;
  generatedAt: string;
  source: 'hindsight-live' | 'demo-local';
  query: string;
  summary: string;
  recurringPatterns: {
    title: string;
    frequency: number;
    services: string[];
    lesson: string;
  }[];
  contradictionRisks: string[];
  recommendations: string[];
  warning?: string;
}

export interface IntegrationStatus {
  mode: 'live' | 'hybrid' | 'demo';
  groq: {
    configured: boolean;
    model: string;
    status: 'connected' | 'demo-mode';
    detail: string;
  };
  hindsight: {
    configured: boolean;
    bankId: string;
    baseUrl: string;
    status: 'connected' | 'demo-mode';
    detail: string;
  };
  database: {
    type: 'local-persistent' | 'external-url-configured';
    status: 'connected';
    detail: string;
    recordCounts: {
      incidents: number;
      memories: number;
      verifications: number;
    };
  };
}

export interface DashboardData {
  metrics: {
    sessionIncidents: number;
    discoveryCount: number;
    memoryAssistedCount: number;
    verifiedOutcomes: number;
    verifiedSuccessCount: number;
    verifiedFailureCount: number;
    pendingVerificationCount: number;
    hindsightMemories: number;
    demoMemoriesCount: number;
    liveRetainedCount: number;
    contradictionAlerts: number;
  };
  recentIncidents: IncidentRecord[];
  recentMemories: MemoryRecord[];
  latestInsight: {
    title: string;
    body: string;
    memoryCount: number;
    failedFixCount: number;
  };
  status: IntegrationStatus;
}

export interface InsightsData {
  serviceStats: {
    service: string;
    success: number;
    failure: number;
    pending: number;
    total: number;
  }[];
  severityCounts: { name: string; count: number }[];
  modeDistribution: { name: string; value: number }[];
  environmentCounts: { name: string; count: number }[];
  outcomeDistribution: { name: string; value: number }[];
  patterns: {
    service: string;
    incidentCount: number;
    successCount: number;
    failureCount: number;
    latestLesson: string;
  }[];
  learningTimeline: {
    id: string;
    incidentId: string;
    title: string;
    service: string;
    environment: Environment;
    outcome: VerificationStatus;
    lesson: string;
    timestamp: string;
    isDemo: boolean;
  }[];
  totals: {
    incidents: number;
    memories: number;
    verifiedSuccess: number;
    verifiedFailure: number;
  };
}
