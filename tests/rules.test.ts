import { afterAll, beforeAll, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const HAS_EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const describeRules = HAS_EMULATOR ? describe : describe.skip;

let testEnv: RulesTestEnvironment;

describeRules('Firestore Security Rules Emulator Matrix (PRD Section 16)', () => {
  beforeAll(async () => {
    const [host, portStr] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: 'crewos-rules-test',
      firestore: {
        rules,
        host,
        port: Number(portStr) || 8080,
      },
    });

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'orgs/org_a/userLinks/uid_emp_a'), {
        orgId: 'org_a',
        memberId: 'mem_emp_a',
        role: 'employee',
        status: 'active',
      });
      await setDoc(doc(db, 'orgs/org_a/members/mem_emp_a'), {
        id: 'mem_emp_a',
        orgId: 'org_a',
        uid: 'uid_emp_a',
        role: 'employee',
        status: 'active',
        workspaceIds: ['ws_1'],
        departmentIds: [],
        teamIds: [],
        chatModerationDepartmentIds: [],
        permissions: [],
      });
      await setDoc(doc(db, 'orgs/org_a/userLinks/uid_peer_a'), {
        orgId: 'org_a',
        memberId: 'mem_peer_a',
        role: 'employee',
        status: 'active',
      });
      await setDoc(doc(db, 'orgs/org_b/members/mem_emp_b'), {
        id: 'mem_emp_b',
        orgId: 'org_b',
        uid: 'uid_emp_b',
        role: 'employee',
        status: 'active',
      });
      await setDoc(doc(db, 'orgs/org_a/channels/dm_other'), {
        id: 'dm_other',
        orgId: 'org_a',
        kind: 'direct',
        memberIds: ['mem_mgr_a', 'mem_peer_a'],
      });
      await setDoc(doc(db, 'orgs/org_a/channels/dm_other/messages/msg_1'), {
        id: 'msg_1',
        orgId: 'org_a',
        channelId: 'dm_other',
        body: 'Private DM message',
      });
      await setDoc(doc(db, 'orgs/org_a/leaveRequests/lr_1'), {
        id: 'lr_1',
        orgId: 'org_a',
        employeeId: 'mem_emp_a',
        employeeName: 'Alex Crew',
        category: 'annual',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        isPartialDay: false,
        daysCount: 2,
        status: 'pending',
        approverMemberId: 'mem_mgr_a',
        hasCoverageConflict: false,
        reviewerComment: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'orgs/org_a/leaveRequests/lr_1/private/note'), {
        orgId: 'org_a',
        employeeId: 'mem_emp_a',
        approverMemberId: 'mem_mgr_a',
        reasonText: 'Confidential medical note',
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'server_managerkey_challenges/ch_1'), {
        challengeId: 'ch_1',
      });
    });
  });

  afterAll(async () => {
    if (testEnv) await testEnv.cleanup();
  });

  it('denies cross-tenant reads from org_a user into org_b', async () => {
    const db = testEnv.authenticatedContext('uid_emp_a').firestore();
    await assertFails(getDoc(doc(db, 'orgs/org_b/members/mem_emp_b')));
  });

  it('denies non-member from reading direct channel messages', async () => {
    const db = testEnv.authenticatedContext('uid_emp_a').firestore();
    await assertFails(getDoc(doc(db, 'orgs/org_a/channels/dm_other/messages/msg_1')));
  });

  it('isolates private leave reasons from peers while allowing owner read', async () => {
    const peerDb = testEnv.authenticatedContext('uid_peer_a').firestore();
    const ownerDb = testEnv.authenticatedContext('uid_emp_a').firestore();
    await assertFails(getDoc(doc(peerDb, 'orgs/org_a/leaveRequests/lr_1/private/note')));
    await assertSucceeds(getDoc(doc(ownerDb, 'orgs/org_a/leaveRequests/lr_1/private/note')));
  });

  it('blocks employee self-approval of leave while allowing self-cancellation', async () => {
    const empDb = testEnv.authenticatedContext('uid_emp_a').firestore();
    await assertFails(
      updateDoc(doc(empDb, 'orgs/org_a/leaveRequests/lr_1'), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      updateDoc(doc(empDb, 'orgs/org_a/leaveRequests/lr_1'), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('denies all client reads and writes to server-only ManagerKey vault collections', async () => {
    const db = testEnv.authenticatedContext('uid_emp_a').firestore();
    await assertFails(getDoc(doc(db, 'server_managerkey_challenges/ch_1')));
    await assertFails(setDoc(doc(db, 'server_managerkey_challenges/ch_2'), { challengeId: 'ch_2' }));
  });
});
