/**
 * クラウドモードの送信キュー（outbox）。
 *
 * 目的: 「記録したのに消えた」をなくす。
 *  - 追加・編集・削除・評価は、まず画面に反映し（楽観更新）、同時にこのキューへ積む。
 *  - キューは LocalStorage に保存するので、オフラインのままアプリを閉じても消えない。
 *  - 接続が戻ったとき（online イベント・画面復帰・起動時）に古い順に送る。
 *  - 送信はすべて冪等: 追加は端末で振った UUID をキーに `ON CONFLICT DO NOTHING`、
 *    更新は同じ値の上書き、削除は id 指定。応答が届かず同じ操作を再送しても二重にならない。
 *  - 通信エラー・認証切れ・サーバー側の一時的な問題は「あとで再送」。
 *    データそのものが拒否された（制約違反・RLS 拒否）ときだけキューから外し、
 *    画面の楽観更新を元に戻して利用者に知らせる。
 *
 * React に依存しない。保存先と送信処理は注入できるので、ユニットテストで検証する。
 */
import type { Satisfaction, Transaction, TxType } from '../types';

/** 端末に保存する送信キューのキー（`${OUTBOX_KEY_PREFIX}${userId}`）。 */
export const OUTBOX_KEY_PREFIX = 'worthit.outbox.v1.';

/** 未送信の操作が端末に何件残っているか（全ユーザー分）。読めなければ 0。 */
export function countStoredOutboxOps(storage: Storage | undefined = globalThis.localStorage): number {
  if (!storage) return 0;
  let n = 0;
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k || !k.startsWith(OUTBOX_KEY_PREFIX)) continue;
      const parsed: unknown = JSON.parse(storage.getItem(k) ?? '[]');
      if (Array.isArray(parsed)) n += parsed.length;
    }
  } catch {
    return n;
  }
  return n;
}

/**
 * ログアウト時に、端末に残った送信キューを消す。
 * 共有の端末で、次に使う人が前の人の金額・メモを読めないようにするため。
 */
export function clearStoredOutboxes(storage: Storage | undefined = globalThis.localStorage): void {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(OUTBOX_KEY_PREFIX)) keys.push(k);
    }
    for (const k of keys) storage.removeItem(k);
  } catch {
    // 保存領域が使えない環境では、そもそも残っていない
  }
}

/** transactions テーブルの 1 行（クライアントが送る列）。 */
export interface TxRow {
  id: string;
  user_id: string;
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  date: string;
  satisfaction: Satisfaction;
  image_path: string | null;
  household_id: string | null;
}

export type TxPatch = Partial<
  Pick<TxRow, 'type' | 'amount' | 'category' | 'memo' | 'date' | 'satisfaction' | 'image_path'>
>;

interface OpBase {
  opId: string;
  createdAt: number;
  attempts: number;
}

export type OutboxOp =
  | (OpBase & {
      kind: 'upsert';
      /** 何の操作か（通知文・後処理に使う）。 */
      reason: 'add' | 'restore' | 'seed' | 'import';
      rows: TxRow[];
    })
  | (OpBase & {
      kind: 'update';
      id: string;
      patch: TxPatch;
      /** 失敗時に戻すための変更前の記録。 */
      prev: Transaction | null;
    })
  | (OpBase & {
      kind: 'delete';
      id: string;
      prev: Transaction | null;
    })
  | (OpBase & {
      kind: 'deleteAll';
      userId: string;
    });

/** 新しい操作を作るときの入力（opId などは enqueue が付ける）。 */
export type NewOutboxOp = OutboxOp extends infer T
  ? T extends OutboxOp
    ? Omit<T, 'opId' | 'createdAt' | 'attempts'>
    : never
  : never;

export interface ExecError {
  message: string;
  code?: string;
}

export interface OutboxExecutor {
  upsert(rows: TxRow[]): Promise<ExecError | null>;
  update(id: string, patch: TxPatch): Promise<ExecError | null>;
  delete(id: string): Promise<ExecError | null>;
  deleteAll(userId: string): Promise<ExecError | null>;
}

export interface KeyValueStore {
  get(key: string): string | null;
  /** 保存できたら true。 */
  set(key: string, value: string): boolean;
  remove(key: string): void;
}

/**
 * エラーを「再送すれば通るかもしれない」か「何度送っても通らない」かに分ける。
 *
 * permanent にするのは、送ったデータそのものが拒否されたときだけ:
 *  - 22xxx: 不正なデータ（型・範囲）
 *  - 23xxx: 制約違反（check / not null / 外部キー）
 *  - 42501: 権限なし（RLS で拒否。例: 世帯から外された後の世帯への追加）
 * テーブルや列がない（42P01 / 42703 / PGRST2xx）のはサーバー側の設定ミスなので、
 * 利用者の記録を捨てないよう transient（設定が直れば送れる）として扱う。
 * code が空のもの（fetch 失敗 = オフライン）、PGRST3xx（JWT 期限切れ）、5xx も transient。
 */
export function classifyError(e: ExecError): 'transient' | 'permanent' {
  const code = e.code ?? '';
  if (/^2[23]/.test(code)) return 'permanent';
  if (code === '42501') return 'permanent';
  return 'transient';
}

function makeOpId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function rowToTx(row: TxRow): Transaction {
  return {
    id: row.id,
    type: row.type,
    amount: row.amount,
    category: row.category,
    memo: row.memo,
    date: new Date(row.date).getTime(),
    satisfaction: row.type === 'income' ? 'neutral' : row.satisfaction,
    imagePath: row.image_path,
    householdId: row.household_id,
  };
}

function applyPatch(t: Transaction, patch: TxPatch): Transaction {
  const next: Transaction = { ...t };
  if (patch.type !== undefined) next.type = patch.type;
  if (patch.amount !== undefined) next.amount = patch.amount;
  if (patch.category !== undefined) next.category = patch.category;
  if (patch.memo !== undefined) next.memo = patch.memo;
  if (patch.date !== undefined) next.date = new Date(patch.date).getTime();
  if (patch.satisfaction !== undefined) next.satisfaction = patch.satisfaction;
  if (patch.image_path !== undefined) next.imagePath = patch.image_path;
  return next;
}

const byDateDesc = (a: Transaction, b: Transaction) => b.date - a.date;

/**
 * クラウドから読んだ一覧に、まだ送れていない操作を重ねる。
 * 起動時・再読み込み時に、オフライン中の記録が画面から消えないようにするため。
 * `householdId` は今見ている範囲（null = 個人）。範囲外の追加は重ねない。
 */
export function applyPendingOps(
  list: Transaction[],
  ops: OutboxOp[],
  householdId: string | null,
): Transaction[] {
  let out = list.slice();
  for (const op of ops) {
    switch (op.kind) {
      case 'upsert': {
        for (const row of op.rows) {
          if ((row.household_id ?? null) !== householdId) continue;
          // ON CONFLICT DO NOTHING と同じく、すでにあるものは上書きしない
          if (out.some((t) => t.id === row.id)) continue;
          out.push(rowToTx(row));
        }
        break;
      }
      case 'update':
        out = out.map((t) => (t.id === op.id ? applyPatch(t, op.patch) : t));
        break;
      case 'delete':
        out = out.filter((t) => t.id !== op.id);
        break;
      case 'deleteAll':
        out = [];
        break;
    }
  }
  return out.sort(byDateDesc);
}

/**
 * 拒否された操作の楽観更新を取り消す。
 *  - 追加 → その記録を消す
 *  - 編集 → 変更前に戻す
 *  - 削除 → 記録を戻す
 *  - 全削除 → 戻せない（再読み込みで実際の状態に合わせる）
 */
export function rollbackOp(list: Transaction[], op: OutboxOp): Transaction[] {
  switch (op.kind) {
    case 'upsert': {
      const ids = new Set(op.rows.map((r) => r.id));
      return list.filter((t) => !ids.has(t.id));
    }
    case 'update':
      if (!op.prev) return list;
      return list.map((t) => (t.id === op.id ? op.prev! : t)).sort(byDateDesc);
    case 'delete':
      if (!op.prev || list.some((t) => t.id === op.id)) return list;
      return [...list, op.prev].sort(byDateDesc);
    case 'deleteAll':
      return list;
  }
}

/** 1 回の upsert にまとめる最大行数（CSV 取り込みで数百件を 1 件ずつ送らない）。 */
export const MAX_BATCH_ROWS = 200;

export interface FlushHooks {
  /** サーバーに反映された操作。 */
  onApplied?: (op: OutboxOp) => void;
  /** 拒否されてキューから外した操作。呼び出し側で楽観更新を戻し、利用者に知らせる。 */
  onRejected?: (op: OutboxOp, error: ExecError) => void;
}

export interface FlushResult {
  /** 'done' = 全部送れた、'stalled' = 一時的なエラーで止まった（あとで再送）、'skipped' = 実行中など。 */
  status: 'done' | 'stalled' | 'skipped';
  remaining: number;
  error?: ExecError;
}

/** 複数タブで同時に送らないためのロック（Web Locks API があれば使う）。 */
type LockFn = <T>(name: string, fn: () => Promise<T>) => Promise<T>;

const defaultLock: LockFn = async (name, fn) => {
  const locks =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { locks?: LockManager }).locks
      : undefined;
  if (locks?.request) {
    return locks.request(name, () => fn()) as Promise<Awaited<ReturnType<typeof fn>>>;
  }
  return fn();
};

export class Outbox {
  private memory: OutboxOp[] | null = null;
  private persistOk = true;
  private running: Promise<FlushResult> | null = null;
  private readonly store: KeyValueStore;
  readonly key: string;
  private readonly lock: LockFn;

  constructor(key: string, store: KeyValueStore, lock: LockFn = defaultLock) {
    this.key = key;
    this.store = store;
    this.lock = lock;
  }

  /** いま保存されている操作（古い順）。 */
  list(): OutboxOp[] {
    // 保存に失敗したことがあれば、メモリの方が新しい
    if (!this.persistOk && this.memory) return this.memory.slice();
    const raw = this.store.get(this.key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.memory = parsed as OutboxOp[];
          return this.memory.slice();
        }
      } catch {
        /* 壊れていたらメモリを使う */
      }
    }
    return (this.memory ?? []).slice();
  }

  get size(): number {
    return this.list().length;
  }

  /** 保存できなかった（メモリにしかない）なら false。 */
  get persisted(): boolean {
    return this.persistOk;
  }

  private write(ops: OutboxOp[]) {
    this.memory = ops.slice();
    if (ops.length === 0) {
      this.store.remove(this.key);
      this.persistOk = true;
      return;
    }
    this.persistOk = this.store.set(this.key, JSON.stringify(ops));
  }

  enqueue(op: NewOutboxOp): OutboxOp {
    const full = {
      ...op,
      opId: makeOpId(),
      createdAt: Date.now(),
      attempts: 0,
    } as OutboxOp;
    this.write([...this.list(), full]);
    return full;
  }

  /** 古い順に送る。同時に呼ばれたら実行中の flush の結果を返す。 */
  flush(exec: OutboxExecutor, hooks: FlushHooks = {}): Promise<FlushResult> {
    if (this.running) return this.running;
    this.running = this.lock(`worthit-outbox:${this.key}`, () =>
      this.flushInner(exec, hooks),
    ).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private removeOps(ids: Set<string>) {
    this.write(this.list().filter((o) => !ids.has(o.opId)));
  }

  private bumpAttempts(ids: Set<string>) {
    this.write(
      this.list().map((o) =>
        ids.has(o.opId) ? { ...o, attempts: o.attempts + 1 } : o,
      ),
    );
  }

  private async runOne(exec: OutboxExecutor, op: OutboxOp): Promise<ExecError | null> {
    try {
      switch (op.kind) {
        case 'upsert':
          return await exec.upsert(op.rows);
        case 'update':
          return await exec.update(op.id, op.patch);
        case 'delete':
          return await exec.delete(op.id);
        case 'deleteAll':
          return await exec.deleteAll(op.userId);
      }
    } catch (e) {
      // 送信処理自体が投げた（fetch の TypeError など）= 通信の問題として扱う
      return { message: e instanceof Error ? e.message : String(e) };
    }
  }

  private async flushInner(
    exec: OutboxExecutor,
    hooks: FlushHooks,
  ): Promise<FlushResult> {
    // 無限ループ防止（各周回で必ず 1 件以上キューから減るか、止まる）
    for (let guard = 0; guard < 10000; guard++) {
      const ops = this.list();
      if (ops.length === 0) return { status: 'done', remaining: 0 };

      // 先頭から連続する upsert はまとめて送る
      const head = ops[0];
      const batch: OutboxOp[] = [head];
      if (head.kind === 'upsert') {
        let rows = head.rows.length;
        for (let i = 1; i < ops.length; i++) {
          const o = ops[i];
          if (o.kind !== 'upsert' || rows + o.rows.length > MAX_BATCH_ROWS) break;
          batch.push(o);
          rows += o.rows.length;
        }
      }

      const err =
        batch.length === 1
          ? await this.runOne(exec, head)
          : await this.runOne(exec, {
              ...(head as Extract<OutboxOp, { kind: 'upsert' }>),
              rows: batch.flatMap((o) =>
                o.kind === 'upsert' ? o.rows : [],
              ),
            });

      const ids = new Set(batch.map((o) => o.opId));
      if (!err) {
        this.removeOps(ids);
        for (const o of batch) hooks.onApplied?.(o);
        continue;
      }

      if (classifyError(err) === 'transient') {
        this.bumpAttempts(ids);
        return { status: 'stalled', remaining: this.size, error: err };
      }

      // permanent: まとめて送ったなら 1 件ずつ送り直して、悪い 1 件だけを外す
      if (batch.length > 1) {
        for (const o of batch) {
          const e1 = await this.runOne(exec, o);
          if (!e1) {
            this.removeOps(new Set([o.opId]));
            hooks.onApplied?.(o);
          } else if (classifyError(e1) === 'permanent') {
            this.removeOps(new Set([o.opId]));
            hooks.onRejected?.(o, e1);
          } else {
            this.bumpAttempts(new Set([o.opId]));
            return { status: 'stalled', remaining: this.size, error: e1 };
          }
        }
        continue;
      }

      this.removeOps(ids);
      hooks.onRejected?.(head, err);
    }
    return { status: 'stalled', remaining: this.size };
  }
}
