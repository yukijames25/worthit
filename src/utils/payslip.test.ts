import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkPayslip } from '../vendor/kyuyo-check/core/index.js';
import {
  applyIncomeToForm,
  buildPayslipInput,
  emptyPayslipForm,
  incomeCandidates,
  parseYen,
  planIncomeRecord,
  previousMonthPeriod,
  type PayslipForm,
} from './payslip';
import type { Transaction } from '../types';

const NOW = new Date(2026, 10, 15, 12).getTime(); // 2026-11-15

// kyuyo-check docs/API.md の例と同じ数字（大阪・時給 1,250 円）
function osakaForm(): PayslipForm {
  return {
    ...emptyPayslipForm(NOW),
    prefecture: '大阪',
    periodStart: '2026-10-01',
    periodEnd: '2026-10-31',
    payDate: '2026-11-15',
    wageType: 'hourly',
    hourlyWage: '1250',
    hoursRegular: '120',
    hoursOvertime: '10',
    hoursLateNight: '8',
    payBase: '150000',
    payOvertime: '15625',
    payLateNight: '2000',
    commute: '10000',
    dedHealth: '9324', // 健康保険 + 子ども・子育て支援金を同じ欄に
    dedPension: '16470',
    dedEmployment: '888',
    dedIncomeTax: '1960',
    age: '25',
    standardMonthly: '180000',
    dependents: '0',
  };
}

function tx(p: Partial<Transaction>): Transaction {
  return {
    id: p.id ?? Math.random().toString(36).slice(2),
    type: p.type ?? 'income',
    amount: p.amount ?? 0,
    category: p.category ?? '給料',
    memo: p.memo ?? '',
    date: p.date ?? NOW,
    satisfaction: 'neutral',
  };
}

describe('previousMonthPeriod', () => {
  it('支給日の前月 1 日〜末日', () => {
    expect(previousMonthPeriod('2026-11-25')).toEqual({ start: '2026-10-01', end: '2026-10-31' });
    expect(previousMonthPeriod('2026-01-10')).toEqual({ start: '2025-12-01', end: '2025-12-31' });
    expect(previousMonthPeriod('2026-03-25')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
  });
});

describe('buildPayslipInput', () => {
  it('空欄は undefined、手当は kind つき', () => {
    const input = buildPayslipInput(osakaForm());
    expect(input.prefecture).toBe('大阪');
    expect(input.hourlyWage).toBe('1250');
    expect(input.monthlyWage).toBeUndefined();
    expect(input.allowances).toEqual([{ name: '通勤手当', amount: '10000', kind: 'commute' }]);
    expect(input.deductions?.residentTax).toBeUndefined();
    expect(input.grossReported).toBeUndefined();
  });

  it('月給のときは時給を渡さない', () => {
    const input = buildPayslipInput({
      ...osakaForm(),
      wageType: 'monthly',
      monthlyWage: '220000',
      monthlyAvgHours: '160',
    });
    expect(input.hourlyWage).toBeUndefined();
    expect(input.monthlyWage).toBe('220000');
    expect(input.monthlyAvgHours).toBe('160');
  });
});

describe('checkPayslip（vendor の core）との結合', () => {
  afterEach(() => vi.restoreAllMocks());

  it('API.md の例: 深夜割増だけ少なく見え（8h×1,250×25%=2,500 > 2,000）、ほかは ok', () => {
    const r = checkPayslip(buildPayslipInput(osakaForm()));
    const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
    expect(byId.minimumWage.status).toBe('ok');
    expect(byId.overtime.status).toBe('ok');
    expect(byId.lateNight.status).toBe('diff');
    expect(byId.lateNight.expected).toBe(2500);
    expect(byId.pension.status).toBe('ok');
    expect(byId.employment.status).toBe('ok');
    expect(byId.health.status).toBe('ok');
    // 法定休日の時間は 0 → skip
    expect(byId.holiday.status).toBe('skip');
    // どの結果にも計算式がある（skip 以外）・出典 URL は https
    for (const c of r.checks) {
      if (c.status !== 'skip') expect(c.formula.length).toBeGreaterThan(0);
      for (const s of c.sources) expect(s.url).toMatch(/^https:\/\//);
    }
  });

  it('残業代が少ないと diff になり、会社に確認することが出る', () => {
    const r = checkPayslip(buildPayslipInput({ ...osakaForm(), payOvertime: '12500' }));
    const ot = r.checks.find((c) => c.id === 'overtime')!;
    expect(ot.status).toBe('diff');
    expect(ot.difference).toBeLessThan(0);
    expect(r.asks.some((a) => a.id === 'overtime')).toBe(true);
  });

  it('標準報酬月額を空欄にすると社会保険は approximate（最大でも要確認）', () => {
    const r = checkPayslip(buildPayslipInput({ ...osakaForm(), standardMonthly: '' }));
    const health = r.checks.find((c) => c.id === 'health')!;
    expect(health.approximate).toBe(true);
    expect(health.status).not.toBe('diff');
  });

  it('結果の文に「違法」「未払い」「違反」を使わない', () => {
    const r = checkPayslip(buildPayslipInput({ ...osakaForm(), hourlyWage: '900', payOvertime: '1' }));
    const text = r.checks.map((c) => c.message + (c.ask ?? '')).join('\n');
    expect(text).not.toMatch(/違法|未払い|違反/);
  });

  it('検算は通信も保存もしない', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { setItem, getItem: vi.fn(), removeItem: vi.fn() });
    checkPayslip(buildPayslipInput(osakaForm()));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('今月の収入から埋める', () => {
  it('今月の収入だけ、給料を先に出す', () => {
    const list = incomeCandidates(
      [
        tx({ id: 'side', category: '副業', amount: 5000, date: NOW + 1000 }),
        tx({ id: 'salary', category: '給料', amount: 180000 }),
        tx({ id: 'old', category: '給料', amount: 170000, date: new Date(2026, 9, 25).getTime() }),
        tx({ id: 'exp', type: 'expense', category: '食費', amount: 800 }),
      ],
      NOW,
    );
    expect(list.map((t) => t.id)).toEqual(['salary', 'side']);
  });

  it('差引支給額・支給日・前月の期間が入る', () => {
    const f = applyIncomeToForm(emptyPayslipForm(NOW), tx({ amount: 181234, date: new Date(2026, 10, 25, 12).getTime() }));
    expect(f.netReported).toBe('181234');
    expect(f.payDate).toBe('2026-11-25');
    expect(f.periodStart).toBe('2026-10-01');
    expect(f.periodEnd).toBe('2026-10-31');
  });
});

describe('planIncomeRecord', () => {
  it('差引支給額が空・不正なら何もしない', () => {
    expect(planIncomeRecord({ ...emptyPayslipForm(NOW), netReported: '' }, null)).toEqual({ kind: 'none' });
    expect(planIncomeRecord({ ...emptyPayslipForm(NOW), netReported: 'abc' }, null)).toEqual({ kind: 'none' });
  });
  it('選んだ記録がなければ追加', () => {
    expect(planIncomeRecord({ ...emptyPayslipForm(NOW), netReported: '181,234円' }, null)).toEqual({ kind: 'add', amount: 181234 });
  });
  it('選んだ記録と金額が違えば更新、同じなら何もしない', () => {
    const linked = tx({ id: 'a', amount: 180000 });
    expect(planIncomeRecord({ ...emptyPayslipForm(NOW), netReported: '181234' }, linked)).toEqual({ kind: 'update', id: 'a', amount: 181234, from: 180000 });
    expect(planIncomeRecord({ ...emptyPayslipForm(NOW), netReported: '180000' }, linked)).toEqual({ kind: 'same', id: 'a', amount: 180000 });
  });
  it('parseYen は全角・カンマ・円を読む', () => {
    expect(parseYen('１８０，０００円')).toBe(180000);
    expect(parseYen('0')).toBeNull();
    expect(parseYen('-5')).toBeNull();
  });
});
