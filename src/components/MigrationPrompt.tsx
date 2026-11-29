import { CloudUpload, Trash2 } from 'lucide-react';
import type { Transaction } from '../types';
import { formatYen } from '../utils/format';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  open: boolean;
  candidate: Transaction[];
  onAccept: () => void;
  onDismiss: () => void;
}

export function MigrationPrompt({
  open,
  candidate,
  onAccept,
  onDismiss,
}: Props) {
  const { t } = useTranslation();
  if (!open) return null;

  const total = candidate.length;
  const expense = candidate
    .filter((tx) => tx.type === 'expense')
    .reduce((s, tx) => s + tx.amount, 0);
  const income = candidate
    .filter((tx) => tx.type === 'income')
    .reduce((s, tx) => s + tx.amount, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm animate-fade-in"
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.mig_aria}
        className={[
          'relative max-w-sm w-full rounded-3xl p-6 animate-pop-in',
          'bg-white text-ink-900 shadow-ios-lg',
          'dark:bg-night-800 dark:text-night-100 dark:shadow-ios-dark',
        ].join(' ')}
      >
        <div className="mx-auto size-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white shadow-ios">
          <CloudUpload size={26} strokeWidth={2.2} />
        </div>
        <h2 className="mt-4 text-[1.0625rem] font-bold text-center">
          {t.mig_title}
        </h2>
        <p className="mt-2 text-[0.8125rem] text-ink-500 dark:text-night-300 text-center leading-relaxed">
          {t.mig_body}
        </p>

        <div className="mt-4 rounded-2xl bg-ink-50 dark:bg-night-700/50 p-3.5 space-y-1.5 text-[0.75rem]">
          <Stat label={t.mig_records} value={String(total)} />
          <Stat label={t.mig_expSum} value={formatYen(expense)} />
          <Stat label={t.mig_incSum} value={formatYen(income)} />
        </div>

        <div className="mt-5 space-y-2">
          <button
            type="button"
            onClick={onAccept}
            className="tap-shrink w-full rounded-2xl py-3 bg-gradient-to-br from-emerald-500 to-teal-400 text-white font-semibold shadow-ios-lg"
          >
            {t.mig_uploadBtn}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="tap-shrink w-full rounded-2xl py-2.5 text-[0.8125rem] text-ink-500 dark:text-night-300 flex items-center justify-center gap-1.5"
          >
            <Trash2 size={13} />
            {t.mig_dismissBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-500 dark:text-night-300">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  );
}
