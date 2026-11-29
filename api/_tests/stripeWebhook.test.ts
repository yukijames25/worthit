/**
 * Webhook ハンドラの結合テスト。Stripe SDK の本物の署名検証を使い、
 * Stripe API と Supabase はモックにする（ネットワークには出ない）。
 */
import Stripe from 'stripe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = 'whsec_test_dummy_secret_for_unit_tests';
const USER = '3f2b8c1e-1234-4abc-9def-0123456789ab';

const stripe = new Stripe('sk_test_dummy_not_a_real_key');
const retrieve = vi.fn();
const upsert = vi.fn();

vi.mock('../_lib.js', async (orig) => {
  const actual = await orig<typeof import('../_lib')>();
  return {
    ...actual,
    getStripe: () => ({
      webhooks: stripe.webhooks,
      subscriptions: { retrieve },
    }),
    getServiceSupabase: () => ({
      from: () => ({
        upsert,
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      }),
    }),
  };
});

const { default: handler } = await import('../stripe-webhook');

function req(body: string, headers: Record<string, string>, method = 'POST') {
  return {
    method,
    headers,
    async *[Symbol.asyncIterator]() {
      yield Buffer.from(body);
    },
  };
}

function res() {
  const r = {
    statusCode: 0,
    body: '',
    headers: {} as Record<string, string>,
    status(code: number) {
      r.statusCode = code;
      return r;
    },
    setHeader(k: string, v: string) {
      r.headers[k] = v;
      return r;
    },
    send(b: string) {
      r.body = b;
      return r;
    },
  };
  return r;
}

function signed(payload: object) {
  const body = JSON.stringify(payload);
  const header = stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
  return { body, header };
}

const subEvent = {
  id: 'evt_1',
  object: 'event',
  type: 'customer.subscription.updated',
  data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { user_id: USER } } },
};

describe('POST /api/stripe-webhook', () => {
  beforeEach(() => {
    process.env.STRIPE_WEBHOOK_SECRET = SECRET;
    retrieve.mockResolvedValue({
      id: 'sub_1',
      customer: 'cus_1',
      status: 'active',
      items: { data: [{ current_period_end: 1_800_000_000 }] },
      metadata: { user_id: USER },
    });
    upsert.mockResolvedValue({ error: null });
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('正しい署名なら 200 で、取り直した状態を upsert する', async () => {
    const { body, header } = signed(subEvent);
    const r = res();
    await handler(req(body, { 'stripe-signature': header }) as never, r as never);
    expect(r.statusCode).toBe(200);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: USER, plan: 'pro', status: 'active' });
  });

  it('署名が違えば 400、詳細は返さず DB にも触らない', async () => {
    const { body } = signed(subEvent);
    const bad = stripe.webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_other' });
    const r = res();
    await handler(req(body, { 'stripe-signature': bad }) as never, r as never);
    expect(r.statusCode).toBe(400);
    expect(JSON.parse(r.body)).toEqual({ error: 'signature_verification_failed' });
    expect(upsert).not.toHaveBeenCalled();
  });

  it('本文を改ざんすると 400', async () => {
    const { header } = signed(subEvent);
    const tampered = JSON.stringify({ ...subEvent, id: 'evt_evil' });
    const r = res();
    await handler(req(tampered, { 'stripe-signature': header }) as never, r as never);
    expect(r.statusCode).toBe(400);
  });

  it('古いタイムスタンプ（リプレイ）は 400', async () => {
    const body = JSON.stringify(subEvent);
    const old = stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: SECRET,
      timestamp: Math.floor(Date.now() / 1000) - 3600,
    });
    const r = res();
    await handler(req(body, { 'stripe-signature': old }) as never, r as never);
    expect(r.statusCode).toBe(400);
  });

  it('署名ヘッダが無ければ 400、POST 以外は 405', async () => {
    const r1 = res();
    await handler(req('{}', {}) as never, r1 as never);
    expect(r1.statusCode).toBe(400);
    const r2 = res();
    await handler(req('{}', {}, 'GET') as never, r2 as never);
    expect(r2.statusCode).toBe(405);
  });

  it('DB 書き込みに失敗したら 500（Stripe に再送させる）。エラー文は返さない', async () => {
    upsert.mockResolvedValue({ error: { message: 'connection refused to db.internal' } });
    const { body, header } = signed(subEvent);
    const r = res();
    await handler(req(body, { 'stripe-signature': header }) as never, r as never);
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('db.internal');
  });

  it('同じイベントを 2 回受けても結果は同じ', async () => {
    const { body, header } = signed(subEvent);
    const r1 = res();
    const r2 = res();
    await handler(req(body, { 'stripe-signature': header }) as never, r1 as never);
    await handler(req(body, { 'stripe-signature': header }) as never, r2 as never);
    expect([r1.statusCode, r2.statusCode]).toEqual([200, 200]);
    const strip = (row: Record<string, unknown>) => ({ ...row, updated_at: undefined });
    expect(strip(upsert.mock.calls[0][0])).toEqual(strip(upsert.mock.calls[1][0]));
  });
});
