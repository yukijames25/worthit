import type { Transaction } from '../types';
import { isWithin, monthRangeFromDate, type MonthRange } from './period';

/**
 * 月の 👍/👎 振り返り。
 * 「いくら使ったか」ではなく「使ったお金のうち、どれだけが満足につながったか」を
 * 1 か月単位でまとめる。すべて純粋関数。
 */

export interface MonthlyRecap {
  range: MonthRange;
  income: number;
  expense: number;
  /** 支出の件数。 */
  expenseCount: number;
  goodAmount: number;
  badAmount: number;
  unratedAmount: number;
  goodCount: number;
  badCount: number;
  unratedCount: number;
  /** 評価済みの額のうち 👍 の割合 (0–100)。評価が 1 件もなければ null。 */
  satisfactionPct: number | null;
  /** 前月の同じ指標。前月に評価がなければ null。 */
  prevSatisfactionPct: number | null;
  /** 前月との差（ポイント）。どちらかが null なら null。 */
  deltaPct: number | null;
  /** 支出全体に占める 👎 の額の割合 (0–100)。 */
  regretSharePct: number;
  /** 👍 のうち金額の大きい順に最大 3 件。 */
  bestBuys: Transaction[];
  /** 👎 のうち金額の大きい順に最大 3 件。 */
  regrets: Transaction[];
}

/** ある月のひとつ前の月。 */
export function previousMonth(range: MonthRange): MonthRange {
  return monthRangeFromDate(range.year, range.month - 2);
}

function satisfactionPct(good: number, bad: number): number | null {
  const rated = good + bad;
  return rated > 0 ? Math.round((good / rated) * 100) : null;
}

export function buildMonthlyRecap(
  transactions: Transaction[],
  range: MonthRange,
  topN = 3,
): MonthlyRecap {
  const prev = previousMonth(range);
  let income = 0;
  let expense = 0;
  let expenseCount = 0;
  let goodAmount = 0;
  let badAmount = 0;
  let unratedAmount = 0;
  let goodCount = 0;
  let badCount = 0;
  let unratedCount = 0;
  let prevGood = 0;
  let prevBad = 0;
  const goods: Transaction[] = [];
  const bads: Transaction[] = [];

  for (const t of transactions) {
    if (isWithin(prev, t.date)) {
      if (t.type === 'expense') {
        if (t.satisfaction === 'good') prevGood += t.amount;
        else if (t.satisfaction === 'bad') prevBad += t.amount;
      }
      continue;
    }
    if (!isWithin(range, t.date)) continue;
    if (t.type === 'income') {
      income += t.amount;
      continue;
    }
    expense += t.amount;
    expenseCount += 1;
    if (t.satisfaction === 'good') {
      goodAmount += t.amount;
      goodCount += 1;
      goods.push(t);
    } else if (t.satisfaction === 'bad') {
      badAmount += t.amount;
      badCount += 1;
      bads.push(t);
    } else {
      unratedAmount += t.amount;
      unratedCount += 1;
    }
  }

  const byAmount = (a: Transaction, b: Transaction) =>
    b.amount - a.amount || b.date - a.date;
  const current = satisfactionPct(goodAmount, badAmount);
  const previous = satisfactionPct(prevGood, prevBad);

  return {
    range,
    income,
    expense,
    expenseCount,
    goodAmount,
    badAmount,
    unratedAmount,
    goodCount,
    badCount,
    unratedCount,
    satisfactionPct: current,
    prevSatisfactionPct: previous,
    deltaPct: current !== null && previous !== null ? current - previous : null,
    regretSharePct: expense > 0 ? Math.round((badAmount / expense) * 100) : 0,
    bestBuys: goods.sort(byAmount).slice(0, topN),
    regrets: bads.sort(byAmount).slice(0, topN),
  };
}

export type RecapHeadline =
  | 'empty' // 支出の記録がない
  | 'unrated' // 評価が 1 件もない
  | 'great' // 満足度 70% 以上
  | 'mixed' // 40–69%
  | 'regretful'; // 40% 未満

/** 振り返りカードの見出し文を選ぶためのキー。 */
export function recapHeadline(recap: MonthlyRecap): RecapHeadline {
  if (recap.expenseCount === 0) return 'empty';
  if (recap.satisfactionPct === null) return 'unrated';
  if (recap.satisfactionPct >= 70) return 'great';
  if (recap.satisfactionPct < 40) return 'regretful';
  return 'mixed';
}
