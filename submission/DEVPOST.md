# CrewOS — AI OpenBuild Devpost Submission

## 1. Project Name
CrewOS

## 2. Tagline
Clock-in your crew can’t fake.

## 3. Description (The Pitch)
Hourly crews (retail, hospitality, field services, logistics) still run on antiquated systems: a shared PIN taped to the cash register, a paper sheet on the fridge, and group chats. Buddy punching, backdated shift sheets, and lack of accountability cost businesses billions.

CrewOS replaces shared PINs and paper shift sheets with:
1. **ManagerKey:** A single-use, 60-second expiring 6-digit cryptographic PIN issued by a supervisor.
2. **Server-Authoritative Geofencing:** Device location read once at check-in and verified against site boundaries with Haversine distance calculations and accuracy/freshness checks.
3. **AI Manager Copilot:** Grounded Google Gemini integration (`gemini-4-hydrogen`) that translates attendance, leave, tasks, and geofence denials into verified manager shift briefs with source citations and suggested actions—backed by a deterministic fallback engine.
4. **Immutable Audit Trail:** Every event, approval, and action is written as a signed, timestamped record.

## 4. Try It Out
- **Live Demo App:** https://gen-lang-client-0110886228.web.app/
- **GitHub Repository:** https://github.com/glixzytechmain-create/Crewoss
- **Demo Admin Credentials:**
  - **Tab:** Admin
  - **Email:** `demo@crewos.app`
  - **Password:** `CrewOSDemo2026!`
  - *Tip:* Use the role switcher in the bottom-left sidebar (`CREW` / `MANAGER` / `ADMIN`) to explore all three surfaces.

## 5. How We Built It (Tech Stack & Architecture)
- **Frontend:** React 19, Vite, Tailwind v4, React Router v7, Radix UI primitives, Recharts, TanStack Query, and Zustand.
- **Backend & API:** Express 5 running on Google Cloud Run, with `firebase-admin` for server-side auth verification and Firestore access.
- **Database & Security:** Multi-tenant Cloud Firestore with tenant isolation under `orgs/{orgId}/...` and server-only ManagerKey vault collections.
- **AI Integration:** Google Gemini (`gemini-4-hydrogen`) via `@google/genai`, running server-side with structured JSON schemas and robust deterministic fallbacks.
- **Cross-Platform:** Packaged for web (Firebase Hosting), Android (Capacitor), and desktop (Electron).

## 6. AI Disclosure & Role
- **Model:** Google Gemini (`gemini-4-hydrogen`)
- **Role:** Generates grounded manager shift briefs, answers scoped crew queries, drafts tasks from chat, and assists with comms and knowledge bases.
- **Guardrails:** Server-side count reconciliation, strict JSON schemas, source citations, and automatic deterministic fallbacks to prevent hallucinations.

## 7. Team Members & Roles
- **Manaal Pervaiz** (@manaal6) — Frontend Architecture, Testing & Debugging
- **Pratyush** (@glixzytechmain) — Backend Systems, API & Security
- **Ashrika Ghimire** (@ashrikaalr) — Demo, Walkthrough & Presentation
- **Avash Gupta** (@avashguptanepali) — Demo, Walkthrough & Presentation

## 8. Limitations & Testing
- **Limitations:** Geofence validation requires GPS permissions and accurate device location data; offline check-ins queue locally and reconcile upon reconnect.
- **Testing:** Comprehensive test suite (`npm test`, `npm run test:rules`) covering Haversine geofence boundary denials (stale, low-accuracy, out-of-range), ManagerKey cryptographic security (expiry, single-use, lockout, idempotency), leave overlap/coverage validation, and cross-tenant Firestore isolation.
