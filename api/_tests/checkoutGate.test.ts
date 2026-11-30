/**
 * Pro が「準備中」のあいだは、/api/checkout を直接呼んでも Stripe に到達しないこと。
 * Stripe と Supabase はモック（ネットワークには出ない）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const getStripe = vi.fn();
const getAuthenticatedUser = vi.fn();

vi.mock('../_lib.js', async (orig) => {
  const actual = await orig<typeof import('../_lib')>();
  return { ...actual, getStripe, getAuthenticatedUser, getServiceSupabase: vi.fn() };
});

const { default: handler } = await import('../checkout');

function res() {
  const r = {
    statusCode: 0,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(code: number) {
      r.statusCode = code;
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
    setHeader(k: string, v: string) {
      r.headers[k] = v;
    },
    end() {
      return r;
    },
  };
  return r;
}

describe('/api/checkout while Pro is coming soon', () => {
  afterEach(() => {
    delete process.env.PRO_SALES_OPEN;
    vi.clearAllMocks();
  });

  it('returns 503 and never touches Stripe or auth when PRO_SALES_OPEN is unset', async () => {
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await handler({ method: 'POST', headers: { authorization: 'Bearer x' } } as any, r as any);
    expect(r.statusCode).toBe(503);
    expect(getStripe).not.toHaveBeenCalled();
    expect(getAuthenticatedUser).not.toHaveBeenCalled();
  });

  it('still refuses with any value other than "1"', async () => {
    process.env.PRO_SALES_OPEN = 'true';
    const r = res();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await handler({ method: 'POST', headers: {} } as any, r as any);
    expect(r.statusCode).toBe(503);
    expect(getStripe).not.toHaveBeenCalled();
  });
});
