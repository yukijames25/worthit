import { useMemo, useRef, useState } from 'react';
import { ExternalLink, FileCheck2, ShieldCheck, X } from 'lucide-react';
import type { Transaction } from '../types';
import {
  checkPayslip,
  yen,
  PREFECTURES,
  DATA_CHECKED,
  type CheckResult,
  type CheckStatus,
  type PayslipReport,
} from '../vendor/kyuyo-check/core/index.js';
import {
  applyIncomeToForm,
  buildPayslipInput,
  emptyPayslipForm,
  incomeCandidates,
  planIncomeRecord,
  type PayslipForm,
} from '../utils/payslip';
import { formatYen, fromDateKey } from '../utils/format';

interface Props {
  onClose: () => void;
  transactions: Transaction[];
  /** 手取りを「給料」として 1 件記録する。 */
  onRecordIncome: (amount: number, date: number) => void;
  /** 選んだ収入の記録の金額を手取りに合わせる。 */
  onUpdateIncome: (tx: Transaction, amount: number) => void;
}

const STATUS_LABEL: Record<CheckStatus, string> = {
  ok: '規則どおり',
  diff: '少なく見えます',
  confirm: '要確認',
  skip: '未チェック',
};

const STATUS_CLASS: Record<CheckStatus, string> = {
  ok: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  diff: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  confirm: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
  skip: 'bg-ink-100 text-ink-500 dark:bg-night-700 dark:text-night-300',
};

const SOURCE_STATUS: Record<string, string> = {
  primary: '一次資料',
  partial: '一部確認',
  unconfirmed: '未確認',
};

/**
 * 給与明細チェック。計算は kyuyo-check core（src/vendor）でブラウザ内だけで行う。
 * 入力はこのシートを閉じると消える。保存は「手取りを収入として記録」を押したときの 1 件だけ。
 */
export function PayslipCheckSheet({
  onClose,
  transactions,
  onRecordIncome,
  onUpdateIncome,
}: Props) {
  const [form, setForm] = useState<PayslipForm>(() => emptyPayslipForm());
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const [report, setReport] = useState<PayslipReport | null>(null);
  const [recorded, setRecorded] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const candidates = useMemo(() => incomeCandidates(transactions), [transactions]);
  const linked = candidates.find((t) => t.id === linkedId) ?? null;
  const plan = planIncomeRecord(form, linked);

  const set = <K extends keyof PayslipForm>(key: K, value: PayslipForm[K]) => {
    setForm((p) => ({ ...p, [key]: value }));
    setRecorded(false);
  };

  const pickIncome = (tx: Transaction) => {
    if (linkedId === tx.id) {
      setLinkedId(null);
      return;
    }
    setLinkedId(tx.id);
    setForm((p) => applyIncomeToForm(p, tx));
    setRecorded(false);
  };

  const runCheck = () => {
    setReport(checkPayslip(buildPayslipInput(form)));
    requestAnimationFrame(() =>
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const record = () => {
    if (plan.kind === 'add') {
      onRecordIncome(plan.amount, fromDateKey(form.payDate));
      setRecorded(true);
    } else if (plan.kind === 'update' && linked) {
      onUpdateIncome(linked, plan.amount);
      setRecorded(true);
    }
  };

  const shown = report?.checks.filter((c) => c.status !== 'skip') ?? [];
  const skipped = report?.checks.filter((c) => c.status === 'skip') ?? [];

  return (
    <div className="fixed inset-0 z-40">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payslip-title"
        data-payslip-sheet
        className={[
          'absolute inset-x-0 bottom-0 max-h-[94vh] overflow-y-auto rounded-t-[28px]',
          'mx-auto max-w-md',
          'bg-white text-ink-900 dark:bg-night-900 dark:text-night-100',
          'shadow-ios-lg animate-sheet-up safe-bottom',
        ].join(' ')}
      >
        <div className="sticky top-0 z-10 pt-2 pb-3 px-5 bg-white/95 dark:bg-night-900/95 backdrop-blur-xl">
          <div className="mx-auto h-1 w-10 rounded-full bg-ink-200 dark:bg-night-600 mb-3" />
          <div className="flex items-center justify-between">
            <h2 id="payslip-title" className="text-[1.0625rem] font-bold flex items-center gap-1.5">
              <FileCheck2 size={18} className="text-brand-500" />
              給与明細チェック
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="tap-shrink size-11 rounded-full bg-ink-100 dark:bg-night-700 flex items-center justify-center text-ink-600 dark:text-night-200"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mt-1.5 flex items-start gap-1.5 text-[0.6875rem] leading-snug text-ink-500 dark:text-night-300">
            <ShieldCheck size={13} className="shrink-0 mt-px text-emerald-500" />
            入力した数字はこの端末の中だけで計算します。送信も保存もしません（閉じると消えます）。
          </p>
        </div>

        <div className="px-5 pb-8 space-y-4">
          {/* 今月の収入から始める */}
          {candidates.length > 0 && (
            <Group title="今月の収入から始める" note="選ぶと、その金額を差引支給額（手取り）に入れます。">
              <div className="flex flex-wrap gap-2">
                {candidates.slice(0, 6).map((tx) => {
                  const active = tx.id === linkedId;
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => pickIncome(tx)}
                      aria-pressed={active}
                      className={[
                        'tap-shrink min-h-11 rounded-2xl px-3 text-left text-[0.75rem] border',
                        active
                          ? 'bg-brand-500 text-white border-brand-500'
                          : 'bg-ink-50 border-ink-100 dark:bg-night-800 dark:border-night-700',
                      ].join(' ')}
                    >
                      <div className="font-bold tabular-nums">{formatYen(tx.amount)}</div>
                      <div className={active ? 'text-white/85' : 'text-ink-500 dark:text-night-300'}>
                        {tx.category} · {new Date(tx.date).getMonth() + 1}/{new Date(tx.date).getDate()}
                      </div>
                    </button>
                  );
                })}
              </div>
            </Group>
          )}

          <Group title="基本">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className={labelCls}>働く都道府県</span>
                <select
                  value={form.prefecture}
                  onChange={(e) => set('prefecture', e.target.value)}
                  className={inputCls}
                >
                  <option value="">選んでください</option>
                  {PREFECTURES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <TextField label="支給日" type="date" value={form.payDate} onChange={(v) => set('payDate', v)} />
              <TextField label="働いた期間（初日）" type="date" value={form.periodStart} onChange={(v) => set('periodStart', v)} />
              <TextField label="働いた期間（末日）" type="date" value={form.periodEnd} onChange={(v) => set('periodEnd', v)} />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-2xl bg-ink-50 dark:bg-night-800 p-1" role="radiogroup" aria-label="給与の形">
              {(['hourly', 'monthly'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  role="radio"
                  aria-checked={form.wageType === w}
                  onClick={() => set('wageType', w)}
                  className={[
                    'min-h-11 rounded-xl text-[0.8125rem] font-semibold',
                    form.wageType === w
                      ? 'bg-white shadow-ios text-ink-900 dark:bg-night-600 dark:text-night-100'
                      : 'text-ink-500 dark:text-night-300',
                  ].join(' ')}
                >
                  {w === 'hourly' ? '時給' : '月給'}
                </button>
              ))}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              {form.wageType === 'hourly' ? (
                <NumField label="時給（円）" value={form.hourlyWage} onChange={(v) => set('hourlyWage', v)} />
              ) : (
                <>
                  <NumField label="月給・基本給（円）" value={form.monthlyWage} onChange={(v) => set('monthlyWage', v)} />
                  <NumField label="月平均所定労働時間" value={form.monthlyAvgHours} onChange={(v) => set('monthlyAvgHours', v)} decimal />
                </>
              )}
              <NumField label="年齢" value={form.age} onChange={(v) => set('age', v)} />
              <NumField label="扶養親族等の数" value={form.dependents} onChange={(v) => set('dependents', v)} />
              <label className="block">
                <span className={labelCls}>加入している健康保険</span>
                <select
                  value={form.insurer}
                  onChange={(e) => set('insurer', e.target.value as PayslipForm['insurer'])}
                  className={inputCls}
                >
                  <option value="kyoukai">協会けんぽ</option>
                  <option value="kumiai">健康保険組合</option>
                  <option value="none">加入していない</option>
                </select>
              </label>
              <NumField
                label="標準報酬月額（任意）"
                value={form.standardMonthly}
                onChange={(v) => set('standardMonthly', v)}
                placeholder="空欄なら見当で計算"
              />
            </div>
          </Group>

          <Group title="勤務時間" note="時間外は「法定」時間外（1日8時間・週40時間を超えた分）。">
            <div className="grid grid-cols-2 gap-2.5">
              <NumField label="所定内（時間）" value={form.hoursRegular} onChange={(v) => set('hoursRegular', v)} decimal />
              <NumField label="時間外（時間）" value={form.hoursOvertime} onChange={(v) => set('hoursOvertime', v)} decimal />
              <NumField label="深夜 22〜5時（時間）" value={form.hoursLateNight} onChange={(v) => set('hoursLateNight', v)} decimal />
              <NumField label="法定休日（時間）" value={form.hoursHoliday} onChange={(v) => set('hoursHoliday', v)} decimal />
            </div>
          </Group>

          <Group title="支給" note="深夜手当は割増分（25%）だけの額を入れてください。">
            <div className="grid grid-cols-2 gap-2.5">
              <NumField label="基本給" value={form.payBase} onChange={(v) => set('payBase', v)} />
              <NumField label="残業手当" value={form.payOvertime} onChange={(v) => set('payOvertime', v)} />
              <NumField label="深夜手当" value={form.payLateNight} onChange={(v) => set('payLateNight', v)} />
              <NumField label="休日手当" value={form.payHoliday} onChange={(v) => set('payHoliday', v)} />
              <NumField label="通勤手当" value={form.commute} onChange={(v) => set('commute', v)} />
              <NumField label="その他の手当" value={form.otherAllowance} onChange={(v) => set('otherAllowance', v)} />
              <NumField label="総支給額" value={form.grossReported} onChange={(v) => set('grossReported', v)} />
            </div>
          </Group>

          <Group title="控除" note="介護保険・子ども子育て支援金が健康保険と同じ欄なら、合計を健康保険に。">
            <div className="grid grid-cols-2 gap-2.5">
              <NumField label="健康保険" value={form.dedHealth} onChange={(v) => set('dedHealth', v)} />
              <NumField label="厚生年金" value={form.dedPension} onChange={(v) => set('dedPension', v)} />
              <NumField label="雇用保険" value={form.dedEmployment} onChange={(v) => set('dedEmployment', v)} />
              <NumField label="所得税" value={form.dedIncomeTax} onChange={(v) => set('dedIncomeTax', v)} />
              <NumField label="住民税" value={form.dedResidentTax} onChange={(v) => set('dedResidentTax', v)} />
              <NumField label="その他の控除" value={form.dedOther} onChange={(v) => set('dedOther', v)} />
              <NumField label="差引支給額（手取り）" value={form.netReported} onChange={(v) => set('netReported', v)} />
            </div>
          </Group>

          <button
            type="button"
            onClick={runCheck}
            data-payslip-run
            className="tap-shrink w-full min-h-12 rounded-2xl bg-gradient-to-br from-brand-500 to-brand-400 text-white font-bold shadow-ios"
          >
            チェックする
          </button>

          {report && (
            <div ref={resultRef} className="space-y-3 scroll-mt-28" data-payslip-result>
              <div className="grid grid-cols-4 gap-1.5 text-center">
                {(['ok', 'diff', 'confirm', 'skip'] as const).map((s) => (
                  <div key={s} className={['rounded-2xl py-2', STATUS_CLASS[s]].join(' ')}>
                    <div className="text-[1.0625rem] font-bold tabular-nums">{report.summary[s]}</div>
                    <div className="text-[0.625rem] font-semibold">{STATUS_LABEL[s]}</div>
                  </div>
                ))}
              </div>

              {shown.length === 0 && (
                <p className="rounded-2xl bg-ink-50 dark:bg-night-800 p-3.5 text-[0.75rem] text-ink-600 dark:text-night-300">
                  入力が足りず、チェックできた項目がありません。都道府県・時給（または月給）・控除の額などを入れてください。
                </p>
              )}

              <ul className="space-y-2.5">
                {shown.map((c) => (
                  <CheckCard key={c.id} c={c} />
                ))}
              </ul>

              {skipped.length > 0 && (
                <details className="rounded-2xl bg-ink-50 dark:bg-night-800 p-3.5 text-[0.75rem]">
                  <summary className="cursor-pointer font-semibold text-ink-600 dark:text-night-200">
                    見ていない項目（{skipped.length}）
                  </summary>
                  <ul className="mt-2 space-y-1.5 text-ink-500 dark:text-night-300">
                    {skipped.map((c) => (
                      <li key={c.id}>
                        <span className="font-semibold">{c.title}</span>: {c.message}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {report.asks.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-500/10 p-3.5">
                  <div className="text-[0.8125rem] font-bold text-amber-900 dark:text-amber-100 mb-1.5">
                    会社に確認すること
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[0.75rem] text-amber-900/90 dark:text-amber-100/90">
                    {report.asks.map((a) => (
                      <li key={a.id}>{a.ask}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[0.625rem] leading-relaxed text-ink-400 dark:text-night-400">
                {report.disclaimer} 料率データの確認日: {DATA_CHECKED}（kyuyo-check 0.2.0）。
              </p>

              {/* 手取りを収入として記録（任意） */}
              <div className="rounded-2xl bg-brand-50 dark:bg-brand-500/10 p-3.5">
                <div className="text-[0.8125rem] font-bold mb-1">手取りを収入として記録（任意）</div>
                <p className="text-[0.6875rem] text-ink-500 dark:text-night-300 mb-2.5">
                  保存するのは差引支給額 1 件だけです。明細の内訳は保存しません。
                </p>
                {recorded ? (
                  <div className="text-[0.8125rem] font-semibold text-emerald-600 dark:text-emerald-300" role="status">
                    ✓ 記録しました
                  </div>
                ) : plan.kind === 'none' ? (
                  <div className="text-[0.75rem] text-ink-500 dark:text-night-300">
                    差引支給額（手取り）を入れると記録できます。
                  </div>
                ) : plan.kind === 'same' ? (
                  <div className="text-[0.75rem] text-ink-500 dark:text-night-300">
                    選んだ記録（{formatYen(plan.amount)}）と同じ額なので、記録はそのままです。
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={record}
                    data-payslip-record
                    className="tap-shrink w-full min-h-11 rounded-xl bg-white dark:bg-night-800 text-brand-600 dark:text-brand-300 text-[0.8125rem] font-bold shadow-ios"
                  >
                    {plan.kind === 'add'
                      ? `${formatYen(plan.amount)} を「給料」として記録`
                      : `選んだ記録を ${formatYen(plan.from)} → ${formatYen(plan.amount)} に直す`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CheckCard({ c }: { c: CheckResult }) {
  return (
    <li
      data-check={c.id}
      className="rounded-2xl border border-ink-100 dark:border-night-700 bg-white dark:bg-night-800 p-3.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[0.875rem] font-bold leading-tight">{c.title}</div>
        <div className="flex shrink-0 gap-1">
          {c.approximate && (
            <span className="rounded-full px-2 py-0.5 text-[0.625rem] font-bold bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
              近似
            </span>
          )}
          <span className={['rounded-full px-2 py-0.5 text-[0.625rem] font-bold', STATUS_CLASS[c.status]].join(' ')}>
            {STATUS_LABEL[c.status]}
          </span>
        </div>
      </div>

      {(c.actual !== null || c.expected !== null) && (
        <dl className="mt-2 grid grid-cols-3 gap-1 text-[0.6875rem] tabular-nums">
          <div>
            <dt className="text-ink-400 dark:text-night-400">明細</dt>
            <dd className="font-semibold">{yen(c.actual)}</dd>
          </div>
          <div>
            <dt className="text-ink-400 dark:text-night-400">規則どおりなら</dt>
            <dd className="font-semibold">{yen(c.expected)}</dd>
          </div>
          <div>
            <dt className="text-ink-400 dark:text-night-400">差</dt>
            <dd
              className={[
                'font-semibold',
                c.difference !== null && c.difference < 0 ? 'text-rose-600 dark:text-rose-300' : '',
              ].join(' ')}
            >
              {c.difference === null ? '—' : (c.difference > 0 ? '+' : '') + yen(c.difference)}
            </dd>
          </div>
        </dl>
      )}

      <p className="mt-2 text-[0.75rem] leading-relaxed text-ink-700 dark:text-night-200">{c.message}</p>

      {c.formula && (
        <div className="mt-2 rounded-xl bg-ink-50 dark:bg-night-700/60 px-2.5 py-2 text-[0.6875rem] leading-relaxed text-ink-600 dark:text-night-300 break-words">
          <span className="font-semibold">計算式: </span>
          {c.formula}
        </div>
      )}

      {c.sources.length > 0 && (
        <ul className="mt-2 space-y-1">
          {c.sources.map((s) => (
            <li key={s.url + s.name} className="text-[0.6875rem] leading-snug">
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1 text-brand-600 dark:text-brand-300 underline underline-offset-2 break-all"
              >
                <ExternalLink size={11} className="shrink-0 mt-0.5" />
                {s.name}
              </a>
              <span className="text-ink-400 dark:text-night-400">
                {' '}
                （{SOURCE_STATUS[s.status] ?? s.status}・{s.checked} 確認）
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const labelCls = 'block text-[0.6875rem] font-semibold text-ink-500 dark:text-night-300 mb-1';
const inputCls = [
  'w-full min-h-11 rounded-xl border px-3 text-[0.875rem] tabular-nums',
  'bg-white border-ink-100 text-ink-900',
  'dark:bg-night-800 dark:border-night-700 dark:text-night-100',
].join(' ');

function Group({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-[0.8125rem] font-bold text-ink-800 dark:text-night-100">{title}</legend>
      {note && <p className="text-[0.625rem] text-ink-400 dark:text-night-400 mb-2">{note}</p>}
      <div className={note ? '' : 'mt-2'}>{children}</div>
    </fieldset>
  );
}

function TextField({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className={labelCls}>{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </label>
  );
}

function NumField({
  label,
  value,
  onChange,
  decimal,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  decimal?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className={labelCls}>{label}</span>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={[inputCls, 'placeholder:text-ink-300 dark:placeholder:text-night-500 placeholder:text-[0.6875rem]'].join(' ')}
      />
    </label>
  );
}
