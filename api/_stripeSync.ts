/**
 * Stripe Webhook のイベントを subscriptions テーブルに反映するロジック。
 * HTTP や SDK から切り離して、モックでテストできるようにしている。
 *
 * 方針（Stripe 推奨の「イベントは合図、状態は取り直す」）:
 *  - イベント本文の状態をそのまま書かず、サブスクリプションを Stripe から取り直して
 *    その時点の最新状態を書く。イベントの到着順が入れ替わっても（updated が deleted の後に
 *    届くなど）、同じイベントが再送されても、最終的な状態は同じになる（冪等）。
 *  - DB 書き込みに失敗したら例外を投げる → ハンドラは 500 を返し、Stripe が再送する。
 *    これまでは書き込みエラーを見ずに 200 を返していたため、Pro にならないまま再送もされなかった。
 */

export type SubStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'incomplete_expired'
  | 'unpaid'
  | 'paused';

/** 必要なフィールドだけ。Stripe API 2025-03 以降は current_period_end が items 側にある。 */
export interface SubscriptionLike {
  id: string;
  customer: string | { id: string };
  status: SubStatus;
  current_period_end?: number | null;
  items?: { data?: Array<{ current_period_end?: number | null }> };
  metadata?: Record<string, string> | null;
}

export interface CheckoutSessionLike {
  mode?: string;
  customer: string | { id: string } | null;
  subscription: string | { id: string } | null;
  metadata?: Record<string, string> | null;
  client_reference_id?: string | null;
}

export interface StripeEventLike {
  id: string;
  type: string;
  data: { object: unknown };
}

export interface SubscriptionRow {
  user_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string | null;
  status: string;
  plan: 'free' | 'pro';
  current_period_end: string | null;
  updated_at: string;
}

export interface StripeSyncDeps {
  retrieveSubscription(id: string): Promise<SubscriptionLike>;
  /** stripe_customer_id から user_id を引く。見つからなければ null。 */
  findUserIdByCustomer(customerId: string): Promise<string | null>;
  /** user_id をキーに upsert。失敗したら throw。 */
  upsertSubscription(row: SubscriptionRow): Promise<void>;
  now?: () => Date;
}

export type SyncOutcome =
  | { kind: 'updated'; userId: string; plan: 'free' | 'pro'; status: string }
  | { kind: 'ignored'; reason: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function idOf(x: string | { id: string } | null | undefined): string | null {
  if (!x) return null;
  return typeof x === 'string' ? x : (x.id ?? null);
}

export function planFromStatus(status: string): 'free' | 'pro' {
  return status === 'active' || status === 'trialing' || status === 'past_due'
    ? 'pro'
    : 'free';
}

/** 期間の終わり（秒）を ISO に。新旧どちらの API 形式でも読む。無ければ null。 */
export function periodEndOf(sub: SubscriptionLike): string | null {
  const candidates = [
    sub.current_period_end,
    ...(sub.items?.data ?? []).map((i) => i.current_period_end),
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (candidates.length === 0) return null;
  return new Date(Math.max(...candidates) * 1000).toISOString();
}

async function syncSubscription(
  subscriptionId: string,
  hintedUserId: string | null,
  deps: StripeSyncDeps,
): Promise<SyncOutcome> {
  const sub = await deps.retrieveSubscription(subscriptionId);
  const customerId = idOf(sub.customer);
  if (!customerId) return { kind: 'ignored', reason: 'no_customer' };

  // user_id は自分のサーバーが Checkout 作成時に metadata に入れたもの。
  // 形式が UUID でなければ信用せず、customer からの逆引きに頼る。
  const metaUser = sub.metadata?.user_id ?? hintedUserId;
  const userId =
    metaUser && UUID_RE.test(metaUser)
      ? metaUser
      : await deps.findUserIdByCustomer(customerId);
  if (!userId) return { kind: 'ignored', reason: 'unknown_user' };

  const plan = planFromStatus(sub.status);
  await deps.upsertSubscription({
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    status: sub.status,
    plan,
    current_period_end: periodEndOf(sub),
    updated_at: (deps.now?.() ?? new Date()).toISOString(),
  });
  return { kind: 'updated', userId, plan, status: sub.status };
}

/** 1 件のイベントを処理する。DB エラーは throw（= Stripe に再送してもらう）。 */
export async function handleStripeEvent(
  event: StripeEventLike,
  deps: StripeSyncDeps,
): Promise<SyncOutcome> {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as CheckoutSessionLike;
      const subId = idOf(session.subscription);
      if (!subId) return { kind: 'ignored', reason: 'not_a_subscription_checkout' };
      return syncSubscription(
        subId,
        session.metadata?.user_id ?? session.client_reference_id ?? null,
        deps,
      );
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      const sub = event.data.object as SubscriptionLike;
      return syncSubscription(sub.id, sub.metadata?.user_id ?? null, deps);
    }
    default:
      return { kind: 'ignored', reason: `unhandled_event:${event.type}` };
  }
}
