import type {
  CategoryInsight,
  Recommendation,
  Transaction,
} from '../types';

/**
 * 「次にお金を使うべきもの / 控えるべきもの」を計算するロジック。
 *
 * good 評価 vs bad 評価の額の差分をベースに、件数も加味して
 * カテゴリごとのおすすめ度を -1..+1 のスコアで返す。
 */

export function buildCategoryInsights(
  transactions: Transaction[],
): CategoryInsight[] {
  const map = new Map<string, CategoryInsight>();
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    let entry = map.get(t.category);
    if (!entry) {
      entry = {
        category: t.category,
        total: 0,
        count: 0,
        goodAmount: 0,
        badAmount: 0,
        neutralAmount: 0,
        goodCount: 0,
        badCount: 0,
        score: 0,
      };
      map.set(t.category, entry);
    }
    entry.total += t.amount;
    entry.count += 1;
    if (t.satisfaction === 'good') {
      entry.goodAmount += t.amount;
      entry.goodCount += 1;
    } else if (t.satisfaction === 'bad') {
      entry.badAmount += t.amount;
      entry.badCount += 1;
    } else {
      entry.neutralAmount += t.amount;
    }
  }
  for (const entry of map.values()) {
    const evaluated = entry.goodAmount + entry.badAmount;
    entry.score = evaluated > 0 ? (entry.goodAmount - entry.badAmount) / evaluated : 0;
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

interface SplitRecs {
  recommended: Recommendation[];
  warnings: Recommendation[];
}

/**
 * トップ N の推奨カテゴリと警告カテゴリを返す。
 * 評価がついていないカテゴリは含めない（情報が無いと判断不能）。
 */
export function buildRecommendations(
  transactions: Transaction[],
  limit = 3,
): SplitRecs {
  const insights = buildCategoryInsights(transactions);
  const goodRanked = insights
    .filter((i) => i.goodAmount > 0 && i.score > 0.1)
    .map(toRec)
    .sort((a, b) => b.score * b.amount - a.score * a.amount)
    .slice(0, limit);

  const badRanked = insights
    .filter((i) => i.badAmount > 0 && i.score < -0.1)
    .map(toRec)
    .sort((a, b) => a.score * a.amount - b.score * b.amount)
    .slice(0, limit);

  return { recommended: goodRanked, warnings: badRanked };
}

function toRec(i: CategoryInsight): Recommendation {
  return {
    category: i.category,
    amount: i.total,
    score: i.score,
    goodCount: i.goodCount,
    badCount: i.badCount,
  };
}

/** カテゴリ単体の short reason 文。 */
export function reasonForRecommendation(rec: Recommendation, kind: 'good' | 'bad'): string {
  const pct = Math.abs(Math.round(rec.score * 100));
  if (kind === 'good') {
    return `満足度 ${pct}% — 自分を幸せにする支出として続ける価値があります。`;
  }
  return `後悔率 ${pct}% — 次に手が伸びたら、買う前にひと呼吸。`;
}

/** 全体の good/bad/neutral 件数集計。 */
export function satisfactionTally(transactions: Transaction[]) {
  let good = 0;
  let bad = 0;
  let neutral = 0;
  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    if (t.satisfaction === 'good') good += 1;
    else if (t.satisfaction === 'bad') bad += 1;
    else neutral += 1;
  }
  return { good, bad, neutral, total: good + bad + neutral };
}

// ============================================================================
// 具体的なアドバイス ----------------------------------------------------------
// ============================================================================

const DAY = 24 * 60 * 60 * 1000;

/** 評価がこの件数に満たないカテゴリは「参考程度」として断定しない。 */
export const MIN_RATED_FOR_CONFIDENCE = 3;

export interface ActionableAdvice {
  category: string;
  /** keep = 続けてよい支出 / cut = 見直したい支出。 */
  tone: 'keep' | 'cut';
  ratedCount: number;
  goodCount: number;
  badCount: number;
  goodAmount: number;
  badAmount: number;
  /** 該当する評価 (keep→👍 / cut→👎) がついた買い物 1 回あたりの平均額。 */
  perPurchase: number;
  /** 評価がまだ少なく、傾向と言い切れない。 */
  tentative: boolean;
  /** 該当する評価のうち金額が最大だった記録のメモ（なければ空）。 */
  example: string;
  /** cut のみ: 月に 1 回見送った場合に 1 年で残る額の目安。keep は 0。 */
  yearlyIfOneLessPerMonth: number;
}

/**
 * 直近 `windowDays` 日の評価から、回数・金額つきの具体的なアドバイス材料を作る。
 * - cut : 👎 の額が 👍 を上回るカテゴリを、後悔額の大きい順に
 * - keep: 👍 の額が 👎 を上回るカテゴリを、満足額の大きい順に
 */
export function buildActionableAdvice(
  transactions: Transaction[],
  now: number = Date.now(),
  limit = 3,
  windowDays = 90,
): { keep: ActionableAdvice[]; cut: ActionableAdvice[] } {
  const since = now - windowDays * DAY;
  const recent = transactions.filter(
    (t) => t.type === 'expense' && t.date >= since,
  );
  const insights = buildCategoryInsights(recent);

  const biggest = (category: string, sat: 'good' | 'bad'): string => {
    let best: Transaction | null = null;
    for (const t of recent) {
      if (t.category !== category || t.satisfaction !== sat) continue;
      if (!best || t.amount > best.amount) best = t;
    }
    return best?.memo ?? '';
  };

  const toAdvice = (i: CategoryInsight, tone: 'keep' | 'cut'): ActionableAdvice => {
    const ratedCount = i.goodCount + i.badCount;
    const amount = tone === 'cut' ? i.badAmount : i.goodAmount;
    const count = tone === 'cut' ? i.badCount : i.goodCount;
    const perPurchase = count > 0 ? Math.round(amount / count) : 0;
    return {
      category: i.category,
      tone,
      ratedCount,
      goodCount: i.goodCount,
      badCount: i.badCount,
      goodAmount: i.goodAmount,
      badAmount: i.badAmount,
      perPurchase,
      tentative: ratedCount < MIN_RATED_FOR_CONFIDENCE,
      example: biggest(i.category, tone === 'cut' ? 'bad' : 'good'),
      yearlyIfOneLessPerMonth: tone === 'cut' ? perPurchase * 12 : 0,
    };
  };

  const cut = insights
    .filter((i) => i.badCount > 0 && i.score < -0.1)
    .sort((a, b) => b.badAmount - a.badAmount)
    .slice(0, limit)
    .map((i) => toAdvice(i, 'cut'));

  const keep = insights
    .filter((i) => i.goodCount > 0 && i.score > 0.1)
    .sort((a, b) => b.goodAmount - a.goodAmount)
    .slice(0, limit)
    .map((i) => toAdvice(i, 'keep'));

  return { keep, cut };
}

/** describeAdvice に渡す文面テンプレート（translations.ts の該当キー）。 */
export interface AdviceTemplates {
  advice_cut_main: string;
  advice_cut_action: string;
  advice_keep_main: string;
  advice_keep_action: string;
  advice_example: string;
  advice_tentative: string;
}

export interface AdviceText {
  /** 何が起きているか（回数と金額）。 */
  main: string;
  /** 次に何をするか。 */
  action: string;
  /** 代表的な記録。メモがなければ null。 */
  example: string | null;
  /** 評価が少ないときの注意書き。十分あれば null。 */
  note: string | null;
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    k in vars ? String(vars[k]) : `{${k}}`,
  );
}

/** アドバイス 1 件を表示用の文章にする。金額の書式は呼び出し側が渡す。 */
export function describeAdvice(
  a: ActionableAdvice,
  templates: AdviceTemplates,
  yen: (n: number) => string,
): AdviceText {
  const vars = {
    category: a.category,
    rated: a.ratedCount,
    good: a.goodCount,
    bad: a.badCount,
    amount: yen(a.tone === 'cut' ? a.badAmount : a.goodAmount),
    per: yen(a.perPurchase),
    yearly: yen(a.yearlyIfOneLessPerMonth),
    more: Math.max(0, MIN_RATED_FOR_CONFIDENCE - a.ratedCount),
    memo: a.example,
  };
  return {
    main: fill(
      a.tone === 'cut' ? templates.advice_cut_main : templates.advice_keep_main,
      vars,
    ),
    action: fill(
      a.tone === 'cut'
        ? templates.advice_cut_action
        : templates.advice_keep_action,
      vars,
    ),
    example: a.example ? fill(templates.advice_example, vars) : null,
    note: a.tentative ? fill(templates.advice_tentative, vars) : null,
  };
}
