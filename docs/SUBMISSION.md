# CrewOS — Submission Guide (Devpost / Pitch)

This document contains the complete submission narrative, project description,
AI disclosure, architecture details, and verification links for CrewOS.

---

## 1. Project Title & Tagline
- **Title:** CrewOS
- **Tagline:** Clock-in your crew can’t fake.
- **One-sentence pitch:** CrewOS replaces shared PINs and paper shift sheets
  with a one-time ManagerKey PIN, a geofenced check-in, and a signed audit
  trail, backed by a grounded AI manager copilot.

---

## 2. Try It Out (Links & Demo Credentials)
- **Live App:** https://gen-lang-client-0110886228.web.app/
- **GitHub Repository:** https://github.com/glixzytechmain-create/Crewoss
- **Demo Admin Login:**
  - **Tab:** Admin
  - **Email:** `demo@crewos.app`
  - **Password:** `CrewOSDemo2026!`
  - *Tip:* Once signed in, use the role switcher in the bottom-left sidebar
    (`CREW` / `MANAGER` / `ADMIN`) to explore all three surfaces.

---

## 3. Inspiration & The Problem
Hourly crews (retail, hospitality, field services, logistics) still run on
antiquated systems: a shared PIN taped to the cash register, a paper sheet on the
fridge, and group chats.
- **Buddy punching:** One employee clocks in their late friend.
- **Backdating:** Shift sheets are altered after the fact.
- **No chain of custody:** Nobody can prove who was actually on site when an
  incident or audit happened.

We built CrewOS to give hourly operations the cryptographic certainty and audit
integrity of enterprise software, without adding friction for workers on the
floor.

---

## 4. What It Does
CrewOS provides one source of truth across three tailored surfaces:
1. **Employee Surface (`/app`):** View today's shift, check in using a single-use
   ManagerKey PIN, answer safety pings, request leave, read the schedule, message
   the crew, and pick up available tasks. Works offline and syncs on reconnect.
2. **Manager Surface (`/manager`):** Issue a ManagerKey, watch live crew
   coverage, review approvals, read a grounded AI shift brief, draft tasks from
   chat, and export audit-backed attendance CSVs.
3. **Admin Surface (`/admin`):** Manage organisation structure, people,
   workspaces, geofences, policies, and an immutable audit trail. Live-derived
   org analytics score site readiness in real time.

---

## 5. How We Built It
- **Frontend & Testing/Debugging:** React 19, Vite, Tailwind v4, React Router v7, Radix UI primitives,
  Recharts, TanStack Query, and Zustand. Developed and debugged with assistance from **DeepSeek v4.1 Flash**.
- **Backend & API:** Express 5 running on Google Cloud Run, with `firebase-admin`
  for server-side session verification and Firestore access.
- **Database & Auth:** Firebase Auth (email/password, workspace login) and
  Firestore (multi-tenant orgs under `orgs/{orgId}/...`). Security rules enforce
  cross-tenant isolation and protect the server-only ManagerKey vault.
- **AI Integration:** Google Gemini (`gemini-4-hydrogen`) via `@google/genai`,
  called server-side only with strict JSON schemas and a deterministic fallback
  engine.
- **Cross-Platform:** The same web codebase is packaged for Android via Capacitor
  and desktop via Electron.

---

## 6. AI Disclosure & Real I/O
CrewOS uses Gemini strictly server-side for product intelligence. The model never accesses raw tenant
data directly and never performs state mutations without human confirmation. Additionally, **DeepSeek v4.1 Flash** was utilized for frontend development, testing, and debugging.

### Endpoints & Guardrails
- **`POST /api/ai/shift-brief`**: Synthesises roster, attendance, leave, tasks,
  and geofence denials into a manager brief.
  - *Guardrails:* Structured schema, server-reconciled counts, actions marked
    `requiresConfirmation`.
- **`POST /api/ai/ask-crew`**: Answers operational questions from an allowlist
  of approved intents.
  - *Guardrails:* Fixed intent allowlist, prompt-injection blocklist, no
    free-form SQL or data access.
- **`POST /api/ai/chat-to-task`**: Drafts a task from a chat message.
  - *Guardrails:* Workspace/assignee allowlists, returns a draft only.
- **`POST /api/ai/comms-assist`**: Summarises, rewrites, or translates an
  announcement.
  - *Guardrails:* Returns a draft; human review required before sending.
- **`POST /api/ai/knowledge-ask`**: Answers policy questions with citations.
  - *Guardrails:* ACL-filtered resources, citations required.

### Deterministic Fallback
Every AI endpoint features a deterministic statistics engine. If the Gemini key
is missing or a call fails, the API returns a grounded response with
`mode: "deterministic_fallback"` and an explanatory reason, ensuring 100% uptime
and zero hallucinated numbers.

### Verified Live AI Input/Output Example (`mode: "gemini"`)
- **Input (Shift Brief Request):** Generate brief for Downtown workspace on
  2026-12-06.
- **Output JSON:**
  ```json
  {
    "mode": "gemini",
    "confidence": "high",
    "summary": "Shift brief for Downtown on 2026-12-06: 0 scheduled, 1 checked in, 0 on leave, 0 missing or late, 0 open tasks, and 0 geofence denials.",
    "suggestedActions": [
      {
        "type": "verify_unscheduled",
        "label": "Verify unscheduled check-in (requires human confirmation): Confirm with a supervisor why 1 staff member is checked in when 0 are scheduled for Downtown on 2026-12-06.",
        "requiresConfirmation": true
      }
    ]
  }
  ```

---

## 7. Challenges We Ran Into
1. **Server-Authoritative Geofencing:** Client-side GPS is easily spoofed. We
   moved distance, accuracy (must be <100m), and timestamp freshness (<90s) checks
   to the server.
2. **ManagerKey Security:** Ensuring a 60-second code is single-use and cannot be
   replayed or brute-forced required server-held challenge vaults, cooldowns, and
   strict idempotency keys.
3. **AI Determinism:** Hallucinations in shift rostering are unacceptable. We
   enforced structured server-side count reconciliation and deterministic fallbacks
   so the AI only formats and explains verified counts.

---

## 8. Accomplishments We're Proud Of
- Built a multi-tenant workforce OS with zero compromises on security (passed
  rules tests, payload limits, and JWT verification tests).
- Achieved live Gemini integration with robust deterministic fallbacks.
- Designed an editorial print-inspired UI (`Archivo`, `Instrument Serif`,
  `JetBrains Mono`) with 0 layout overflow across 28 routes on both mobile
  (390px) and desktop (1440px).

---

## 9. Team Members & Roles
- **Manaal Pervaiz** (@manaal6) — Frontend Architecture, Testing & Debugging (assisted by **DeepSeek v4.1 Flash**)
- **Pratyush** (@glixzytechmain) — Backend Systems, API & Security
- **Ashrika Ghimire** (@ashrikaalr) — Demo, Walkthrough & Presentation
- **Avash Gupta** (@avashguptanepali) — Demo, Walkthrough & Presentation

---

## 10. What’s Next for CrewOS
- Native push notifications for ManagerKey expiry and safety check-ins.
- Biometric quick-verify for employee clock-in.
- Expanded payroll export integrations (ADP, Gusto).

---

## 11. Built With
- **Languages & Frameworks:** TypeScript, React 19, Vite, Tailwind v4, Express 5
- **Cloud & Database:** Firebase Auth, Firestore, Google Cloud Run, Firebase Hosting
- **AI & Models:** Google Gemini (`gemini-4-hydrogen`) for product intelligence, **DeepSeek v4.1 Flash** for frontend development, testing, and debugging.
- **UI & Libraries:** Radix UI, Recharts, TanStack Query, Zustand, Lucide Icons,
  Capacitor, Electron
