import { describe, expect, it, vi } from 'vitest';
import type { Transaction } from '../types';
import {
  applyPendingOps,
  classifyError,
  MAX_BATCH_ROWS,
  Outbox,
  rollbackOp,
  type ExecError,
  type KeyValueStore,
  type OutboxExecutor,
  type OutboxOp,
  type TxRow,
} from './outbox';

/** LocalStorage の代わり。`failWrites` で容量超過を再現する。 */
function memoryStore() {
  const data = new Map<string, string>();
  const store: KeyValueStore & { data: Map<string, string>; failWrites: boolean } = {
    data,
    failWrites: false,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      if (store.failWrites) return false;
      data.set(k, v);
      return true;
    },
    remove: (k) => {
      data.delete(k);
    },
  };
  return store;
}

const noLock = <T,>(_name: string, fn: () => Promise<T>) => fn();

function row(id: string, over: Partial<TxRow> = {}): TxRow {
  return {
    id,
    user_id: 'u1',
    type: 'expense',
    amount: 1280,
    category: '外食・カフェ',
    memo: '',
    date: new Date(2026, 10, 20, 12).toISOString(),
    satisfaction: 'neutral',
    image_path: null,
    household_id: null,
    ...over,
  };
}

function tx(id: string, over: Partial<Transaction> = {}): Transaction {
  return {
    id,
    type: 'expense',
    amount: 500,
    category: '日用品',
    memo: '',
    date: new Date(2026, 10, 19, 12).getTime(),
    satisfaction: 'neutral',
    imagePath: null,
    householdId: null,
    ...over,
  };
}

/** サーバーの代わり。行を保持し、呼び出しを記録する。 */
function fakeServer(opts: { fail?: (call: string, arg: unknown) => ExecError | null } = {}) {
  const rows = new Map<string, TxRow>();
  const calls: string[] = [];
  const exec: OutboxExecutor = {
    async upsert(rs) {
      calls.push(`upsert:${rs.map((r) => r.id).join(',')}`);
      const e = opts.fail?.('upsert', rs) ?? null;
      if (e) return e;
      for (const r of rs) if (!rows.has(r.id)) rows.set(r.id, r); // ON CONFLICT DO NOTHING
      return null;
    },
    async update(id, patch) {
      calls.push(`update:${id}`);
      const e = opts.fail?.('update', { id, patch }) ?? null;
      if (e) return e;
      const cur = rows.get(id);
      if (cur) rows.set(id, { ...cur, ...patch });
      return null;
    },
    async delete(id) {
      calls.push(`delete:${id}`);
      const e = opts.fail?.('delete', id) ?? null;
      if (e) return e;
      rows.delete(id);
      return null;
    },
    async deleteAll(userId) {
      calls.push(`deleteAll:${userId}`);
      for (const [k, r] of rows) if (r.user_id === userId) rows.delete(k);
      return null;
    },
  };
  return { rows, calls, exec };
}

const OFFLINE: ExecError = { message: 'TypeError: Failed to fetch', code: '' };
const RLS: ExecError = { message: 'new row violates row-level security policy', code: '42501' };

describe('classifyError', () => {
  it('通信エラー・認証切れ・サーバーエラーは再送する', () => {
    expect(classifyError(OFFLINE)).toBe('transient');
    expect(classifyError({ message: 'JWT expired', code: 'PGRST301' })).toBe('transient');
    expect(classifyError({ message: 'x' })).toBe('transient');
  });
  it('テーブル・列がない（設定ミス）は記録を捨てずに再送待ちにする', () => {
    expect(classifyError({ message: 'relation does not exist', code: '42P01' })).toBe('transient');
    expect(classifyError({ message: 'column missing', code: 'PGRST204' })).toBe('transient');
  });
  it('データそのものの拒否（制約違反・RLS）だけは再送しない', () => {
    expect(classifyError({ message: 'check', code: '23514' })).toBe('permanent');
    expect(classifyError({ message: 'invalid input', code: '22P02' })).toBe('permanent');
    expect(classifyError(RLS)).toBe('permanent');
  });
});

describe('Outbox — 保存と再送', () => {
  it('積んだ操作は端末に保存され、新しいインスタンス（アプリを開き直した）でも残っている', () => {
    const store = memoryStore();
    const a = new Outbox('k', store, noLock);
    a.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    a.enqueue({ kind: 'update', id: 't1', patch: { satisfaction: 'good' }, prev: null });
    const b = new Outbox('k', store, noLock);
    expect(b.list().map((o) => o.kind)).toEqual(['upsert', 'update']);
    expect(b.persisted).toBe(true);
  });

  it('オフラインでは送らずに残し、接続が戻ったら古い順に送ってキューを空にする', async () => {
    const store = memoryStore();
    const box = new Outbox('k', store, noLock);
    let online = false;
    const server = fakeServer({ fail: () => (online ? null : OFFLINE) });
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    box.enqueue({ kind: 'update', id: 't1', patch: { satisfaction: 'good' }, prev: null });

    const r1 = await box.flush(server.exec);
    expect(r1.status).toBe('stalled');
    expect(r1.remaining).toBe(2);
    expect(box.list()[0].attempts).toBe(1);

    online = true;
    const applied: string[] = [];
    const r2 = await box.flush(server.exec, { onApplied: (o) => applied.push(o.kind) });
    expect(r2).toEqual({ status: 'done', remaining: 0 });
    expect(applied).toEqual(['upsert', 'update']);
    expect(server.rows.get('t1')?.satisfaction).toBe('good');
    expect(store.data.has('k')).toBe(false);
  });

  it('応答が届かず同じ追加を再送しても、サーバーの記録は 1 件のまま（冪等）', async () => {
    const store = memoryStore();
    const box = new Outbox('k', store, noLock);
    const server = fakeServer();
    // 1 回目: サーバーには届いたが、応答が返る前に通信が切れた
    let dropResponse = true;
    const flaky: OutboxExecutor = {
      ...server.exec,
      async upsert(rs) {
        await server.exec.upsert(rs);
        if (dropResponse) {
          dropResponse = false;
          return OFFLINE;
        }
        return null;
      },
    };
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    expect((await box.flush(flaky)).status).toBe('stalled');
    expect((await box.flush(flaky)).status).toBe('done');
    expect(server.rows.size).toBe(1);
    expect(server.calls.filter((c) => c.startsWith('upsert'))).toHaveLength(2);
  });

  it('連続する追加はまとめて送る（CSV 取り込みで 1 件ずつ通信しない）', async () => {
    const box = new Outbox('k', memoryStore(), noLock);
    const server = fakeServer();
    for (let i = 0; i < 5; i++) {
      box.enqueue({ kind: 'upsert', reason: 'add', rows: [row(`t${i}`)] });
    }
    box.enqueue({ kind: 'delete', id: 't0', prev: null });
    await box.flush(server.exec);
    expect(server.calls).toEqual(['upsert:t0,t1,t2,t3,t4', 'delete:t0']);
    expect(server.rows.size).toBe(4);
  });

  it('まとめる行数には上限がある', async () => {
    const box = new Outbox('k', memoryStore(), noLock);
    const server = fakeServer();
    for (let i = 0; i < MAX_BATCH_ROWS + 3; i++) {
      box.enqueue({ kind: 'upsert', reason: 'add', rows: [row(`t${i}`)] });
    }
    await box.flush(server.exec);
    expect(server.calls).toHaveLength(2);
    expect(server.rows.size).toBe(MAX_BATCH_ROWS + 3);
  });

  it('拒否された 1 件だけを外して知らせ、残りは送る', async () => {
    const box = new Outbox('k', memoryStore(), noLock);
    const server = fakeServer({
      fail: (call, arg) =>
        call === 'upsert' && (arg as TxRow[]).some((r) => r.id === 'bad') ? RLS : null,
    });
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('ok1')] });
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('bad')] });
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('ok2')] });
    const rejected: OutboxOp[] = [];
    const r = await box.flush(server.exec, { onRejected: (o) => rejected.push(o) });
    expect(r.status).toBe('done');
    expect([...server.rows.keys()].sort()).toEqual(['ok1', 'ok2']);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].kind === 'upsert' && rejected[0].rows[0].id).toBe('bad');
  });

  it('送信処理が例外を投げても（fetch の TypeError）キューは消えない', async () => {
    const box = new Outbox('k', memoryStore(), noLock);
    const throwing: OutboxExecutor = {
      upsert: () => Promise.reject(new TypeError('Failed to fetch')),
      update: () => Promise.reject(new TypeError('Failed to fetch')),
      delete: () => Promise.reject(new TypeError('Failed to fetch')),
      deleteAll: () => Promise.reject(new TypeError('Failed to fetch')),
    };
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    const r = await box.flush(throwing);
    expect(r.status).toBe('stalled');
    expect(box.size).toBe(1);
  });

  it('同時に flush しても二重送信しない', async () => {
    const box = new Outbox('k', memoryStore(), noLock);
    const server = fakeServer();
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    await Promise.all([box.flush(server.exec), box.flush(server.exec)]);
    expect(server.calls).toEqual(['upsert:t1']);
  });

  it('端末に保存できないときもメモリには残り、persisted=false で知らせる', async () => {
    const store = memoryStore();
    store.failWrites = true;
    const box = new Outbox('k', store, noLock);
    box.enqueue({ kind: 'upsert', reason: 'add', rows: [row('t1')] });
    expect(box.persisted).toBe(false);
    expect(box.size).toBe(1);
    const server = fakeServer();
    await box.flush(server.exec);
    expect(server.rows.has('t1')).toBe(true);
    expect(box.persisted).toBe(true);
  });

  it('壊れた保存データでも落ちない', () => {
    const store = memoryStore();
    store.data.set('k', '{not json');
    const box = new Outbox('k', store, noLock);
    expect(box.list()).toEqual([]);
  });

  it('ロック関数を通して送る（複数タブの同時送信を防ぐ）', async () => {
    const lock = vi.fn(<T,>(_n: string, fn: () => Promise<T>) => fn());
    const box = new Outbox('k', memoryStore(), lock);
    box.enqueue({ kind: 'delete', id: 'x', prev: null });
    await box.flush(fakeServer().exec);
    expect(lock).toHaveBeenCalledWith('worthit-outbox:k', expect.any(Function));
  });
});

describe('applyPendingOps — 読み込み直後に未送信の操作を重ねる', () => {
  const op = <T extends OutboxOp['kind']>(o: Omit<Extract<OutboxOp, { kind: T }>, 'opId' | 'createdAt' | 'attempts'>) =>
    ({ ...o, opId: 'x', createdAt: 0, attempts: 0 }) as OutboxOp;

  it('オフライン中に追加した記録が、開き直しても一覧に出る', () => {
    const out = applyPendingOps(
      [tx('a')],
      [op<'upsert'>({ kind: 'upsert', reason: 'add', rows: [row('new')] })],
      null,
    );
    expect(out.map((t) => t.id)).toEqual(['new', 'a']);
    expect(out[0].amount).toBe(1280);
  });

  it('すでにサーバーに届いていた追加は二重に出さない', () => {
    const out = applyPendingOps(
      [tx('a')],
      [op<'upsert'>({ kind: 'upsert', reason: 'add', rows: [row('a', { amount: 999 })] })],
      null,
    );
    expect(out).toHaveLength(1);
    expect(out[0].amount).toBe(500);
  });

  it('未送信の編集・削除を反映する', () => {
    const out = applyPendingOps(
      [tx('a'), tx('b')],
      [
        op<'update'>({ kind: 'update', id: 'a', patch: { satisfaction: 'good', amount: 700 }, prev: null }),
        op<'delete'>({ kind: 'delete', id: 'b', prev: null }),
      ],
      null,
    );
    expect(out).toEqual([{ ...tx('a'), satisfaction: 'good', amount: 700 }]);
  });

  it('いま見ていない範囲（別の世帯）への追加は重ねない', () => {
    const out = applyPendingOps(
      [],
      [op<'upsert'>({ kind: 'upsert', reason: 'add', rows: [row('h', { household_id: 'h1' })] })],
      null,
    );
    expect(out).toEqual([]);
    const inHousehold = applyPendingOps(
      [],
      [op<'upsert'>({ kind: 'upsert', reason: 'add', rows: [row('h', { household_id: 'h1' })] })],
      'h1',
    );
    expect(inHousehold.map((t) => t.id)).toEqual(['h']);
  });
});

describe('rollbackOp — 拒否されたら楽観更新を戻す', () => {
  const base = { opId: 'x', createdAt: 0, attempts: 0 };
  it('追加 → 消す', () => {
    const list = [tx('new'), tx('a')];
    expect(
      rollbackOp(list, { ...base, kind: 'upsert', reason: 'add', rows: [row('new')] }).map((t) => t.id),
    ).toEqual(['a']);
  });
  it('編集 → 変更前に戻す', () => {
    const before = tx('a', { amount: 500 });
    const list = [tx('a', { amount: 9999 })];
    expect(
      rollbackOp(list, { ...base, kind: 'update', id: 'a', patch: { amount: 9999 }, prev: before }),
    ).toEqual([before]);
  });
  it('削除 → 戻す（日付順に並べ直す）', () => {
    const removed = tx('old', { date: 1 });
    const list = [tx('a')];
    expect(
      rollbackOp(list, { ...base, kind: 'delete', id: 'old', prev: removed }).map((t) => t.id),
    ).toEqual(['a', 'old']);
  });
  it('削除の取り消しで二重にならない', () => {
    const list = [tx('a')];
    expect(rollbackOp(list, { ...base, kind: 'delete', id: 'a', prev: tx('a') })).toHaveLength(1);
  });
});
