# SENTINEL — AI-Powered Incident Intelligence

> *Every incident teaches. Every resolution makes the system smarter.*

SENTINEL is a full-stack incident investigation and operational intelligence platform. It ingests technical incidents and logs (redacting common secrets before storage or external AI calls), recalls relevant historical memory from **Hindsight**, runs deterministic **contradiction detection** between historical fixes and live conditions, generates structured evidence-based investigation reports using **Groq**, enforces **human verification**, and retains confirmed successes and failures for continuous learning.

## Architecture

- **Frontend (`src/`)**: React 19, TypeScript, Tailwind CSS v4, Lucide icons, Recharts analytics.
  - `Overview`: Executive dashboard with live metrics, 5-stage investigation workflow, recent incidents table, Hindsight memory panel, and operational insight panel.
  - `Investigate Incident`: Ingestion form with log upload, real-time secret redaction preview, infrastructure context inputs, 3 one-click hackathon demo scenarios, structured 12-section report view, and human verification controls.
  - `Memory Intelligence`: Hindsight `Recall` search, `Reflect` pattern synthesis, outcome filters, and clear `DEMO DATA` labeling.
  - `Incident History`: Persistent searchable/filterable archive with CSV export and full report drill-down.
  - `Learning Insights`: Real Recharts visualizations computed from stored incidents, verifications, and memories.
- **Backend (`server.ts` & `server/`)**: Express + Vite middleware (dev) / static bundle (production).
  - `server/redaction.ts`: Server-side secret redaction (API keys, Bearer tokens, JWTs, DB passwords, private keys, password assignments).
  - `server/hindsight.ts`: Official Vectorize Hindsight REST API client targeting memory bank `sentinel-operations` (`POST /v1/default/banks/{bank_id}/memories/recall`, `/memories`, `/reflect`), with clearly labeled local fallback when `HINDSIGHT_API_KEY` is unset.
  - `server/contradiction.ts`: Deterministic structured-field comparator (service, environment, deployment version, config profile, DB capacity/CPU, traffic load, previous outcome) classifying historical fixes as `Applicable`, `Partially applicable`, `Not applicable`, or `Insufficient evidence`.
  - `server/groq.ts`: Groq Chat Completions API client (`https://api.groq.com/openai/v1/chat/completions`) with Zod schema validation and clearly labeled deterministic **DEMO MODE** fallback when `GROQ_API_KEY` is unset.
  - `server/db.ts`: Persistent atomic file store (`data/sentinel-store.json`) separating structured incident records from Hindsight operational memory.

## Environment Variables

Configure credentials strictly on the server (never in frontend code):

```env
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
HINDSIGHT_API_KEY=
HINDSIGHT_BASE_URL=https://api.hindsight.vectorize.io
HINDSIGHT_BANK_ID=sentinel-operations
DATABASE_URL=
```

When `GROQ_API_KEY` or `HINDSIGHT_API_KEY` are unset, SENTINEL operates honestly in **DEMO MODE** and displays a clear status indicator in the header, sidebar, and reports.

## Installation & Local Execution

```bash
npm install
npm run dev
```

The Express + Vite server listens on `http://localhost:3000`.

## Build & Deployment

```bash
npm run build
NODE_ENV=production npm start
```

## Hackathon Demo Scenarios

Open **Investigate Incident** and select any preset:

1. **Scenario 1 — First-Time Incident (Discovery Mode)**: `invoice-pdf-worker` OOM crash with zero matching memory. SENTINEL displays `"No relevant historical memory found. Starting evidence-based discovery."`, redacts an embedded API key, analyzes logs independently, and supports human verification into memory.
2. **Scenario 2 — Repeated Incident (Memory-Assisted)**: `api-gateway` HTTP 502 spike matching verified incident `INC-2404` and reusing its proven keep-alive alignment and `preStop` drain evidence.
3. **Scenario 3 — Contradiction Detection**: Production `orders-db` connection pool exhaustion at `93%` DB CPU compared against Staging incident `INC-2401` (`32%` DB CPU). Flags the Staging pool-size fix as `Not applicable` and warns against worsening the outage.
4. **Scenario 4 — Continuous Learning**: Verify any investigation as `Verified Success` or `Verified Failure` to trigger Hindsight `Retain` and immediately watch subsequent investigations and `Reflect` analytics incorporate the confirmed lesson.

🚀 Live Demo

Try SENTINEL here: "Open Live Application" (https://sentinel-6011.ai.studio/)

👥 Team HEXORA

Team Member| Role
Anushna Vokkerla| UI Development, Frontend Integration & Deployment
Devayani| Hindsight Memory Integration
Pranathi| AI Investigation Engine


🎥 Project Walkthrough

"Watch the 2-Minute SENTINEL Demo" (https://drive.google.com/file/d/1PgoOoSikLJPhTNXBs9hph1kFdIjvoA_O/view?usp=drivesdk)

💡 Project Tagline

Every incident teaches. Every resolution makes the system smarter.

