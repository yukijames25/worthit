import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Satisfaction, Transaction, TxType } from '../types';
import { migrateLegacyCategoryId } from '../utils/categories';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useHousehold } from '../context/HouseholdContext';
import { deleteReceipt, uploadReceipt } from '../lib/storage';
import { authedFetch } from '../lib/billing';
import { safeGetItem, safeRemoveItem, safeSetItem } from '../lib/safeStorage';
import {
  applyPendingOps,
  Outbox,
  OUTBOX_KEY_PREFIX,
  rollbackOp,
  type ExecError,
  type KeyValueStore,
  type OutboxExecutor,
  type OutboxOp,
  type TxPatch,
  type TxRow,
} from '../lib/outbox';

/** Notion 連携が有効なら fire-and-forget で同期。エラーは無視。 */
async function syncToNotion(transactionId: string): Promise<void> {
  try {
    await authedFetch('/api/notion/sync', {
      method: 'POST',
      body: JSON.stringify({ transactionId }),
    });
  } catch {
    /* swallow */
  }
}

const STORAGE_KEY = 'spendtype.transactions.v2';
const LEGACY_KEY = 'spendtype.expenses.v1';
const MIGRATION_DONE_KEY = 'worthit.migrated';

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---- LocalStorage ----------------------------------------------------------

function readLocalStorage(): Transaction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = safeGetItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .map(coerceTransaction)
          .filter((t): t is Transaction => t !== null);
      }
    }
  } catch {
    /* ignore */
  }
  try {
    const legacy = safeGetItem(LEGACY_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy);
      if (Array.isArray(parsed)) {
        return parsed
          .map(coerceLegacy)
          .filter((t): t is Transaction => t !== null);
      }
    }
  } catch {
    /* ignore */
  }
  return [];
}

/** 失敗（容量不足・プライベートブラウズ）は safeStorage が購読者に通知する。 */
function writeLocalStorage(transactions: Transaction[]) {
  if (typeof window === 'undefined') return;
  safeSetItem(STORAGE_KEY, JSON.stringify(transactions));
}

function coerceTransaction(x: unknown): Transaction | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  if (typeof r.amount !== 'number') return null;
  if (typeof r.category !== 'string') return null;
  const type: TxType = r.type === 'income' ? 'income' : 'expense';
  const satisfaction: Satisfaction =
    r.satisfaction === 'good' || r.satisfaction === 'bad'
      ? r.satisfaction
      : 'neutral';
  const date =
    typeof r.date === 'number'
      ? r.date
      : typeof r.createdAt === 'number'
        ? (r.createdAt as number)
        : Date.now();
  return {
    id: r.id,
    type,
    amount: Math.max(0, Math.round(r.amount)),
    category: r.category,
    memo: typeof r.memo === 'string' ? r.memo : '',
    date,
    satisfaction: type === 'income' ? 'neutral' : satisfaction,
    imagePath: typeof r.imagePath === 'string' ? r.imagePath : null,
  };
}

function coerceLegacy(x: unknown): Transaction | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== 'string') return null;
  if (typeof r.amount !== 'number') return null;
  if (typeof r.category !== 'string') return null;
  return {
    id: r.id,
    type: 'expense',
    amount: Math.max(0, Math.round(r.amount)),
    category: migrateLegacyCategoryId(r.category),
    memo: typeof r.memo === 'string' ? r.memo : '',
    date: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
    satisfaction: 'neutral',
    imagePath: null,
  };
}

// ---- Cloud row mapping -----------------------------------------------------

interface Row {
  id: string;
  user_id: string;
  type: string;
  amount: number;
  category: string;
  memo: string | null;
  date: string;
  satisfaction: string;
  image_path: string | null;
  household_id: string | null;
}

function rowToTransaction(row: Row): Transaction {
  const type: TxType = row.type === 'income' ? 'income' : 'expense';
  const satisfaction: Satisfaction =
    row.satisfaction === 'good' || row.satisfaction === 'bad'
      ? (row.satisfaction as Satisfaction)
      : 'neutral';
  return {
    id: row.id,
    type,
    amount: Math.max(0, Math.round(row.amount)),
    category: row.category,
    memo: row.memo ?? '',
    date: new Date(row.date).getTime(),
    satisfaction: type === 'income' ? 'neutral' : satisfaction,
    imagePath: row.image_path ?? null,
    householdId: row.household_id ?? null,
  };
}

function transactionToRow(
  t: Transaction,
  userId: string,
  householdId: string | null,
): TxRow {
  return {
    id: t.id,
    user_id: userId,
    type: t.type,
    amount: t.amount,
    category: t.category,
    memo: t.memo,
    date: new Date(t.date).toISOString(),
    satisfaction: t.satisfaction,
    image_path: t.imagePath ?? null,
    household_id: householdId,
  };
}

// ---- Hook ------------------------------------------------------------------

export interface AddInput {
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  date?: number;
  /** 圧縮済みの画像 Blob。指定すると挿入後に Supabase Storage にアップロード。 */
  imageBlob?: Blob | null;
  /** CSV インポートなど、満足度つきで取り込む場合に指定。省略時は未評価。 */
  satisfaction?: Satisfaction;
}

export interface UpdateInput {
  type: TxType;
  amount: number;
  category: string;
  memo: string;
  date: number;
}

/**
 * 編集内容を 1 件に反映する純粋関数。
 * 収入に切り替えた場合は満足度を未評価に戻す（収入に 👍/👎 はつけない）。
 */
export function applyUpdate(t: Transaction, patch: UpdateInput): Transaction {
  return {
    ...t,
    type: patch.type,
    amount: Math.max(0, Math.round(patch.amount)),
    category: patch.category.trim() || 'その他',
    memo: patch.memo.trim(),
    date: patch.date,
    satisfaction: patch.type === 'income' ? 'neutral' : t.satisfaction,
  };
}

/**
 * LocalStorage に書いてよいか。ローカルから読み込んだ記録だけを書き戻す
 * （クラウドの記録をログアウト直後にローカルへ書き写さない）。
 */
export function shouldPersistLocal(s: {
  cloudReady: boolean;
  loading: boolean;
  loadedFrom: 'local' | 'cloud' | null;
}): boolean {
  return !s.cloudReady && !s.loading && s.loadedFrom === 'local';
}

export { OUTBOX_KEY_PREFIX } from '../lib/outbox';

const localKeyValueStore: KeyValueStore = {
  get: safeGetItem,
  set: safeSetItem,
  remove: safeRemoveItem,
};

function toExecError(e: { message: string; code?: string } | null): ExecError | null {
  return e ? { message: e.message, code: e.code } : null;
}

/** Supabase に送る実体。キューからだけ呼ぶ。 */
function supabaseExecutor(): OutboxExecutor {
  const sb = supabase!;
  return {
    // 端末で振った UUID が主キー。再送しても ON CONFLICT DO NOTHING で二重にならない。
    upsert: async (rows) =>
      toExecError(
        (
          await sb
            .from('transactions')
            .upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
        ).error,
      ),
    update: async (id, patch) =>
      toExecError((await sb.from('transactions').update(patch).eq('id', id)).error),
    delete: async (id) =>
      toExecError((await sb.from('transactions').delete().eq('id', id)).error),
    deleteAll: async (userId) =>
      toExecError(
        (await sb.from('transactions').delete().eq('user_id', userId)).error,
      ),
  };
}

/** 書き込みが拒否されて元に戻した、などの利用者向けのお知らせ。 */
export interface SyncNotice {
  id: number;
  kind: 'rejected' | 'image_failed';
  /** どの操作だったか。 */
  op: 'add' | 'update' | 'delete' | 'restore' | 'seed' | 'import' | 'deleteAll' | 'image';
  /** 対象の記録（あれば）。「外食 ¥1,280」のように表示する。 */
  tx?: Pick<Transaction, 'category' | 'amount'> | null;
  /** サーバーの返したエラー（診断用）。 */
  detail: string;
}

export interface SyncStatus {
  /** まだクラウドに届いていない操作の数。 */
  pending: number;
  /** 'offline' = 通信できない、'error' = 一時的なサーバーエラーで再送待ち。 */
  state: 'idle' | 'syncing' | 'offline' | 'error';
  lastError: string | null;
  /** キューを端末に保存できていない（閉じると消える）なら true。 */
  unsaved: boolean;
}

function noticeFor(op: OutboxOp, detail: string): Omit<SyncNotice, 'id'> {
  switch (op.kind) {
    case 'upsert': {
      const first = op.rows[0];
      return {
        kind: 'rejected',
        op: op.reason,
        tx: first ? { category: first.category, amount: first.amount } : null,
        detail,
      };
    }
    case 'update':
      return { kind: 'rejected', op: 'update', tx: op.prev, detail };
    case 'delete':
      return { kind: 'rejected', op: 'delete', tx: op.prev, detail };
    case 'deleteAll':
      return { kind: 'rejected', op: 'deleteAll', tx: null, detail };
  }
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export interface UseTransactionsState {
  transactions: Transaction[];
  totals: { income: number; expense: number; net: number };
  /** 追加した記録を返す（直後の「取り消す」に使う）。 */
  add: (input: AddInput) => Transaction;
  /** 金額・カテゴリ・メモ・日付・種別を書き換える。 */
  update: (id: string, patch: UpdateInput) => void;
  /** 削除した記録を id・満足度ごと元に戻す。 */
  restore: (tx: Transaction) => void;
  remove: (id: string) => void;
  setSatisfaction: (id: string, value: Satisfaction) => void;
  cycleSatisfaction: (id: string, target: 'good' | 'bad') => void;
  reset: () => void;
  seed: () => void;
  /** 初回ロード中は true (cloud のみ)。 */
  loading: boolean;
  /** クラウドからの読み込みで起きた直近エラー (null = OK)。 */
  error: string | null;
  /** クラウドへの送信状況。 */
  sync: SyncStatus;
  /** いますぐ送信を試す。 */
  retrySync: () => void;
  /** 書き込みが拒否されて元に戻したお知らせ。 */
  notices: SyncNotice[];
  dismissNotice: (id: number) => void;
  /** ローカル → クラウド移行候補があれば返す。なければ null。 */
  migrationCandidate: Transaction[] | null;
  acceptMigration: () => Promise<void>;
  dismissMigration: () => void;
}

/** ログイン中の設定。イベントハンドラから最新値を読むため ref に持つ。 */
interface Ctx {
  cloudReady: boolean;
  userId: string | null;
  householdId: string | null;
  outbox: Outbox | null;
}

export function useTransactions(): UseTransactionsState {
  const { mode, user } = useAuth();
  const { currentHouseholdId } = useHousehold();
  const cloudReady = mode === 'authenticated' && !!supabase && !!user;
  const userId = user?.id ?? null;

  // ローカルモードでは最初から LocalStorage の中身で始める。
  // 空配列で始めると、初回の保存 effect が読み込みより先に [] を書き込むことがある
  // （StrictMode の effect 二重実行・読み込み直後にタブを閉じた場合など）。
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    cloudReady ? [] : readLocalStorage(),
  );
  /** 最新の一覧。続けて操作したときに古い state から計算しないよう、すべての更新はここを通す。 */
  const txRef = useRef<Transaction[]>(transactions);
  /** いまの transactions がどこから読んだものか。保存先を取り違えないために使う。 */
  const [loadedFrom, setLoadedFrom] = useState<'local' | 'cloud' | null>(
    cloudReady ? null : 'local',
  );
  const [loading, setLoading] = useState<boolean>(cloudReady);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const loadFailedRef = useRef(false);
  const [migrationCandidate, setMigrationCandidate] = useState<
    Transaction[] | null
  >(null);
  const [sync, setSync] = useState<SyncStatus>({
    pending: 0,
    state: 'idle',
    lastError: null,
    unsaved: false,
  });
  const [notices, setNotices] = useState<SyncNotice[]>([]);
  const noticeSeq = useRef(0);
  /** オフライン中に追加したレシート画像（記録が届いたら送る。メモリだけに持つ）。 */
  const pendingImages = useRef(new Map<string, Blob>());

  const outbox = useMemo(
    () =>
      cloudReady && userId
        ? new Outbox(`${OUTBOX_KEY_PREFIX}${userId}`, localKeyValueStore)
        : null,
    [cloudReady, userId],
  );

  const ctxRef = useRef<Ctx>({
    cloudReady,
    userId,
    householdId: currentHouseholdId,
    outbox,
  });
  useEffect(() => {
    ctxRef.current = {
      cloudReady,
      userId,
      householdId: currentHouseholdId,
      outbox,
    };
  }, [cloudReady, userId, currentHouseholdId, outbox]);

  const commit = useCallback((fn: (prev: Transaction[]) => Transaction[]) => {
    const next = fn(txRef.current);
    txRef.current = next;
    setTransactions(next);
    return next;
  }, []);

  const pushNotice = useCallback((n: Omit<SyncNotice, 'id'>) => {
    noticeSeq.current += 1;
    const id = noticeSeq.current;
    setNotices((prev) => [...prev.slice(-4), { ...n, id }]);
  }, []);

  const refreshSyncCount = useCallback((box: Outbox | null) => {
    setSync((s) => ({
      ...s,
      pending: box?.size ?? 0,
      unsaved: box ? !box.persisted : false,
    }));
  }, []);

  // --- 送信キュー ---

  const flushingRef = useRef(false);
  const flush = useCallback(async () => {
    const { outbox: box, cloudReady: ready } = ctxRef.current;
    if (!box || !ready || !supabase) return;
    if (box.size === 0) {
      refreshSyncCount(box);
      return;
    }
    if (isOffline()) {
      setSync((s) => ({ ...s, pending: box.size, state: 'offline', unsaved: !box.persisted }));
      return;
    }
    if (flushingRef.current) return;
    flushingRef.current = true;
    setSync((s) => ({ ...s, state: 'syncing' }));
    const exec = supabaseExecutor();
    let result: Awaited<ReturnType<Outbox['flush']>> | null = null;
    try {
      // flush 中に積まれた操作も続けて送る
      for (let i = 0; i < 5; i++) {
        result = await box.flush(exec, {
          onApplied: (op) => {
            if (op.kind === 'upsert' && op.reason === 'add') {
              for (const row of op.rows) {
                const blob = pendingImages.current.get(row.id);
                if (blob) {
                  pendingImages.current.delete(row.id);
                  void uploadReceipt(row.user_id, row.id, blob)
                    .then((path) => {
                      commit((prev) =>
                        prev.map((t) => (t.id === row.id ? { ...t, imagePath: path } : t)),
                      );
                      box.enqueue({
                        kind: 'update',
                        id: row.id,
                        patch: { image_path: path },
                        prev: null,
                      });
                      void flushRef.current();
                    })
                    .catch((uploadErr) => {
                      pushNotice({
                        kind: 'image_failed',
                        op: 'image',
                        tx: { category: row.category, amount: row.amount },
                        detail:
                          uploadErr instanceof Error ? uploadErr.message : String(uploadErr),
                      });
                    });
                }
                void syncToNotion(row.id);
              }
            }
            if (op.kind === 'delete' && op.prev?.imagePath) {
              void deleteReceipt(op.prev.imagePath);
            }
          },
          onRejected: (op, err) => {
            commit((prev) => rollbackOp(prev, op));
            pushNotice(noticeFor(op, err.message));
            if (op.kind === 'deleteAll') setReloadNonce((n) => n + 1);
          },
        });
        if (result.status !== 'done' || box.size === 0) break;
      }
    } finally {
      flushingRef.current = false;
    }
    const stalled = result?.status === 'stalled';
    setSync({
      pending: box.size,
      unsaved: !box.persisted,
      state: !stalled
        ? 'idle'
        : isOffline() || !result?.error?.code
          ? 'offline'
          : 'error',
      lastError: stalled ? (result?.error?.message ?? null) : null,
    });
  }, [commit, pushNotice, refreshSyncCount]);
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const enqueue = useCallback(
    (op: Parameters<Outbox['enqueue']>[0]) => {
      const box = ctxRef.current.outbox;
      if (!box) return;
      box.enqueue(op);
      refreshSyncCount(box);
      void flushRef.current();
    },
    [refreshSyncCount],
  );

  // 接続が戻った・画面に戻ってきた・定期的に、送れていないものを送る
  useEffect(() => {
    if (!outbox) return;
    const onOnline = () => {
      void flushRef.current();
      // オフラインで起動して読み込みに失敗していたら読み直す
      if (loadFailedRef.current) setReloadNonce((n) => n + 1);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void flushRef.current();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (outbox.size > 0) void flushRef.current();
    }, 30_000);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [outbox]);

  // 初期ロード
  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (cloudReady && supabase && userId) {
        setLoading(true);
        let query = supabase
          .from('transactions')
          .select('*')
          .order('date', { ascending: false });
        if (currentHouseholdId === null) {
          // 個人モード: 自分の取引で household_id が null のもの
          query = query.eq('user_id', userId).is('household_id', null);
        } else {
          // 世帯モード: 当該 household の全取引 (RLS が member だけに絞る)
          query = query.eq('household_id', currentHouseholdId);
        }
        const { data, error: e } = await query;
        if (cancelled) return;
        // まだ送れていない操作を重ねる（オフライン中の記録を画面から消さない）
        const pendingOps = outbox?.list() ?? [];
        if (e) {
          loadFailedRef.current = true;
          setError(e.message);
          commit(() => applyPendingOps([], pendingOps, currentHouseholdId));
          setLoadedFrom('cloud');
          setLoading(false);
          refreshSyncCount(outbox);
          return;
        }
        loadFailedRef.current = false;
        const cloudTx = (data ?? []).map(rowToTransaction);
        commit(() => applyPendingOps(cloudTx, pendingOps, currentHouseholdId));
        setLoadedFrom('cloud');
        setLoading(false);
        setError(null);
        refreshSyncCount(outbox);
        void flushRef.current();

        // 移行判定: クラウドが空 & ローカルに記録あり & 未移行
        const migrated =
          safeGetItem(`${MIGRATION_DONE_KEY}.${userId}`) === '1';
        if (!migrated && cloudTx.length === 0) {
          const local = readLocalStorage();
          if (local.length > 0) setMigrationCandidate(local);
        }
      } else {
        commit(() => readLocalStorage());
        setLoadedFrom('local');
        setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [cloudReady, userId, currentHouseholdId, outbox, commit, refreshSyncCount, reloadNonce]);

  // LocalStorage への保存（cloud モードでは行わない）
  useEffect(() => {
    if (shouldPersistLocal({ cloudReady, loading, loadedFrom })) {
      writeLocalStorage(transactions);
    }
  }, [transactions, cloudReady, loading, loadedFrom]);

  // --- Mutations ---

  const add = useCallback(
    (input: AddInput) => {
      const next: Transaction = {
        id: newId(),
        type: input.type,
        amount: Math.max(0, Math.round(input.amount)),
        category: input.category.trim() || 'その他',
        memo: input.memo.trim(),
        date: input.date ?? Date.now(),
        satisfaction:
          input.type === 'expense' ? (input.satisfaction ?? 'neutral') : 'neutral',
        imagePath: null,
      };
      const { cloudReady: ready, userId: uid, householdId } = ctxRef.current;
      if (ready && uid) next.householdId = householdId;
      commit((prev) => [next, ...prev].sort((a, b) => b.date - a.date));

      if (!ready || !supabase || !uid) return next;
      if (input.imageBlob) pendingImages.current.set(next.id, input.imageBlob);
      enqueue({
        kind: 'upsert',
        reason: 'add',
        rows: [transactionToRow(next, uid, householdId)],
      });
      return next;
    },
    [commit, enqueue],
  );

  const update = useCallback(
    (id: string, patch: UpdateInput) => {
      const prev = txRef.current.find((t) => t.id === id) ?? null;
      commit((list) =>
        list
          .map((t) => (t.id === id ? applyUpdate(t, patch) : t))
          .sort((a, b) => b.date - a.date),
      );
      if (!ctxRef.current.cloudReady || !supabase) return;
      // クラウドへは編集対象の列だけを送る（満足度は収入に変えた時だけ未評価に戻す）
      const row = applyUpdate(
        { id, satisfaction: 'neutral', type: 'expense', amount: 0, category: '', memo: '', date: 0 },
        patch,
      );
      const cloudPatch: TxPatch = {
        type: row.type,
        amount: row.amount,
        category: row.category,
        memo: row.memo,
        date: new Date(row.date).toISOString(),
        ...(row.type === 'income' ? { satisfaction: 'neutral' as const } : {}),
      };
      enqueue({ kind: 'update', id, patch: cloudPatch, prev });
    },
    [commit, enqueue],
  );

  const restore = useCallback(
    (tx: Transaction) => {
      const { cloudReady: ready, userId: uid, householdId } = ctxRef.current;
      const cloud = ready && !!supabase && !!uid;
      // クラウドでは削除時にレシート画像も消しているので、画像パスは戻さない
      const restored: Transaction = cloud ? { ...tx, imagePath: null } : tx;
      commit((prev) =>
        prev.some((t) => t.id === restored.id)
          ? prev
          : [restored, ...prev].sort((a, b) => b.date - a.date),
      );
      if (cloud && uid) {
        enqueue({
          kind: 'upsert',
          reason: 'restore',
          rows: [transactionToRow(restored, uid, tx.householdId ?? householdId)],
        });
      }
    },
    [commit, enqueue],
  );

  const remove = useCallback(
    (id: string) => {
      const prev = txRef.current.find((t) => t.id === id) ?? null;
      commit((list) => list.filter((t) => t.id !== id));
      pendingImages.current.delete(id);
      if (ctxRef.current.cloudReady && supabase) {
        // レシート画像は削除がサーバーに届いてから消す（拒否されたら画像も残す）
        enqueue({ kind: 'delete', id, prev });
      }
    },
    [commit, enqueue],
  );

  const writeSatisfaction = useCallback(
    (id: string, compute: (current: Satisfaction) => Satisfaction) => {
      const prev = txRef.current.find((t) => t.id === id);
      if (!prev || prev.type !== 'expense') return;
      const value = compute(prev.satisfaction);
      commit((list) =>
        list.map((t) => (t.id === id ? { ...t, satisfaction: value } : t)),
      );
      if (ctxRef.current.cloudReady && supabase) {
        enqueue({ kind: 'update', id, patch: { satisfaction: value }, prev });
      }
    },
    [commit, enqueue],
  );

  const setSatisfaction = useCallback(
    (id: string, value: Satisfaction) => writeSatisfaction(id, () => value),
    [writeSatisfaction],
  );

  const cycleSatisfaction = useCallback(
    (id: string, target: 'good' | 'bad') =>
      writeSatisfaction(id, (cur) => (cur === target ? 'neutral' : target)),
    [writeSatisfaction],
  );

  const reset = useCallback(() => {
    commit(() => []);
    const { cloudReady: ready, userId: uid } = ctxRef.current;
    if (ready && supabase && uid) {
      enqueue({ kind: 'deleteAll', userId: uid });
    }
  }, [commit, enqueue]);

  const seed = useCallback(() => {
    const now = Date.now();
    const day = 1000 * 60 * 60 * 24;
    const sample: Transaction[] = [
      {
        id: newId(),
        type: 'income',
        amount: 280000,
        category: '給料',
        memo: `${new Date(now).getMonth() + 1}月分`,
        date: now - day * 0.5,
        satisfaction: 'neutral',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 1280,
        category: '外食・カフェ',
        memo: 'お気に入りのカフェ',
        date: now - day * 0.2,
        satisfaction: 'good',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 6800,
        category: '交際費',
        memo: 'チームの送別会',
        date: now - day * 1,
        satisfaction: 'good',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 2480,
        category: '自己投資',
        memo: '気になっていた新刊',
        date: now - day * 2,
        satisfaction: 'good',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 980,
        category: '日用品',
        memo: 'シャンプー詰め替え',
        date: now - day * 2.5,
        satisfaction: 'neutral',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 3200,
        category: '趣味・娯楽',
        memo: '推しのライブBlu-ray',
        date: now - day * 3,
        satisfaction: 'good',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 1450,
        category: '浪費',
        memo: '深夜の通販で…',
        date: now - day * 4,
        satisfaction: 'bad',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 4200,
        category: '外食・カフェ',
        memo: 'やや高めのディナー',
        date: now - day * 5,
        satisfaction: 'bad',
      },
      {
        id: newId(),
        type: 'expense',
        amount: 12800,
        category: '住居・光熱費',
        memo: '今月の電気代',
        date: now - day * 6,
        satisfaction: 'neutral',
      },
    ];
    const sorted = sample.sort((a, b) => b.date - a.date);
    commit(() => sorted);
    const { cloudReady: ready, userId: uid, householdId } = ctxRef.current;
    if (ready && supabase && uid) {
      enqueue({
        kind: 'upsert',
        reason: 'seed',
        rows: sorted.map((t) => transactionToRow(t, uid, householdId)),
      });
    }
  }, [commit, enqueue]);

  // --- Migration ---

  const acceptMigration = useCallback(async () => {
    const uid = ctxRef.current.userId;
    if (!migrationCandidate || !supabase || !uid) return;
    // 移行データは個人スコープに置く (household_id=null)。
    // 途中で失敗して押し直しても二重にならないよう、id で重複を無視する。
    const { error: e } = await supabase
      .from('transactions')
      .upsert(
        migrationCandidate.map((t) => transactionToRow(t, uid, null)),
        { onConflict: 'id', ignoreDuplicates: true },
      );
    if (e) {
      setError(e.message);
      return;
    }
    commit(() => migrationCandidate.slice().sort((a, b) => b.date - a.date));
    safeSetItem(`${MIGRATION_DONE_KEY}.${uid}`, '1');
    setMigrationCandidate(null);
  }, [migrationCandidate, commit]);

  const dismissMigration = useCallback(() => {
    const uid = ctxRef.current.userId;
    if (uid) safeSetItem(`${MIGRATION_DONE_KEY}.${uid}`, '1');
    setMigrationCandidate(null);
  }, []);

  const retrySync = useCallback(() => {
    void flushRef.current();
  }, []);

  const dismissNotice = useCallback((id: number) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, net: income - expense };
  }, [transactions]);

  return {
    transactions,
    totals,
    add,
    update,
    restore,
    remove,
    setSatisfaction,
    cycleSatisfaction,
    reset,
    seed,
    loading,
    error,
    sync,
    retrySync,
    notices,
    dismissNotice,
    migrationCandidate,
    acceptMigration,
    dismissMigration,
  };
}
