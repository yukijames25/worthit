import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { applyUpdate } from './useTransactions';

const base: Transaction = {
  id: 'x1',
  type: 'expense',
  amount: 1280,
  category: '外食・カフェ',
  memo: 'ランチ',
  date: new Date(2026, 10, 20, 12).getTime(),
  satisfaction: 'good',
  imagePath: 'u/x1.jpg',
};

describe('applyUpdate', () => {
  it('金額・カテゴリ・メモ・日付を書き換え、id と満足度と画像は保つ', () => {
    const next = applyUpdate(base, {
      type: 'expense',
      amount: 980.4,
      category: ' 食費 ',
      memo: ' お弁当 ',
      date: new Date(2026, 10, 21, 12).getTime(),
    });
    expect(next).toEqual({
      ...base,
      amount: 980,
      category: '食費',
      memo: 'お弁当',
      date: new Date(2026, 10, 21, 12).getTime(),
    });
  });

  it('収入に変えたら満足度は未評価に戻す', () => {
    const next = applyUpdate(base, {
      type: 'income',
      amount: 5000,
      category: 'お小遣い',
      memo: '',
      date: base.date,
    });
    expect(next.type).toBe('income');
    expect(next.satisfaction).toBe('neutral');
  });

  it('カテゴリが空なら「その他」、金額は負にしない', () => {
    const next = applyUpdate(base, {
      type: 'expense',
      amount: -10,
      category: '   ',
      memo: '',
      date: base.date,
    });
    expect(next.category).toBe('その他');
    expect(next.amount).toBe(0);
  });

  it('元のオブジェクトは変更しない', () => {
    const copy = { ...base };
    applyUpdate(base, { type: 'income', amount: 1, category: 'a', memo: '', date: 0 });
    expect(base).toEqual(copy);
  });
});
