/**
 * 世帯の共有は、サーバーで Pro と確かめられた人だけが招待・参加できること。
 * Supabase はモック（ネットワークには出ない）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const OWNER = '3f2b8c1e-1234-4abc-9def-0123456789ab';
const HH = '7a1d2c3b-1111-4222-8333-444455556666';

let subscription: { plan: string; status: string } | null = null;
const inserts: unknown[] = [];

function table(name: string) {
  const q = {
    select: () => q,
    eq: () => q,
    update: () => q,
    insert: async (row: unknown) => {
      inserts.push({ name, row });
      return { error: null };
    },
    maybeSingle: async () => {
      if (name === 'subscriptions') return { data: subscription, error: null };
      if (name === 'households') return { data: { id: HH, owner_id: OWNER, name: 'h' }, error: null };
      if (name === 'household_invitations')
        return {
          data: { id: 'i', household_id: HH, expires_at: new Date(Date.now() + 864e5).toISOString(), used_at: null },
          error: null,
        };
      return { data: null, error: null };
    },
  };
  return q;
}

vi.mock('../_lib.js', async (orig) => {
  const actual = await orig<typeof import('../_lib')>();
  return {
    ...actual,
    getAuthenticatedUser: async () => ({ id: OWNER }),
    getServiceSupabase: () => ({ from: (n: string) => table(n) }),
  };
});

const { default: invite } = await import('../household/invite');
const { default: accept } = await import('../household/accept');

function res() {
  const r = {
    statusCode: 0,
    body: undefined as unknown,
    status(c: number) {
      r.statusCode = c;
      return r;
    },
    json(b: unknown) {
      r.body = b;
      return r;
    },
    send(b: unknown) {
      r.body = b;
      return r;
    },
    setHeader() {},
    end() {
      return r;
    },
  };
  return r;
}

describe('household sharing requires a server-verified Pro plan', () => {
  afterEach(() => {
    subscription = null;
    inserts.length = 0;
  });

  it('free owner cannot create an invite link', async () => {
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await invite({ method: 'POST', headers: {}, body: { householdId: HH } } as any, r as any);
    expect(r.statusCode).toBe(402);
    expect(inserts).toHaveLength(0);
  });

  it('cancelled Pro (plan pro but status canceled) is treated as free', async () => {
    subscription = { plan: 'pro', status: 'canceled' };
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await invite({ method: 'POST', headers: {}, body: { householdId: HH } } as any, r as any);
    expect(r.statusCode).toBe(402);
  });

  it('an already-issued link cannot be used when the owner is not Pro', async () => {
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await accept({ method: 'POST', headers: {}, body: { token: 'a'.repeat(32) } } as any, r as any);
    expect(r.statusCode).toBe(402);
  });

  it('active Pro owner can still create an invite', async () => {
    subscription = { plan: 'pro', status: 'active' };
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await invite({ method: 'POST', headers: {}, body: { householdId: HH } } as any, r as any);
    expect(r.statusCode).toBe(200);
    expect(inserts).toHaveLength(1);
  });
});
