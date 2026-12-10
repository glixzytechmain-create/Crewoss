<img width="1920" height="1080" alt="image" src="https://github.com/user-attachments/assets/2463d181-eaae-4852-9e8c-7063247a2517" /># CrewOS — the workforce OS for hourly crews

CrewOS makes every clock-in provable. A supervisor issues a one-time
ManagerKey PIN, the employee checks in inside the site geofence, and the shift
is written as a signed, timestamped event. No shared PINs, no paper sheets, no
background tracking.

- **Live app:** https://gen-lang-client-0110886228.web.app/
- **Demo login:** sign in on the **Admin** tab with `demo@crewos.app` /
  `CrewOSDemo2026!`, then use the Crew / Manager / Admin switch in the
  bottom-left to tour every surface.
- **Source:** https://github.com/glixzytechmain-create/CrewOS

## The problem

Hourly work runs on a shared PIN, a paper sheet, and a group chat. One person
can clock in the whole crew, the sheet can be edited after the fact, and nobody
can prove who was actually on site. CrewOS replaces that with a signed event:
who issued the code, who used it, where they were, and when.

## How it works

One source of truth, three points of view.

| Surface | What it does |
| --- | --- |
| **Employee** (`/app`) | See today's shift, check in with a ManagerKey, answer pings, request leave, read the schedule, message the crew, and pick up tasks. Works queued offline and reconciles on reconnect. |
| **Manager** (`/manager`) | Issue a ManagerKey, watch live coverage, review approvals, read a grounded shift brief, draft tasks from chat, and export attendance. |
| **Admin** (`/admin`) | Manage the org, people, workspaces, policies, and an immutable audit trail. Org analytics are computed live from attendance sessions, geofence checks, and leave/task collections. |

**ManagerKey** — a six-digit code that expires in 60 seconds, works once, for
one employee, at one site. The issuer's name is attached to every check-in.
**Geofence** — the device's location is read once at check-in and checked
against the site boundary. Outside the fence, the shift does not start unless
the employee requests an **off-site check-in**, which records the real distance
and only proceeds when a supervisor approves it with a ManagerKey PIN.
**Audit** — every check-in, approval, and AI-proposed action writes a signed
event.

## AI: grounded, scoped, human-in-the-loop

CrewOS uses Google Gemini server-side only. The model never sees raw tenant
data directly and never acts on its own. Every AI response is structured JSON,
reconciled against server-computed counts, and returned with its source mode.

| Endpoint | What it does | Guardrails |
| --- | --- | --- |
| `POST /api/ai/shift-brief` | Turns the roster, attendance, leave, tasks, and geofence denials into a short manager brief with suggested actions. | Structured schema, server-reconciled counts, actions marked `requiresConfirmation`. |
| `POST /api/ai/ask-crew` | Answers manager questions from an allowlist of approved intents. | Fixed intent allowlist, prompt-injection blocklist, no free-form SQL/data access. |
| `POST /api/ai/chat-to-task` | Drafts a task from a crew chat message. | Workspace and assignee allowlists, returns a draft only. |
| `POST /api/ai/comms-assist` | Summarises, rewrites, or translates an announcement. | Returns a draft; a human sends it. |
| `POST /api/ai/knowledge-ask` | Answers policy questions with citations. | ACL-filtered resources, citations required. |

Every endpoint has a deterministic fallback. If the Gemini key is missing or a
call fails, the API returns a statistics-only response with
`mode: "deterministic_fallback"` and a reason, so the product never breaks and
never invents numbers.

**Verified example (live, `mode: "gemini"`):**

> **Input:** Generate a shift brief for the Downtown workspace.
>
> **Output:** "Shift brief for Downtown on 2026-12-06: 0 scheduled, 1 checked
> in, 0 on leave, 0 missing or late, 0 open tasks, and 0 geofence denials."
>
> **Suggested action (requires human confirmation):** "Verify unscheduled
> check-in: Confirm with a supervisor why 1 staff member is checked in when 0
> are scheduled for Downtown on 2026-12-06."

Responsible-AI properties: grounded citations to record IDs, a "what I used /
what I did not use" breakdown, a freshness timestamp, role-scoped permissions,
prompt-injection exclusion of unverified chat, and explicit human approval for
any action that changes state.

## Architecture

```
React 19 + Vite + Tailwind v4 (lazy routes)
  /            Landing
  /app/*       Employee
  /manager/*   Manager
  /admin/*     Admin
        │
        │ Firebase Auth (email/password, workspace login)
        │ Firestore real-time listeners (multi-tenant orgs)
        ▼
Express API (server.ts)  ──►  Gemini (gemini-3.5-flash, server-side)
  • /api/ai/*                 • structured JSON + deterministic fallback
  • /api/managerkey/*         • server-held challenges, cooldowns, idempotency
  • /api/attendance/*         • server-authoritative geofence (Haversine)
  • /api/invites/*            • single-use hashed invite tokens
  • /api/health
        │
        ▼
Firebase Hosting (dist) + Cloud Run (crewos-api, us-central1)
```

- **Frontend:** React 19, React Router v7, Tailwind v4, Radix primitives,
  Recharts, TanStack Query, Zustand for local UI state.
- **Backend:** Express 5 on Cloud Run, `firebase-admin` for server-side auth and
  Firestore access, `@google/genai` for Gemini.
- **Data:** Firestore, tenant-scoped under `orgs/{orgId}/...` with security
  rules. ManagerKey challenges live in server-only collections the client
  cannot read or write.
- **Hosting:** Vite build to Firebase Hosting; `/api/**` rewrites to Cloud Run.
- **Platforms:** the same build runs on the web, and is packaged for Android
  (Capacitor) and desktop (Electron).

## Security and privacy

- **Multi-tenant isolation:** Firestore rules deny cross-tenant reads and
  writes; direct-channel messages and private leave reasons are restricted to
  their members.
- **Server-authoritative geofence:** distance, accuracy, and freshness are
  validated on the server; stale or low-accuracy readings are rejected.
- **ManagerKey hardening:** server-held challenges, 60-second expiry, single
  use, lockout after three failed attempts, idempotency keys, and no client
  access to the vault.
- **API boundary:** protected endpoints require a verified Firebase bearer
  token, reject forged tokens, and reject oversized payloads.
- **No background tracking:** location is read once, at check-in, and attached
  to that event only.

## Testing

```bash
npm test            # unit + security tests
npm run test:rules  # Firestore rules against the emulator
```

The suite covers Haversine geofence math and denials (stale, low-accuracy,
out-of-range), supervisor-approved off-site attestations, the full ManagerKey
happy path plus PIN reuse, expiry, lockout, forged binding, and
reassigned-manager cases, leave duration/overlap/coverage conflicts,
invite-token hashing, API auth and payload limits, and cross-tenant Firestore
isolation.

## Local setup

```bash
npm install
cp .env.example .env   # fill in Firebase + GEMINI_API_KEY
npm run dev            # Vite + Express on http://localhost:3000
npm run build          # production build to dist/
```

Without `GEMINI_API_KEY`, the AI endpoints return the deterministic fallback,
so the app still runs end to end.

## What is real vs seeded demo data

| Capability | Status |
| --- | --- |
| Auth, multi-tenant Firestore, real-time sync | **Real** (Firebase) |
| ManagerKey issue / verify, geofence verification, invites | **Real** (server + `firebase-admin`) |
| AI briefs, Q&A, chat-to-task, comms, knowledge | **Real** Gemini with deterministic fallback |
| Audit trail, approvals, leave math, analytics | **Real** (Firestore-backed) |
| The demo org's people, shifts, and history | **Seeded demo data** for a populated first run |

`src/lib/mockApi.ts` is legacy from an early client-only prototype and is not
imported by the running app.

## Project structure

```
src/
  pages/            route screens (landing, employee, manager, admin)
  components/       UI, product cards, panels
  context/          CrewOSContext: auth, Firestore subscriptions, actions
  server/           server-side auth, ManagerKey vault, Firebase admin
  lib/              firebase client, geofence math, types, utils
server.ts           Express API (AI, ManagerKey, geofence, invites, health)
tests/              API, security, and rules tests
```

## Team Members & Roles

- **Manaal Pervaiz** (@manaal6) — Team Leader, Frontend Architecture, Backend Security Improvements, Deep Testing, Demo Production & Submission Lead
- **Pratyush** (@glixzytechmain) — Backend Systems, Express API & Cybersecurity
- **Ashrika Ghimire** (@ashrikaalr) — Demo Walkthrough & Presentation Support

Third-party libraries are listed in `package.json`.

## License

MIT. See `LICENSE` if present; otherwise treat as MIT for evaluation.
