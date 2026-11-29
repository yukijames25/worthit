// 給与明細チェック: 画面の入力（文字列）を kyuyo-check core の入力に変換する。
// 計算はすべてブラウザの中（core は通信・保存をしない）。ここでも何も保存しない。

import type { Transaction } from '../types';
import type { PayslipInput } from '../vendor/kyuyo-check/core/index.js';
import { monthRangeOf, isWithin } from './period';
import { toDateKey } from './format';

/** 画面のフォーム。すべて文字列（空欄 = 未入力）。 */
export interface PayslipForm {
  prefecture: string;
  payDate: string;
  periodStart: string;
  periodEnd: string;
  wageType: 'hourly' | 'monthly';
  hourlyWage: string;
  monthlyWage: string;
  monthlyAvgHours: string;
  age: string;
  dependents: string;
  insurer: 'kyoukai' | 'kumiai' | 'none';
  standardMonthly: string;
  hoursRegular: string;
  hoursOvertime: string;
  hoursLateNight: string;
  hoursHoliday: string;
  payBase: string;
  payOvertime: string;
  payLateNight: string;
  payHoliday: string;
  commute: string;
  otherAllowance: string;
  grossReported: string;
  dedHealth: string;
  dedPension: string;
  dedEmployment: string;
  dedIncomeTax: string;
  dedResidentTax: string;
  dedOther: string;
  netReported: string;
}

/** 支給日の前月 1 日〜末日（多くの職場の「前月締め・当月払い」）。 */
export function previousMonthPeriod(payDateKey: string): { start: string; end: string } {
  const [y, m] = payDateKey.split('-').map(Number);
  if (!y || !m) return { start: '', end: '' };
  const first = new Date(y, m - 2, 1, 12);
  const last = new Date(y, m - 1, 0, 12);
  return { start: toDateKey(first.getTime()), end: toDateKey(last.getTime()) };
}

export function emptyPayslipForm(now = Date.now()): PayslipForm {
  const payDate = toDateKey(now);
  const period = previousMonthPeriod(payDate);
  return {
    prefecture: '',
    payDate,
    periodStart: period.start,
    periodEnd: period.end,
    wageType: 'hourly',
    hourlyWage: '',
    monthlyWage: '',
    monthlyAvgHours: '',
    age: '',
    dependents: '0',
    insurer: 'kyoukai',
    standardMonthly: '',
    hoursRegular: '',
    hoursOvertime: '',
    hoursLateNight: '',
    hoursHoliday: '',
    payBase: '',
    payOvertime: '',
    payLateNight: '',
    payHoliday: '',
    commute: '',
    otherAllowance: '',
    grossReported: '',
    dedHealth: '',
    dedPension: '',
    dedEmployment: '',
    dedIncomeTax: '',
    dedResidentTax: '',
    dedOther: '',
    netReported: '',
  };
}

/** 空欄は undefined（core 側で「未入力 → その検算は skip」になる）。 */
function opt(s: string): string | undefined {
  const v = s.trim();
  return v === '' ? undefined : v;
}

export function buildPayslipInput(f: PayslipForm): PayslipInput {
  const allowances: NonNullable<PayslipInput['allowances']> = [];
  if (opt(f.commute)) allowances.push({ name: '通勤手当', amount: f.commute, kind: 'commute' });
  if (opt(f.otherAllowance)) {
    allowances.push({ name: 'その他の手当', amount: f.otherAllowance, kind: 'other' });
  }
  const input: PayslipInput = {
    prefecture: opt(f.prefecture),
    periodStart: opt(f.periodStart),
    periodEnd: opt(f.periodEnd),
    payDate: opt(f.payDate),
    wageType: f.wageType,
    allowances,
    hours: {
      regular: opt(f.hoursRegular),
      overtime: opt(f.hoursOvertime),
      lateNight: opt(f.hoursLateNight),
      holiday: opt(f.hoursHoliday),
    },
    pay: {
      base: opt(f.payBase),
      overtime: opt(f.payOvertime),
      lateNight: opt(f.payLateNight),
      holiday: opt(f.payHoliday),
    },
    grossReported: opt(f.grossReported),
    netReported: opt(f.netReported),
    deductions: {
      health: opt(f.dedHealth),
      pension: opt(f.dedPension),
      employment: opt(f.dedEmployment),
      incomeTax: opt(f.dedIncomeTax),
      residentTax: opt(f.dedResidentTax),
      other: opt(f.dedOther),
    },
    age: opt(f.age),
    insurer: f.insurer,
    standardMonthly: opt(f.standardMonthly),
    dependents: opt(f.dependents),
  };
  if (f.wageType === 'hourly') {
    input.hourlyWage = opt(f.hourlyWage);
  } else {
    input.monthlyWage = opt(f.monthlyWage);
    input.monthlyAvgHours = opt(f.monthlyAvgHours);
  }
  return input;
}

/** 選択肢に出す「今月の収入」。給料を先に、新しい順。 */
export function incomeCandidates(
  transactions: Transaction[],
  now = Date.now(),
): Transaction[] {
  const range = monthRangeOf(now);
  return transactions
    .filter((t) => t.type === 'income' && isWithin(range, t.date))
    .sort((a, b) => {
      const sa = a.category === '給料' ? 0 : 1;
      const sb = b.category === '給料' ? 0 : 1;
      return sa - sb || b.date - a.date;
    });
}

/** 既存の収入の記録から、差引支給額と支給日を埋める。 */
export function applyIncomeToForm(f: PayslipForm, tx: Transaction): PayslipForm {
  const payDate = toDateKey(tx.date);
  const period = previousMonthPeriod(payDate);
  return {
    ...f,
    netReported: String(tx.amount),
    payDate,
    periodStart: f.periodStart && f.payDate === payDate ? f.periodStart : period.start,
    periodEnd: f.periodEnd && f.payDate === payDate ? f.periodEnd : period.end,
  };
}

/** 半角の正の整数として読めたら返す（全角・カンマ・「円」も可）。 */
export function parseYen(s: string): number | null {
  const v = s
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,，円\s]/g, '');
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

export type RecordPlan =
  | { kind: 'none' }
  | { kind: 'add'; amount: number }
  | { kind: 'update'; id: string; amount: number; from: number }
  | { kind: 'same'; id: string; amount: number };

/**
 * 「手取りを収入として記録」ボタンで何をするか。
 * 保存するのは差引支給額（手取り）1 件だけ。明細の内訳は保存しない。
 */
export function planIncomeRecord(
  f: PayslipForm,
  linked: Transaction | null,
): RecordPlan {
  const amount = parseYen(f.netReported);
  if (amount === null) return { kind: 'none' };
  if (!linked) return { kind: 'add', amount };
  if (linked.amount === amount) return { kind: 'same', id: linked.id, amount };
  return { kind: 'update', id: linked.id, amount, from: linked.amount };
}

/** 記録に付けるメモ。明細の数字は入れない。 */
export const PAYSLIP_MEMO = '給与明細チェック済み';
