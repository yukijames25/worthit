import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Camera, Check, ImageIcon, Lock, Sparkles, Trash2, X } from 'lucide-react';
import { formatYen, fromDateKey, toDateKey } from '../utils/format';
import type { CategoryMeta, Transaction, TxType } from '../types';
import { useCategories } from '../context/CategoriesContext';
import { useTranslation } from '../i18n/useTranslation';
import { useAuth } from '../context/AuthContext';
import { compressImage } from '../utils/image';
import {
  buildQuickSuggestions,
  lastUsedCategory,
  parseAmountInput,
  rankCategories,
  sanitizeAmountInput,
  type QuickSuggestion,
} from '../utils/quickAdd';

interface SubmitInput {
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  date: number;
  imageBlob?: Blob | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** これまでの記録。「いつもの」候補・前回のカテゴリ・並び順に使う。 */
  transactions: Transaction[];
  /** 指定すると編集モードで開く。 */
  editing?: Transaction | null;
  onSubmit: (input: SubmitInput) => void;
  onUpdate: (id: string, patch: Omit<SubmitInput, 'imageBlob'>) => void;
  onDelete: (id: string) => void;
  /** Pro 加入中なら無制限、無料なら月3枚まで。 */
  isPro: boolean;
  /** 当月既にアップロード済みの画像数。 */
  imageCountThisMonth: number;
  onUpgrade: (feature?: string) => void;
}

const FREE_IMAGES_PER_MONTH = 3;
const DAY = 24 * 60 * 60 * 1000;

/**
 * 記録の追加・編集シート。
 * 開くたびに中身を作り直す（key で再マウント）ので、初期化用の effect は持たない。
 */
export function InputSheet(props: Props) {
  if (!props.open) return null;
  return <SheetBody key={props.editing?.id ?? 'new'} {...props} />;
}

function SheetBody({
  onClose,
  transactions,
  editing,
  onSubmit,
  onUpdate,
  onDelete,
  isPro,
  imageCountThisMonth,
  onUpgrade,
}: Props) {
  const { expensePresets, incomePresets, getMeta } = useCategories();
  const { t } = useTranslation();
  const isEdit = !!editing;
  const ids = useId();

  const [type, setType] = useState<TxType>(editing?.type ?? 'expense');
  const [amountInput, setAmountInput] = useState(
    editing ? String(editing.amount) : '',
  );
  // 追加モードでは、前回使ったカテゴリを選択済みにしておく（1 タップ減らす）
  const [category, setCategory] = useState<string>(
    () => editing?.category ?? lastUsedCategory(transactions, 'expense') ?? '',
  );
  const [customMode, setCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [memo, setMemo] = useState(editing?.memo ?? '');
  const [todayKey] = useState(() => toDateKey(Date.now()));
  const [yesterdayKey] = useState(() => toDateKey(Date.now() - DAY));
  const [dateKey, setDateKey] = useState<string>(() =>
    editing ? toDateKey(editing.date) : toDateKey(Date.now()),
  );
  const [keepOpen, setKeepOpen] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageProcessing, setImageProcessing] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const imageCapReached = !isPro && imageCountThisMonth >= FREE_IMAGES_PER_MONTH;
  // 画像はログイン中のクラウド保存でしか残らないので、それ以外では入口を出さない
  const { mode } = useAuth();
  const canAttachImage = mode === 'authenticated';

  // よく使う順のカテゴリ（プリセット + これまで自由入力したもの）
  const presets: CategoryMeta[] = useMemo(() => {
    const base = type === 'income' ? incomePresets : expensePresets;
    const used = new Set<string>();
    for (const tx of transactions) if (tx.type === type) used.add(tx.category);
    const extras = Array.from(used)
      .filter((l) => !base.some((b) => b.label === l))
      .map((label) => getMeta(label));
    return rankCategories([...base, ...extras], transactions, type);
  }, [type, transactions, expensePresets, incomePresets, getMeta]);

  const suggestions: QuickSuggestion[] = useMemo(
    () => (isEdit ? [] : buildQuickSuggestions(transactions, type)),
    [isEdit, transactions, type],
  );

  // 開いた直後に金額へフォーカス
  useEffect(() => {
    const id = window.setTimeout(() => amountRef.current?.focus(), 220);
    return () => window.clearTimeout(id);
  }, []);

  // unmount 時の URL 解放
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    };
  }, [imagePreviewUrl]);

  // Escで閉じる
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleFile = async (file: File) => {
    if (imageCapReached) {
      onUpgrade('画像付き記録');
      return;
    }
    setImageProcessing(true);
    try {
      const compressed = await compressImage(file);
      setImageBlob(compressed);
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      setImagePreviewUrl(URL.createObjectURL(compressed));
    } catch (e) {
      console.error('Image compression failed:', e);
      window.alert('画像の処理に失敗しました');
    } finally {
      setImageProcessing(false);
    }
  };

  const clearImage = () => {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImagePreviewUrl(null);
    setImageBlob(null);
  };

  const amount = parseAmountInput(amountInput);
  const resolvedCategory = customMode ? customInput.trim() : category;
  const canSave = amount > 0 && resolvedCategory.length > 0;

  const switchType = (next: TxType) => {
    if (next === type) return;
    setType(next);
    setCustomMode(false);
    setCategory(
      editing && editing.type === next
        ? editing.category
        : (lastUsedCategory(transactions, next) ?? ''),
    );
  };

  const applySuggestion = (s: QuickSuggestion) => {
    setAmountInput(String(s.amount));
    setCategory(s.category);
    setCustomMode(false);
    setMemo(s.memo);
  };

  const handleSave = () => {
    if (!canSave) return;
    const base = {
      type,
      amount,
      category: resolvedCategory,
      memo,
      date: fromDateKey(dateKey),
    };
    if (editing) {
      onUpdate(editing.id, base);
      onClose();
      return;
    }
    onSubmit({ ...base, imageBlob: imageBlob ?? null });
    if (!keepOpen) {
      onClose();
      return;
    }
    // 続けて記録: カテゴリと日付は残し、金額とメモだけ空にする
    if (customMode) {
      setCategory(resolvedCategory);
      setCustomMode(false);
      setCustomInput('');
    }
    setAmountInput('');
    setMemo('');
    clearImage();
    setSavedCount((n) => n + 1);
    amountRef.current?.focus();
  };

  const fieldClass = [
    'w-full rounded-2xl px-4 py-3 text-[0.9375rem]',
    'bg-white border border-ink-100 shadow-ios text-ink-900',
    'dark:bg-night-800 dark:border-night-700 dark:text-night-100 dark:shadow-ios-dark',
    'placeholder:text-ink-400 dark:placeholder:text-night-400',
    'focus:border-brand-300 focus:ring-2 focus:ring-brand-200 transition',
  ].join(' ');

  const title = isEdit ? t.editTitle : t.addTitle;

  return (
    <div className="fixed inset-0 z-40">
      {/* オーバーレイ */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden
      />
      <form
        className={[
          'absolute inset-x-0 bottom-0 mx-auto max-w-md max-h-[92svh] flex flex-col rounded-t-[28px]',
          'bg-white text-ink-900 dark:bg-night-900 dark:text-night-100',
          'shadow-ios-lg animate-sheet-up',
        ].join(' ')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        <div className="shrink-0 pt-2 pb-3 px-5">
          <div className="mx-auto h-1 w-10 rounded-full bg-ink-200 dark:bg-night-600 mb-3" />
          <div className="flex items-center justify-between">
            <h2 className="text-[1.0625rem] font-bold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="tap-shrink size-11 -mr-1 rounded-full flex items-center justify-center text-ink-600 dark:text-night-200"
            >
              <span className="size-9 rounded-full bg-ink-100 dark:bg-night-700 flex items-center justify-center">
                <X size={16} />
              </span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 space-y-4">
          {/* 種別 */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-ink-100 dark:bg-night-800 p-1">
            {(['expense', 'income'] as const).map((kind) => {
              const active = type === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => switchType(kind)}
                  className={[
                    'tap-shrink rounded-xl py-2.5 text-[0.8125rem] font-semibold transition',
                    active
                      ? kind === 'expense'
                        ? 'bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-ios'
                        : 'bg-gradient-to-br from-emerald-500 to-teal-400 text-white shadow-ios'
                      : 'text-ink-500 dark:text-night-300',
                  ].join(' ')}
                  aria-pressed={active}
                >
                  {kind === 'expense' ? t.type_expense : t.type_income}
                </button>
              );
            })}
          </div>

          {/* 金額 */}
          <section
            className={[
              'rounded-3xl px-5 py-4 shadow-ios border',
              'bg-gradient-to-br from-white to-brand-50 border-white',
              'dark:from-night-800 dark:to-night-700 dark:border-night-700 dark:shadow-ios-dark',
            ].join(' ')}
          >
            <label
              htmlFor={`${ids}-amount`}
              className="text-[0.6875rem] tracking-wider uppercase font-semibold text-ink-500 dark:text-night-300"
            >
              {t.amount}
            </label>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[2.25rem] font-bold leading-none" aria-hidden>
                ¥
              </span>
              <input
                id={`${ids}-amount`}
                ref={amountRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                autoComplete="off"
                value={amountInput}
                onChange={(e) =>
                  setAmountInput(sanitizeAmountInput(e.target.value))
                }
                placeholder="0"
                className="w-full bg-transparent text-[2.25rem] font-bold leading-none tabular-nums placeholder:text-ink-300 dark:placeholder:text-night-500 focus:outline-none"
              />
            </div>
            {amount >= 1000 && (
              <p className="mt-1 text-[0.8125rem] text-ink-500 dark:text-night-300">
                {formatYen(amount)}
              </p>
            )}
          </section>

          {/* いつもの（カテゴリ＋金額をワンタップで入れる） */}
          {suggestions.length > 0 && (
            <section aria-label={t.quick_title}>
              <div className="px-1 mb-1.5 text-[0.8125rem] font-bold">
                {t.quick_title}
              </div>
              <div className="flex gap-2 overflow-x-auto thin-scroll -mx-1 px-1 pb-1">
                {suggestions.map((s) => {
                  const meta = getMeta(s.category);
                  const active =
                    !customMode && category === s.category && amount === s.amount;
                  return (
                    <button
                      key={`${s.category}|${s.amount}`}
                      type="button"
                      data-quick
                      onClick={() => applySuggestion(s)}
                      aria-pressed={active}
                      className={[
                        'tap-shrink shrink-0 min-h-11 rounded-2xl pl-2 pr-3 py-1.5 flex items-center gap-2 border text-left',
                        active
                          ? 'bg-brand-50 border-brand-300 dark:bg-brand-500/15 dark:border-brand-400'
                          : 'bg-white border-ink-100 shadow-ios dark:bg-night-800 dark:border-night-700',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'size-8 rounded-xl flex items-center justify-center text-sm bg-gradient-to-br',
                          meta.gradient,
                        ].join(' ')}
                        aria-hidden
                      >
                        {meta.emoji}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[0.8125rem] font-bold tabular-nums leading-tight">
                          {formatYen(s.amount)}
                        </span>
                        <span className="block text-[0.625rem] text-ink-500 dark:text-night-300 leading-tight max-w-[8.5rem] truncate">
                          {s.memo || meta.label}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* カテゴリ */}
          <section>
            <div className="flex items-center justify-between px-1">
              <span className="text-[0.8125rem] font-bold">{t.category}</span>
              <button
                type="button"
                onClick={() => {
                  setCustomMode((v) => !v);
                }}
                className="min-h-9 px-1 text-[0.75rem] text-brand-600 dark:text-brand-300 font-semibold"
              >
                {customMode ? t.backToPresets : t.newCategory}
              </button>
            </div>
            {customMode ? (
              <input
                type="text"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder={t.customCategoryPlaceholder}
                aria-label={t.category}
                maxLength={20}
                className={`mt-1 ${fieldClass}`}
              />
            ) : (
              <div className="mt-1 grid grid-cols-2 gap-2">
                {presets.map((c) => {
                  const active = category === c.label;
                  return (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => setCategory(c.label)}
                      className={[
                        'tap-shrink relative text-left rounded-2xl px-3 py-2 border transition-all duration-200',
                        active
                          ? 'bg-white dark:bg-night-700 border-transparent shadow-ios-lg ring-2'
                          : 'bg-white/70 border-ink-100 shadow-ios hover:bg-white dark:bg-night-800/80 dark:border-night-700 dark:hover:bg-night-800',
                      ].join(' ')}
                      style={
                        active
                          ? ({ '--tw-ring-color': c.color } as React.CSSProperties)
                          : undefined
                      }
                      aria-pressed={active}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={[
                            'size-9 rounded-xl flex items-center justify-center text-base shrink-0',
                            'bg-gradient-to-br',
                            c.gradient,
                          ].join(' ')}
                          aria-hidden
                        >
                          {c.emoji}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[0.8125rem] font-semibold leading-tight truncate text-ink-900 dark:text-night-100">
                            {c.label}
                          </div>
                          {c.hint && (
                            <div className="text-[0.625rem] text-ink-500 dark:text-night-300 leading-tight truncate">
                              {c.hint}
                            </div>
                          )}
                        </div>
                      </div>
                      {active && (
                        <div
                          className="absolute top-1.5 right-1.5 size-5 rounded-full flex items-center justify-center text-white"
                          style={{ background: c.color }}
                          aria-hidden
                        >
                          <Check size={12} strokeWidth={3} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 日付 */}
          <section>
            <label
              htmlFor={`${ids}-date`}
              className="block text-[0.8125rem] font-bold px-1 mb-1.5"
            >
              {t.date}
            </label>
            <div className="flex items-center gap-2">
              {(
                [
                  { key: todayKey, label: t.date_today },
                  { key: yesterdayKey, label: t.date_yesterday },
                ] as const
              ).map((d) => {
                const active = dateKey === d.key;
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setDateKey(d.key)}
                    aria-pressed={active}
                    className={[
                      'tap-shrink shrink-0 min-h-11 rounded-2xl px-3.5 text-[0.8125rem] font-semibold border',
                      active
                        ? 'bg-brand-50 border-brand-300 text-brand-700 dark:bg-brand-500/15 dark:border-brand-400 dark:text-brand-200'
                        : 'bg-white border-ink-100 text-ink-700 dark:bg-night-800 dark:border-night-700 dark:text-night-200',
                    ].join(' ')}
                  >
                    {d.label}
                  </button>
                );
              })}
              <input
                id={`${ids}-date`}
                type="date"
                value={dateKey}
                onChange={(e) => e.target.value && setDateKey(e.target.value)}
                className={[
                  fieldClass,
                  'min-w-0 flex-1 font-medium [color-scheme:light] dark:[color-scheme:dark]',
                ].join(' ')}
              />
            </div>
          </section>

          {/* メモ */}
          <section>
            <label
              htmlFor={`${ids}-memo`}
              className="block text-[0.8125rem] font-bold px-1 mb-1.5"
            >
              {t.memo}{' '}
              <span className="text-ink-500 dark:text-night-300 font-normal">
                {t.memoOptional}
              </span>
            </label>
            <input
              id={`${ids}-memo`}
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder={
                type === 'income'
                  ? t.memoIncomePlaceholder
                  : t.memoExpensePlaceholder
              }
              enterKeyHint="done"
              maxLength={40}
              className={fieldClass}
            />
          </section>

          {/* 画像 (Pro: 無制限 / 無料: 月3枚)。追加時のみ */}
          {type === 'expense' && !isEdit && canAttachImage && (
            <section>
              <div className="flex items-center justify-between px-1 mb-1.5">
                <span className="text-[0.8125rem] font-bold">
                  レシート画像
                  <span className="text-ink-500 dark:text-night-300 font-normal">
                    （任意）
                  </span>
                </span>
                {!isPro && (
                  <span className="text-[0.6875rem] text-ink-500 dark:text-night-300 tabular-nums">
                    {imageCountThisMonth} / {FREE_IMAGES_PER_MONTH} 枚 (今月)
                  </span>
                )}
              </div>

              {imagePreviewUrl ? (
                <div className="relative rounded-2xl overflow-hidden bg-ink-50 dark:bg-night-700/50">
                  <img
                    src={imagePreviewUrl}
                    alt="プレビュー"
                    className="w-full max-h-64 object-contain"
                  />
                  <button
                    type="button"
                    onClick={clearImage}
                    aria-label="画像を削除"
                    className="tap-shrink absolute top-1 right-1 size-11 flex items-center justify-center"
                  >
                    <span className="size-8 rounded-full bg-black/60 text-white flex items-center justify-center backdrop-blur-md">
                      <X size={14} />
                    </span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (imageCapReached) {
                      onUpgrade('画像付き記録');
                      return;
                    }
                    fileInputRef.current?.click();
                  }}
                  disabled={imageProcessing}
                  className={[
                    'tap-shrink w-full rounded-2xl py-3 flex items-center justify-center gap-2 text-[0.8125rem] font-semibold border-2 border-dashed transition',
                    imageCapReached
                      ? 'border-amber-300 text-amber-700 dark:border-amber-400/60 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-500/5'
                      : 'border-ink-200 text-ink-600 dark:border-night-600 dark:text-night-300 hover:border-brand-300',
                    imageProcessing ? 'opacity-60 cursor-wait' : '',
                  ].join(' ')}
                >
                  {imageCapReached ? (
                    <>
                      <Lock size={15} />
                      今月の無料枠を使い切りました
                      <span className="text-[0.625rem] font-bold tracking-wide rounded-full px-1.5 py-0.5 bg-gradient-to-br from-amber-400 to-orange-500 text-white">
                        PRO
                      </span>
                    </>
                  ) : imageProcessing ? (
                    <>
                      <ImageIcon size={15} />
                      処理中…
                    </>
                  ) : (
                    <>
                      <Camera size={15} />
                      レシート / 商品の写真を追加
                    </>
                  )}
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = '';
                }}
              />
            </section>
          )}

          {/* 削除（編集時のみ） */}
          {editing && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm(t.confirm_deleteOne)) {
                  onDelete(editing.id);
                  onClose();
                }
              }}
              className="tap-shrink w-full min-h-11 rounded-2xl flex items-center justify-center gap-1.5 text-[0.8125rem] font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10"
            >
              <Trash2 size={14} />
              {t.deleteThis}
            </button>
          )}
        </div>

        {/* 保存: スクロールしなくても常に見える位置に固定 */}
        <div className="shrink-0 px-5 pt-3 safe-bottom border-t border-ink-100 dark:border-night-700 bg-white dark:bg-night-900">
          {!isEdit && (
            <div className="flex items-center justify-between mb-2 min-h-6">
              <label className="inline-flex items-center gap-2 text-[0.75rem] font-medium text-ink-600 dark:text-night-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={keepOpen}
                  onChange={(e) => setKeepOpen(e.target.checked)}
                  className="size-4 accent-brand-500"
                />
                {t.keepOpen}
              </label>
              <span
                role="status"
                aria-live="polite"
                className="text-[0.75rem] font-semibold text-emerald-600 dark:text-emerald-300"
              >
                {savedCount > 0 ? `✓ ${t.saved_inline}` : ''}
              </span>
            </div>
          )}
          <button
            type="submit"
            disabled={!canSave}
            data-save
            className={[
              'tap-shrink w-full rounded-2xl py-3.5 flex items-center justify-center gap-2 font-semibold text-[0.9375rem] transition-all',
              canSave
                ? type === 'income'
                  ? 'bg-gradient-to-br from-emerald-500 to-teal-400 text-white shadow-ios-lg'
                  : 'bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-ios-lg'
                : 'bg-ink-200 text-ink-500 cursor-not-allowed dark:bg-night-700 dark:text-night-400',
            ].join(' ')}
          >
            <Sparkles size={16} strokeWidth={2.4} />
            {isEdit ? t.update : t.save}
          </button>
        </div>
      </form>
    </div>
  );
}
