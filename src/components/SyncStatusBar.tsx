import { useEffect, useState } from 'react';
import { AlertTriangle, CloudOff, RefreshCw, X } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';
import {
  getLastStorageFailure,
  onStorageFailure,
  type StorageFailure,
} from '../lib/safeStorage';
import { formatYen } from '../utils/format';
import type { SyncNotice, SyncStatus } from '../hooks/useTransactions';

interface Props {
  sync: SyncStatus;
  notices: SyncNotice[];
  onRetry: () => void;
  onDismissNotice: (id: number) => void;
}

/**
 * 保存・送信の状態を画面上部に出す。
 *  - クラウドに送れていない記録があること（オフライン・再送待ち）
 *  - サーバーに拒否されて元に戻した記録
 *  - この端末に保存できなかったこと（容量不足・プライベートブラウズ）
 * どれも「保存されたつもりで消えていた」を防ぐための表示。
 */
export function SyncStatusBar({ sync, notices, onRetry, onDismissNotice }: Props) {
  const { t, f } = useTranslation();
  const [storageFailure, setStorageFailure] = useState<StorageFailure | null>(() =>
    getLastStorageFailure(),
  );

  useEffect(() => onStorageFailure(setStorageFailure), []);

  const label = (n: SyncNotice) =>
    n.tx ? `${n.tx.category} ${formatYen(n.tx.amount)}` : '';

  const noticeText = (n: SyncNotice) => {
    if (n.kind === 'image_failed') return f(t.sync_image_failed, { label: label(n) });
    switch (n.op) {
      case 'update':
        return f(t.sync_rejected_update, { label: label(n) });
      case 'delete':
        return f(t.sync_rejected_delete, { label: label(n) });
      case 'deleteAll':
        return t.sync_rejected_deleteAll;
      default:
        return f(t.sync_rejected_add, { label: label(n) });
    }
  };

  const showPending = sync.pending > 0 && sync.state !== 'idle';
  if (!showPending && notices.length === 0 && !storageFailure) return null;

  return (
    <div className="px-5 pb-2 space-y-2" aria-live="polite" data-sync-status>
      {storageFailure && (
        <Banner tone="danger" onDismiss={() => setStorageFailure(null)} dismissLabel={t.dismiss}>
          {storageFailure.reason === 'quota'
            ? t.storage_failed_quota
            : t.storage_failed_unavailable}
        </Banner>
      )}

      {showPending && (
        <Banner tone={sync.state === 'error' ? 'warn' : 'info'}>
          <div className="flex items-start gap-2">
            {sync.state === 'offline' ? (
              <CloudOff size={15} className="shrink-0 mt-0.5" />
            ) : (
              <RefreshCw
                size={15}
                className={['shrink-0 mt-0.5', sync.state === 'syncing' ? 'animate-spin' : ''].join(' ')}
              />
            )}
            <div className="flex-1 min-w-0">
              <div>
                {sync.state === 'offline'
                  ? f(t.sync_offline_pending, { n: sync.pending })
                  : sync.state === 'syncing'
                    ? f(t.sync_syncing, { n: sync.pending })
                    : f(t.sync_error_pending, { n: sync.pending })}
              </div>
              {sync.unsaved && (
                <div className="mt-1 font-bold">{t.sync_unsaved}</div>
              )}
              {sync.state === 'error' && sync.lastError && (
                <div className="mt-1 opacity-75 break-words">
                  {t.sync_detail}: {sync.lastError}
                </div>
              )}
            </div>
            {sync.state !== 'syncing' && (
              <button
                type="button"
                onClick={onRetry}
                className="tap-shrink shrink-0 min-h-11 -my-2 px-3 rounded-xl text-[0.75rem] font-bold underline underline-offset-2"
              >
                {t.sync_retry}
              </button>
            )}
          </div>
        </Banner>
      )}

      {notices.map((n) => (
        <Banner
          key={n.id}
          tone="danger"
          onDismiss={() => onDismissNotice(n.id)}
          dismissLabel={t.dismiss}
        >
          <div>{noticeText(n)}</div>
          {n.detail && (
            <div className="mt-1 opacity-75 break-words">
              {t.sync_detail}: {n.detail}
            </div>
          )}
        </Banner>
      ))}
    </div>
  );
}

function Banner({
  tone,
  children,
  onDismiss,
  dismissLabel,
}: {
  tone: 'info' | 'warn' | 'danger';
  children: React.ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
}) {
  const toneClass =
    tone === 'danger'
      ? 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/15 dark:border-rose-500/30 dark:text-rose-100'
      : tone === 'warn'
        ? 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-100'
        : 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-500/15 dark:border-sky-500/30 dark:text-sky-100';
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={[
        'rounded-2xl border px-3.5 py-2.5 text-[0.75rem] leading-relaxed flex items-start gap-2',
        toneClass,
      ].join(' ')}
    >
      {tone === 'danger' && <AlertTriangle size={15} className="shrink-0 mt-0.5" />}
      <div className="flex-1 min-w-0">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="tap-shrink shrink-0 -my-2 -mr-2 size-11 flex items-center justify-center rounded-xl"
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}
