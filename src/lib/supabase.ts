import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * env vars が未設定なら null を返し、アプリは LocalStorage モードで動作する。
 * これにより既存の Vercel デプロイは Supabase 設定前でも壊れない。
 */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;

export const isCloudEnabled = supabase !== null;

/**
 * Supabase に届くかを起動時に一度だけ確かめる。
 *
 * - 何らかの HTTP 応答（401 なども含む）が返れば「届く」。
 * - 端末がオンラインなのに通信そのものが失敗したら「届かない」
 *   （プロジェクトが削除・停止されている、URL が誤っている など）。
 * - 端末がオフラインのときは判断できないので「届く」扱いにする。
 *   ログイン済みの人がオフラインで記録する流れ（送信キュー）を壊さないため。
 *
 * 届かないときアプリは 'cloud-disabled'（端末内だけ）で動き、ログインボタンを出さない。
 */
export async function probeCloud(opts: {
  baseUrl: string | undefined;
  apiKey: string | undefined;
  fetchImpl?: typeof fetch;
  isOnline?: () => boolean;
  timeoutMs?: number;
}): Promise<boolean> {
  const { baseUrl, apiKey } = opts;
  if (!baseUrl || !apiKey) return false;
  const isOnline =
    opts.isOnline ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  if (!isOnline()) return true;
  const doFetch = opts.fetchImpl ?? fetch;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 5000) : null;
  try {
    await doFetch(`${baseUrl.replace(/\/$/, '')}/auth/v1/health`, {
      headers: { apikey: apiKey },
      signal: ctrl?.signal,
    });
    return true;
  } catch {
    // 失敗の途中でオフラインになっていたら、判断を保留して「届く」扱い
    return !isOnline();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** このビルドの Supabase に届くか。 */
export function probeConfiguredCloud(): Promise<boolean> {
  return probeCloud({ baseUrl: url, apiKey: anonKey });
}
