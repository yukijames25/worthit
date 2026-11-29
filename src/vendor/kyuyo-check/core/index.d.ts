// worthit 側で書いた型定義（kyuyo-check docs/API.md に準拠）。core/*.js は vendor のまま。

export type CheckStatus = 'ok' | 'diff' | 'confirm' | 'skip';
export type CheckId =
  | 'minimumWage' | 'overtime' | 'lateNight' | 'holiday'
  | 'health' | 'pension' | 'employment' | 'incomeTax' | 'totals';
export type AllowanceKind =
  | 'other' | 'commute' | 'family' | 'attendance' | 'housing'
  | 'separation' | 'education' | 'fixedOvertime';

type Num = number | string | null | undefined;

export interface PayslipInput {
  prefecture?: string;
  periodStart?: string;
  periodEnd?: string;
  payDate?: string;
  wageType?: 'hourly' | 'daily' | 'monthly';
  hourlyWage?: Num;
  dailyWage?: Num;
  dailyHours?: Num;
  monthlyWage?: Num;
  monthlyAvgHours?: Num;
  allowances?: Array<{ name?: string; amount: Num; kind?: AllowanceKind }>;
  hours?: { regular?: Num; overtime?: Num; lateNight?: Num; holiday?: Num };
  pay?: { base?: Num; overtime?: Num; lateNight?: Num; holiday?: Num; other?: Num };
  grossReported?: Num;
  netReported?: Num;
  deductions?: {
    health?: Num; care?: Num; childSupport?: Num; pension?: Num;
    employment?: Num; incomeTax?: Num; residentTax?: Num; other?: Num;
  };
  age?: Num;
  insurer?: 'kyoukai' | 'kumiai' | 'none';
  standardMonthly?: Num;
  dependents?: Num;
  taxColumn?: 'kou' | 'otsu';
  business?: 'general' | 'agri' | 'construction';
}

export interface CheckSource {
  name: string;
  url: string;
  checked: string;
  status: 'primary' | 'partial' | 'unconfirmed';
  note: string | null;
}

export interface CheckResult {
  id: CheckId;
  title: string;
  status: CheckStatus;
  approximate: boolean;
  actual: number | null;
  expected: number | null;
  difference: number | null;
  formula: string;
  message: string;
  ask: string | null;
  sources: CheckSource[];
}

export interface PayslipReport {
  input: Record<string, unknown>;
  checks: CheckResult[];
  summary: Record<CheckStatus, number>;
  asks: Array<{ id: CheckId; title: string; ask: string }>;
  disclaimer: string;
  dataChecked: string;
}

export function checkPayslip(input: PayslipInput): PayslipReport;
export function yen(n: number | null | undefined): string;
export function num(v: unknown): number | null;
export const PREFECTURES: string[];
export const DATA_CHECKED: string;
export const DISCLAIMER: string;
