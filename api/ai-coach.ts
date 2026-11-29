import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getAuthenticatedUser,
  getServiceSupabase,
  json,
  requirePost,
  serverError,
} from './_lib.js';
import { callAi, currentMonthKey } from './_ai.js';
import { parseAiContext, parseQuestion, type AiContext } from './_validate.js';
import { planFromStatus } from './_stripeSync.js';

/**
 * POST /api/ai-coach
 * Authorization: Bearer <supabase_jwt>
 * Body: { question: string, context: AiContext }
 *
 * - 無料プラン: 月 3 回まで (ai_usage テーブルでカウント)
 * - Pro: 無制限
 * - 個人情報は送らない: 集計済み統計 + ユーザーの質問のみ
 * - Pro かどうかはクライアントの申告ではなく subscriptions テーブルで判定する
 *   （以前は body.context.isPro を信用していたため、無料枠を回避できた）
 */

const FREE_MONTHLY_LIMIT = 3;


function buildSystemPrompt(): string {
  return `あなたは「worthit」の AI パーソナル FP (ファイナンシャル・プランナー) です。
日本の家計簿アプリのユーザーに、優しく具体的なアドバイスを日本語で行います。

ルール:
- 必ず日本語で回答 (ユーザーが英語で聞いた場合は英語可)
- 投資・税金の専門的助言は避け、生活設計・支出見直し・心理的観点を中心に
- 数値はユーザー提供のデータからのみ引用
- 出力は Markdown。**bold** や箇条書きを使い、読みやすく
- 長すぎず、3-6 段落程度
- 押しつけがましくならず、ユーザーの選択を尊重する口調
- 「買って良かった👍 / 後悔👎」評価データを大切にし、価値観に基づくアドバイスを`;
}

function buildContextPrompt(ctx: AiContext): string {
  const lines: string[] = [
    `${ctx.monthLabel} のサマリー:`,
    `- 収入: ¥${ctx.income.toLocaleString('ja-JP')}`,
    `- 支出: ¥${ctx.expense.toLocaleString('ja-JP')}`,
    `- 差引: ¥${ctx.net.toLocaleString('ja-JP')}`,
    '',
    'トップカテゴリ:',
  ];
  for (const t of ctx.topCategories) {
    lines.push(
      `- ${t.category}: ¥${t.amount.toLocaleString('ja-JP')} (${Math.round(t.ratio * 100)}%)`,
    );
  }
  lines.push('');
  lines.push('満足度評価:');
  lines.push(`- 👍 良かった: ${ctx.satisfaction.good}件`);
  lines.push(`- 👎 後悔: ${ctx.satisfaction.bad}件`);
  lines.push(`- 未評価: ${ctx.satisfaction.neutral}件`);
  if (ctx.personality) {
    lines.push('');
    lines.push(
      `性格タイプ: ${ctx.personality.name} -「${ctx.personality.tagline}」`,
    );
  }
  return lines.join('\n');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requirePost(req, res)) return;
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return json(res, 401, { error: 'unauthenticated' });

    const body = (req.body ?? {}) as { question?: unknown; context?: unknown };
    const question = parseQuestion(body.question);
    const context = parseAiContext(body.context);
    if (!question || !context) {
      return json(res, 400, { error: 'question_and_context_required' });
    }

    const supabase = getServiceSupabase();
    const monthKey = currentMonthKey();

    const [{ data: sub, error: subErr }, { data: usage, error: usageErr }] =
      await Promise.all([
        supabase
          .from('subscriptions')
          .select('plan, status')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('ai_usage')
          .select('count')
          .eq('user_id', user.id)
          .eq('month_key', monthKey)
          .maybeSingle(),
      ]);
    if (subErr || usageErr) {
      return serverError(res, 'ai-coach:lookup', subErr ?? usageErr);
    }
    const isPro = sub?.plan === 'pro' && planFromStatus(String(sub.status)) === 'pro';
    const currentCount = (usage?.count as number | undefined) ?? 0;

    // 無料枠チェック
    if (!isPro && currentCount >= FREE_MONTHLY_LIMIT) {
      return json(res, 402, {
        error: 'free_quota_exhausted',
        used: currentCount,
        limit: FREE_MONTHLY_LIMIT,
      });
    }

    let result: Awaited<ReturnType<typeof callAi>>;
    try {
      result = await callAi([
        { role: 'system', content: buildSystemPrompt() },
        { role: 'system', content: buildContextPrompt(context) },
        { role: 'user', content: question },
      ]);
    } catch (e) {
      console.error('[ai-coach] provider failed:', e instanceof Error ? e.message : e);
      return json(res, 502, { error: 'ai_unavailable' });
    }

    // 利用回数をインクリメント (Pro でも記録は残す)。
    // 失敗しても回答は返す（利用者の責任ではないため）。ログに残す。
    const { error: incErr } = await supabase.from('ai_usage').upsert(
      {
        user_id: user.id,
        month_key: monthKey,
        count: currentCount + 1,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,month_key' },
    );
    if (incErr) console.error('[ai-coach] usage increment failed:', incErr.message);

    return json(res, 200, {
      answer: result.text,
      provider: result.provider,
      used: currentCount + 1,
      limit: isPro ? null : FREE_MONTHLY_LIMIT,
    });
  } catch (e) {
    return serverError(res, 'ai-coach', e);
  }
}
