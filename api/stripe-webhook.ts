import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getServiceSupabase, getStripe, json, serverError } from './_lib.js';
import {
  handleStripeEvent,
  type StripeEventLike,
  type SubscriptionLike,
} from './_stripeSync.js';

/**
 * POST /api/stripe-webhook
 *
 * Stripe からの Webhook を受け取り、署名を検証して subscriptions テーブルを更新する。
 *  - 署名検証: stripe.webhooks.constructEvent（STRIPE_WEBHOOK_SECRET、既定の許容誤差 300 秒）
 *  - 冪等性・順序: イベント本文ではなく、サブスクリプションを Stripe から取り直して書く
 *    （_stripeSync.ts を参照）。同じイベントの再送・順序の入れ替わりがあっても結果は同じ。
 *  - DB 書き込みに失敗したら 500 を返す → Stripe が指数バックオフで再送する。
 *
 * ⚠️ raw body が必要なため bodyParser を無効化する。
 */
export const config = {
  api: { bodyParser: false },
};

/** 署名検証のために生の本文を読む。異常に大きい本文は拒否する。 */
const MAX_BODY_BYTES = 1024 * 1024;

async function readRawBody(req: VercelRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new Error('body_too_large');
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'method_not_allowed' });
  }

  const sigHeader = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return json(res, 500, { error: 'webhook_secret_not_set' });
  if (typeof sigHeader !== 'string') return json(res, 400, { error: 'no_signature' });

  let stripe: ReturnType<typeof getStripe>;
  let supabase: ReturnType<typeof getServiceSupabase>;
  try {
    stripe = getStripe();
    supabase = getServiceSupabase();
  } catch (err) {
    return serverError(res, 'stripe-webhook:config', err);
  }

  let event: StripeEventLike;
  try {
    const raw = await readRawBody(req);
    event = stripe.webhooks.constructEvent(raw, sigHeader, webhookSecret) as StripeEventLike;
  } catch (err) {
    // 詳細は返さない（攻撃者へのヒントにしない）。ログには残す。
    console.warn('[stripe-webhook] signature verification failed:', err instanceof Error ? err.message : err);
    return json(res, 400, { error: 'signature_verification_failed' });
  }

  try {
    const outcome = await handleStripeEvent(event, {
      retrieveSubscription: async (id) =>
        (await stripe.subscriptions.retrieve(id)) as unknown as SubscriptionLike,
      findUserIdByCustomer: async (customerId) => {
        const { data, error } = await supabase
          .from('subscriptions')
          .select('user_id')
          .eq('stripe_customer_id', customerId)
          .maybeSingle();
        if (error) throw new Error(`lookup failed: ${error.message}`);
        return (data?.user_id as string | undefined) ?? null;
      },
      upsertSubscription: async (row) => {
        const { error } = await supabase
          .from('subscriptions')
          .upsert(row, { onConflict: 'user_id' });
        if (error) throw new Error(`upsert failed: ${error.message}`);
      },
    });
    console.info('[stripe-webhook]', event.id, event.type, JSON.stringify(outcome));
    return json(res, 200, { received: true });
  } catch (err) {
    return serverError(res, `stripe-webhook:${event.type}:${event.id}`, err);
  }
}
