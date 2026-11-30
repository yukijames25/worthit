import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomBytes } from 'node:crypto';
import {
  getAppOrigin,
  getAuthenticatedUser,
  getServiceSupabase,
  json,
  requirePost,
  serverError,
} from '../_lib.js';
import { isUuid } from '../_validate.js';
import { isProUser } from '../_pro.js';

/**
 * POST /api/household/invite
 * Authorization: Bearer <supabase_jwt>
 * Body: { householdId: string }
 *
 * オーナーのみが招待リンク (token 入り URL) を発行できる。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requirePost(req, res)) return;
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return json(res, 401, { error: 'unauthenticated' });

    const body = (req.body ?? {}) as { householdId?: unknown };
    const householdId = body.householdId;
    if (!isUuid(householdId)) {
      return json(res, 400, { error: 'householdId_required' });
    }

    const supabase = getServiceSupabase();

    // 呼び出し元がオーナーかチェック
    const { data: household, error: e1 } = await supabase
      .from('households')
      .select('id, owner_id, name')
      .eq('id', householdId)
      .maybeSingle();
    if (e1) return serverError(res, 'household-invite:lookup', e1);
    if (!household) return json(res, 404, { error: 'household_not_found' });
    if (household.owner_id !== user.id) {
      return json(res, 403, { error: 'not_owner' });
    }
    // 世帯の共有は Pro 機能。画面の表示だけでなくサーバーでも確かめる
    // （Pro が準備中のあいだは、新しい共有が作られない）。
    if (!(await isProUser(supabase, user.id))) {
      return json(res, 402, { error: 'pro_required' });
    }

    // URL-safe な 32 文字のトークン生成
    const token = randomBytes(24).toString('base64url');

    const { error: e2 } = await supabase.from('household_invitations').insert({
      household_id: householdId,
      token,
      created_by: user.id,
    });
    if (e2) return serverError(res, 'household-invite:insert', e2);

    const origin = getAppOrigin(req);
    return json(res, 200, {
      url: `${origin}/?invite=${token}`,
      token,
      householdName: household.name,
    });
  } catch (e) {
    return serverError(res, 'household-invite', e);
  }
}
