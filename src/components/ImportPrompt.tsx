import { createPortal } from 'react-dom';
import { AlertTriangle, FileSpreadsheet, X } from 'lucide-react';
import type { ImportRow } from '../utils/csv';
import type { CsvEncoding, CsvFormat } from '../utils/csvImport';
import { formatYen, toDateKey } from '../utils/format';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  open: boolean;
  fresh: ImportRow[];
  duplicates: number;
  errors: string[];
  /** 振替・合計行など、意図的に読み飛ばした行数。 */
  skipped: number;
  /** 自動判定した CSV の形式。 */
  format: CsvFormat | null;
  encoding: CsvEncoding;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ImportPrompt({
  open,
  fresh,
  duplicates,
  errors,
  skipped,
  format,
  encoding,
  onConfirm,
  onCancel,
}: Props) {
  const { t, f } = useTranslation();
  if (!open) return null;
  const sample = fresh.slice(0, 5);
  const formatLabel = format
    ? {
        worthit: t.import_fmt_worthit,
        bank: t.import_fmt_bank,
        card: t.import_fmt_card,
        moneyforward: t.import_fmt_moneyforward,
        headerless: t.import_fmt_headerless,
      }[format]
    : null;
  const guessed = format !== null && format !== 'worthit';

  // 設定画面はアニメーション用の transform を持つので、その中に置くと
  // position: fixed が画面ではなく設定画面の箱を基準にしてしまう。body 直下に出す。
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5 py-6">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        onClick={onCancel}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.import_title}
        className={[
          'relative max-w-sm w-full max-h-full overflow-y-auto rounded-3xl p-6 animate-pop-in',
          'bg-white text-ink-900 shadow-ios-lg',
          'dark:bg-night-800 dark:text-night-100 dark:shadow-ios-dark',
        ].join(' ')}
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label={t.close}
          className="absolute top-2 right-2 size-11 flex items-center justify-center"
        >
          <span className="size-8 rounded-full bg-ink-100 dark:bg-night-700 flex items-center justify-center text-ink-600 dark:text-night-200">
            <X size={14} />
          </span>
        </button>

        <div className="mx-auto size-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shadow-ios">
          <FileSpreadsheet size={22} strokeWidth={2.2} />
        </div>
        <h2 className="mt-4 text-[1.0625rem] font-bold text-center">
          {t.import_title}
        </h2>
        {formatLabel && (
          <p
            data-import-format
            className="mt-2 text-[0.75rem] font-semibold text-center text-emerald-700 dark:text-emerald-300"
          >
            {f(t.import_format, {
              format: formatLabel,
              encoding: encoding === 'shift_jis' ? 'Shift_JIS' : 'UTF-8',
            })}
          </p>
        )}
        <p className="mt-2 text-[0.75rem] text-ink-600 dark:text-night-300 text-center leading-relaxed">
          {t.import_body}
        </p>

        <div className="mt-4 rounded-2xl bg-ink-50 dark:bg-night-700/50 p-3.5 space-y-1.5 text-[0.75rem]">
          <Stat
            label={t.import_addedCount}
            value={`${fresh.length}${t.settings_count_unit}`}
            accent="good"
          />
          <Stat
            label={t.import_dupCount}
            value={`${duplicates}${t.settings_count_unit}`}
          />
          {skipped > 0 && (
            <Stat
              label={t.import_skipped}
              value={`${skipped}${t.settings_count_unit}`}
            />
          )}
          {errors.length > 0 && (
            <Stat
              label={t.import_errCount}
              value={`${errors.length}${t.settings_count_unit}`}
              accent="bad"
            />
          )}
        </div>

        {sample.length > 0 && (
          <div className="mt-3 rounded-2xl bg-ink-50 dark:bg-night-700/50 p-3 text-[0.6875rem]">
            <div className="font-semibold text-ink-600 dark:text-night-300 uppercase tracking-wider mb-1">
              {f(t.import_previewTitle, { n: sample.length })}
            </div>
            <ul className="space-y-1">
              {sample.map((r, i) => (
                <li
                  key={i}
                  className="flex items-center gap-2 text-ink-700 dark:text-night-200"
                >
                  <span className="tabular-nums w-[5.5em] text-ink-500 dark:text-night-300">
                    {toDateKey(r.date)}
                  </span>
                  <span className="truncate flex-1">
                    {r.category}
                    {r.memo ? ` · ${r.memo}` : ''}
                  </span>
                  <span className="tabular-nums shrink-0">
                    {r.type === 'income' ? '+' : '−'}
                    {formatYen(r.amount)}
                  </span>
                </li>
              ))}
            </ul>
            {guessed && (
              <p className="mt-2 text-ink-600 dark:text-night-300 leading-relaxed">
                {t.import_guessNote}
              </p>
            )}
          </div>
        )}

        {errors.length > 0 && (
          <div className="mt-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 p-3 text-[0.6875rem] text-amber-800 dark:text-amber-200">
            <div className="font-semibold flex items-center gap-1 mb-1">
              <AlertTriangle size={11} />
              {t.import_errorsHeader}
            </div>
            <ul className="space-y-0.5">
              {errors.slice(0, 5).map((e, i) => (
                <li key={i}>· {e}</li>
              ))}
              {errors.length > 5 && <li>… +{errors.length - 5}</li>}
            </ul>
          </div>
        )}

        <div className="mt-5 space-y-2">
          <button
            type="button"
            disabled={fresh.length === 0}
            onClick={onConfirm}
            className={[
              'tap-shrink w-full rounded-2xl py-3 font-semibold text-[0.875rem] transition',
              fresh.length === 0
                ? 'bg-ink-200 text-ink-500 cursor-not-allowed dark:bg-night-700 dark:text-night-400'
                : 'bg-gradient-to-br from-emerald-500 to-teal-400 text-white shadow-ios-lg',
            ].join(' ')}
          >
            {fresh.length > 0
              ? f(t.import_btn, { n: fresh.length })
              : t.import_btnEmpty}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="tap-shrink w-full min-h-11 rounded-2xl text-[0.8125rem] text-ink-600 dark:text-night-300"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'good' | 'bad';
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-600 dark:text-night-300">{label}</span>
      <span
        className={[
          'font-semibold tabular-nums',
          accent === 'good'
            ? 'text-emerald-600 dark:text-emerald-300'
            : accent === 'bad'
              ? 'text-amber-600 dark:text-amber-300'
              : '',
        ].join(' ')}
      >
        {value}
      </span>
    </div>
  );
}
