import fs from 'fs';
import path from 'path';
import { createSeedBundle } from './seedData.ts';
import type {
  IncidentRecord,
  InvestigationReport,
  MemoryRecord,
  UserProfile,
  VerificationRecord,
} from './types.ts';

interface DatabaseSchema {
  version: number;
  incidents: IncidentRecord[];
  investigations: InvestigationReport[];
  memories: MemoryRecord[];
  verifications: VerificationRecord[];
  userProfile?: UserProfile;
}

export const DEFAULT_USER_PROFILE: UserProfile = {
  displayName: 'Alex Rivera',
  role: 'On-Call SRE',
  isDefault: true,
  updatedAt: '2026-12-19T00:00:00.000Z',
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'sentinel-store.json');

let memoryState: DatabaseSchema | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeAtomic(data: DatabaseSchema): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

function loadStore(): DatabaseSchema {
  if (memoryState) {
    return memoryState;
  }

  try {
    ensureDataDir();
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      if (
        Array.isArray(parsed.incidents) &&
        Array.isArray(parsed.investigations) &&
        Array.isArray(parsed.memories) &&
        Array.isArray(parsed.verifications)
      ) {
        memoryState = {
          version: parsed.version || 1,
          incidents: parsed.incidents,
          investigations: parsed.investigations,
          memories: parsed.memories,
          verifications: parsed.verifications,
          userProfile: parsed.userProfile,
        };
        return memoryState;
      }
    }
  } catch (err) {
    console.error('[SENTINEL DB] Failed to read persistent store, initializing fresh seed:', err);
  }

  const seed = createSeedBundle();
  memoryState = {
    version: 1,
    incidents: seed.incidents,
    investigations: seed.investigations,
    memories: seed.memories,
    verifications: seed.verifications,
  };
  writeAtomic(memoryState);
  return memoryState;
}

export const db = {
  getAllIncidents(): IncidentRecord[] {
    const store = loadStore();
    return [...store.incidents].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  },

  getIncidentById(id: string): IncidentRecord | undefined {
    return loadStore().incidents.find((i) => i.id === id);
  },

  getInvestigationByIncidentId(incidentId: string): InvestigationReport | undefined {
    return loadStore().investigations.find((r) => r.incidentId === incidentId);
  },

  getVerificationByIncidentId(incidentId: string): VerificationRecord | undefined {
    return loadStore().verifications.find((v) => v.incidentId === incidentId);
  },

  getAllMemories(): MemoryRecord[] {
    const store = loadStore();
    return [...store.memories].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );
  },

  getAllVerifications(): VerificationRecord[] {
    return [...loadStore().verifications];
  },

  nextIncidentId(): string {
    const store = loadStore();
    const nums = store.incidents
      .map((i) => Number.parseInt(i.id.replace('INC-', ''), 10))
      .filter((n) => Number.isFinite(n));
    const maxNum = nums.length > 0 ? Math.max(...nums) : 2400;
    return `INC-${maxNum + 1}`;
  },

  saveIncidentAndReport(incident: IncidentRecord, report: InvestigationReport): void {
    const store = loadStore();
    store.incidents = [incident, ...store.incidents.filter((i) => i.id !== incident.id)];
    store.investigations = [
      report,
      ...store.investigations.filter((r) => r.incidentId !== incident.id),
    ];
    writeAtomic(store);
  },

  saveVerification(verification: VerificationRecord, workflowStage: 4 | 5): IncidentRecord | undefined {
    const store = loadStore();
    store.verifications = [
      verification,
      ...store.verifications.filter((v) => v.incidentId !== verification.incidentId),
    ];

    const idx = store.incidents.findIndex((i) => i.id === verification.incidentId);
    if (idx >= 0) {
      store.incidents[idx] = {
        ...store.incidents[idx],
        verificationStatus: verification.status,
        workflowStage,
        updatedAt: verification.verifiedAt,
        primaryRootCause: verification.confirmedRootCause || store.incidents[idx].primaryRootCause,
        proposedResolution: verification.appliedResolution || store.incidents[idx].proposedResolution,
      };
    }
    writeAtomic(store);
    return idx >= 0 ? store.incidents[idx] : undefined;
  },

  findMemoryByIncidentAndOutcome(
    incidentId: string,
    outcome: MemoryRecord['outcome'],
  ): MemoryRecord | undefined {
    const store = loadStore();
    return store.memories.find(
      (m) => m.incidentId === incidentId && m.outcome === outcome,
    );
  },

  saveMemory(memory: MemoryRecord): boolean {
    const store = loadStore();
    const duplicate = store.memories.find(
      (m) =>
        m.id !== memory.id &&
        m.incidentId === memory.incidentId &&
        m.outcome === memory.outcome,
    );
    if (duplicate) {
      if (duplicate.source === 'demo-local' && memory.source === 'hindsight-live') {
        store.memories = [
          { ...memory, id: duplicate.id },
          ...store.memories.filter((m) => m.id !== duplicate.id),
        ];
        writeAtomic(store);
        return true;
      }
      return false;
    }
    store.memories = [memory, ...store.memories.filter((m) => m.id !== memory.id)];
    writeAtomic(store);
    return true;
  },

  getCounts(): { incidents: number; memories: number; verifications: number } {
    const store = loadStore();
    return {
      incidents: store.incidents.length,
      memories: store.memories.length,
      verifications: store.verifications.filter((v) => v.status !== 'Not Yet Verified').length,
    };
  },

  getUserProfile(): UserProfile {
    const store = loadStore();
    if (
      store.userProfile &&
      typeof store.userProfile.displayName === 'string' &&
      store.userProfile.displayName.trim() &&
      typeof store.userProfile.role === 'string' &&
      store.userProfile.role.trim()
    ) {
      return store.userProfile;
    }
    return { ...DEFAULT_USER_PROFILE };
  },

  saveUserProfile(displayName: string, role: string): UserProfile {
    const store = loadStore();
    const trimmedName = displayName.trim();
    const trimmedRole = role.trim();
    const isDefault =
      trimmedName === DEFAULT_USER_PROFILE.displayName &&
      trimmedRole === DEFAULT_USER_PROFILE.role;
    const updated: UserProfile = {
      displayName: trimmedName,
      role: trimmedRole,
      isDefault,
      updatedAt: new Date().toISOString(),
    };
    store.userProfile = updated;
    writeAtomic(store);
    return updated;
  },

  resetUserProfile(): UserProfile {
    const store = loadStore();
    const reset: UserProfile = {
      ...DEFAULT_USER_PROFILE,
      updatedAt: new Date().toISOString(),
    };
    store.userProfile = reset;
    writeAtomic(store);
    return reset;
  },

  resetToDemoSeed(): void {
    const existingProfile = memoryState?.userProfile;
    const seed = createSeedBundle();
    memoryState = {
      version: 1,
      incidents: seed.incidents,
      investigations: seed.investigations,
      memories: seed.memories,
      verifications: seed.verifications,
      userProfile: existingProfile,
    };
    writeAtomic(memoryState);
  },
};
