import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getSignedReceiptUrl } from '../lib/storage';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** Supabase Storage 上のパス。null なら閉じている。 */
  path: string | null;
  onClose: () => void;
}

export function ImageLightbox({ path, onClose }: Props) {
  const { t } = useTranslation();
  // 取得結果はどの path のものかと一緒に持つ。path が変わったら自動的に「読み込み中」になる。
  const [result, setResult] = useState<{ path: string; url: string | null } | null>(null);
  const current = path && result?.path === path ? result : null;
  const loading = !!path && !current;
  const url = current?.url ?? null;
  const error = current && !current.url ? t.img_failed : null;

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    void getSignedReceiptUrl(path).then((u) => {
      if (!cancelled) setResult({ path, url: u });
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  useEffect(() => {
    if (!path) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [path, onClose]);

  if (!path) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.img_preview}
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={t.close}
        className="tap-shrink absolute top-4 right-4 size-10 rounded-full bg-white/15 backdrop-blur-md text-white flex items-center justify-center"
      >
        <X size={18} />
      </button>

      {loading && (
        <div className="text-white/80 text-[0.875rem]">{t.loading}</div>
      )}
      {error && (
        <div className="text-rose-300 text-[0.875rem] px-6 text-center">
          {error}
        </div>
      )}
      {url && !loading && !error && (
        <img
          src={url}
          alt={t.img_receipt}
          className="max-w-[92vw] max-h-[92vh] object-contain rounded-lg shadow-2xl animate-pop-in"
          onClick={(e) => e.stopPropagation()}
        />
      )}
    </div>
  );
}
