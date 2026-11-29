import { describe, expect, it } from 'vitest';
import type { Satisfaction, Transaction } from '../types';
import { monthRangeFromDate } from './period';
import { buildMonthlyRecap, previousMonth, recapHeadline } from './recap';

const NOV = monthRangeFromDate(2026, 10);

let seq = 0;
function exp(
  amount: number,
  satisfaction: Satisfaction,
  day: number,
  month0 = 10,
  memo = '',
): Transaction {
  return {
    id: `r${seq++}`,
    type: 'expense',
    amount,
    category: '外食・カフェ',
    memo,
    date: new Date(2026, month0, day, 12).getTime(),
    satisfaction,
  };
}

describe('previousMonth', () => {
  it('前の月を返す', () => {
    expect(previousMonth(NOV).key).toBe('2026-10');
  });
  it('1 月の前は前年の 12 月', () => {
    expect(previousMonth(monthRangeFromDate(2026, 0)).key).toBe('2025-12');
  });
});

describe('buildMonthlyRecap', () => {
  it('👍 / 👎 / 未評価を金額と件数で分ける', () => {
    const r = buildMonthlyRecap(
      [exp(3000, 'good', 3), exp(1000, 'bad', 5), exp(500, 'neutral', 7), exp(700, 'neutral', 9)],
      NOV,
    );
    expect(r.expense).toBe(5200);
    expect(r.expenseCount).toBe(4);
    expect([r.goodAmount, r.badAmount, r.unratedAmount]).toEqual([3000, 1000, 1200]);
    expect([r.goodCount, r.badCount, r.unratedCount]).toEqual([1, 1, 2]);
    expect(r.satisfactionPct).toBe(75);
    expect(r.regretSharePct).toBe(19);
  });

  it('収入は支出の集計に混ぜない', () => {
    const income: Transaction = {
      id: 'i1',
      type: 'income',
      amount: 80000,
      category: '給料',
      memo: '',
      date: new Date(2026, 10, 25, 12).getTime(),
      satisfaction: 'neutral',
    };
    const r = buildMonthlyRecap([income, exp(1000, 'good', 2)], NOV);
    expect(r.income).toBe(80000);
    expect(r.expense).toBe(1000);
    expect(r.unratedCount).toBe(0);
  });

  it('ベスト / 後悔は金額の大きい順に最大 3 件', () => {
    const r = buildMonthlyRecap(
      [
        exp(100, 'good', 1, 10, 'a'),
        exp(900, 'good', 2, 10, 'b'),
        exp(500, 'good', 3, 10, 'c'),
        exp(300, 'good', 4, 10, 'd'),
        exp(2000, 'bad', 5, 10, 'x'),
        exp(400, 'bad', 6, 10, 'y'),
      ],
      NOV,
    );
    expect(r.bestBuys.map((t) => t.memo)).toEqual(['b', 'c', 'd']);
    expect(r.regrets.map((t) => t.memo)).toEqual(['x', 'y']);
  });

  it('前月と比べた満足度の差を出す', () => {
    const r = buildMonthlyRecap(
      [
        exp(800, 'good', 3),
        exp(200, 'bad', 4),
        exp(500, 'good', 10, 9),
        exp(500, 'bad', 11, 9),
      ],
      NOV,
    );
    expect(r.satisfactionPct).toBe(80);
    expect(r.prevSatisfactionPct).toBe(50);
    expect(r.deltaPct).toBe(30);
  });

  it('前月に評価がなければ差は null', () => {
    const r = buildMonthlyRecap([exp(800, 'good', 3), exp(500, 'neutral', 10, 9)], NOV);
    expect(r.prevSatisfactionPct).toBeNull();
    expect(r.deltaPct).toBeNull();
  });

  it('対象月の外の記録は数えない', () => {
    const r = buildMonthlyRecap([exp(999, 'bad', 1, 11), exp(999, 'bad', 1, 8)], NOV);
    expect(r.expense).toBe(0);
    expect(r.satisfactionPct).toBeNull();
    expect(r.regretSharePct).toBe(0);
  });
});

describe('recapHeadline', () => {
  it('状況に応じた見出しキーを返す', () => {
    expect(recapHeadline(buildMonthlyRecap([], NOV))).toBe('empty');
    expect(recapHeadline(buildMonthlyRecap([exp(500, 'neutral', 2)], NOV))).toBe('unrated');
    expect(recapHeadline(buildMonthlyRecap([exp(900, 'good', 2), exp(100, 'bad', 3)], NOV))).toBe('great');
    expect(recapHeadline(buildMonthlyRecap([exp(500, 'good', 2), exp(500, 'bad', 3)], NOV))).toBe('mixed');
    expect(recapHeadline(buildMonthlyRecap([exp(100, 'good', 2), exp(900, 'bad', 3)], NOV))).toBe('regretful');
  });
});
