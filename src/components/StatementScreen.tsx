import { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ImageIcon,
  Search,
  Target,
  ThumbsDown,
  ThumbsUp,
  Wallet,
} from 'lucide-react';
import type { Satisfaction, Transaction } from '../types';
import { formatDateHeader, formatYen, toDateKey } from '../utils/format';
import { satisfactionTally } from '../utils/advice';
import { useCategories } from '../context/CategoriesContext';
import { useTranslation } from '../i18n/useTranslation';
import type { Strings } from '../i18n/translations';
import { useReceiptThumbnail } from '../hooks/useReceiptThumbnail';
import {
  aggregateMonth,
  daysElapsedIn,
  daysInMonth,
  isWithin,
  monthRangeOf,
} from '../utils/period';

interface Props {
  transactions: Transaction[];
  budget: number | null;
  loadError: string | null;
  onCycleSatisfaction: (id: string, target: 'good' | 'bad') => void;
  onEdit: (t: Transaction) => void;
  onAdd: () => void;
  onSeed: () => void;
  onOpenSettings: () => void;
  onOpenImage: (path: string) => void;
  /** 最初に選んでおくフィルタ（振り返りの「未評価をまとめて評価」から来たとき）。 */
  initialFilter?: Filter;
}

type Filter = 'all' | 'income' | 'expense' | 'unrated';

export function StatementScreen({
  transactions,
  budget,
  loadError,
  onCycleSatisfaction,
  onEdit,
  onAdd,
  onSeed,
  onOpenSettings,
  onOpenImage,
  initialFilter = 'all',
}: Props) {
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState('');
  const { t, f } = useTranslation();

  const unratedCount = useMemo(
    () => satisfactionTally(transactions).neutral,
    [transactions],
  );

  const thisMonth = useMemo(() => {
    const range = monthRangeOf(now);
    const agg = aggregateMonth(transactions, range);
    const tally = satisfactionTally(
      transactions.filter((tx) => isWithin(range, tx.date)),
    );
    const elapsed = daysElapsedIn(range, now);
    const total = daysInMonth(range);
    // 1 日あたりの支出ペースから月末予想を線形外挿
    const projected =
      elapsed > 0 ? Math.round((agg.expense / elapsed) * total) : 0;
    return {
      range,
      expense: agg.expense,
      income: agg.income,
      tally,
      elapsed,
      total,
      projected,
    };
  }, [transactions, now]);

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      if (filter === 'income' && t.type !== 'income') return false;
      if (filter === 'expense' && t.type !== 'expense') return false;
      if (filter === 'unrated') {
        if (t.type !== 'expense') return false;
        if (t.satisfaction !== 'neutral') return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          t.category.toLowerCase().includes(q) ||
          t.memo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, filter, query]);

  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  // 記録が 1 件もないうちは、数字が ¥0 のカードや検索欄を見せず、始め方だけを出す
  if (transactions.length === 0 && !loadError) {
    return (
      <div className="px-5 pb-32 animate-fade-up">
        <EmptyState onSeed={onSeed} onAdd={onAdd} />
      </div>
    );
  }

  return (
    <div className="px-5 pb-32 animate-fade-up">
      {/* DB エラー表示 (スキーマ未適用検出) */}
      {loadError && (
        <div className="mb-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-3.5">
          <div className="text-[0.6875rem] font-bold text-rose-700 dark:text-rose-200 uppercase tracking-wider">
            {t.load_error_title}
          </div>
          <div className="mt-1 text-[0.75rem] text-rose-700 dark:text-rose-200 leading-relaxed">
            {t.load_error_body}
          </div>
          <div className="mt-1 text-[0.6875rem] text-rose-700/80 dark:text-rose-200/80 leading-relaxed break-words">
            {loadError}
          </div>
          {/* スキーマ未適用のヒントは開発者向け（本番の利用者には出さない） */}
          {import.meta.env.DEV && loadError.toLowerCase().includes('household_id') && (
            <div className="mt-2 text-[0.6875rem] text-rose-700/80 dark:text-rose-200/80 leading-relaxed">
              💡 Supabase の SQL Editor で <code className="font-mono">supabase/schema.sql</code> を再実行してください。
            </div>
          )}
        </div>
      )}

      {/* サマリーカード */}
      <div
        className={[
          'relative overflow-hidden rounded-3xl p-5 text-white shadow-ios-lg',
          'bg-gradient-to-br from-ink-900 to-ink-800 dark:from-night-700 dark:to-night-900 dark:shadow-ios-dark',
        ].join(' ')}
      >
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute -left-12 bottom-0 size-32 rounded-full bg-indigo-500/30 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-1.5 text-[0.6875rem] uppercase tracking-wider text-white/60 font-semibold">
            <Wallet size={13} />
            {t.balance}
            <span className="normal-case tracking-normal text-white/50">
              {thisMonth.range.label}
            </span>
          </div>
          <div className="mt-1 text-[2.25rem] font-bold leading-none tracking-tight tabular-nums">
            {formatYen(thisMonth.income - thisMonth.expense)}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-[0.75rem]">
            <SummaryStat
              label={t.income}
              value={formatYen(thisMonth.income)}
              tone="up"
            />
            <SummaryStat
              label={t.expense}
              value={formatYen(thisMonth.expense)}
              tone="down"
            />
          </div>
          {thisMonth.tally.total > 0 && (
            <div className="mt-3 flex items-center gap-1.5 text-[0.6875rem] text-white/70">
              <span>{t.satisfaction}</span>
              <SatisfactionMeter
                tally={thisMonth.tally}
                label={f(t.satisfaction_meter, thisMonth.tally)}
              />
            </div>
          )}
        </div>
      </div>

      {/* 月予算カード */}
      <BudgetCard
        month={thisMonth.range.label}
        spent={thisMonth.expense}
        budget={budget}
        elapsed={thisMonth.elapsed}
        total={thisMonth.total}
        projected={thisMonth.projected}
        onOpenSettings={onOpenSettings}
        t={t}
        f={f}
      />

      {/* 未評価の支出があれば知らせる（評価し忘れに気づけるように） */}
      {unratedCount > 0 && filter !== 'unrated' && (
        <button
          type="button"
          data-unrated-nudge
          onClick={() => setFilter('unrated')}
          className={[
            'tap-shrink mt-3 w-full min-h-11 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 text-left border',
            'bg-brand-50 border-brand-100 text-ink-800',
            'dark:bg-brand-500/10 dark:border-brand-500/30 dark:text-night-100',
          ].join(' ')}
        >
          <span className="text-[0.8125rem] font-semibold">
            {f(t.unrated_nudge, { n: unratedCount })}
          </span>
          <span className="shrink-0 inline-flex items-center gap-0.5 text-[0.75rem] font-bold text-brand-600 dark:text-brand-300">
            {t.unrated_nudge_cta}
            <ChevronRight size={14} />
          </span>
        </button>
      )}

      {/* 検索 & フィルタ */}
      <div className="mt-4 space-y-2.5">
        <div
          className={[
            'flex items-center gap-2 rounded-2xl px-3.5 py-2.5',
            'bg-white border border-white shadow-ios',
            'dark:bg-night-800 dark:border-night-700 dark:shadow-ios-dark',
          ].join(' ')}
        >
          <Search size={16} className="text-ink-400 dark:text-night-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="flex-1 bg-transparent text-[0.875rem] text-ink-900 dark:text-night-100 placeholder:text-ink-400 dark:placeholder:text-night-400 focus:outline-none"
            aria-label={t.searchPlaceholder}
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto thin-scroll -mx-1 px-1 pb-0.5">
          {(
            [
              { id: 'all', label: t.filter_all },
              { id: 'expense', label: t.filter_expense },
              { id: 'income', label: t.filter_income },
              { id: 'unrated', label: t.filter_unrated },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={[
                  'tap-shrink shrink-0 min-h-11 rounded-full px-4 text-[0.8125rem] font-semibold transition',
                  active
                    ? 'bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-ios'
                    : 'bg-white text-ink-700 border border-ink-100 dark:bg-night-800 dark:text-night-200 dark:border-night-700',
                ].join(' ')}
                aria-pressed={active}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ステートメント */}
      <section className="mt-5">
        {transactions.length === 0 ? (
          <EmptyState onSeed={onSeed} onAdd={onAdd} />
        ) : filtered.length === 0 ? (
          <NoMatch />
        ) : (
          groups.map((g) => (
            <div key={g.key} className="mt-4 first:mt-0">
              <div className="px-1 mb-2 flex items-center justify-between">
                <h3 className="text-[0.75rem] font-bold uppercase tracking-wider text-ink-500 dark:text-night-300">
                  {g.title}
                </h3>
                <span className="text-[0.6875rem] text-ink-400 dark:text-night-400 tabular-nums">
                  {formatYen(g.dayTotal)}
                </span>
              </div>
              <ul
                className={[
                  'rounded-3xl overflow-hidden',
                  'bg-white border border-white shadow-ios',
                  'dark:bg-night-800 dark:border-night-700 dark:shadow-ios-dark',
                ].join(' ')}
              >
                {g.items.map((t) => (
                  <TransactionRow
                    key={t.id}
                    transaction={t}
                    onCycleSatisfaction={onCycleSatisfaction}
                    onEdit={onEdit}
                    onOpenImage={onOpenImage}
                  />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

function BudgetCard({
  month,
  spent,
  budget,
  elapsed,
  total,
  projected,
  onOpenSettings,
  t,
  f,
}: {
  month: string;
  spent: number;
  budget: number | null;
  elapsed: number;
  total: number;
  projected: number;
  onOpenSettings: () => void;
  t: Strings;
  f: (s: string, v?: Record<string, string | number>) => string;
}) {
  if (budget === null) {
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        className={[
          'tap-shrink mt-3 w-full rounded-2xl p-4 text-left border-2 border-dashed',
          'border-ink-200 text-ink-500 dark:border-night-600 dark:text-night-300',
          'hover:border-brand-300 dark:hover:border-brand-400',
        ].join(' ')}
      >
        <div className="flex items-center gap-2">
          <Target size={14} />
          <span className="text-[0.8125rem] font-semibold">
            {t.budget_setupCta}
          </span>
        </div>
        <div className="text-[0.6875rem] mt-0.5 text-ink-400 dark:text-night-400">
          {f(t.budget_setupSubtle, { month, amount: formatYen(spent) })}
        </div>
      </button>
    );
  }

  const ratio = budget > 0 ? Math.min(2, spent / budget) : 0;
  const overBudget = spent > budget;
  const willOverBudget = projected > budget;
  const remaining = budget - spent;
  const widthPct = Math.min(100, ratio * 100);
  const barColor = overBudget
    ? 'from-rose-500 to-red-500'
    : willOverBudget
      ? 'from-amber-400 to-orange-500'
      : 'from-emerald-400 to-teal-500';

  return (
    <div
      className={[
        'mt-3 rounded-2xl p-4 border shadow-ios',
        'bg-white border-white',
        'dark:bg-night-800 dark:border-night-700 dark:shadow-ios-dark',
      ].join(' ')}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-ink-500 dark:text-night-300 text-[0.6875rem] font-semibold tracking-wider uppercase">
          <Target size={12} />
          {f(t.budget_month, { month })}
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="text-[0.6875rem] text-brand-500 dark:text-brand-300 font-semibold"
        >
          {t.budget_change}
        </button>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-[1.5rem] font-bold leading-none tabular-nums text-ink-900 dark:text-night-100">
          {formatYen(spent)}
        </span>
        <span className="text-[0.75rem] text-ink-400 dark:text-night-400 tabular-nums">
          / {formatYen(budget)}
        </span>
      </div>
      <div className="mt-2.5 h-2 rounded-full bg-ink-100 dark:bg-night-700 overflow-hidden">
        <div
          className={['h-full rounded-full bg-gradient-to-r', barColor].join(' ')}
          style={{ width: `${widthPct}%`, transition: 'width 600ms ease' }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-[0.6875rem] tabular-nums">
        <span
          className={[
            'font-semibold',
            overBudget
              ? 'text-rose-600 dark:text-rose-300'
              : 'text-ink-600 dark:text-night-200',
          ].join(' ')}
        >
          {overBudget
            ? f(t.budget_over, { amount: formatYen(spent - budget) })
            : f(t.budget_remaining, { amount: formatYen(remaining) })}
        </span>
        <span className="text-ink-400 dark:text-night-400">
          {f(t.budget_elapsed, { elapsed, total })}
          {projected > 0 && (
            <>
              {' · '}
              <strong
                className={[
                  willOverBudget && !overBudget
                    ? 'text-amber-600 dark:text-amber-300'
                    : '',
                ].join(' ')}
              >
                {f(t.budget_projected, { amount: formatYen(projected) })}
              </strong>
            </>
          )}
        </span>
      </div>
    </div>
  );
}

function SummaryStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'up' | 'down';
}) {
  const Icon = tone === 'up' ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="rounded-2xl bg-white/10 px-3 py-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1 text-white/60 text-[0.6875rem] font-semibold tracking-wider uppercase">
        <Icon size={11} className={tone === 'up' ? 'text-emerald-300' : 'text-rose-300'} />
        {label}
      </div>
      <div className="mt-0.5 text-[0.9375rem] font-bold tabular-nums">{value}</div>
    </div>
  );
}

function SatisfactionMeter({
  tally,
  label,
}: {
  tally: { good: number; bad: number; neutral: number; total: number };
  label: string;
}) {
  const { good, bad, neutral, total } = tally;
  if (total === 0) return null;
  const goodPct = (good / total) * 100;
  const badPct = (bad / total) * 100;
  const neuPct = (neutral / total) * 100;
  return (
    <div className="flex-1 flex items-center gap-2" role="img" aria-label={label}>
      <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-white/10 flex">
        <div style={{ width: `${goodPct}%` }} className="bg-emerald-400" />
        <div style={{ width: `${neuPct}%` }} className="bg-white/30" />
        <div style={{ width: `${badPct}%` }} className="bg-rose-400" />
      </div>
      <span className="text-white tabular-nums text-[0.6875rem] font-semibold">
        {Math.round(goodPct)}%
      </span>
    </div>
  );
}

function TransactionRow({
  transaction,
  onCycleSatisfaction,
  onEdit,
  onOpenImage,
}: {
  transaction: Transaction;
  onCycleSatisfaction: (id: string, target: 'good' | 'bad') => void;
  onEdit: (t: Transaction) => void;
  onOpenImage: (path: string) => void;
}) {
  const { getMeta } = useCategories();
  const { t, f } = useTranslation();
  const meta = getMeta(transaction.category);
  const isIncome = transaction.type === 'income';
  const thumbUrl = useReceiptThumbnail(transaction.imagePath ?? null);
  const title = transaction.memo || meta.label;

  return (
    <li className="statement-row relative">
      <div className="flex items-center gap-2 pl-4 pr-2.5 py-2">
        {/* 行の左側をタップすると編集シートが開く（削除もそこから） */}
        <button
          type="button"
          data-row-edit
          onClick={() => onEdit(transaction)}
          aria-label={f(t.row_edit, { label: title })}
          className="tap-shrink flex-1 min-w-0 min-h-11 flex items-center gap-3 text-left rounded-xl"
        >
          <span
            className={[
              'size-10 rounded-xl flex items-center justify-center text-base shrink-0 bg-gradient-to-br',
              meta.gradient,
            ].join(' ')}
            aria-hidden
          >
            {meta.emoji}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="text-[0.9375rem] font-semibold text-ink-900 dark:text-night-100 truncate">
                {title}
              </span>
              {isIncome && (
                <span className="shrink-0 text-[0.625rem] font-bold text-emerald-700 bg-emerald-50 dark:bg-emerald-500/15 dark:text-emerald-300 rounded-full px-1.5 py-0.5">
                  {t.income_badge}
                </span>
              )}
            </span>
            <span className="text-[0.6875rem] text-ink-500 dark:text-night-300 truncate flex items-center gap-1">
              {meta.label}
              {transaction.imagePath && (
                <ImageIcon size={10} className="shrink-0 text-brand-400" />
              )}
            </span>
          </span>
        </button>
        {transaction.imagePath && (
          <button
            type="button"
            onClick={() => {
              if (transaction.imagePath) onOpenImage(transaction.imagePath);
            }}
            aria-label={t.img_view}
            className="tap-shrink size-11 rounded-xl overflow-hidden shrink-0 bg-ink-100 dark:bg-night-700 flex items-center justify-center"
          >
            {thumbUrl ? (
              <img src={thumbUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <ImageIcon size={14} className="text-ink-400 dark:text-night-400" />
            )}
          </button>
        )}
        <div className="text-right shrink-0">
          <div
            className={[
              'pr-1.5 text-[0.9375rem] font-bold tabular-nums',
              isIncome
                ? 'text-emerald-600 dark:text-emerald-400 py-2.5'
                : 'text-ink-900 dark:text-night-100 pt-1',
            ].join(' ')}
          >
            {isIncome ? '+' : '−'}
            {formatYen(transaction.amount)}
          </div>
          {!isIncome && (
            <div className="flex items-center justify-end">
              <SatisfactionButton
                value={transaction.satisfaction}
                target="good"
                onClick={() => onCycleSatisfaction(transaction.id, 'good')}
              />
              <SatisfactionButton
                value={transaction.satisfaction}
                target="bad"
                onClick={() => onCycleSatisfaction(transaction.id, 'bad')}
              />
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function SatisfactionButton({
  value,
  target,
  onClick,
}: {
  value: Satisfaction;
  target: 'good' | 'bad';
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const active = value === target;
  const isGood = target === 'good';
  const Icon = isGood ? ThumbsUp : ThumbsDown;
  // 見た目は 34px の丸、タップ領域は 44px 四方を確保する
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={isGood ? t.thumb_good : t.thumb_bad}
      className="tap-shrink size-11 flex items-center justify-center rounded-full"
    >
      <span
        className={[
          'size-[2.125rem] rounded-full flex items-center justify-center transition',
          active
            ? isGood
              ? 'bg-emerald-500 text-white shadow-ios'
              : 'bg-rose-500 text-white shadow-ios'
            : isGood
              ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300',
        ].join(' ')}
      >
        <Icon size={15} strokeWidth={2.4} />
      </span>
    </button>
  );
}

function EmptyState({
  onSeed,
  onAdd,
}: {
  onSeed: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const steps = [
    { emoji: '✏️', title: t.onboard_step1_t, body: t.onboard_step1_b },
    { emoji: '👍', title: t.onboard_step2_t, body: t.onboard_step2_b },
    { emoji: '📅', title: t.onboard_step3_t, body: t.onboard_step3_b },
  ];
  return (
    <div className="mt-4 animate-fade-up">
      <div className="text-center">
        <div className="mx-auto size-16 rounded-3xl bg-gradient-to-br from-brand-100 to-brand-200 dark:from-brand-500/20 dark:to-brand-400/20 flex items-center justify-center text-3xl shadow-ios animate-float">
          🪙
        </div>
        <h2 className="mt-3 text-[1.125rem] font-bold text-ink-900 dark:text-night-100">
          {t.empty_title}
        </h2>
      </div>
      <ol className="mt-4 space-y-2">
        {steps.map((s, i) => (
          <li
            key={s.title}
            className={[
              'flex items-start gap-3 rounded-2xl px-4 py-3 border',
              'bg-white/80 border-white shadow-ios',
              'dark:bg-night-800/80 dark:border-night-700 dark:shadow-ios-dark',
            ].join(' ')}
          >
            <span
              className="size-9 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-lg"
              aria-hidden
            >
              {s.emoji}
            </span>
            <span className="min-w-0">
              <span className="block text-[0.875rem] font-bold text-ink-900 dark:text-night-100">
                <span className="text-brand-500 dark:text-brand-300 tabular-nums mr-1">
                  {i + 1}.
                </span>
                {s.title}
              </span>
              <span className="block text-[0.75rem] text-ink-600 dark:text-night-300 leading-relaxed">
                {s.body}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-col gap-1">
        <button
          type="button"
          onClick={onAdd}
          className="tap-shrink rounded-2xl py-3.5 bg-gradient-to-br from-brand-500 to-brand-400 text-white font-semibold shadow-ios-lg"
        >
          {t.empty_addBtn}
        </button>
        <button
          type="button"
          onClick={onSeed}
          className="tap-shrink min-h-11 text-[0.8125rem] text-ink-600 dark:text-night-300 underline underline-offset-2"
        >
          {t.empty_seedBtn}
        </button>
      </div>
    </div>
  );
}

function NoMatch() {
  const { t } = useTranslation();
  return (
    <div className="mt-12 text-center text-ink-400 dark:text-night-400 text-[0.8125rem]">
      {t.noMatch}
    </div>
  );
}

interface Group {
  key: string;
  title: string;
  items: Transaction[];
  dayTotal: number;
}

function groupByDate(transactions: Transaction[]): Group[] {
  const map = new Map<string, Group>();
  for (const t of transactions) {
    const key = toDateKey(t.date);
    let g = map.get(key);
    if (!g) {
      g = {
        key,
        title: formatDateHeader(t.date),
        items: [],
        dayTotal: 0,
      };
      map.set(key, g);
    }
    g.items.push(t);
    g.dayTotal += t.type === 'income' ? t.amount : -t.amount;
  }
  // 日付降順
  return Array.from(map.values()).sort((a, b) => (a.key < b.key ? 1 : -1));
}
