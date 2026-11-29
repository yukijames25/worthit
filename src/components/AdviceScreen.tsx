import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { PersonalityResult, Transaction } from '../types';
import type { RecurringRule } from '../hooks/useRecurring';
import { expenseSumsByCategory } from '../utils/scoring';
import {
  buildActionableAdvice,
  describeAdvice,
  type ActionableAdvice,
} from '../utils/advice';
import { buildMonthlyRecap, recapHeadline } from '../utils/recap';
import { formatYen, formatYenCompact } from '../utils/format';
import {
  aggregateMonth,
  isWithin,
  monthRangeFromDate,
  monthRangeOf,
  recentMonths,
} from '../utils/period';
import { useTranslation } from '../i18n/useTranslation';
import { useCategories } from '../context/CategoriesContext';
import { SubscriptionAuditCard } from './SubscriptionAuditCard';

interface Props {
  transactions: Transaction[];
  expense: number;
  income: number;
  result: PersonalityResult | null;
  onOpenResult: () => void;
  /** 明細を「未評価」で絞り込んだ状態で開く。 */
  onRateUnrated: () => void;
  isPro: boolean;
  onUpgrade: (feature?: string) => void;
  /** 給与明細チェックを開く。 */
  onOpenPayslip: () => void;
  recurringRules: RecurringRule[];
  onJumpToRecurring: (ruleId: string) => void;
}

export function AdviceScreen({
  transactions,
  expense,
  income,
  result,
  onOpenResult,
  onRateUnrated,
  isPro,
  onUpgrade,
  onOpenPayslip,
  recurringRules,
  onJumpToRecurring,
}: Props) {
  const { getMeta } = useCategories();
  const [now] = useState(() => Date.now());

  const sums = useMemo(
    () => expenseSumsByCategory(transactions),
    [transactions],
  );

  const pieData = useMemo(() => {
    const entries = Object.entries(sums).filter(([, v]) => v > 0);
    return entries
      .map(([category, value]) => {
        const meta = getMeta(category);
        return {
          id: category,
          label: meta.label,
          value,
          color: meta.color,
          ratio: expense > 0 ? value / expense : 0,
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [sums, expense, getMeta]);

  const advice = useMemo(
    () => buildActionableAdvice(transactions, now),
    [transactions, now],
  );

  const monthCount = isPro ? 12 : 6;
  const monthlyAggs = useMemo(() => {
    return recentMonths(monthCount, now)
      .map((range) => aggregateMonth(transactions, range))
      .reverse(); // 古い順
  }, [transactions, monthCount, now]);

  const hasIncomeThisMonth = useMemo(() => {
    const range = monthRangeOf(now);
    return transactions.some((tx) => tx.type === 'income' && isWithin(range, tx.date));
  }, [transactions, now]);

  if (transactions.length === 0) {
    return (
      <div className="px-5 pb-32 animate-fade-up">
        <EmptyState />
      </div>
    );
  }

  return (
    <div className="px-5 pb-32 space-y-5 animate-fade-up">
      {/* 月の 👍/👎 振り返り */}
      <MonthlyRecapCard
        transactions={transactions}
        now={now}
        onRateUnrated={onRateUnrated}
      />

      {/* 給与明細チェック（今月の収入があるときだけ） */}
      {hasIncomeThisMonth && <PayslipEntryCard onOpen={onOpenPayslip} />}

      {/* 見直したい支出（回数・金額・次の一手つき） */}
      <AdviceCard tone="cut" items={advice.cut} />

      {/* 続けてよい支出 */}
      <AdviceCard tone="keep" items={advice.keep} />

      {/* 月別チャート */}
      <MonthlyChartCard
        months={monthlyAggs}
        isPro={isPro}
        onUpgrade={() => onUpgrade('年間チャート + 詳細分析')}
      />

      {/* サブスク断捨離チェック */}
      <SubscriptionAuditCard
        rules={recurringRules}
        transactions={transactions}
        isPro={isPro}
        onUpgrade={onUpgrade}
        onJumpToRecurring={onJumpToRecurring}
      />

      {/* 円グラフ */}
      <Card>
        <SectionTitle icon={<TrendingUp size={14} />}>支出の内訳</SectionTitle>
        {pieData.length === 0 ? (
          <p className="text-[0.8125rem] text-ink-500 dark:text-night-300">
            まだ支出の記録がありません。
          </p>
        ) : (
          <div className="flex items-center gap-3">
            <div className="size-[148px] shrink-0 relative animate-pop-in">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={64}
                    paddingAngle={2}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                    isAnimationActive
                    animationBegin={120}
                    animationDuration={700}
                  >
                    {pieData.map((d) => (
                      <Cell key={d.id} fill={d.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <div className="text-[0.625rem] font-semibold text-ink-400 dark:text-night-400">
                  カテゴリ
                </div>
                <div className="text-[1.25rem] font-bold leading-none text-ink-900 dark:text-night-100">
                  {pieData.length}
                </div>
              </div>
            </div>
            <ul className="flex-1 min-w-0 space-y-1.5">
              {pieData.slice(0, 6).map((d) => (
                <li
                  key={d.id}
                  className="flex items-center gap-2 text-[0.75rem]"
                >
                  <span
                    className="size-2.5 rounded-full shrink-0"
                    style={{ background: d.color }}
                  />
                  <span className="text-ink-700 dark:text-night-200 truncate flex-1">
                    {d.label}
                  </span>
                  <span className="text-ink-500 dark:text-night-300 tabular-nums">
                    {(d.ratio * 100).toFixed(0)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-3 pt-3 border-t border-ink-100 dark:border-night-700 grid grid-cols-2 gap-3 text-[0.75rem]">
          <SummaryBlock label="収入" value={formatYen(income)} tone="good" />
          <SummaryBlock label="支出" value={formatYen(expense)} tone="bad" />
        </div>
      </Card>

      {/* 性格タイプ */}
      {result && (
        <button
          type="button"
          onClick={onOpenResult}
          className="tap-shrink w-full text-left relative overflow-hidden rounded-3xl p-5 shadow-ios-lg group"
          style={{ background: result.type.heroGradient }}
        >
          <div className="absolute -right-6 -top-6 size-32 rounded-full bg-white/30 blur-2xl" />
          <div className="relative flex items-center gap-4 text-white">
            <div className="size-14 rounded-2xl bg-white/25 backdrop-blur-md flex items-center justify-center text-3xl shadow-inner">
              {result.type.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1 text-[0.6875rem] font-semibold tracking-wider uppercase text-white/80">
                <Sparkles size={12} />
                あなたの性格タイプ
              </div>
              <div className="text-[1.0625rem] font-bold mt-0.5 truncate">
                {result.type.name}
              </div>
              <div className="text-[0.6875rem] text-white/85 truncate">
                {result.type.tagline}
              </div>
            </div>
            <ArrowRight
              size={20}
              className="text-white/80 group-hover:translate-x-0.5 transition-transform"
            />
          </div>
        </button>
      )}
    </div>
  );
}

function AdviceCard({
  tone,
  items,
}: {
  tone: 'keep' | 'cut';
  items: ActionableAdvice[];
}) {
  const { t } = useTranslation();
  const Icon = tone === 'keep' ? Lightbulb : ShieldAlert;
  const headerClass =
    tone === 'keep'
      ? 'from-emerald-500 to-teal-400'
      : 'from-rose-500 to-orange-400';
  return (
    <Card>
      <div className="flex items-center gap-2 mb-3" data-advice={tone}>
        <div
          className={[
            'size-7 rounded-xl flex items-center justify-center text-white shadow-ios bg-gradient-to-br',
            headerClass,
          ].join(' ')}
          aria-hidden
        >
          <Icon size={14} strokeWidth={2.4} />
        </div>
        <div>
          <h2 className="text-[0.875rem] font-bold text-ink-900 dark:text-night-100 leading-tight">
            {tone === 'keep' ? t.advice_keep_title : t.advice_cut_title}
          </h2>
          <div className="text-[0.6875rem] text-ink-500 dark:text-night-300">
            {tone === 'keep' ? t.advice_keep_sub : t.advice_cut_sub}
          </div>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="rounded-2xl bg-ink-50 dark:bg-night-700/50 p-3.5 text-[0.75rem] text-ink-600 dark:text-night-300 leading-relaxed">
          {tone === 'keep' ? t.rec_emptyGood : t.rec_emptyBad}
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <AdviceRow key={item.category} item={item} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function AdviceRow({ item }: { item: ActionableAdvice }) {
  const { getMeta } = useCategories();
  const { t } = useTranslation();
  const meta = getMeta(item.category);
  const text = describeAdvice(item, t, formatYen);
  const isCut = item.tone === 'cut';
  return (
    <li className="rounded-2xl p-3 bg-ink-50 dark:bg-night-700/50">
      <div className="flex items-center gap-2.5">
        <div
          className={[
            'size-9 rounded-xl flex items-center justify-center text-base shrink-0 bg-gradient-to-br',
            meta.gradient,
          ].join(' ')}
          aria-hidden
        >
          {meta.emoji}
        </div>
        <div className="flex-1 min-w-0 text-[0.875rem] font-semibold text-ink-900 dark:text-night-100 truncate">
          {item.category}
        </div>
        <span
          className={[
            'shrink-0 text-[0.8125rem] font-bold tabular-nums',
            isCut
              ? 'text-rose-600 dark:text-rose-300'
              : 'text-emerald-600 dark:text-emerald-300',
          ].join(' ')}
        >
          {isCut ? '👎 ' : '👍 '}
          {formatYen(isCut ? item.badAmount : item.goodAmount)}
        </span>
      </div>
      <p className="mt-2 text-[0.75rem] text-ink-700 dark:text-night-200 leading-relaxed">
        {text.main}
        {text.example ? ` ${text.example}` : ''}
      </p>
      <p
        className={[
          'mt-2 rounded-xl px-3 py-2 text-[0.75rem] font-semibold leading-relaxed',
          isCut
            ? 'bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-100'
            : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-100',
        ].join(' ')}
      >
        → {text.action}
      </p>
      {text.note && (
        <p className="mt-1.5 text-[0.6875rem] text-ink-500 dark:text-night-300 leading-relaxed">
          ※ {text.note}
        </p>
      )}
    </li>
  );
}

function MonthlyRecapCard({
  transactions,
  now,
  onRateUnrated,
}: {
  transactions: Transaction[];
  now: number;
  onRateUnrated: () => void;
}) {
  const { t, f } = useTranslation();
  const { getMeta } = useCategories();
  // 0 = 今月、1 = 先月 …
  const [offset, setOffset] = useState(0);
  const range = useMemo(() => {
    const d = new Date(now);
    return monthRangeFromDate(d.getFullYear(), d.getMonth() - offset);
  }, [now, offset]);
  const recap = useMemo(
    () => buildMonthlyRecap(transactions, range),
    [transactions, range],
  );
  const head = recapHeadline(recap);
  const headText = {
    empty: t.recap_head_empty,
    unrated: t.recap_head_unrated,
    great: t.recap_head_great,
    mixed: t.recap_head_mixed,
    regretful: t.recap_head_regretful,
  }[head];

  const total = recap.goodAmount + recap.badAmount + recap.unratedAmount;
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);
  const delta = recap.deltaPct;
  const navBtn =
    'tap-shrink size-11 rounded-full flex items-center justify-center text-ink-600 dark:text-night-200 disabled:opacity-30';

  return (
    <Card>
      <div data-recap>
        <div className="flex items-center justify-between -mt-2 -mx-2">
          <button
            type="button"
            className={navBtn}
            aria-label={t.recap_prev}
            data-recap-prev
            disabled={offset >= 11}
            onClick={() => setOffset((n) => Math.min(11, n + 1))}
          >
            <ChevronLeft size={18} />
          </button>
          <h2 className="text-[0.9375rem] font-bold text-ink-900 dark:text-night-100 flex items-center gap-1.5">
            <Calendar size={14} aria-hidden />
            {f(t.recap_title, { month: range.label })}
          </h2>
          <button
            type="button"
            className={navBtn}
            aria-label={t.recap_next}
            disabled={offset === 0}
            onClick={() => setOffset((n) => Math.max(0, n - 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {recap.satisfactionPct !== null && (
          <div className="mt-1 flex items-baseline justify-center gap-2">
            <span
              className={[
                'text-[1.5rem] font-bold tabular-nums leading-none',
                head === 'great'
                  ? 'text-emerald-600 dark:text-emerald-300'
                  : head === 'regretful'
                    ? 'text-rose-600 dark:text-rose-300'
                    : 'text-ink-900 dark:text-night-100',
              ].join(' ')}
            >
              {f(t.recap_satisfaction, { pct: recap.satisfactionPct })}
            </span>
            {delta !== null && (
              <span className="text-[0.75rem] font-semibold text-ink-500 dark:text-night-300 tabular-nums">
                {delta > 0
                  ? f(t.recap_delta_up, { n: delta })
                  : delta < 0
                    ? f(t.recap_delta_down, { n: Math.abs(delta) })
                    : t.recap_delta_same}
              </span>
            )}
          </div>
        )}

        {total > 0 && (
          <div
            className="mt-3 h-2.5 rounded-full overflow-hidden flex bg-ink-100 dark:bg-night-700"
            aria-hidden
          >
            <div style={{ width: `${pct(recap.goodAmount)}%` }} className="bg-emerald-400" />
            <div style={{ width: `${pct(recap.unratedAmount)}%` }} className="bg-ink-300 dark:bg-night-500" />
            <div style={{ width: `${pct(recap.badAmount)}%` }} className="bg-rose-400" />
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2">
          <RecapStat
            label={`👍 ${t.recap_good}`}
            amount={recap.goodAmount}
            count={f(t.recap_count, { n: recap.goodCount })}
            tone="good"
          />
          <RecapStat
            label={`👎 ${t.recap_bad}`}
            amount={recap.badAmount}
            count={f(t.recap_count, { n: recap.badCount })}
            tone="bad"
          />
          <RecapStat
            label={t.recap_unrated}
            amount={recap.unratedAmount}
            count={f(t.recap_count, { n: recap.unratedCount })}
            tone="neutral"
          />
        </div>

        <p className="mt-3 rounded-2xl bg-ink-50 dark:bg-night-700/50 p-3 text-[0.8125rem] leading-relaxed text-ink-700 dark:text-night-200">
          {headText}
          {recap.badAmount > 0 &&
            ` ${f(t.recap_regretShare, {
              pct: recap.regretSharePct,
              amount: formatYen(recap.badAmount),
            })}`}
        </p>

        {recap.regrets.length > 0 && (
          <RecapList
            title={`👎 ${t.recap_regrets}`}
            items={recap.regrets}
            labelOf={(tx) => tx.memo || getMeta(tx.category).label}
          />
        )}
        {recap.bestBuys.length > 0 && (
          <RecapList
            title={`👍 ${t.recap_best}`}
            items={recap.bestBuys}
            labelOf={(tx) => tx.memo || getMeta(tx.category).label}
          />
        )}

        {recap.unratedCount > 0 && (
          <button
            type="button"
            data-recap-rate
            onClick={onRateUnrated}
            className="tap-shrink mt-3 w-full min-h-11 rounded-2xl px-4 flex items-center justify-center gap-1 text-[0.8125rem] font-semibold bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-ios"
          >
            {f(t.recap_rateCta, { n: recap.unratedCount })}
            <ChevronRight size={15} />
          </button>
        )}

        <div className="mt-3 pt-3 border-t border-ink-100 dark:border-night-700 grid grid-cols-2 gap-3 text-[0.75rem]">
          <SummaryBlock label={t.income} value={formatYen(recap.income)} tone="good" />
          <SummaryBlock label={t.expense} value={formatYen(recap.expense)} tone="bad" />
        </div>
      </div>
    </Card>
  );
}

function RecapStat({
  label,
  amount,
  count,
  tone,
}: {
  label: string;
  amount: number;
  count: string;
  tone: 'good' | 'bad' | 'neutral';
}) {
  return (
    <div className="rounded-2xl bg-ink-50 dark:bg-night-700/50 px-2.5 py-2 text-center">
      <div className="text-[0.625rem] font-semibold text-ink-600 dark:text-night-300 truncate">
        {label}
      </div>
      <div
        className={[
          'mt-0.5 text-[0.875rem] font-bold tabular-nums',
          tone === 'good'
            ? 'text-emerald-600 dark:text-emerald-300'
            : tone === 'bad'
              ? 'text-rose-600 dark:text-rose-300'
              : 'text-ink-900 dark:text-night-100',
        ].join(' ')}
      >
        {formatYen(amount)}
      </div>
      <div className="text-[0.625rem] text-ink-500 dark:text-night-300 tabular-nums">
        {count}
      </div>
    </div>
  );
}

function RecapList({
  title,
  items,
  labelOf,
}: {
  title: string;
  items: Transaction[];
  labelOf: (t: Transaction) => string;
}) {
  return (
    <div className="mt-3">
      <h3 className="px-1 text-[0.75rem] font-bold text-ink-700 dark:text-night-200">
        {title}
      </h3>
      <ul className="mt-1 rounded-2xl bg-ink-50 dark:bg-night-700/50 px-3 py-1.5 text-[0.8125rem]">
        {items.map((tx) => (
          <li key={tx.id} className="flex items-center gap-2 py-1">
            <span className="flex-1 min-w-0 truncate text-ink-800 dark:text-night-100">
              {labelOf(tx)}
            </span>
            <span className="shrink-0 tabular-nums font-semibold text-ink-900 dark:text-night-100">
              {formatYen(tx.amount)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MonthlyChartCard({
  months,
  isPro,
  onUpgrade,
}: {
  months: Array<ReturnType<typeof aggregateMonth>>;
  isPro: boolean;
  onUpgrade: () => void;
}) {
  const hasAny = months.some((m) => m.expense > 0 || m.income > 0);
  if (!hasAny) return null;
  const data = months.map((m) => ({
    name: `${m.range.month}月`,
    expense: m.expense,
    income: m.income,
  }));
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <SectionTitle icon={<TrendingUp size={14} />}>
          {isPro ? '過去12ヶ月の推移' : '過去6ヶ月の推移'}
        </SectionTitle>
        {!isPro && (
          <button
            type="button"
            onClick={onUpgrade}
            className="text-[0.625rem] font-bold tracking-wide rounded-full px-2 py-0.5 bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-ios"
          >
            12ヶ月 PRO
          </button>
        )}
      </div>
      <div className="h-44 -mx-2 mt-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barCategoryGap={12}
          >
            <XAxis
              dataKey="name"
              tick={{ fontSize: 10, fill: 'currentColor' }}
              axisLine={false}
              tickLine={false}
              className="text-ink-400 dark:text-night-400"
            />
            <YAxis
              tickFormatter={(v: number) =>
                v === 0 ? '0' : formatYenCompact(v).replace('¥', '')
              }
              tick={{ fontSize: 10, fill: 'currentColor' }}
              axisLine={false}
              tickLine={false}
              width={42}
              className="text-ink-400 dark:text-night-400"
            />
            <Tooltip
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
              contentStyle={{
                borderRadius: 12,
                border: 'none',
                fontSize: 12,
                boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
              }}
              formatter={(v, name) => [
                typeof v === 'number' ? formatYen(v) : String(v),
                name === 'expense' ? '支出' : '収入',
              ]}
            />
            <Bar dataKey="income" fill="#34D399" radius={[6, 6, 0, 0]} />
            <Bar dataKey="expense" fill="#FF2E83" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex items-center justify-center gap-4 text-[0.6875rem] text-ink-500 dark:text-night-300">
        <Legend color="#34D399" label="収入" />
        <Legend color="#FF2E83" label="支出" />
      </div>
    </Card>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className="size-2.5 rounded-full"
        style={{ background: color }}
        aria-hidden
      />
      {label}
    </span>
  );
}

function SummaryBlock({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'good' | 'bad';
}) {
  return (
    <div className="rounded-2xl bg-ink-50 dark:bg-night-700/50 px-3 py-2.5">
      <div className="text-[0.625rem] font-semibold uppercase tracking-wider text-ink-500 dark:text-night-400">
        {label}
      </div>
      <div
        className={[
          'mt-0.5 text-[0.9375rem] font-bold tabular-nums',
          tone === 'good'
            ? 'text-emerald-600 dark:text-emerald-300'
            : 'text-ink-900 dark:text-night-100',
        ].join(' ')}
      >
        {value}
      </div>
    </div>
  );
}

function PayslipEntryCard({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-payslip-entry
      className={[
        'tap-shrink w-full rounded-3xl p-4 shadow-ios border text-left flex items-center gap-3',
        'bg-white border-white',
        'dark:bg-night-800 dark:border-night-700 dark:shadow-ios-dark',
      ].join(' ')}
    >
      <div className="size-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shadow-ios shrink-0">
        <FileCheck2 size={18} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[0.875rem] font-bold">今月の給与明細をチェック</div>
        <div className="text-[0.6875rem] text-ink-500 dark:text-night-300 leading-snug">
          最低賃金・残業代・社会保険料・所得税を、公開の料率と突き合わせます（端末内で計算）
        </div>
      </div>
      <ChevronRight size={16} className="text-ink-400 dark:text-night-400 shrink-0" />
    </button>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={[
        'rounded-3xl p-5 shadow-ios border',
        'bg-white border-white',
        'dark:bg-night-800 dark:border-night-700 dark:shadow-ios-dark',
      ].join(' ')}
    >
      {children}
    </div>
  );
}

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <h2 className="text-[0.875rem] font-bold text-ink-800 dark:text-night-100 mb-3 flex items-center gap-1.5">
      {icon}
      {children}
    </h2>
  );
}

function EmptyState() {
  return (
    <div className="mt-12 text-center animate-fade-up">
      <div className="mx-auto size-20 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-200 dark:from-brand-500/20 dark:to-brand-400/20 flex items-center justify-center text-4xl shadow-ios animate-float">
        💭
      </div>
      <h2 className="mt-4 text-[1.125rem] font-bold text-ink-900 dark:text-night-100">
        まだ分析できるデータがありません
      </h2>
      <p className="mt-1 text-[0.8125rem] text-ink-500 dark:text-night-300 px-6 leading-relaxed">
        支出を記録して「買ってよかった👍」「後悔👎」をつけると、
        あなたの満足度に合わせた推奨と警告が表示されます。
      </p>
    </div>
  );
}
