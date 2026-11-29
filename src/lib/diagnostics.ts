/**
 * 外部サービスを使わないエラーの把握。
 *
 * window.onerror / unhandledrejection を端末内に最大 20 件だけ記録し、設定画面の
 * 「不具合報告用の診断情報をコピー」で、利用者が自分の意思で開発者に渡せるようにする。
 *
 * 個人データは含めない:
 *  - 記録の中身（金額・カテゴリ・メモ）、メールアドレス、ユーザー ID は入れない
 *  - エラーメッセージからも、メール・UUID・トークン・4 桁以上の数字・URL のクエリを伏せる
 *  - スタックはファイル名と行番号だけ
 * 送信はしない。コピーした文字列を利用者が確認してから貼り付ける。
 */
import { safeGetItem, safeSetItem, getLastStorageFailure } from './safeStorage';

export const DIAG_KEY = 'worthit.diagnostics.v1';
const MAX_ENTRIES = 20;

export interface DiagEntry {
  at: string;
  kind: 'error' | 'unhandledrejection' | 'reported';
  message: string;
  /** "assets/index-abc.js:12:345" のような位置だけ。 */
  where: string[];
}

/** メッセージから個人データになり得るものを伏せる。 */
export function redact(input: string): string {
  return (
    input
      // JWT / 長いトークン
      .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<token>')
      .replace(/\b(sk|pk|rk|whsec)_(live|test)_[\w]+/g, '<key>')
      // メールアドレス
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
      // UUID
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>')
      // URL のクエリ・フラグメント（招待トークンなどが入る）
      .replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1?<redacted>')
      // 金額・電話番号・口座番号などになり得る 4 桁以上の数字
      .replace(/\d[\d,]{3,}/g, '<num>')
      .slice(0, 300)
  );
}

/** スタックからファイル名:行:列だけを取り出す（最大 5 行）。 */
export function stackLocations(stack: string | undefined): string[] {
  if (!stack) return [];
  const out: string[] = [];
  for (const line of stack.split('\n')) {
    const m = line.match(/([\w.-]+\.(?:js|ts|tsx|mjs)):(\d+):(\d+)/);
    if (m) out.push(`${m[1]}:${m[2]}:${m[3]}`);
    if (out.length >= 5) break;
  }
  return out;
}

export function readEntries(): DiagEntry[] {
  const raw = safeGetItem(DIAG_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagEntry[]) : [];
  } catch {
    return [];
  }
}

let recording = false;

/** エラーを 1 件記録する。記録処理自体の失敗でアプリを止めない。 */
export function recordError(
  kind: DiagEntry['kind'],
  error: unknown,
  fallbackMessage?: string,
): void {
  if (recording) return; // 記録中のエラーで無限ループしない
  recording = true;
  try {
    const err = error instanceof Error ? error : null;
    const message = redact(
      err
        ? `${err.name}: ${err.message}`
        : typeof error === 'string'
          ? error
          : (fallbackMessage ?? String(error)),
    );
    const entry: DiagEntry = {
      at: new Date().toISOString(),
      kind,
      message,
      where: stackLocations(err?.stack),
    };
    const next = [...readEntries(), entry].slice(-MAX_ENTRIES);
    safeSetItem(DIAG_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  } finally {
    recording = false;
  }
}

let installed = false;

/** main.tsx から 1 回だけ呼ぶ。 */
export function installErrorCapture(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => {
    // 画像・スクリプトの読み込み失敗は e.error が無い
    recordError('error', e.error ?? null, e.message || 'resource error');
  });
  window.addEventListener('unhandledrejection', (e) => {
    recordError('unhandledrejection', e.reason ?? null, 'unhandled rejection');
  });
}

export interface DiagContext {
  locale: string;
  authMode: string;
  pendingSync: number;
  syncState: string;
}

/** 設定画面からコピーする文字列。 */
export function buildReport(ctx: DiagContext, now = new Date()): string {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const standalone =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const storageFailure = getLastStorageFailure();
  const entries = readEntries();
  const lines = [
    'worthit 診断情報（個人データ・記録の中身は含みません）',
    `generated: ${now.toISOString()}`,
    `build: ${typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev'}`,
    `ua: ${nav?.userAgent ?? '-'}`,
    `lang: ${nav?.language ?? '-'} / app locale: ${ctx.locale}`,
    `online: ${nav?.onLine ?? '-'} / standalone(PWA): ${standalone}`,
    `sw: ${nav && 'serviceWorker' in nav && nav.serviceWorker.controller ? 'active' : 'none'}`,
    `viewport: ${typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}@${window.devicePixelRatio}` : '-'}`,
    `mode: ${ctx.authMode}`,
    `sync: ${ctx.syncState}, pending=${ctx.pendingSync}`,
    `storage failure: ${storageFailure ? `${storageFailure.reason} at ${new Date(storageFailure.at).toISOString()}` : 'none'}`,
    `errors (${entries.length}, newest last):`,
    ...(entries.length === 0
      ? ['  (none)']
      : entries.map(
          (e) =>
            `  - ${e.at} [${e.kind}] ${e.message}${e.where.length ? `\n      at ${e.where.join(' < ')}` : ''}`,
        )),
  ];
  return lines.join('\n');
}

export function clearEntries(): void {
  safeSetItem(DIAG_KEY, '[]');
}
