import { describe, expect, it } from 'vitest';
import type { Satisfaction, Transaction } from '../types';
import {
  buildActionableAdvice,
  buildRecommendations,
  describeAdvice,
  type AdviceTemplates,
} from './advice';

const NOW = new Date(2026, 10, 29, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

let seq = 0;
function exp(
  category: string,
  amount: number,
  satisfaction: Satisfaction,
  daysAgo = 1,
  memo = '',
): Transaction {
  return {
    id: `a${seq++}`,
    type: 'expense',
    amount,
    category,
    memo,
    date: NOW - daysAgo * DAY,
    satisfaction,
  };
}

const TEMPLATES: AdviceTemplates = {
  advice_cut_main: '{rated}回中{bad}回が👎 合計{amount} 1回{per}',
  advice_cut_action: '{category}を月1回見送ると{per}、年{yearly}',
  advice_keep_main: '{rated}回中{good}回が👍 合計{amount} 1回{per}',
  advice_keep_action: '{category}の{per}は確保',
  advice_example: '例:{memo}',
  advice_tentative: 'まだ{rated}件。あと{more}件',
};
const yen = (n: number) => `¥${n}`;

describe('buildActionableAdvice', () => {
  it('👎 が多いカテゴリを回数・金額つきで cut に入れる', () => {
    const { cut } = buildActionableAdvice(
      [
        exp('コンビニ', 600, 'bad', 2, '深夜のスイーツ'),
        exp('コンビニ', 900, 'bad', 5, 'なんとなく買った雑誌'),
        exp('コンビニ', 300, 'good', 7),
        exp('コンビニ', 500, 'neutral', 8),
      ],
      NOW,
    );
    expect(cut).toHaveLength(1);
    expect(cut[0]).toMatchObject({
      category: 'コンビニ',
      tone: 'cut',
      ratedCount: 3,
      badCount: 2,
      badAmount: 1500,
      perPurchase: 750,
      yearlyIfOneLessPerMonth: 9000,
      tentative: false,
      example: 'なんとなく買った雑誌',
    });
  });

  it('👍 が多いカテゴリは keep に入り、節約額は出さない', () => {
    const { keep, cut } = buildActionableAdvice(
      [
        exp('推し活', 3000, 'good', 1, 'ライブ'),
        exp('推し活', 5000, 'good', 10, '遠征'),
        exp('推し活', 1000, 'good', 20),
      ],
      NOW,
    );
    expect(cut).toHaveLength(0);
    expect(keep[0]).toMatchObject({
      category: '推し活',
      tone: 'keep',
      goodCount: 3,
      goodAmount: 9000,
      perPurchase: 3000,
      yearlyIfOneLessPerMonth: 0,
      example: '遠征',
    });
  });

  it('評価が 3 件未満なら tentative にする', () => {
    const { keep } = buildActionableAdvice([exp('交際費', 6800, 'good')], NOW);
    expect(keep[0].tentative).toBe(true);
  });

  it('後悔額の大きい順に並べ、limit を守る', () => {
    const list = ['A', 'B', 'C', 'D'].flatMap((c, i) => [
      exp(c, (i + 1) * 1000, 'bad'),
    ]);
    const { cut } = buildActionableAdvice(list, NOW, 3);
    expect(cut.map((c) => c.category)).toEqual(['D', 'C', 'B']);
  });

  it('対象期間より古い評価と収入は使わない', () => {
    const income: Transaction = { ...exp('給料', 90000, 'neutral'), type: 'income' };
    const { cut, keep } = buildActionableAdvice(
      [exp('浪費', 5000, 'bad', 200), income],
      NOW,
    );
    expect(cut).toHaveLength(0);
    expect(keep).toHaveLength(0);
  });

  it('未評価だけのカテゴリは出さない', () => {
    const { cut, keep } = buildActionableAdvice([exp('日用品', 980, 'neutral')], NOW);
    expect(cut).toHaveLength(0);
    expect(keep).toHaveLength(0);
  });
});

describe('describeAdvice', () => {
  it('cut: 回数・合計・1 回あたり・年間の目安が文章に入る', () => {
    const { cut } = buildActionableAdvice(
      [
        exp('コンビニ', 600, 'bad', 2, '深夜のスイーツ'),
        exp('コンビニ', 900, 'bad', 5),
        exp('コンビニ', 300, 'good', 7),
      ],
      NOW,
    );
    const text = describeAdvice(cut[0], TEMPLATES, yen);
    expect(text.main).toBe('3回中2回が👎 合計¥1500 1回¥750');
    expect(text.action).toBe('コンビニを月1回見送ると¥750、年¥9000');
    expect(text.note).toBeNull();
  });

  it('keep: 評価が少なければ注意書きがつき、メモがなければ例は出ない', () => {
    const { keep } = buildActionableAdvice([exp('交際費', 6800, 'good')], NOW);
    const text = describeAdvice(keep[0], TEMPLATES, yen);
    expect(text.main).toBe('1回中1回が👍 合計¥6800 1回¥6800');
    expect(text.note).toBe('まだ1件。あと2件');
    expect(text.example).toBeNull();
  });

  it('メモがあれば代表例を出す', () => {
    const { keep } = buildActionableAdvice([exp('自己投資', 2480, 'good', 1, '新刊')], NOW);
    expect(describeAdvice(keep[0], TEMPLATES, yen).example).toBe('例:新刊');
  });
});

describe('buildRecommendations (件数の修正)', () => {
  it('goodCount / badCount が実際の件数になる', () => {
    const { recommended } = buildRecommendations([
      exp('読書', 1500, 'good'),
      exp('読書', 1500, 'good'),
      exp('読書', 1500, 'good'),
      exp('読書', 500, 'bad'),
    ]);
    expect(recommended[0]).toMatchObject({ goodCount: 3, badCount: 1 });
  });
});
