import { describe, expect, it, vi } from 'vitest';
import {
  handleStripeEvent,
  periodEndOf,
  planFromStatus,
  type StripeSyncDeps,
  type SubscriptionLike,
  type SubscriptionRow,
} from '../_stripeSync';

const USER = '3f2b8c1e-1234-4abc-9def-0123456789ab';

function deps(sub: Partial<SubscriptionLike>, opts: { knownCustomer?: string | null } = {}) {
  const rows: SubscriptionRow[] = [];
  const d: StripeSyncDeps & { rows: SubscriptionRow[] } = {
    rows,
    retrieveSubscription: vi.fn(async (id: string) => ({
      id,
      customer: 'cus_1',
      status: 'active' as const,
      items: { data: [{ current_period_end: 1_800_000_000 }] },
      metadata: { user_id: USER },
      ...sub,
    })),
    findUserIdByCustomer: vi.fn(async () => opts.knownCustomer ?? null),
    upsertSubscription: vi.fn(async (row: SubscriptionRow) => {
      rows.push(row);
    }),
    now: () => new Date('2026-11-30T00:00:00Z'),
  };
  return d;
}

describe('planFromStatus / periodEndOf', () => {
  it('active・trialing・past_due は Pro、それ以外は無料', () => {
    expect(planFromStatus('active')).toBe('pro');
    expect(planFromStatus('trialing')).toBe('pro');
    expect(planFromStatus('past_due')).toBe('pro');
    for (const s of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired', 'paused']) {
      expect(planFromStatus(s)).toBe('free');
    }
  });

  it('新しい API（items 側）と古い API（本体）のどちらの期間終了日も読む', () => {
    expect(periodEndOf({ id: 's', customer: 'c', status: 'active', current_period_end: 1_700_000_000 })).toBe(
      new Date(1_700_000_000_000).toISOString(),
    );
    expect(
      periodEndOf({ id: 's', customer: 'c', status: 'active', items: { data: [{ current_period_end: 1_800_000_000 }] } }),
    ).toBe(new Date(1_800_000_000_000).toISOString());
  });

  it('期間終了日が無くても例外にしない（以前は Invalid Date で 500 になり続けた）', () => {
    expect(periodEndOf({ id: 's', customer: 'c', status: 'active' })).toBeNull();
  });
});

describe('handleStripeEvent', () => {
  it('Checkout 完了: サブスクリプションを取り直して Pro にする', async () => {
    const d = deps({});
    const out = await handleStripeEvent(
      {
        id: 'evt_1',
        type: 'checkout.session.completed',
        data: { object: { mode: 'subscription', customer: 'cus_1', subscription: 'sub_1', metadata: { user_id: USER } } },
      },
      d,
    );
    expect(out).toEqual({ kind: 'updated', userId: USER, plan: 'pro', status: 'active' });
    expect(d.retrieveSubscription).toHaveBeenCalledWith('sub_1');
    expect(d.rows[0]).toMatchObject({
      user_id: USER,
      stripe_customer_id: 'cus_1',
      stripe_subscription_id: 'sub_1',
      plan: 'pro',
      current_period_end: new Date(1_800_000_000_000).toISOString(),
    });
  });

  it('順序の入れ替わり: 解約後に古い updated が届いても、取り直した最新状態（canceled）を書く', async () => {
    const d = deps({ status: 'canceled' });
    const out = await handleStripeEvent(
      {
        id: 'evt_old',
        type: 'customer.subscription.updated',
        // イベント本文は古い状態（active）
        data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { user_id: USER } } },
      },
      d,
    );
    expect(out).toMatchObject({ plan: 'free', status: 'canceled' });
    expect(d.rows[0].plan).toBe('free');
  });

  it('同じイベントの再送: 同じ行を同じ内容で書くだけ（冪等）', async () => {
    const d = deps({});
    const ev = {
      id: 'evt_dup',
      type: 'customer.subscription.created',
      data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', metadata: { user_id: USER } } },
    };
    await handleStripeEvent(ev, d);
    await handleStripeEvent(ev, d);
    expect(d.rows).toHaveLength(2);
    expect(d.rows[0]).toEqual(d.rows[1]);
  });

  it('metadata に user_id が無い（または UUID でない）ときは customer から引く', async () => {
    const d = deps({ metadata: { user_id: 'not-a-uuid' } }, { knownCustomer: USER });
    const out = await handleStripeEvent(
      { id: 'e', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled' } } },
      d,
    );
    expect(d.findUserIdByCustomer).toHaveBeenCalledWith('cus_1');
    expect(out).toMatchObject({ kind: 'updated', userId: USER });
  });

  it('誰のものかわからなければ何も書かない', async () => {
    const d = deps({ metadata: {} }, { knownCustomer: null });
    const out = await handleStripeEvent(
      { id: 'e', type: 'customer.subscription.updated', data: { object: { id: 'sub_1', customer: 'cus_9', status: 'active' } } },
      d,
    );
    expect(out).toEqual({ kind: 'ignored', reason: 'unknown_user' });
    expect(d.rows).toHaveLength(0);
  });

  it('サブスクリプションでない Checkout・関係ないイベントは無視', async () => {
    const d = deps({});
    expect(
      await handleStripeEvent(
        { id: 'e', type: 'checkout.session.completed', data: { object: { customer: 'c', subscription: null } } },
        d,
      ),
    ).toMatchObject({ kind: 'ignored' });
    expect(await handleStripeEvent({ id: 'e', type: 'invoice.paid', data: { object: {} } }, d)).toMatchObject({
      kind: 'ignored',
    });
    expect(d.retrieveSubscription).not.toHaveBeenCalled();
  });

  it('DB 書き込みの失敗は投げる（ハンドラが 500 を返し Stripe が再送する）', async () => {
    const d = deps({});
    d.upsertSubscription = vi.fn(async () => {
      throw new Error('db down');
    });
    await expect(
      handleStripeEvent(
        { id: 'e', type: 'customer.subscription.updated', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active' } } },
        d,
      ),
    ).rejects.toThrow('db down');
  });
});
