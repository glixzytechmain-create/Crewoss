import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApiApp } from '../server';

let server: Server;
let baseUrl = '';

beforeAll(async () => {
  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Express API Security & Boundary Tests (PRD Section 16)', () => {
  it('GET /api/health returns 200 ok', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.service).toBe('crewos-backend');
  });

  it('rejects unauthenticated requests to all protected endpoints with 401', async () => {
    const protectedEndpoints = [
      '/api/attendance/verify-geofence',
      '/api/managerkey/challenge',
      '/api/managerkey/issue-pin',
      '/api/managerkey/verify-pin',
      '/api/invites/create-token',
      '/api/invites/verify-token',
      '/api/ai/shift-brief',
      '/api/ai/ask-crew',
      '/api/ai/chat-to-task',
      '/api/ai/comms-assist',
      '/api/ai/knowledge-ask',
    ];

    for (const path of protectedEndpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(res.status, `Expected 401 for ${path}`).toBe(401);
    }
  });

  it('rejects forged Bearer tokens with 401', async () => {
    const res = await fetch(`${baseUrl}/api/ai/shift-brief`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer forged.jwt.token',
      },
      body: JSON.stringify({ orgName: 'Test', date: '2026-12-03', evidence: {} }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects oversized JSON payloads exceeding 512kb with 413', async () => {
    const huge = 'x'.repeat(600 * 1024);
    const res = await fetch(`${baseUrl}/api/ai/ask-crew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: huge }),
    });
    expect(res.status).toBe(413);
  });
});
