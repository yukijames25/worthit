import { useEffect, useState } from 'react';
import { getSignedReceiptUrl } from '../lib/storage';

/** path に対応する signed URL を 1 時間 TTL で取得する。 */
const cache = new Map<string, { url: string; expiresAt: number }>();
const TTL_MS = 55 * 60 * 1000; // 55min (TTL より少し短めにキャッシュ)

export function useReceiptThumbnail(path: string | null | undefined): string | null {
  // 取得した URL は path と組で持ち、別の path の URL を返さないようにする
  const [fetched, setFetched] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!path) return;
    const cached = cache.get(path);
    if (cached && cached.expiresAt > Date.now()) return;
    let cancelled = false;
    void getSignedReceiptUrl(path).then((u) => {
      if (cancelled || !u) return;
      cache.set(path, { url: u, expiresAt: Date.now() + TTL_MS });
      setFetched({ path, url: u });
    });
    return () => {
      cancelled = true;
    };
  }, [path]);

  if (!path) return null;
  if (fetched?.path === path) return fetched.url;
  const cached = cache.get(path);
  return cached ? cached.url : null;
}
