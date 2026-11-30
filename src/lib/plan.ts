/**
 * Pro の販売を始めているか。
 *
 * 2026-11-30 時点はデモ公開のため「準備中」。購入ボタンは出さず、Stripe Checkout も呼ばない。
 * 販売を始めるときは Vercel に VITE_PRO_SALES_OPEN=1（画面）と PRO_SALES_OPEN=1（/api/checkout）を
 * 両方設定し、法務ページの【要記入】を埋めてから再デプロイする（docs/OPERATIONS.md）。
 */
export const PRO_SALES_OPEN = import.meta.env.VITE_PRO_SALES_OPEN === '1';

/** Pro の予定価格（表示用）。 */
export const PRO_PRICE_LABEL = '¥480';
