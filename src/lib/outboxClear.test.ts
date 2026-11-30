import { describe, expect, it } from 'vitest';
import { OUTBOX_KEY_PREFIX, clearStoredOutboxes, countStoredOutboxOps } from './outbox';

function memStorage(init: Record<string, string>): Storage {
  const m = new Map(Object.entries(init));
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

describe('outbox cleanup on sign-out (shared devices)', () => {
  it('counts pending ops for every user and removes only outbox keys', () => {
    const s = memStorage({
      [`${OUTBOX_KEY_PREFIX}user-a`]: JSON.stringify([{ opId: '1' }, { opId: '2' }]),
      [`${OUTBOX_KEY_PREFIX}user-b`]: JSON.stringify([{ opId: '3' }]),
      'worthit.locale': 'ja',
      'spendtype.transactions.v2': '[]',
    });
    expect(countStoredOutboxOps(s)).toBe(3);
    clearStoredOutboxes(s);
    expect(countStoredOutboxOps(s)).toBe(0);
    expect(s.getItem('worthit.locale')).toBe('ja');
    expect(s.getItem('spendtype.transactions.v2')).toBe('[]');
    expect(s.length).toBe(2);
  });

  it('treats broken JSON as nothing to count but still clears it', () => {
    const s = memStorage({ [`${OUTBOX_KEY_PREFIX}x`]: '{not json' });
    expect(countStoredOutboxOps(s)).toBe(0);
    clearStoredOutboxes(s);
    expect(s.length).toBe(0);
  });
});
