/**
 * サーバー関数の入力検証。クライアントから来た値は型を信用しない。
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(x: unknown): x is string {
  return typeof x === 'string' && UUID_RE.test(x);
}

/** 招待トークン: randomBytes(24).toString('base64url') = 32 文字。 */
export function isInviteToken(x: unknown): x is string {
  return typeof x === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(x);
}

/** Notion のデータベース ID（32 桁の16進、ハイフンあり/なし）。URL のパスに入るので厳密に。 */
export function isNotionDatabaseId(x: unknown): x is string {
  return (
    typeof x === 'string' &&
    /^[0-9a-f]{32}$/i.test(x.replace(/-/g, '')) &&
    /^[0-9a-f-]{32,36}$/i.test(x)
  );
}

/** Notion のインテグレーショントークン（secret_ / ntn_ で始まる英数字）。 */
export function isNotionToken(x: unknown): x is string {
  return typeof x === 'string' && /^(secret_|ntn_)[A-Za-z0-9_-]{10,200}$/.test(x);
}

export interface AiContext {
  monthLabel: string;
  income: number;
  expense: number;
  net: number;
  topCategories: Array<{ category: string; amount: number; ratio: number }>;
  satisfaction: { good: number; bad: number; neutral: number };
  personality?: { name: string; tagline: string } | null;
}

/** 文字列を短くし、改行・制御文字を空白にする（プロンプトの体裁を崩されないように）。 */
function cleanText(x: unknown, max: number): string {
  if (typeof x !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return x.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
}

function cleanAmount(x: unknown): number {
  const n = typeof x === 'number' ? x : Number(x);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-1e10, Math.min(1e10, Math.round(n)));
}

function cleanCount(x: unknown): number {
  const n = cleanAmount(x);
  return Math.max(0, Math.min(100000, n));
}

/**
 * AI コーチに渡す集計値を検証して作り直す。形が明らかに違えば null。
 * isPro はここでは受け取らない（サーバーが subscriptions テーブルで判定する）。
 */
export function parseAiContext(x: unknown): AiContext | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  const sat = (r.satisfaction ?? {}) as Record<string, unknown>;
  const top = Array.isArray(r.topCategories) ? r.topCategories.slice(0, 8) : [];
  const personality =
    r.personality && typeof r.personality === 'object'
      ? (r.personality as Record<string, unknown>)
      : null;
  return {
    monthLabel: cleanText(r.monthLabel, 40) || '今月',
    income: cleanAmount(r.income),
    expense: cleanAmount(r.expense),
    net: cleanAmount(r.net),
    topCategories: top
      .filter((t): t is Record<string, unknown> => !!t && typeof t === 'object')
      .map((t) => {
        const ratio = Number(t.ratio);
        return {
          category: cleanText(t.category, 30) || 'その他',
          amount: cleanAmount(t.amount),
          ratio: Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0,
        };
      }),
    satisfaction: {
      good: cleanCount(sat.good),
      bad: cleanCount(sat.bad),
      neutral: cleanCount(sat.neutral),
    },
    personality: personality
      ? {
          name: cleanText(personality.name, 40),
          tagline: cleanText(personality.tagline, 80),
        }
      : null,
  };
}

/** 質問: 文字列で、空でなく、500 文字まで。 */
export function parseQuestion(x: unknown): string | null {
  const q = cleanText(x, 500);
  return q.length > 0 ? q : null;
}
