import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  EyeOff,
  FlaskConical,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { PendingSampleLaunch } from '../App.tsx';
import { InvestigationReportView } from '../components/InvestigationReportView.tsx';
import { SampleIncidentLibrary } from '../components/SampleIncidentLibrary.tsx';
import { api } from '../lib/api.ts';
import {
  SERVICE_OPTIONS,
  type DemoScenarioPreset,
  type SampleScenarioTag,
} from '../lib/demoScenarios.ts';
import type {
  Environment,
  IncidentRecord,
  InvestigationReport,
  RedactionSummary,
  Severity,
  VerificationRecord,
} from '../types.ts';

interface InvestigatePageProps {
  onDataChanged: () => void;
  onOpenMemory: () => void;
  pendingSample: PendingSampleLaunch | null;
  onSampleConsumed: () => void;
  onResetDemo: () => Promise<void>;
}

const ALLOWED_EXTENSIONS = ['.log', '.txt', '.json', '.csv'];

export function InvestigatePage({
  onDataChanged,
  onOpenMemory,
  pendingSample,
  onSampleConsumed,
  onResetDemo,
}: InvestigatePageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [service, setService] = useState('orders-db');
  const [environment, setEnvironment] = useState<Environment>('Production');
  const [severity, setSeverity] = useState<Severity>('High');
  const [deploymentVersion, setDeploymentVersion] = useState('');
  const [configProfile, setConfigProfile] = useState('');
  const [dbCpuPct, setDbCpuPct] = useState('');
  const [dbPoolUtilizationPct, setDbPoolUtilizationPct] = useState('');
  const [trafficLoad, setTrafficLoad] = useState<'Low' | 'Moderate' | 'High' | 'Spike' | ''>('');
  const [region, setRegion] = useState('');
  const [reportedTimestamp, setReportedTimestamp] = useState('');
  const [logs, setLogs] = useState('');
  const [rawLogFileName, setRawLogFileName] = useState<string | undefined>(undefined);
  const [scenarioTag, setScenarioTag] = useState<SampleScenarioTag | undefined>(undefined);
  const [isSyntheticDemo, setIsSyntheticDemo] = useState(false);
  const [loadedSampleName, setLoadedSampleName] = useState<string | null>(null);
  const [runningSampleId, setRunningSampleId] = useState<string | null>(null);

  const [previewResult, setPreviewResult] = useState<{
    redactedText: string;
    summary: RedactionSummary;
  } | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [loadingStage, setLoadingStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  const [result, setResult] = useState<{
    incident: IncidentRecord;
    report: InvestigationReport;
    verification: VerificationRecord | null;
  } | null>(null);

  const populateSampleFields = useCallback((sample: DemoScenarioPreset) => {
    setTitle(sample.title);
    setDescription(sample.description);
    setService(sample.service);
    setEnvironment(sample.environment);
    setSeverity(sample.severity);
    setDeploymentVersion(sample.deploymentVersion);
    setConfigProfile(sample.configProfile);
    setDbCpuPct(sample.dbCpuPct !== undefined ? String(sample.dbCpuPct) : '');
    setDbPoolUtilizationPct(
      sample.dbPoolUtilizationPct !== undefined ? String(sample.dbPoolUtilizationPct) : '',
    );
    setTrafficLoad(sample.trafficLoad || '');
    setRegion(sample.region || '');
    setReportedTimestamp('');
    setLogs(sample.logs);
    setRawLogFileName(`${sample.service}-${sample.environment.toLowerCase()}.log`);
    setScenarioTag(sample.scenarioTag);
    setIsSyntheticDemo(true);
    setLoadedSampleName(sample.name);
    setPreviewResult(null);
    setError(null);
    setErrorDetails([]);
    setResult(null);
  }, []);

  const executeInvestigationPayload = useCallback(
    async (payload: Record<string, unknown>, sampleId?: string) => {
      setSubmitting(true);
      setRunningSampleId(sampleId || null);
      setError(null);
      setErrorDetails([]);
      setLoadingStage('Redacting secrets & querying Hindsight memory...');

      const stageTimer = window.setTimeout(() => {
        setLoadingStage('Checking contradictions & generating evidence-based report...');
      }, 650);

      try {
        const response = await api.investigate(payload);
        setResult(response);
        onDataChanged();
      } catch (err) {
        const e2 = err as Error & { details?: string[] };
        setError(e2.message || 'Investigation failed.');
        setErrorDetails(e2.details || []);
      } finally {
        window.clearTimeout(stageTimer);
        setSubmitting(false);
        setRunningSampleId(null);
        setLoadingStage('');
      }
    },
    [onDataChanged],
  );

  const handleTrySample = useCallback(
    (sample: DemoScenarioPreset) => {
      populateSampleFields(sample);
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    },
    [populateSampleFields],
  );

  const handleRunSample = useCallback(
    async (sample: DemoScenarioPreset) => {
      populateSampleFields(sample);
      await executeInvestigationPayload(
        {
          title: sample.title,
          description: sample.description,
          service: sample.service,
          environment: sample.environment,
          severity: sample.severity,
          logs: sample.logs,
          rawLogFileName: `${sample.service}-${sample.environment.toLowerCase()}.log`,
          deploymentVersion: sample.deploymentVersion || undefined,
          configProfile: sample.configProfile || undefined,
          dbCpuPct: sample.dbCpuPct,
          dbPoolUtilizationPct: sample.dbPoolUtilizationPct,
          trafficLoad: sample.trafficLoad || undefined,
          region: sample.region || undefined,
          scenarioTag: sample.scenarioTag,
          isSyntheticDemo: true,
        },
        sample.id,
      );
    },
    [executeInvestigationPayload, populateSampleFields],
  );

  // Consume navigation launch from Overview page's Sample Incident Library
  useEffect(() => {
    if (!pendingSample) return;
    const { sample, autoRun } = pendingSample;
    onSampleConsumed();
    if (autoRun) {
      void handleRunSample(sample);
    } else {
      handleTrySample(sample);
    }
  }, [pendingSample, onSampleConsumed, handleRunSample, handleTrySample]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setService('orders-db');
    setEnvironment('Production');
    setSeverity('High');
    setDeploymentVersion('');
    setConfigProfile('');
    setDbCpuPct('');
    setDbPoolUtilizationPct('');
    setTrafficLoad('');
    setRegion('');
    setReportedTimestamp('');
    setLogs('');
    setRawLogFileName(undefined);
    setScenarioTag(undefined);
    setIsSyntheticDemo(false);
    setLoadedSampleName(null);
    setPreviewResult(null);
    setError(null);
    setErrorDetails([]);
    setResult(null);
  };

  const handleResetDemoData = async () => {
    await onResetDemo();
    resetForm();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const lower = file.name.toLowerCase();
    if (!ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
      setError(`Unsupported file type. Upload one of: ${ALLOWED_EXTENSIONS.join(', ')}.`);
      return;
    }
    if (file.size > 512 * 1024) {
      setError('Log file exceeds the 512 KB upload limit. Paste a relevant excerpt instead.');
      return;
    }
    try {
      const text = await file.text();
      setLogs(text.slice(0, 140000));
      setRawLogFileName(file.name);
      setPreviewResult(null);
    } catch {
      setError('Failed to read the selected log file.');
    }
  };

  const handlePreviewRedaction = async () => {
    if (!logs.trim()) {
      setError('Paste or upload log lines before previewing secret redaction.');
      return;
    }
    setPreviewing(true);
    setError(null);
    try {
      const res = await api.redactPreview(logs);
      setPreviewResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction preview failed.');
    } finally {
      setPreviewing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorDetails([]);

    if (title.trim().length < 5) {
      setError('Please enter an incident title (at least 5 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please provide an incident description (at least 10 characters).');
      return;
    }

    await executeInvestigationPayload({
      title: title.trim(),
      description: description.trim(),
      service: service.trim(),
      environment,
      severity,
      logs,
      rawLogFileName,
      reportedTimestamp: reportedTimestamp.trim() || undefined,
      deploymentVersion: deploymentVersion.trim() || undefined,
      configProfile: configProfile.trim() || undefined,
      dbCpuPct: dbCpuPct !== '' ? Number(dbCpuPct) : undefined,
      dbPoolUtilizationPct:
        dbPoolUtilizationPct !== '' ? Number(dbPoolUtilizationPct) : undefined,
      trafficLoad: trafficLoad || undefined,
      region: region.trim() || undefined,
      scenarioTag,
      isSyntheticDemo,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Investigate Incident</h1>
          <p className="mt-1 text-sm text-slate-400">
            Ingest incident details and logs. SENTINEL redacts secrets, recalls Hindsight memory,
            checks contradictions, and produces an evidence-based report.
          </p>
        </div>
        {result && (
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center gap-2 rounded-lg border border-[#21385A] bg-[#0B1528] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            New Investigation
          </button>
        )}
      </div>

      {/* SENTINEL Sample Incident Library (5 Interactive Scenarios) */}
      <SampleIncidentLibrary
        onTrySample={handleTrySample}
        onRunInvestigation={handleRunSample}
        onResetDemo={handleResetDemoData}
        runningSampleId={runningSampleId}
      />

      {/* Submission Form */}
      {!result && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="rounded-2xl border border-[#172640] bg-[#0A1324] p-5 sm:p-6 space-y-5 scroll-mt-24"
        >
          {isSyntheticDemo && loadedSampleName && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-amber-400 shrink-0" />
                <span>
                  <strong className="font-semibold">SYNTHETIC DEMO DATA loaded:</strong>{' '}
                  {loadedSampleName}. This run will be stored separately from real user incidents
                  and will never be auto-retained as verified learning.
                </span>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-amber-300 hover:text-amber-100 underline underline-offset-2 whitespace-nowrap"
              >
                Clear Sample
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-slate-200">Incident Title *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Production orders-db connection pool exhaustion under peak traffic"
                className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-slate-200">Incident Description *</span>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe symptoms, blast radius, recent deployments, and observed metrics..."
                className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-200">Service / Component *</span>
              <input
                list="sentinel-services"
                required
                value={service}
                onChange={(e) => setService(e.target.value)}
                placeholder="orders-db"
                className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3.5 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none font-mono"
              />
              <datalist id="sentinel-services">
                {SERVICE_OPTIONS.map((svc) => (
                  <option key={svc} value={svc} />
                ))}
              </datalist>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-200">Environment</span>
                <select
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as Environment)}
                  className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="Production">Production</option>
                  <option value="Staging">Staging</option>
                  <option value="Development">Development</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-200">Severity</span>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as Severity)}
                  className="w-full rounded-lg border border-[#1D3152] bg-[#060D1A] px-3 py-2.5 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </label>
            </div>
          </div>

          {/* Infrastructure Context (powers deterministic contradiction checks) */}
          <div className="rounded-xl border border-[#162744] bg-[#070E1B] p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Deployment & Capacity Context
              </span>
              <span className="text-[11px] text-slate-400">
                Used for deterministic contradiction comparisons against historical incidents
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Deployment Version</span>
                <input
                  type="text"
                  value={deploymentVersion}
                  onChange={(e) => setDeploymentVersion(e.target.value)}
                  placeholder="v2.9.0"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Config Profile</span>
                <input
                  type="text"
                  value={configProfile}
                  onChange={(e) => setConfigProfile(e.target.value)}
                  placeholder="prod-pool-40"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Region (optional)</span>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Not provided (e.g., us-east-1)"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">DB CPU Utilization (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={dbCpuPct}
                  onChange={(e) => setDbCpuPct(e.target.value)}
                  placeholder="Not provided (e.g., 93)"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">DB Pool Utilization (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={dbPoolUtilizationPct}
                  onChange={(e) => setDbPoolUtilizationPct(e.target.value)}
                  placeholder="Not provided (e.g., 100)"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 tabular-nums placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-400">Traffic / Workload (optional)</span>
                <select
                  value={trafficLoad}
                  onChange={(e) =>
                    setTrafficLoad(e.target.value as 'Low' | 'Moderate' | 'High' | 'Spike' | '')
                  }
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                >
                  <option value="">Not provided</option>
                  <option value="Low">Low</option>
                  <option value="Moderate">Moderate</option>
                  <option value="High">High</option>
                  <option value="Spike">Spike</option>
                </select>
              </label>
              <label className="block space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="text-[11px] text-slate-400">
                  Incident Occurred At (optional)
                </span>
                <input
                  type="text"
                  value={reportedTimestamp}
                  onChange={(e) => setReportedTimestamp(e.target.value)}
                  placeholder="Not provided (e.g., 2026-12-19T14:22:00Z)"
                  className="w-full rounded-lg border border-[#1B2E4C] bg-[#050B16] px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* Log Ingestion + Secret Redaction Preview */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-200">
                Incident Logs & Evidence
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".log,.txt,.json,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F3556] bg-[#091529] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/45"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload Log File
                </button>
                <button
                  type="button"
                  disabled={previewing}
                  onClick={handlePreviewRedaction}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F3556] bg-[#091529] px-3 py-1.5 text-xs font-medium text-cyan-300 hover:border-cyan-400/45 disabled:opacity-50"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  {previewing ? 'Scanning...' : 'Preview Redaction'}
                </button>
              </div>
            </div>

            {rawLogFileName && (
              <div className="text-[11px] font-mono text-slate-400">
                Attached: {rawLogFileName}
              </div>
            )}

            <textarea
              rows={6}
              value={logs}
              onChange={(e) => {
                setLogs(e.target.value);
                setPreviewResult(null);
              }}
              placeholder="Paste raw log lines here. Common API keys, Bearer tokens, JWTs, and DB passwords are automatically redacted on the server before storage or AI calls."
              className="w-full rounded-xl border border-[#1D3152] bg-[#040811] px-3.5 py-3 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
            />

            {previewResult && (
              <div className="rounded-xl border border-teal-500/35 bg-teal-950/15 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-teal-300 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Redaction Preview: {previewResult.summary.totalRedacted} secret(s) masked
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {Object.entries(previewResult.summary.categories)
                      .map(([cat, count]) => `${cat}: ${count}`)
                      .join(' · ') || 'No secret patterns detected'}
                  </span>
                </div>
                <pre className="max-h-36 overflow-auto rounded-lg bg-[#040811] p-2.5 font-mono text-[11px] text-slate-300 whitespace-pre-wrap break-words">
                  {previewResult.redactedText}
                </pre>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <div>
                <div className="font-medium">{error}</div>
                {errorDetails.length > 0 && (
                  <ul className="mt-1 list-disc list-inside text-rose-200/90">
                    {errorDetails.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#16243B] pt-4">
            <span className="text-xs text-slate-400">
              Secrets are redacted server-side before querying Hindsight or Groq.
            </span>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {loadingStage || 'Investigating...'}
                </>
              ) : (
                'Run Investigation'
              )}
            </button>
          </div>
        </form>
      )}

      {/* Full Structured Investigation Report */}
      {result && (
        <InvestigationReportView
          key={result.incident.id}
          incident={result.incident}
          report={result.report}
          verification={result.verification}
          onVerified={(updatedIncident, verification) => {
            setResult((prev) =>
              prev ? { ...prev, incident: updatedIncident, verification } : prev,
            );
            onDataChanged();
          }}
          onOpenMemory={onOpenMemory}
        />
      )}
    </div>
  );
}
