import { describe, expect, it } from 'vitest';
import { probeCloud } from './supabase';

const base = { baseUrl: 'https://example.supabase.co', apiKey: 'anon' };

describe('probeCloud: is Supabase reachable at startup?', () => {
  it('any HTTP response (even 401) means reachable', async () => {
    const ok = await probeCloud({
      ...base,
      isOnline: () => true,
      fetchImpl: async () => new Response('', { status: 401 }),
    });
    expect(ok).toBe(true);
  });

  it('a network failure while online means unreachable (deleted or paused project)', async () => {
    const ok = await probeCloud({
      ...base,
      isOnline: () => true,
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(ok).toBe(false);
  });

  it('offline devices are not judged: keep cloud mode so the outbox still works', async () => {
    let called = false;
    const ok = await probeCloud({
      ...base,
      isOnline: () => false,
      fetchImpl: async () => {
        called = true;
        throw new TypeError('offline');
      },
    });
    expect(ok).toBe(true);
    expect(called).toBe(false);
  });

  it('missing env means no cloud', async () => {
    expect(await probeCloud({ baseUrl: undefined, apiKey: 'x' })).toBe(false);
  });

  it('a hung request times out and counts as unreachable', async () => {
    const ok = await probeCloud({
      ...base,
      isOnline: () => true,
      timeoutMs: 20,
      fetchImpl: (_u, init) =>
        new Promise((_res, rej) => {
          init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')));
        }),
    });
    expect(ok).toBe(false);
  });
});
