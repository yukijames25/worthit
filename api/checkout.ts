import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getAppOrigin,
  getAuthenticatedUser,
  getServiceSupabase,
  getStripe,
  json,
  requirePost,
  serverError,
} from './_lib.js';
import { planFromStatus } from './_stripeSync.js';

/**
 * POST /api/checkout
 * Authorization: Bearer <supabase_jwt>
 *
 * Stripe Checkout セッションを作成して URL を返す。
 * 既に Pro 加入済みなら Customer Portal にリダイレクトしてもらう。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requirePost(req, res)) return;

  // Pro は準備中（デモ公開）。販売を始めるまでは Checkout を作らない。
  // 画面のボタンを消すだけでは API を直接呼べるため、サーバーでも止める。
  if (process.env.PRO_SALES_OPEN !== '1') {
    return json(res, 503, { error: 'pro_not_available_yet' });
  }

  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) return serverError(res, 'checkout:config', 'STRIPE_PRICE_ID is not set');

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return json(res, 401, { error: 'unauthenticated' });

    const stripe = getStripe();
    const supabase = getServiceSupabase();

    // 既存の Stripe customer があれば再利用 (重複作成を避ける)
    const { data: existing, error: lookupErr } = await supabase
      .from('subscriptions')
      .select('stripe_customer_id, status, plan')
      .eq('user_id', user.id)
      .maybeSingle();
    if (lookupErr) return serverError(res, 'checkout:lookup', lookupErr);

    // すでに有効な Pro なら二重に契約させない（クライアントはポータルへ誘導する）
    if (existing?.plan === 'pro' && planFromStatus(String(existing.status)) === 'pro') {
      return json(res, 409, { error: 'already_subscribed' });
    }

    let customerId = (existing?.stripe_customer_id as string | null | undefined) ?? null;
    if (!customerId) {
      // ボタンの連打・再送で customer が 2 つできないよう、ユーザー単位の冪等キーを付ける
      const customer = await stripe.customers.create(
        {
          email: user.email ?? undefined,
          metadata: { user_id: user.id },
        },
        { idempotencyKey: `customer-create-${user.id}` },
      );
      customerId = customer.id;
      const { error: upErr } = await supabase.from('subscriptions').upsert(
        {
          user_id: user.id,
          stripe_customer_id: customerId,
          status: 'inactive',
          plan: 'free',
        },
        { onConflict: 'user_id' },
      );
      if (upErr) return serverError(res, 'checkout:save-customer', upErr);
    }

    const origin = getAppOrigin(req);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: user.id,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${origin}/?checkout=success`,
      cancel_url: `${origin}/?checkout=cancel`,
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { user_id: user.id },
      },
      metadata: { user_id: user.id },
    });

    return json(res, 200, { url: session.url });
  } catch (e) {
    return serverError(res, 'checkout', e);
  }
}
