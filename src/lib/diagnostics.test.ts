import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildReport,
  DIAG_KEY,
  readEntries,
  recordError,
  redact,
  stackLocations,
} from './diagnostics';
import { __resetStorageFailuresForTest } from './safeStorage';

function stubWindow() {
  const data = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 3,
    matchMedia: () => ({ matches: false }),
  });
  return data;
}

describe('redact — 個人データになり得るものを伏せる', () => {
  it('メール・UUID・トークン・鍵・URL のクエリ・4 桁以上の数字', () => {
    const out = redact(
      'user taro@example.com id=3f2b8c1e-1234-4abc-9def-0123456789ab ' +
        'jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc_DEF-1 key sk_live_abc123 ' +
        'url https://app.example/?invite=SECRET#x amount 12,800 code 42501',
    );
    expect(out).not.toMatch(/taro|example\.com|3f2b8c1e|eyJ|sk_live|SECRET|12,800|42501/);
    expect(out).toContain('<email>');
    expect(out).toContain('<uuid>');
    expect(out).toContain('<token>');
    expect(out).toContain('<key>');
    expect(out).toContain('https://app.example/?<redacted>');
    expect(out).toContain('<num>');
  });
  it('短い数字（行番号程度）は残し、長さは 300 文字までにする', () => {
    expect(redact('line 12 col 3')).toBe('line 12 col 3');
    expect(redact('x'.repeat(1000))).toHaveLength(300);
  });
});

describe('stackLocations', () => {
  it('ファイル名:行:列だけを最大 5 件取り出す', () => {
    const stack = [
      'TypeError: x is undefined',
      '    at foo (https://worthit.example/assets/index-abc123.js:12:345)',
      '    at bar@http://localhost:5173/src/App.tsx?t=1:9:8',
      ...Array.from({ length: 10 }, (_, i) => `    at z (https://x/assets/v-${i}.js:1:1)`),
    ].join('\n');
    const locs = stackLocations(stack);
    expect(locs[0]).toBe('index-abc123.js:12:345');
    expect(locs).toHaveLength(5);
    expect(locs.join(' ')).not.toContain('worthit.example');
  });
});

describe('recordError / buildReport', () => {
  beforeEach(() => __resetStorageFailuresForTest());
  afterEach(() => vi.unstubAllGlobals());

  it('最大 20 件だけ残す', () => {
    stubWindow();
    for (let i = 0; i < 25; i++) recordError('error', new Error(`e${i}`));
    const entries = readEntries();
    expect(entries).toHaveLength(20);
    expect(entries[19].message).toBe('Error: e24');
  });

  it('文字列や Error 以外の値でも落ちない', () => {
    stubWindow();
    recordError('unhandledrejection', 'plain string');
    recordError('unhandledrejection', { weird: true }, 'fallback');
    recordError('error', null, 'resource error');
    expect(readEntries().map((e) => e.message)).toEqual([
      'plain string',
      'fallback',
      'resource error',
    ]);
  });

  it('レポートに端末情報とエラーは入るが、記録の中身やメールは入らない', () => {
    const data = stubWindow();
    // 記録データが端末にあっても、レポートには混ざらない
    data.set('spendtype.transactions.v2', JSON.stringify([{ memo: '病院 3,200円', amount: 3200 }]));
    recordError('error', new Error('failed for taro@example.com'));
    const text = buildReport({ locale: 'ja', authMode: 'authenticated', pendingSync: 2, syncState: 'offline' });
    expect(text).toContain('mode: authenticated');
    expect(text).toContain('pending=2');
    expect(text).toContain('Error: failed for <email>');
    expect(text).not.toMatch(/taro|病院|3,200|3200/);
    expect(data.has(DIAG_KEY)).toBe(true);
  });
});
