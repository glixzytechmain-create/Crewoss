# CrewOS — Architecture & AI Integration

## 1. System Overview
CrewOS is structured as a multi-tenant enterprise workforce operating system with strict server-authoritative security boundaries.

```
React 19 + Vite + Tailwind v4 (lazy routes)
  /            Landing
  /app/*       Employee Surface
  /manager/*   Manager Surface
  /admin/*     Admin Surface
        │
        │ Firebase Auth (email/password, workspace login)
        │ Firestore real-time listeners (multi-tenant orgs)
        ▼
Express API (server.ts on Cloud Run)
  • /api/ai/*                 • Gemini (gemini-4-hydrogen) + deterministic fallback
  • /api/managerkey/*         • Server-held challenges, cooldowns, idempotency
  • /api/attendance/*         • Server-authoritative geofence (Haversine math)
  • /api/invites/*            • Single-use hashed invite tokens
  • /api/health
        │
        ▼
Firebase Hosting (dist) + Cloud Run (crewos-api, us-central1)
```

## 2. AI Architecture (Google Gemini)
- **Product AI (Gemini):** Used server-side (`server.ts`) via `@google/genai` (`gemini-4-hydrogen`). It receives pre-filtered, server-aggregated counts and records (never raw user data dumps), enforces strict JSON schemas, and attaches citations and confidence scores. If Gemini is unavailable, an automatic fallback engine provides a verified statistical brief (`mode: "deterministic_fallback"`).

## 3. Security & Cryptographic Mechanisms
- **ManagerKey Vault:** 60-second expiration, single-use enforcement, lockout after 3 failed attempts, idempotency keys, and server-only storage (inaccessible via client Firestore SDK).
- **Server Geofencing:** Haversine distance calculations, accuracy threshold (<100m), and timestamp freshness (<90s) verified on the server.
- **Multi-Tenant Firestore Rules:** Strict isolation ensuring users can only read/write data within their authorized organization.
