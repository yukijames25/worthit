import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getAuthenticatedUser,
  getServiceSupabase,
  json,
  requirePost,
  serverError,
} from '../_lib.js';
import { isInviteToken } from '../_validate.js';
import { isProUser } from '../_pro.js';

/**
 * POST /api/household/accept
 * Authorization: Bearer <supabase_jwt>
 * Body: { token: string }
 *
 * 招待トークンを検証し、現在ユーザーを household_members に追加する。
 *
 * 同じトークンを同時に 2 回使われても 1 回しか通らないよう、
 * 先に「未使用なら使用済みにする」条件付き更新でトークンを確保してからメンバーに加える。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requirePost(req, res)) return;
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return json(res, 401, { error: 'unauthenticated' });

    const body = (req.body ?? {}) as { token?: unknown };
    if (!isInviteToken(body.token)) {
      return json(res, 400, { error: 'token_required' });
    }
    const token = body.token;

    const supabase = getServiceSupabase();

    const { data: inv, error: e1 } = await supabase
      .from('household_invitations')
      .select('id, household_id, expires_at, used_at')
      .eq('token', token)
      .maybeSingle();
    if (e1) return serverError(res, 'household-accept:lookup', e1);
    if (!inv) return json(res, 404, { error: 'invalid_token' });
    if (inv.used_at) return json(res, 410, { error: 'already_used' });
    if (new Date(inv.expires_at).getTime() < Date.now()) {
      return json(res, 410, { error: 'expired' });
    }

    // 世帯の持ち主が Pro でなければ参加させない（発行済みのリンクも含めて止める）
    const { data: hh, error: eHh } = await supabase
      .from('households')
      .select('owner_id')
      .eq('id', inv.household_id)
      .maybeSingle();
    if (eHh) return serverError(res, 'household-accept:owner-lookup', eHh);
    if (!hh || !(await isProUser(supabase, hh.owner_id as string))) {
      return json(res, 402, { error: 'pro_required' });
    }

    // 既に member なら招待を消費せずに成功を返す（自分のリンクを開いた場合など）
    const { data: existing, error: eMem } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('household_id', inv.household_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (eMem) return serverError(res, 'household-accept:member-lookup', eMem);

    if (!existing) {
      // 未使用のときだけ使用済みにする（同時に使われたら片方は 0 件更新 → already_used）
      const { data: claimed, error: eClaim } = await supabase
        .from('household_invitations')
        .update({ used_at: new Date().toISOString() })
        .eq('id', inv.id)
        .is('used_at', null)
        .select('id');
      if (eClaim) return serverError(res, 'household-accept:claim', eClaim);
      if (!claimed || claimed.length === 0) {
        return json(res, 410, { error: 'already_used' });
      }

      const { error: eIns } = await supabase.from('household_members').insert({
        household_id: inv.household_id,
        user_id: user.id,
        role: 'member',
      });
      if (eIns) {
        // 追加に失敗したらトークンを未使用に戻して、もう一度使えるようにする
        await supabase
          .from('household_invitations')
          .update({ used_at: null })
          .eq('id', inv.id);
        return serverError(res, 'household-accept:insert', eIns);
      }
    }

    // 世帯名を返す
    const { data: household } = await supabase
      .from('households')
      .select('id, name')
      .eq('id', inv.household_id)
      .maybeSingle();

    return json(res, 200, {
      householdId: inv.household_id,
      householdName: household?.name ?? '家族',
    });
  } catch (e) {
    return serverError(res, 'household-accept', e);
  }
}
