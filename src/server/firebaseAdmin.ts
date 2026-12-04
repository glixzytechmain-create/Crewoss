import { applicationDefault, cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';
import type { MemberPermission, OrgMember } from '../types/crewos';

let cachedDb: Firestore | null | undefined;

function loadAppletConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const p = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  } catch {
    // ignore
  }
  return {};
}

export function getAdminFirestore(): Firestore | null {
  if (cachedDb !== undefined) return cachedDb;
  if (process.env.VITEST === 'true') {
    cachedDb = null;
    return null;
  }

  try {
    const cfg = loadAppletConfig();
    const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || cfg.projectId;
    const databaseId = process.env.FIRESTORE_DATABASE_ID || cfg.firestoreDatabaseId || '(default)';

    let app: App;
    if (getApps().length > 0) {
      app = getApps()[0];
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      app = initializeApp({ credential: cert(parsed), projectId });
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
      app = initializeApp({ credential: applicationDefault(), projectId });
    } else {
      cachedDb = null;
      return null;
    }

    cachedDb = databaseId === '(default)' ? getFirestore(app) : getFirestore(app, databaseId);
    return cachedDb;
  } catch (err) {
    console.warn('Firebase Admin SDK unavailable, using fallback mode:', err instanceof Error ? err.message : err);
    cachedDb = null;
    return null;
  }
}

export interface VerifiedMemberScope {
  member: OrgMember;
  isAdmin: boolean;
  hasPerk: (perk: MemberPermission) => boolean;
}

export async function verifyOrgMemberScope(uid: string, orgId: string): Promise<VerifiedMemberScope | null> {
  const db = getAdminFirestore();
  if (!db) return null;

  const linkSnap = await db.doc(`orgs/${orgId}/userLinks/${uid}`).get();
  if (!linkSnap.exists) return null;
  const linkData = linkSnap.data() as { memberId?: string; status?: string };
  if (linkData.status !== 'active' || !linkData.memberId) return null;

  const memSnap = await db.doc(`orgs/${orgId}/members/${linkData.memberId}`).get();
  if (!memSnap.exists) return null;
  const member = { id: memSnap.id, ...(memSnap.data() as Omit<OrgMember, 'id'>) };
  if (member.status !== 'active') return null;

  const isAdmin = member.role === 'owner' || member.role === 'admin';
  const hasPerk = (perk: MemberPermission) => isAdmin || (member.permissions ?? []).includes(perk);
  return { member, isAdmin, hasPerk };
}

export async function resolveActiveOrgScope(
  uid: string,
  requestedOrgId?: string,
): Promise<{ orgId: string; scope: VerifiedMemberScope } | null> {
  const db = getAdminFirestore();
  if (!db) return null;

  let orgId = requestedOrgId?.trim() || '';
  if (!orgId) {
    const userSnap = await db.doc(`users/${uid}`).get();
    if (!userSnap.exists) return null;
    const data = userSnap.data() as { activeOrgId?: string; orgIds?: string[] };
    orgId = data.activeOrgId || data.orgIds?.[0] || '';
  }
  if (!orgId) return null;

  const scope = await verifyOrgMemberScope(uid, orgId);
  if (!scope) return null;
  return { orgId, scope };
}

export async function fetchScopedAiEvidence(uid: string, orgId: string) {
  const db = getAdminFirestore();
  if (!db) return null;
  const scope = await verifyOrgMemberScope(uid, orgId);
  if (!scope) throw new Error('FORBIDDEN_ORG_ACCESS');

  const { member, isAdmin, hasPerk } = scope;
  const canSeeOrgWide = isAdmin;
  const allowedWs = new Set(member.workspaceIds ?? []);
  const filterByWs = <T extends { workspaceId?: string }>(items: T[]): T[] => {
    if (canSeeOrgWide) return items;
    if (allowedWs.size === 0) return [];
    return items.filter((i) => !i.workspaceId || allowedWs.has(i.workspaceId));
  };

  const [membersSnap, shiftsSnap, sessionsSnap, leaveSnap, tasksSnap, wsSnap, resSnap] = await Promise.all([
    db.collection(`orgs/${orgId}/members`).limit(100).get(),
    db.collection(`orgs/${orgId}/shifts`).limit(100).get(),
    db.collection(`orgs/${orgId}/attendanceSessions`).limit(100).get(),
    db.collection(`orgs/${orgId}/leaveRequests`).limit(100).get(),
    db.collection(`orgs/${orgId}/tasks`).limit(100).get(),
    db.collection(`orgs/${orgId}/workspaces`).limit(50).get(),
    db.collection(`orgs/${orgId}/resources`).limit(100).get(),
  ]);

  const mapDocs = (snap: FirebaseFirestore.QuerySnapshot): Array<Record<string, unknown> & { id: string; workspaceId?: string }> =>
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));

  const allMembers = mapDocs(membersSnap);
  const allShifts = mapDocs(shiftsSnap);
  const allSessions = mapDocs(sessionsSnap);
  const allLeave = mapDocs(leaveSnap);
  const allTasks = mapDocs(tasksSnap);
  const allWs = mapDocs(wsSnap);
  const allResources = mapDocs(resSnap);

  const isManagerOrAdmin = isAdmin || hasPerk('manage_shifts') || hasPerk('approve_leave') || hasPerk('use_copilot');

  return {
    scope,
    members: isManagerOrAdmin ? allMembers : allMembers.filter((m) => m.id === member.id),
    shifts: isManagerOrAdmin ? filterByWs(allShifts) : allShifts.filter((s) => s.assignedMemberId === member.id),
    attendanceSessions: isManagerOrAdmin
      ? filterByWs(allSessions)
      : allSessions.filter((s) => s.employeeId === member.id),
    leaveRequests: isManagerOrAdmin ? allLeave : allLeave.filter((l) => l.employeeId === member.id),
    tasks: isManagerOrAdmin ? filterByWs(allTasks) : allTasks.filter((t) => t.assigneeMemberId === member.id),
    workspaces: allWs,
    resources: allResources.filter((r) => r.active !== false),
  };
}
