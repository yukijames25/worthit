import type { CategoryMeta, Transaction, TxType } from '../types';

/**
 * 記録を速くするための純粋関数群。
 * 「いつもの支出」をワンタップで呼び出す候補、前回のカテゴリ、
 * よく使う順のカテゴリ並べ替え、金額入力の正規化を扱う。
 */

const DAY = 24 * 60 * 60 * 1000;

export interface QuickSuggestion {
  category: string;
  amount: number;
  memo: string;
  /** 対象期間内に同じ組み合わせが記録された回数。 */
  count: number;
  /** 直近の記録日時。 */
  lastDate: number;
}

/**
 * 直近 `windowDays` 日の記録から「カテゴリ＋金額」の組み合わせを数え、
 * 回数が多く・新しいものから順に返す。
 * 1 回しか出ていない組み合わせも候補にする（昨日のランチをもう一度、を拾うため）。
 */
export function buildQuickSuggestions(
  transactions: Transaction[],
  type: TxType = 'expense',
  now: number = Date.now(),
  limit = 4,
  windowDays = 60,
): QuickSuggestion[] {
  const since = now - windowDays * DAY;
  const map = new Map<string, QuickSuggestion>();
  for (const t of transactions) {
    if (t.type !== type) continue;
    if (t.date < since || t.date > now + DAY) continue;
    if (t.amount <= 0) continue;
    const key = `${t.category}|${t.amount}`;
    const hit = map.get(key);
    if (hit) {
      hit.count += 1;
      if (t.date > hit.lastDate) {
        hit.lastDate = t.date;
        hit.memo = t.memo;
      }
    } else {
      map.set(key, {
        category: t.category,
        amount: t.amount,
        memo: t.memo,
        count: 1,
        lastDate: t.date,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.lastDate - a.lastDate)
    .slice(0, limit);
}

/** 指定した種別で最後に使ったカテゴリ。なければ null。 */
export function lastUsedCategory(
  transactions: Transaction[],
  type: TxType,
): string | null {
  let best: Transaction | null = null;
  for (const t of transactions) {
    if (t.type !== type) continue;
    if (!best || t.date > best.date) best = t;
  }
  return best ? best.category : null;
}

/**
 * プリセットを「よく使う順」に並べ替える。使用回数が同じなら元の順序を保つ。
 * 使ったことのないカテゴリは後ろに回るだけで、消えはしない。
 */
export function rankCategories(
  presets: CategoryMeta[],
  transactions: Transaction[],
  type: TxType,
): CategoryMeta[] {
  const counts = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== type) continue;
    counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  }
  return presets
    .map((p, i) => ({ p, i, c: counts.get(p.label) ?? 0 }))
    .sort((a, b) => b.c - a.c || a.i - b.i)
    .map((x) => x.p);
}

/**
 * 金額入力を正の整数に正規化する。
 * 全角数字・カンマ・円記号・空白を許容し、解釈できなければ 0 を返す。
 *   "１，２８０円" → 1280 / "¥3,000" → 3000 / "abc" → 0
 */
export function parseAmountInput(raw: string): number {
  const half = raw
    .normalize('NFKC')
    .replace(/[¥￥円,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(half)) return 0;
  const n = Math.round(Number(half));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 入力欄に表示する文字列へ整える（数字以外を落とし、先頭の 0 を除く）。 */
export function sanitizeAmountInput(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/[^\d]/g, '')
    .replace(/^0+(?=\d)/, '')
    .slice(0, 9);
}
