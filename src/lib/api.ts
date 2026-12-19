import type {
  DashboardData,
  IncidentRecord,
  InsightsData,
  IntegrationStatus,
  InvestigationReport,
  MemoryRecord,
  RedactionSummary,
  ReflectInsight,
  UserProfile,
  VerificationRecord,
  VerificationStatus,
} from '../types.ts';

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (typeof data?.error === 'string' && data.error) ||
      `Request failed with status ${res.status}`;
    const err = new Error(errMsg) as Error & { details?: string[]; payload?: unknown };
    if (Array.isArray(data?.details)) err.details = data.details;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getStatus: () => apiRequest<IntegrationStatus>('/api/status'),
  getDashboard: () => apiRequest<DashboardData>('/api/dashboard'),
  getIncidents: (params?: {
    q?: string;
    service?: string;
    environment?: string;
    severity?: string;
    verification?: string;
    mode?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v) qs.set(k, v);
      });
    }
    return apiRequest<{ incidents: IncidentRecord[] }>(
      `/api/incidents${qs.toString() ? `?${qs.toString()}` : ''}`,
    );
  },
  getIncidentDetail: (id: string) =>
    apiRequest<{
      incident: IncidentRecord;
      report: InvestigationReport | null;
      verification: VerificationRecord | null;
    }>(`/api/incidents/${encodeURIComponent(id)}`),
  redactPreview: (logs: string) =>
    apiRequest<{ redactedText: string; summary: RedactionSummary }>(
      '/api/incidents/redact-preview',
      {
        method: 'POST',
        body: JSON.stringify({ logs }),
      },
    ),
  investigate: (payload: Record<string, unknown>) =>
    apiRequest<{
      incident: IncidentRecord;
      report: InvestigationReport;
      verification: null;
      redactionSummary: RedactionSummary;
    }>('/api/incidents/investigate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyIncident: (
    id: string,
    payload: {
      status: VerificationStatus;
      notes: string;
      confirmedRootCause?: string;
      appliedResolution?: string;
      verifiedBy?: string;
    },
  ) =>
    apiRequest<{
      incident: IncidentRecord;
      verification: VerificationRecord;
      retainedMemory?: MemoryRecord;
      message: string;
    }>(`/api/incidents/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMemories: () =>
    apiRequest<{ memories: MemoryRecord[]; hindsight: IntegrationStatus['hindsight'] }>(
      '/api/memory',
    ),
  recallMemories: (query: string, service = '') =>
    apiRequest<{
      memories: MemoryRecord[];
      source: 'hindsight-live' | 'demo-local';
      warning?: string;
    }>('/api/memory/recall', {
      method: 'POST',
      body: JSON.stringify({ query, service, limit: 12 }),
    }),
  reflectMemories: (query?: string) =>
    apiRequest<{ insight: ReflectInsight }>('/api/memory/reflect', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),
  getInsights: () => apiRequest<InsightsData>('/api/insights'),
  getProfile: () => apiRequest<{ profile: UserProfile }>('/api/profile'),
  updateProfile: (payload: { displayName: string; role: string }) =>
    apiRequest<{ profile: UserProfile; message: string }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  resetProfile: () =>
    apiRequest<{ profile: UserProfile; message: string }>('/api/profile/reset', {
      method: 'POST',
    }),
  resetDemo: () =>
    apiRequest<{ ok: boolean; message: string }>('/api/demo/reset', {
      method: 'POST',
    }),
};
