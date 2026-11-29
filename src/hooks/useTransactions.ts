import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Satisfaction, Transaction, TxType } from '../types';
import { migrateLegacyCategoryId } from '../utils/categories';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useHousehold } from '../context/HouseholdContext';
import { deleteReceipt, uploadReceipt } from '../lib/storage';
import { authedFetch } from '../lib/billing';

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
    const raw = window.localStorage.getItem(STORAGE_KEY);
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
    const legacy = window.localStorage.getItem(LEGACY_KEY);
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

function writeLocalStorage(transactions: Transaction[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  } catch {
    /* prototype — ignore */
  }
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
) {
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
  /** クラウド同期で起きた直近エラー (null = OK)。 */
  error: string | null;
  /** ローカル → クラウド移行候補があれば返す。なければ null。 */
  migrationCandidate: Transaction[] | null;
  acceptMigration: () => Promise<void>;
  dismissMigration: () => void;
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
  /** いまの transactions がどこから読んだものか。保存先を取り違えないために使う。 */
  const [loadedFrom, setLoadedFrom] = useState<'local' | 'cloud' | null>(
    cloudReady ? null : 'local',
  );
  const [loading, setLoading] = useState<boolean>(cloudReady);
  const [error, setError] = useState<string | null>(null);
  const [migrationCandidate, setMigrationCandidate] = useState<
    Transaction[] | null
  >(null);

  // 直近の cloudReady を保持。effect の sync で stale closure を避ける
  const cloudReadyRef = useRef(cloudReady);
  cloudReadyRef.current = cloudReady;
  const userIdRef = useRef<string | null>(userId);
  userIdRef.current = userId;
  const householdIdRef = useRef<string | null>(currentHouseholdId);
  householdIdRef.current = currentHouseholdId;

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
        if (e) {
          setError(e.message);
          setLoading(false);
          return;
        }
        const cloudTx = (data ?? []).map(rowToTransaction);
        setTransactions(cloudTx);
        setLoadedFrom('cloud');
        setLoading(false);
        setError(null);

        // 移行判定: クラウドが空 & ローカルに記録あり & 未移行
        const migrated =
          typeof window !== 'undefined' &&
          window.localStorage.getItem(`${MIGRATION_DONE_KEY}.${userId}`) === '1';
        if (!migrated && cloudTx.length === 0) {
          const local = readLocalStorage();
          if (local.length > 0) setMigrationCandidate(local);
        }
      } else {
        setTransactions(readLocalStorage());
        setLoadedFrom('local');
        setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [cloudReady, userId, currentHouseholdId]);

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
      setTransactions((prev) =>
        [next, ...prev].sort((a, b) => b.date - a.date),
      );

      // 画像なし or cloud 無効ならここで完了
      const userIdNow = userIdRef.current;
      const imageBlob = input.imageBlob ?? null;
      if (!cloudReadyRef.current || !supabase || !userIdNow) {
        return next;
      }

      // 1) まずトランザクション本体を挿入 (現在の scope に従う)
      const householdIdNow = householdIdRef.current;
      void supabase
        .from('transactions')
        .insert(transactionToRow(next, userIdNow, householdIdNow))
        .then(async ({ error: e }) => {
          if (e) {
            setError(e.message);
            return;
          }
          // 2) 画像があればアップロード → image_path を更新
          if (imageBlob) {
            try {
              const path = await uploadReceipt(userIdNow, next.id, imageBlob);
              setTransactions((prev) =>
                prev.map((t) =>
                  t.id === next.id ? { ...t, imagePath: path } : t,
                ),
              );
              await supabase!
                .from('transactions')
                .update({ image_path: path })
                .eq('id', next.id);
            } catch (uploadErr) {
              setError(
                uploadErr instanceof Error ? uploadErr.message : String(uploadErr),
              );
            }
          }
          // 3) Notion sync (fire-and-forget)
          void syncToNotion(next.id);
        });
      return next;
    },
    [],
  );

  const update = useCallback((id: string, patch: UpdateInput) => {
    setTransactions((prev) =>
      prev
        .map((t) => (t.id === id ? applyUpdate(t, patch) : t))
        .sort((a, b) => b.date - a.date),
    );
    if (cloudReadyRef.current && supabase) {
      // クラウドへは編集対象の列だけを送る（満足度は収入に変えた時だけ未評価に戻す）
      const row = applyUpdate(
        { id, satisfaction: 'neutral', type: 'expense', amount: 0, category: '', memo: '', date: 0 },
        patch,
      );
      void supabase
        .from('transactions')
        .update({
          type: row.type,
          amount: row.amount,
          category: row.category,
          memo: row.memo,
          date: new Date(row.date).toISOString(),
          ...(row.type === 'income' ? { satisfaction: 'neutral' } : {}),
        })
        .eq('id', id)
        .then(({ error: e }) => {
          if (e) setError(e.message);
        });
    }
  }, []);

  const restore = useCallback((tx: Transaction) => {
    const userIdNow = userIdRef.current;
    const cloud = cloudReadyRef.current && !!supabase && !!userIdNow;
    // クラウドでは削除時にレシート画像も消しているので、画像パスは戻さない
    const restored: Transaction = cloud ? { ...tx, imagePath: null } : tx;
    setTransactions((prev) =>
      prev.some((t) => t.id === restored.id)
        ? prev
        : [restored, ...prev].sort((a, b) => b.date - a.date),
    );
    if (cloud && supabase && userIdNow) {
      void supabase
        .from('transactions')
        .insert(
          transactionToRow(
            restored,
            userIdNow,
            tx.householdId ?? householdIdRef.current,
          ),
        )
        .then(({ error: e }) => {
          if (e) setError(e.message);
        });
    }
  }, []);

  const remove = useCallback((id: string) => {
    // 既存の image_path をローカル state から拾って Storage 削除
    let imagePath: string | null = null;
    setTransactions((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.imagePath) imagePath = target.imagePath;
      return prev.filter((t) => t.id !== id);
    });
    if (cloudReadyRef.current && supabase) {
      void supabase
        .from('transactions')
        .delete()
        .eq('id', id)
        .then(({ error: e }) => {
          if (e) setError(e.message);
        });
      if (imagePath) {
        void deleteReceipt(imagePath);
      }
    }
  }, []);

  const setSatisfaction = useCallback(
    (id: string, value: Satisfaction) => {
      setTransactions((prev) =>
        prev.map((t) =>
          t.id === id && t.type === 'expense'
            ? { ...t, satisfaction: value }
            : t,
        ),
      );
      if (cloudReadyRef.current && supabase) {
        void supabase
          .from('transactions')
          .update({ satisfaction: value })
          .eq('id', id)
          .then(({ error: e }) => {
            if (e) setError(e.message);
          });
      }
    },
    [],
  );

  const cycleSatisfaction = useCallback(
    (id: string, target: 'good' | 'bad') => {
      let nextValue: Satisfaction = target;
      setTransactions((prev) =>
        prev.map((t) => {
          if (t.id !== id || t.type !== 'expense') return t;
          nextValue = t.satisfaction === target ? 'neutral' : target;
          return { ...t, satisfaction: nextValue };
        }),
      );
      if (cloudReadyRef.current && supabase) {
        void supabase
          .from('transactions')
          .update({ satisfaction: nextValue })
          .eq('id', id)
          .then(({ error: e }) => {
            if (e) setError(e.message);
          });
      }
    },
    [],
  );

  const reset = useCallback(() => {
    setTransactions([]);
    if (cloudReadyRef.current && supabase && userIdRef.current) {
      void supabase
        .from('transactions')
        .delete()
        .eq('user_id', userIdRef.current)
        .then(({ error: e }) => {
          if (e) setError(e.message);
        });
    }
  }, []);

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
    setTransactions(sorted);
    if (cloudReadyRef.current && supabase && userIdRef.current) {
      const userIdNow = userIdRef.current;
      const householdIdNow = householdIdRef.current;
      void supabase
        .from('transactions')
        .insert(
          sorted.map((t) => transactionToRow(t, userIdNow, householdIdNow)),
        )
        .then(({ error: e }) => {
          if (e) setError(e.message);
        });
    }
  }, []);

  // --- Migration ---

  const acceptMigration = useCallback(async () => {
    if (!migrationCandidate || !supabase || !userIdRef.current) return;
    const userIdNow = userIdRef.current;
    // 移行データは個人スコープに置く (household_id=null)
    const { error: e } = await supabase
      .from('transactions')
      .insert(migrationCandidate.map((t) => transactionToRow(t, userIdNow, null)));
    if (e) {
      setError(e.message);
      return;
    }
    setTransactions(
      migrationCandidate.slice().sort((a, b) => b.date - a.date),
    );
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(`${MIGRATION_DONE_KEY}.${userIdNow}`, '1');
    }
    setMigrationCandidate(null);
  }, [migrationCandidate]);

  const dismissMigration = useCallback(() => {
    if (typeof window !== 'undefined' && userIdRef.current) {
      window.localStorage.setItem(
        `${MIGRATION_DONE_KEY}.${userIdRef.current}`,
        '1',
      );
    }
    setMigrationCandidate(null);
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
    migrationCandidate,
    acceptMigration,
    dismissMigration,
  };
}
