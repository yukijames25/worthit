import { useState } from 'react';
import { Check, Crown, Sparkles, X } from 'lucide-react';
import { startCheckout } from '../../lib/billing';
import { PRO_PRICE_LABEL, PRO_SALES_OPEN } from '../../lib/plan';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pro 機能のうち、利用しようとしている特定の機能名 (任意)。 */
  feature?: string;
}

// CSV インポートは 2026-11-30 から無料（Pro の特典からは外した）
const PRO_FEATURE_KEYS = [
  'pro_feat_charts',
  'pro_feat_pdf',
  'pro_feat_catBudget',
  'pro_feat_future',
] as const;

export function UpgradeSheet({ open, onClose, feature }: Props) {
  const { mode } = useAuth();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUpgrade = async () => {
    if (!PRO_SALES_OPEN) return;
    if (mode !== 'authenticated') {
      setError(t.pro_loginFirst);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await startCheckout();
      // Redirects to Stripe — never reaches here on success
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.pro_upgrade}
        className={[
          'absolute inset-x-0 bottom-0 max-h-[92vh] overflow-y-auto rounded-t-[28px]',
          'bg-white text-ink-900 dark:bg-night-900 dark:text-night-100',
          'shadow-ios-lg animate-sheet-up safe-bottom',
        ].join(' ')}
      >
        <div className="pt-2 pb-3 px-5 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-night-900/95 backdrop-blur-xl">
          <div className="mx-auto h-1 w-10 rounded-full bg-ink-200 dark:bg-night-600 absolute top-2 left-1/2 -translate-x-1/2" />
          <div />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="tap-shrink size-9 rounded-full bg-ink-100 dark:bg-night-700 flex items-center justify-center text-ink-600 dark:text-night-200"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-6 pb-8">
          {/* ヒーロー */}
          <div className="text-center pt-2">
            <div className="mx-auto size-16 rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 flex items-center justify-center text-white shadow-ios-lg animate-pop-in">
              <Crown size={28} strokeWidth={2.4} />
            </div>
            <h2 className="mt-4 text-[1.375rem] font-bold tracking-tight">
              worthit Pro
            </h2>
            {feature && (
              <p className="mt-1 text-[0.8125rem] text-ink-500 dark:text-night-300">
                <span className="inline-flex items-center gap-1">
                  <Sparkles size={12} />
                  {feature}
                </span>{' '}
                {t.pro_isProFeature}
              </p>
            )}
          </div>

          {/* 価格 */}
          <div className="mt-6 mx-auto rounded-3xl p-5 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-500/10 dark:to-orange-500/10 border border-amber-200/50 dark:border-amber-500/30">
            <div className="text-[0.6875rem] tracking-wider uppercase font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2">
              {t.pro_monthlyPlan}
              {!PRO_SALES_OPEN && (
                <span className="normal-case tracking-normal rounded-full px-2 py-0.5 bg-ink-900 text-white dark:bg-night-100 dark:text-night-900 text-[0.625rem] font-bold">
                  {t.pro_comingSoonBadge}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-[2rem] font-bold text-ink-900 dark:text-night-100 leading-none tabular-nums">
                {PRO_PRICE_LABEL}
              </span>
              <span className="text-[0.875rem] text-ink-500 dark:text-night-300">
                {t.pro_perMonth}
              </span>
            </div>
            <p className="mt-2 text-[0.75rem] text-ink-600 dark:text-night-300 leading-relaxed">
              {PRO_SALES_OPEN ? t.pro_cancelAnytime : t.pro_comingSoonNote}
            </p>
          </div>

          {/* 特典 */}
          <ul className="mt-5 space-y-2.5">
            {PRO_FEATURE_KEYS.map((k) => t[k]).map((f) => (
              <li
                key={f}
                className="flex items-center gap-2.5 rounded-2xl p-3 bg-ink-50 dark:bg-night-700/50"
              >
                <div className="size-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Check size={14} strokeWidth={3} />
                </div>
                <span className="text-[0.875rem] font-medium">{f}</span>
              </li>
            ))}
          </ul>

          {/* エラー */}
          {error && (
            <div className="mt-4 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-200 px-3.5 py-2.5 text-[0.75rem]">
              {error}
            </div>
          )}

          {/* CTA */}
          {!PRO_SALES_OPEN ? (
            <button
              type="button"
              disabled
              className="mt-6 w-full rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold text-[0.9375rem] bg-ink-100 text-ink-500 dark:bg-night-700 dark:text-night-300 cursor-not-allowed"
            >
              <Crown size={16} strokeWidth={2.6} />
              {t.pro_comingSoonCta}
            </button>
          ) : (
          <>
          <button
            type="button"
            onClick={() => void handleUpgrade()}
            disabled={loading}
            className={[
              'tap-shrink mt-6 w-full rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold text-[0.9375rem]',
              'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-ios-lg',
              loading ? 'opacity-60 cursor-wait' : '',
            ].join(' ')}
          >
            <Crown size={16} strokeWidth={2.6} />
            {loading ? t.pro_redirecting : t.pro_upgrade}
          </button>

          <p className="mt-3 text-center text-[0.6875rem] text-ink-400 dark:text-night-400 leading-relaxed">
            {t.pro_stripeNote}
          </p>
          <p className="mt-2 text-center text-[0.6875rem] text-ink-500 dark:text-night-300 leading-relaxed">
            {t.upgrade_legalNote.split(/(\{terms\}|\{tokushoho\})/).map((piece, i) =>
              piece === '{terms}' ? (
                <a key={i} href="/legal/terms.html" target="_blank" rel="noopener" className="underline underline-offset-2">
                  {t.legal_terms}
                </a>
              ) : piece === '{tokushoho}' ? (
                <a key={i} href="/legal/tokushoho.html" target="_blank" rel="noopener" className="underline underline-offset-2">
                  {t.legal_tokushoho}
                </a>
              ) : (
                <span key={i}>{piece}</span>
              ),
            )}
          </p>
          </>
          )}
        </div>
      </div>
    </div>
  );
}
