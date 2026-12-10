import crypto from 'node:crypto';
import type { GeofenceZone } from '../types/crewos';
import { evaluateGeofenceObservation, MAX_LOCATION_AGE_MS, type LocationObservation } from '../lib/geofence';
import { getAdminFirestore } from './firebaseAdmin';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getServerSecret(): string {
  const configured = process.env.MANAGERKEY_SECRET || process.env.CREWOS_SERVER_SECRET;
  return configured && configured.length >= 16
    ? configured
    : EPHEMERAL_FALLBACK_SECRET;
}

export interface GeofenceAttestationPayload {
  uid: string;
  orgId: string;
  employeeId: string;
  workspaceId: string;
  matchedZoneId: string;
  matchedZoneName: string;
  distanceMeters: number;
  accuracyMeters: number;
  issuedAtMs: number;
  expiresAtMs: number;
  offsite?: boolean;
}

export interface VaultChallenge {
  challengeId: string;
  orgId: string;
  employeeId: string;
  workspaceId: string;
  shiftId: string;
  intent: 'clock_in' | 'clock_out';
  primaryManagerId: string;
  backupManagerIds: string[];
  matchedZoneId: string;
  matchedZoneName: string;
  distanceMeters: number;
  accuracyMeters: number;
  idempotencyKey: string;
  status: 'pending' | 'pin_issued' | 'verified' | 'expired' | 'locked';
  pinHash: string | null;
  pinIssuedByManagerId: string | null;
  pinIssuedAtMs: number | null;
  pinExpiresAtMs: number | null;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  createdAtMs: number;
  offsite?: boolean;
}

export class ManagerKeyVault {
  private challenges = new Map<string, VaultChallenge>();
  private idempotencyIndex = new Map<string, string>();
  private employeeCooldownUntil = new Map<string, number>();

  static PIN_TTL_MS = 60_000;
  static MAX_ATTEMPTS = 5;
  static LOCKOUT_COOLDOWN_MS = 30_000;
  static ATTESTATION_TTL_MS = 120_000;
  static MAX_CACHED_CHALLENGES = 5_000;
  static CHALLENGE_RETENTION_MS = 10 * 60_000;

  private pruneMemory(nowMs: number) {
    if (this.challenges.size > 1_000) {
      for (const [id, ch] of this.challenges) {
        if (ch.consumed || nowMs - ch.createdAtMs > ManagerKeyVault.CHALLENGE_RETENTION_MS) {
          this.challenges.delete(id);
        }
      }
      while (this.challenges.size > ManagerKeyVault.MAX_CACHED_CHALLENGES) {
        const oldest = this.challenges.keys().next().value;
        if (!oldest) break;
        this.challenges.delete(oldest);
      }
    }
    if (this.idempotencyIndex.size > ManagerKeyVault.MAX_CACHED_CHALLENGES) {
      for (const [k, cid] of this.idempotencyIndex) {
        if (!this.challenges.has(cid)) this.idempotencyIndex.delete(k);
      }
      while (this.idempotencyIndex.size > ManagerKeyVault.MAX_CACHED_CHALLENGES) {
        const oldest = this.idempotencyIndex.keys().next().value;
        if (!oldest) break;
        this.idempotencyIndex.delete(oldest);
      }
    }
    if (this.employeeCooldownUntil.size > 1_000) {
      for (const [k, until] of this.employeeCooldownUntil) {
        if (nowMs >= until) this.employeeCooldownUntil.delete(k);
      }
    }
  }

  signGeofenceAttestation(payload: Omit<GeofenceAttestationPayload, 'issuedAtMs' | 'expiresAtMs'>, nowMs = Date.now()): string {
    const full: GeofenceAttestationPayload = {
      ...payload,
      issuedAtMs: nowMs,
      expiresAtMs: nowMs + ManagerKeyVault.ATTESTATION_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', getServerSecret())
      .update(`geofence:${encoded}`)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyGeofenceAttestation(token: string, nowMs = Date.now()): { valid: true; payload: GeofenceAttestationPayload } | { valid: false; reason: string } {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false, reason: 'Missing or malformed geofence attestation token.' };
    }
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) {
      return { valid: false, reason: 'Invalid geofence attestation signature format.' };
    }
    const expectedSig = crypto
      .createHmac('sha256', getServerSecret())
      .update(`geofence:${encoded}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'Geofence attestation signature verification failed.' };
    }
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as GeofenceAttestationPayload;
      if (nowMs > payload.expiresAtMs) {
        return { valid: false, reason: 'Geofence verification expired. Capture a fresh location reading.' };
      }
      return { valid: true, payload };
    } catch {
      return { valid: false, reason: 'Corrupted geofence attestation payload.' };
    }
  }

  verifyLocationAndSign(params: {
    uid: string;
    orgId: string;
    employeeId: string;
    workspaceId: string;
    assignedWorkspaceIds: string[];
    zones: GeofenceZone[];
    observation: LocationObservation;
    nowMs?: number;
    requestOffsite?: boolean;
  }) {
    const nowMs = params.nowMs ?? Date.now();
    if (!params.assignedWorkspaceIds.includes(params.workspaceId)) {
      return {
        allowed: false as const,
        code: 'WRONG_WORKSPACE' as const,
        distanceMeters: 0,
        matchedZone: null,
        reason: 'Employee is not assigned to this workspace.',
        attestationToken: null,
        offsite: false,
      };
    }

    const geo = evaluateGeofenceObservation(params.observation, params.zones, nowMs);
    if (!geo.valid || !geo.inside || !geo.matchedZone) {
      // Off-site check-in: when the employee explicitly requests it, issue an
      // attestation that records the real distance/accuracy and routes the
      // request to a supervisor. The supervisor must still approve by issuing a
      // single-use ManagerKey PIN before any attendance is recorded.
      if (params.requestOffsite) {
        const activeZones = params.zones.filter((z) => z.active && z.radiusMeters > 0);
        const offsiteDistance = Number.isFinite(geo.distanceMeters) ? Math.round(geo.distanceMeters) : 0;
        const referenceZone: GeofenceZone = {
          id: geo.matchedZone?.id ?? activeZones[0]?.id ?? 'offsite',
          name: geo.matchedZone?.name ?? activeZones[0]?.name ?? 'Off-site location',
          shape: 'circle',
          centerLat: geo.matchedZone?.centerLat ?? activeZones[0]?.centerLat ?? params.observation.lat,
          centerLng: geo.matchedZone?.centerLng ?? activeZones[0]?.centerLng ?? params.observation.lng,
          radiusMeters: geo.matchedZone?.radiusMeters ?? activeZones[0]?.radiusMeters ?? 0,
          active: true,
        };
        const attestationToken = this.signGeofenceAttestation(
          {
            uid: params.uid,
            orgId: params.orgId,
            employeeId: params.employeeId,
            workspaceId: params.workspaceId,
            matchedZoneId: referenceZone.id,
            matchedZoneName: referenceZone.name,
            distanceMeters: offsiteDistance,
            accuracyMeters: Math.max(1, Math.round(params.observation.accuracyMeters || 0)),
            offsite: true,
          },
          nowMs
        );
        return {
          allowed: true as const,
          code: 'OFFSITE_APPROVAL_REQUIRED' as const,
          distanceMeters: offsiteDistance,
          matchedZone: referenceZone,
          reason: 'Off-site check-in requested. Your supervisor must approve by issuing a ManagerKey PIN.',
          attestationToken,
          offsite: true,
        };
      }
      return {
        allowed: false as const,
        code: geo.code,
        distanceMeters: geo.distanceMeters,
        matchedZone: null,
        reason: geo.reason,
        attestationToken: null,
        offsite: false,
      };
    }

    const attestationToken = this.signGeofenceAttestation(
      {
        uid: params.uid,
        orgId: params.orgId,
        employeeId: params.employeeId,
        workspaceId: params.workspaceId,
        matchedZoneId: geo.matchedZone.id,
        matchedZoneName: geo.matchedZone.name,
        distanceMeters: geo.distanceMeters,
        accuracyMeters: Math.round(params.observation.accuracyMeters),
        offsite: false,
      },
      nowMs
    );

    return {
      allowed: true as const,
      code: geo.code,
      distanceMeters: geo.distanceMeters,
      matchedZone: geo.matchedZone,
      reason: geo.reason,
      attestationToken,
      offsite: false,
    };
  }

  createChallenge(params: {
    uid: string;
    orgId: string;
    employeeId: string;
    workspaceId: string;
    shiftId?: string;
    intent: 'clock_in' | 'clock_out';
    primaryManagerId: string;
    backupManagerIds: string[];
    attestationToken: string;
    idempotencyKey: string;
    nowMs?: number;
  }): { ok: true; challenge: VaultChallenge; deduplicated: boolean } | { ok: false; code: string; error: string } {
    const nowMs = params.nowMs ?? Date.now();
    this.pruneMemory(nowMs);

    // Cooldown check
    const cooldownKey = `${params.orgId}:${params.employeeId}`;
    const cooldownUntil = this.employeeCooldownUntil.get(cooldownKey) ?? 0;
    if (nowMs < cooldownUntil) {
      const waitSec = Math.ceil((cooldownUntil - nowMs) / 1000);
      return {
        ok: false,
        code: 'COOLDOWN_ACTIVE',
        error: `Too many failed attempts. Please wait ${waitSec}s before requesting a new ManagerKey.`,
      };
    }

    // Idempotency deduplication
    const idemFullKey = `${params.orgId}:${params.employeeId}:${params.idempotencyKey}`;
    const existingId = this.idempotencyIndex.get(idemFullKey);
    if (existingId) {
      const existing = this.challenges.get(existingId);
      if (existing && !existing.consumed) {
        return { ok: true, challenge: existing, deduplicated: true };
      }
    }

    // Verify signed geofence attestation
    const att = this.verifyGeofenceAttestation(params.attestationToken, nowMs);
    if (!att.valid) {
      return { ok: false, code: 'INVALID_ATTESTATION', error: att.reason };
    }
    if (
      att.payload.orgId !== params.orgId ||
      att.payload.employeeId !== params.employeeId ||
      att.payload.workspaceId !== params.workspaceId
    ) {
      return {
        ok: false,
        code: 'FORGED_BINDING',
        error: 'Geofence attestation does not match the submitted employee, workspace, or organization.',
      };
    }

    const challengeId = `mk_${crypto.randomBytes(8).toString('hex')}`;
    const challenge: VaultChallenge = {
      challengeId,
      orgId: params.orgId,
      employeeId: params.employeeId,
      workspaceId: params.workspaceId,
      shiftId: params.shiftId ?? '',
      intent: params.intent,
      primaryManagerId: params.primaryManagerId,
      backupManagerIds: params.backupManagerIds,
      matchedZoneId: att.payload.matchedZoneId,
      matchedZoneName: att.payload.matchedZoneName,
      distanceMeters: att.payload.distanceMeters,
      accuracyMeters: att.payload.accuracyMeters,
      idempotencyKey: params.idempotencyKey,
      status: 'pending',
      pinHash: null,
      pinIssuedByManagerId: null,
      pinIssuedAtMs: null,
      pinExpiresAtMs: null,
      attempts: 0,
      maxAttempts: ManagerKeyVault.MAX_ATTEMPTS,
      consumed: false,
      createdAtMs: nowMs,
      offsite: att.payload.offsite === true,
    };

    this.challenges.set(challengeId, challenge);
    this.idempotencyIndex.set(idemFullKey, challengeId);
    return { ok: true, challenge, deduplicated: false };
  }

  private hashPin(pin: string, challenge: VaultChallenge): string {
    return crypto
      .createHmac('sha256', getServerSecret())
      .update(`pin:${challenge.orgId}:${challenge.challengeId}:${challenge.employeeId}:${challenge.workspaceId}:${pin}`)
      .digest('hex');
  }

  /**
   * Issues a cryptographically random 6-digit PIN visible ONLY in this authenticated manager response.
   * Revalidates current assignment so reassigned or unauthorized managers are denied.
   */
  issuePinForManager(params: {
    challengeId: string;
    orgId: string;
    actingManagerId: string;
    currentEligibleManagerIds: string[];
    nowMs?: number;
  }):
    | { ok: true; pin: string; expiresAtIso: string; ttlSeconds: number; challengeId: string }
    | { ok: false; statusCode: number; code: string; error: string } {
    const nowMs = params.nowMs ?? Date.now();
    const challenge = this.challenges.get(params.challengeId);
    if (!challenge || challenge.orgId !== params.orgId) {
      return { ok: false, statusCode: 404, code: 'CHALLENGE_NOT_FOUND', error: 'Attendance challenge not found.' };
    }
    if (challenge.consumed || challenge.status === 'verified') {
      return { ok: false, statusCode: 409, code: 'CHALLENGE_ALREADY_USED', error: 'This attendance challenge has already been verified.' };
    }
    if (challenge.status === 'locked') {
      return { ok: false, statusCode: 423, code: 'CHALLENGE_LOCKED', error: 'Challenge is locked after repeated failed attempts.' };
    }

    const isBoundManager =
      challenge.primaryManagerId === params.actingManagerId ||
      challenge.backupManagerIds.includes(params.actingManagerId);
    const isStillAssigned = params.currentEligibleManagerIds.includes(params.actingManagerId);

    if (!isBoundManager || !isStillAssigned) {
      return {
        ok: false,
        statusCode: 403,
        code: 'UNAUTHORIZED_MANAGER',
        error: 'You are not an active assigned primary or backup supervisor for this employee and workspace.',
      };
    }

    const pin = String(crypto.randomInt(100000, 1000000));
    challenge.pinHash = this.hashPin(pin, challenge);
    challenge.pinIssuedByManagerId = params.actingManagerId;
    challenge.pinIssuedAtMs = nowMs;
    challenge.pinExpiresAtMs = nowMs + ManagerKeyVault.PIN_TTL_MS;
    challenge.status = 'pin_issued';

    return {
      ok: true,
      pin,
      expiresAtIso: new Date(challenge.pinExpiresAtMs).toISOString(),
      ttlSeconds: Math.round(ManagerKeyVault.PIN_TTL_MS / 1000),
      challengeId: challenge.challengeId,
    };
  }

  /**
   * Atomically verifies and consumes the single-use 6-digit ManagerKey PIN.
   */
  verifyEmployeePin(params: {
    challengeId: string;
    orgId: string;
    employeeId: string;
    workspaceId: string;
    uid: string;
    attestationToken: string;
    pin: string;
    nowMs?: number;
  }):
    | {
        ok: true;
        sessionId: string;
        serverTimestampIso: string;
        verifiedByManagerId: string;
        matchedZoneId: string;
        matchedZoneName: string;
        distanceMeters: number;
        accuracyMeters: number;
        offsite: boolean;
      }
    | { ok: false; statusCode: number; code: string; error: string; attemptsRemaining?: number } {
    const nowMs = params.nowMs ?? Date.now();
    const challenge = this.challenges.get(params.challengeId);

    if (!challenge || challenge.orgId !== params.orgId) {
      return { ok: false, statusCode: 404, code: 'CHALLENGE_NOT_FOUND', error: 'Attendance challenge not found.' };
    }
    if (challenge.employeeId !== params.employeeId || challenge.workspaceId !== params.workspaceId) {
      return { ok: false, statusCode: 403, code: 'FORGED_BINDING', error: 'Challenge does not belong to this employee or workspace.' };
    }
    if (challenge.consumed || challenge.status === 'verified') {
      return { ok: false, statusCode: 409, code: 'CHALLENGE_ALREADY_USED', error: 'This ManagerKey PIN has already been used.' };
    }
    if (challenge.status === 'locked' || challenge.attempts >= challenge.maxAttempts) {
      challenge.status = 'locked';
      return { ok: false, statusCode: 429, code: 'ATTEMPTS_EXHAUSTED', error: 'Maximum PIN attempts reached. Request a new check-in after cooldown.', attemptsRemaining: 0 };
    }
    if (!challenge.pinHash || !challenge.pinExpiresAtMs) {
      return { ok: false, statusCode: 400, code: 'PIN_NOT_ISSUED', error: 'Your supervisor has not opened and issued the PIN yet.' };
    }
    if (nowMs > challenge.pinExpiresAtMs) {
      challenge.status = 'expired';
      challenge.pinHash = null;
      return { ok: false, statusCode: 410, code: 'PIN_EXPIRED', error: 'ManagerKey PIN expired (60s limit). Ask your supervisor to issue a fresh PIN.' };
    }

    // Re-verify a fresh, server-signed location attestation at the moment the PIN
    // is submitted. This closes the stale-challenge bypass where a request created
    // earlier (from a different location) could be completed later from anywhere.
    const freshAttestation = this.verifyGeofenceAttestation(String(params.attestationToken || ''), nowMs);
    if (!freshAttestation.valid) {
      return {
        ok: false,
        statusCode: 400,
        code: 'LOCATION_REQUIRED',
        error: `Fresh location verification required: ${freshAttestation.reason}`,
      };
    }
    const freshLocation = freshAttestation.payload;
    if (
      freshLocation.uid !== params.uid ||
      freshLocation.orgId !== challenge.orgId ||
      freshLocation.employeeId !== challenge.employeeId ||
      freshLocation.workspaceId !== challenge.workspaceId
    ) {
      return {
        ok: false,
        statusCode: 403,
        code: 'FORGED_BINDING',
        error: 'Location attestation does not match this employee, workspace, or organization.',
      };
    }
    if (nowMs - freshLocation.issuedAtMs > MAX_LOCATION_AGE_MS) {
      return {
        ok: false,
        statusCode: 400,
        code: 'STALE_LOCATION',
        error: 'Location reading is stale. Capture a fresh location and try again.',
      };
    }
    if ((freshLocation.offsite === true) !== (challenge.offsite === true)) {
      return {
        ok: false,
        statusCode: 409,
        code: 'OFFSITE_MISMATCH',
        error: 'Check-in mode changed since your request was approved. Ask your supervisor to issue a fresh PIN.',
      };
    }

    // Adopt the freshly verified location so the recorded session distance and
    // accuracy reflect this exact moment, not the original request.
    challenge.distanceMeters = freshLocation.distanceMeters;
    challenge.accuracyMeters = freshLocation.accuracyMeters;
    challenge.matchedZoneId = freshLocation.matchedZoneId;
    challenge.matchedZoneName = freshLocation.matchedZoneName;
    challenge.offsite = freshLocation.offsite === true;

    const sanitizedPin = String(params.pin || '').trim();
    if (!/^\d{6}$/.test(sanitizedPin)) {
      return { ok: false, statusCode: 400, code: 'INVALID_PIN_FORMAT', error: 'Enter a valid 6-digit ManagerKey PIN.' };
    }

    const candidateHash = this.hashPin(sanitizedPin, challenge);
    const match = crypto.timingSafeEqual(Buffer.from(candidateHash, 'hex'), Buffer.from(challenge.pinHash, 'hex'));

    if (!match) {
      challenge.attempts += 1;
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      if (remaining === 0) {
        challenge.status = 'locked';
        challenge.pinHash = null;
        this.employeeCooldownUntil.set(`${challenge.orgId}:${challenge.employeeId}`, nowMs + ManagerKeyVault.LOCKOUT_COOLDOWN_MS);
        return {
          ok: false,
          statusCode: 429,
          code: 'ATTEMPTS_EXHAUSTED',
          error: 'Incorrect PIN. Maximum attempts reached — challenge locked for 30 seconds.',
          attemptsRemaining: 0,
        };
      }
      return {
        ok: false,
        statusCode: 401,
        code: 'WRONG_PIN',
        error: `Incorrect ManagerKey PIN. ${remaining} attempt(s) remaining.`,
        attemptsRemaining: remaining,
      };
    }

    // Atomic single-use consumption
    challenge.consumed = true;
    challenge.status = 'verified';
    challenge.pinHash = null;

    return {
      ok: true,
      sessionId: `att_${crypto.randomBytes(6).toString('hex')}`,
      serverTimestampIso: new Date(nowMs).toISOString(),
      verifiedByManagerId: challenge.pinIssuedByManagerId ?? challenge.primaryManagerId,
      matchedZoneId: challenge.matchedZoneId,
      matchedZoneName: challenge.matchedZoneName,
      distanceMeters: challenge.distanceMeters,
      accuracyMeters: challenge.accuracyMeters,
      offsite: challenge.offsite === true,
    };
  }

  hashInviteToken(rawToken: string): string {
    return crypto.createHash('sha256').update(`crewos_invite:${rawToken}`).digest('hex');
  }

  generateInviteToken(): { rawToken: string; tokenHash: string } {
    const rawToken = crypto.randomBytes(24).toString('base64url');
    return { rawToken, tokenHash: this.hashInviteToken(rawToken) };
  }

  private async hydrateChallenge(challengeId: string): Promise<void> {
    if (this.challenges.has(challengeId)) return;
    const db = getAdminFirestore();
    if (!db) return;
    const snap = await db.doc(`server_managerkey_challenges/${challengeId}`).get();
    if (snap.exists) {
      this.challenges.set(challengeId, snap.data() as VaultChallenge);
    }
  }

  private async persistChallenge(challenge: VaultChallenge): Promise<void> {
    const db = getAdminFirestore();
    if (!db) return;
    await db.doc(`server_managerkey_challenges/${challenge.challengeId}`).set(challenge);
  }

  async createChallengePersisted(params: Parameters<ManagerKeyVault['createChallenge']>[0]) {
    const db = getAdminFirestore();
    const idemDocKey = `${params.orgId}:${params.employeeId}:${params.idempotencyKey}`.replace(/[^a-zA-Z0-9:_-]/g, '_');
    const cooldownKey = `${params.orgId}:${params.employeeId}`.replace(/[^a-zA-Z0-9:_-]/g, '_');

    if (db) {
      if (!this.idempotencyIndex.has(idemDocKey)) {
        const idemSnap = await db.doc(`server_managerkey_idempotency/${idemDocKey}`).get();
        if (idemSnap.exists) {
          const cid = String((idemSnap.data() as { challengeId?: string }).challengeId ?? '');
          if (cid) {
            this.idempotencyIndex.set(`${params.orgId}:${params.employeeId}:${params.idempotencyKey}`, cid);
            await this.hydrateChallenge(cid);
          }
        }
      }
      const cdSnap = await db.doc(`server_managerkey_cooldowns/${cooldownKey}`).get();
      if (cdSnap.exists) {
        const until = Number((cdSnap.data() as { untilMs?: number }).untilMs ?? 0);
        this.employeeCooldownUntil.set(`${params.orgId}:${params.employeeId}`, until);
      }
    }

    const res = this.createChallenge(params);
    if (res.ok && db) {
      await this.persistChallenge(res.challenge);
      if (!res.deduplicated) {
        await db.doc(`server_managerkey_idempotency/${idemDocKey}`).set({ challengeId: res.challenge.challengeId });
      }
    }
    return res;
  }

  async issuePinForManagerPersisted(params: Parameters<ManagerKeyVault['issuePinForManager']>[0]) {
    await this.hydrateChallenge(params.challengeId);
    const res = this.issuePinForManager(params);
    const ch = this.challenges.get(params.challengeId);
    if (ch) {
      await this.persistChallenge(ch);
    }
    return res;
  }

  async verifyEmployeePinPersisted(params: Parameters<ManagerKeyVault['verifyEmployeePin']>[0]) {
    await this.hydrateChallenge(params.challengeId);
    const res = this.verifyEmployeePin(params);
    const ch = this.challenges.get(params.challengeId);
    if (ch) {
      await this.persistChallenge(ch);
    }
    const db = getAdminFirestore();
    if (db) {
      const memCooldown = this.employeeCooldownUntil.get(`${params.orgId}:${params.employeeId}`);
      if (memCooldown) {
        const cooldownKey = `${params.orgId}:${params.employeeId}`.replace(/[^a-zA-Z0-9:_-]/g, '_');
        await db.doc(`server_managerkey_cooldowns/${cooldownKey}`).set({ untilMs: memCooldown });
      }
    }
    return res;
  }
}

export const sharedManagerKeyVault = new ManagerKeyVault();
