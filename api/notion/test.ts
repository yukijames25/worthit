import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAuthenticatedUser, json, requirePost, serverError } from '../_lib.js';
import { isNotionDatabaseId, isNotionToken } from '../_validate.js';
import { postTransactionToNotion } from './_postPage.js';

/**
 * POST /api/notion/test
 * Authorization: Bearer <supabase_jwt>
 * Body: { token: string, databaseId: string }
 *
 * 設定値を実際に試して、テスト用ページを Notion に 1 件作成。
 * クライアント側で「接続テスト」ボタンとして使う。
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requirePost(req, res)) return;

  let user;
  try {
    user = await getAuthenticatedUser(req);
  } catch (e) {
    return serverError(res, 'notion-test:auth', e);
  }
  if (!user) return json(res, 401, { error: 'unauthenticated' });

  const body = (req.body ?? {}) as { token?: unknown; databaseId?: unknown };
  // databaseId は Notion API の URL パスに入るので、形式を厳密に確認する
  if (!isNotionToken(body.token) || !isNotionDatabaseId(body.databaseId)) {
    return json(res, 400, { error: 'token_and_databaseId_required' });
  }

  try {
    await postTransactionToNotion(body.databaseId, body.token, {
      date: Date.now(),
      amount: 0,
      category: '✓ worthit テスト',
      memo: 'これはテストエントリです (削除しても OK)',
      type: 'expense',
      satisfaction: 'neutral',
    });
    return json(res, 200, { ok: true });
  } catch (e) {
    // Notion の返したエラー（権限なし・DB が見つからない等）は設定の手がかりになるので返す
    return json(res, 400, {
      error: (e instanceof Error ? e.message : String(e)).slice(0, 300),
    });
  }
}
