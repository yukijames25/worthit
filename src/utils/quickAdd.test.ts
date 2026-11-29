import { describe, expect, it } from 'vitest';
import type { CategoryMeta, Transaction } from '../types';
import {
  buildQuickSuggestions,
  lastUsedCategory,
  parseAmountInput,
  rankCategories,
  sanitizeAmountInput,
} from './quickAdd';

const NOW = new Date(2026, 10, 29, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;

let seq = 0;
function tx(p: Partial<Transaction>): Transaction {
  return {
    id: `t${seq++}`,
    type: 'expense',
    amount: 500,
    category: '外食・カフェ',
    memo: '',
    date: NOW - DAY,
    satisfaction: 'neutral',
    ...p,
  };
}

function preset(label: string): CategoryMeta {
  return { label, emoji: '📦', color: '#000', gradient: '', kind: 'other' };
}

describe('buildQuickSuggestions', () => {
  it('回数の多い「カテゴリ＋金額」を先頭にする', () => {
    const list = [
      tx({ category: '外食・カフェ', amount: 680, memo: '学食', date: NOW - DAY }),
      tx({ category: '外食・カフェ', amount: 680, memo: '学食', date: NOW - 3 * DAY }),
      tx({ category: '外食・カフェ', amount: 680, memo: '学食', date: NOW - 5 * DAY }),
      tx({ category: '交通', amount: 220, date: NOW - 2 * DAY }),
    ];
    const s = buildQuickSuggestions(list, 'expense', NOW);
    expect(s[0]).toMatchObject({ category: '外食・カフェ', amount: 680, count: 3 });
    expect(s[1]).toMatchObject({ category: '交通', amount: 220, count: 1 });
  });

  it('回数が同じなら新しい方を先にする', () => {
    const list = [
      tx({ category: '交通', amount: 220, date: NOW - 10 * DAY }),
      tx({ category: '日用品', amount: 1200, date: NOW - DAY }),
    ];
    const s = buildQuickSuggestions(list, 'expense', NOW);
    expect(s.map((x) => x.category)).toEqual(['日用品', '交通']);
  });

  it('メモは直近のものを採用する', () => {
    const list = [
      tx({ amount: 480, memo: '古いメモ', date: NOW - 9 * DAY }),
      tx({ amount: 480, memo: '新しいメモ', date: NOW - DAY }),
    ];
    expect(buildQuickSuggestions(list, 'expense', NOW)[0].memo).toBe('新しいメモ');
  });

  it('期間外・別種別は含めず、limit を守る', () => {
    const list = [
      tx({ amount: 100, date: NOW - 90 * DAY }),
      tx({ type: 'income', category: '給料', amount: 80000 }),
      ...[1, 2, 3, 4, 5, 6].map((n) => tx({ amount: n * 111, date: NOW - n * DAY })),
    ];
    const s = buildQuickSuggestions(list, 'expense', NOW, 4);
    expect(s).toHaveLength(4);
    expect(s.some((x) => x.amount === 100)).toBe(false);
    expect(s.some((x) => x.category === '給料')).toBe(false);
  });

  it('記録がなければ空配列', () => {
    expect(buildQuickSuggestions([], 'expense', NOW)).toEqual([]);
  });
});

describe('lastUsedCategory', () => {
  it('種別ごとに直近のカテゴリを返す', () => {
    const list = [
      tx({ category: '交通', date: NOW - 5 * DAY }),
      tx({ category: '日用品', date: NOW - DAY }),
      tx({ type: 'income', category: '給料', date: NOW }),
    ];
    expect(lastUsedCategory(list, 'expense')).toBe('日用品');
    expect(lastUsedCategory(list, 'income')).toBe('給料');
  });

  it('記録がなければ null', () => {
    expect(lastUsedCategory([], 'expense')).toBeNull();
  });
});

describe('rankCategories', () => {
  it('よく使う順に並べ、未使用は元の順序のまま後ろに置く', () => {
    const presets = ['A', 'B', 'C', 'D'].map(preset);
    const list = [
      tx({ category: 'C' }),
      tx({ category: 'C' }),
      tx({ category: 'B' }),
    ];
    expect(rankCategories(presets, list, 'expense').map((p) => p.label)).toEqual([
      'C',
      'B',
      'A',
      'D',
    ]);
  });
});

describe('parseAmountInput / sanitizeAmountInput', () => {
  it('全角・カンマ・円記号を受け付ける', () => {
    expect(parseAmountInput('１，２８０円')).toBe(1280);
    expect(parseAmountInput('¥3,000')).toBe(3000);
    expect(parseAmountInput(' 480 ')).toBe(480);
  });

  it('解釈できない入力・0 以下は 0', () => {
    expect(parseAmountInput('abc')).toBe(0);
    expect(parseAmountInput('')).toBe(0);
    expect(parseAmountInput('0')).toBe(0);
    expect(parseAmountInput('-500')).toBe(0);
  });

  it('入力欄用に数字だけ残し、先頭の 0 を落とす', () => {
    expect(sanitizeAmountInput('０１２０')).toBe('120');
    expect(sanitizeAmountInput('1,280円')).toBe('1280');
    expect(sanitizeAmountInput('0')).toBe('0');
  });
});
