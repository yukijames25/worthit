/**
 * LocalStorage の薄いラッパー。
 *
 * 書き込みは容量超過（QuotaExceededError）やプライベートブラウズ、サイトデータの
 * ブロックで失敗することがある。これまでは握りつぶしていたため、利用者は
 * 「保存されたつもりで、再読み込みしたら消えていた」状態になり得た。
 * ここでは失敗を購読者に知らせ、画面で通知できるようにする。
 */

export interface StorageFailure {
  key: string;
  /** 'quota' = 容量不足、'unavailable' = そもそも使えない（プライベートブラウズ等）。 */
  reason: 'quota' | 'unavailable';
  at: number;
}

type Listener = (f: StorageFailure) => void;

const listeners = new Set<Listener>();
let lastFailure: StorageFailure | null = null;

/** 書き込み失敗を購読する。戻り値で購読解除。 */
export function onStorageFailure(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 直近の失敗（診断情報用）。 */
export function getLastStorageFailure(): StorageFailure | null {
  return lastFailure;
}

function isQuotaError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const err = e as { name?: string; code?: number };
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}

function notify(key: string, e: unknown) {
  const failure: StorageFailure = {
    key,
    reason: isQuotaError(e) ? 'quota' : 'unavailable',
    at: Date.now(),
  };
  lastFailure = failure;
  for (const fn of listeners) {
    try {
      fn(failure);
    } catch {
      /* 購読者の例外で他の購読者を止めない */
    }
  }
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage ?? null;
  } catch {
    // Safari のプライベートモードや、サイトデータをブロックした状態ではアクセスだけで例外になる
    return null;
  }
}

/** 読み取り。使えない・失敗したら null。 */
export function safeGetItem(key: string): string | null {
  const s = getStorage();
  if (!s) return null;
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

/** 書き込み。失敗したら購読者に通知して false を返す。 */
export function safeSetItem(key: string, value: string): boolean {
  const s = getStorage();
  if (!s) {
    if (typeof window !== 'undefined') notify(key, null);
    return false;
  }
  try {
    s.setItem(key, value);
    return true;
  } catch (e) {
    notify(key, e);
    return false;
  }
}

export function safeRemoveItem(key: string): void {
  const s = getStorage();
  if (!s) return;
  try {
    s.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** テスト用: 購読者と直近の失敗を消す。 */
export function __resetStorageFailuresForTest(): void {
  listeners.clear();
  lastFailure = null;
}
