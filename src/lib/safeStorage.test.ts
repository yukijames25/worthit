import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetStorageFailuresForTest,
  getLastStorageFailure,
  onStorageFailure,
  safeGetItem,
  safeSetItem,
} from './safeStorage';

function fakeLocalStorage(opts: { quota?: boolean; throwOnAccess?: boolean } = {}) {
  const data = new Map<string, string>();
  const ls = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.quota) {
        const e = new Error('quota');
        e.name = 'QuotaExceededError';
        throw e;
      }
      data.set(k, v);
    },
    removeItem: (k: string) => data.delete(k),
  };
  const win: Record<string, unknown> = {};
  Object.defineProperty(win, 'localStorage', {
    get() {
      if (opts.throwOnAccess) throw new Error('SecurityError');
      return ls;
    },
  });
  return win;
}

describe('safeStorage', () => {
  beforeEach(() => __resetStorageFailuresForTest());
  afterEach(() => vi.unstubAllGlobals());

  it('ふつうに読み書きできる', () => {
    vi.stubGlobal('window', fakeLocalStorage());
    expect(safeSetItem('a', '1')).toBe(true);
    expect(safeGetItem('a')).toBe('1');
  });

  it('容量超過は false を返し、購読者に quota として知らせる（例外は投げない）', () => {
    vi.stubGlobal('window', fakeLocalStorage({ quota: true }));
    const seen: string[] = [];
    onStorageFailure((f) => seen.push(`${f.key}:${f.reason}`));
    expect(safeSetItem('tx', '[]')).toBe(false);
    expect(seen).toEqual(['tx:quota']);
    expect(getLastStorageFailure()?.reason).toBe('quota');
  });

  it('localStorage に触れるだけで例外になる環境（プライベートブラウズ等）でも落ちない', () => {
    vi.stubGlobal('window', fakeLocalStorage({ throwOnAccess: true }));
    const seen: string[] = [];
    onStorageFailure((f) => seen.push(f.reason));
    expect(safeGetItem('a')).toBeNull();
    expect(safeSetItem('a', '1')).toBe(false);
    expect(seen).toEqual(['unavailable']);
  });

  it('購読解除できる', () => {
    vi.stubGlobal('window', fakeLocalStorage({ quota: true }));
    const fn = vi.fn();
    const off = onStorageFailure(fn);
    off();
    safeSetItem('a', '1');
    expect(fn).not.toHaveBeenCalled();
  });
});
