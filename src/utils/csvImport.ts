import type { Satisfaction, TxType } from '../types';
import { parseCsvLines, type ImportRow, type ParseResult } from './csv';

/**
 * 日本の銀行・クレジットカード・他の家計簿アプリが書き出す CSV を読むためのパーサ。
 *
 * 対応していること:
 *  - 文字コード: UTF-8 (BOM あり/なし) と Shift_JIS を自動判定
 *  - ヘッダ行の自動検出（先頭に口座名や照会期間などの前置き行があってもよい）
 *  - 列名のゆれ（利用日 / ご利用年月日 / お取引日 …）
 *  - 出金・入金が別の列になっている銀行形式
 *  - ヘッダのないカード明細（1 列目が日付、2 列目が店名、その後に金額）
 *  - 日付: 2026/11/3, 2026-11-03, 2026年11月3日, 20261103, 26/11/03
 *  - 金額: 1,280 / ¥1,280 / 1280円 / 全角数字 / マイナス
 *  - 店名からのカテゴリ推測（あくまで初期値。取り込み後に編集できる）
 *
 * すべて端末内で処理し、ファイルの中身はどこにも送らない。
 */

export type CsvFormat = 'worthit' | 'bank' | 'card' | 'moneyforward' | 'headerless';
export type CsvEncoding = 'utf-8' | 'shift_jis';

export interface ImportParseResult extends ParseResult {
  format: CsvFormat | null;
  /** 振替・計算対象外・金額 0 などで意図的に読み飛ばした行数。 */
  skipped: number;
}

// ---- 文字コード -------------------------------------------------------------

/** バイト列を文字列にする。UTF-8 として不正なら Shift_JIS とみなす。 */
export function decodeCsvBytes(bytes: Uint8Array): {
  text: string;
  encoding: CsvEncoding;
} {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, encoding: 'utf-8' };
  } catch {
    return {
      text: new TextDecoder('shift_jis').decode(bytes),
      encoding: 'shift_jis',
    };
  }
}

// ---- セルの正規化 -----------------------------------------------------------

/** 全角英数・半角カナを揃え、前後の空白を落とす。 */
function norm(s: string | undefined): string {
  return (s ?? '').normalize('NFKC').trim();
}

/** 列名の比較用: 空白・括弧内の単位・記号を落として小文字にする。 */
function headerKey(s: string): string {
  return norm(s)
    .toLowerCase()
    // NFKC 済みなので全角空白・全角括弧は半角になっている
    .replace(/\s/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[・･]/g, '');
}

/**
 * 金額セルを数値にする。解釈できなければ null。
 * "1,280" "¥1,280" "1280円" "－500" "▲500" などを受け付ける。空セルは null。
 */
export function parseJpAmount(raw: string | undefined): number | null {
  let s = norm(raw).replace(/[¥\\円,\s]/g, '');
  if (s === '' || s === '-') return null;
  let sign = 1;
  if (/^[▲△−ー‐―]/.test(s) || s.startsWith('-')) {
    sign = -1;
    s = s.slice(1);
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return sign * Math.round(Number(s));
}

/** 日付セルをその日の正午のタイムスタンプにする。解釈できなければ null。 */
export function parseJpDate(raw: string | undefined): number | null {
  const s = norm(raw);
  let y: number;
  let m: number;
  let d: number;
  let hit = s.match(/^(\d{4})[/\-.年](\d{1,2})[/\-.月](\d{1,2})日?/);
  if (hit) {
    [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  } else if ((hit = s.match(/^(\d{4})(\d{2})(\d{2})$/))) {
    [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  } else if ((hit = s.match(/^(\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})$/))) {
    [y, m, d] = [2000 + Number(hit[1]), Number(hit[2]), Number(hit[3])];
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  // 2 月 30 日のような存在しない日付は繰り上がるので弾く
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date.getTime();
}

// ---- カテゴリ推測 -----------------------------------------------------------

const KEYWORD_RULES: Array<{ category: string; words: RegExp }> = [
  {
    category: '趣味・娯楽',
    words: /netflix|spotify|youtube|amazon ?prime|プライム|disney|hulu|apple\.com|app ?store|google ?play|steam|nintendo|playstation|映画|シネマ|チケット|カラオケ|ゲーム/i,
  },
  {
    category: '外食・カフェ',
    words: /スターバックス|starbucks|ドトール|タリーズ|マクドナルド|すき家|吉野家|松屋|サイゼリヤ|ガスト|カフェ|珈琲|コーヒー|食堂|レストラン|居酒屋|ラーメン|寿司|uber ?eats|出前館/i,
  },
  {
    category: '食費',
    words: /スーパー|イオン|aeon|西友|ライフ|マルエツ|サミット|イトーヨーカドー|オーケー|業務スーパー|まいばすけっと|成城石井|生協|コープ|セブン-?イレブン|ローソン|ファミリーマート|ファミマ|ミニストップ|コンビニ/i,
  },
  {
    category: '交通',
    words: /jr|suica|pasmo|icoca|メトロ|地下鉄|電鉄|鉄道|バス|タクシー|高速|etc|モバイルスイカ|定期/i,
  },
  {
    category: '健康・美容',
    words: /薬局|ドラッグ|マツモトキヨシ|ウエルシア|スギ薬局|ツルハ|病院|クリニック|歯科|医院|美容|ヘア|ジム/i,
  },
  {
    category: '自己投資',
    words: /書店|ブックス|紀伊國屋|丸善|ジュンク堂|udemy|kindle|受験料|検定|スクール|セミナー/i,
  },
  {
    category: '日用品',
    words: /ダイソー|セリア|キャンドゥ|ニトリ|無印|ホームセンター|カインズ|コーナン|ヨドバシ|ビックカメラ|ユニクロ|ジーユー/i,
  },
  {
    category: '住居・光熱費',
    words: /家賃|電力|電気|ガス|水道|nhk|ドコモ|docomo|softbank|ソフトバンク|kddi|au |楽天モバイル|通信|管理費/i,
  },
];

const INCOME_RULES: Array<{ category: string; words: RegExp }> = [
  { category: '給料', words: /給与|給料|キユウヨ|キュウヨ|賞与|ボーナス/i },
];

/** カテゴリを推測できなかった行に付けるラベル。 */
export const UNSORTED_CATEGORY = '未分類';
const UNSORTED_INCOME = '入金';

/** 店名・摘要からカテゴリを推測する。当てはまらなければ「未分類」。 */
export function guessCategory(memo: string, type: TxType = 'expense'): string {
  const s = norm(memo);
  const rules = type === 'income' ? INCOME_RULES : KEYWORD_RULES;
  for (const r of rules) if (r.words.test(s)) return r.category;
  return type === 'income' ? UNSORTED_INCOME : UNSORTED_CATEGORY;
}

/** マネーフォワード ME の「大項目」を worthit のカテゴリに寄せる。 */
const MF_CATEGORY_MAP: Record<string, string> = {
  食費: '食費',
  日用品: '日用品',
  交通費: '交通',
  自動車: '交通',
  '趣味・娯楽': '趣味・娯楽',
  交際費: '交際費',
  '水道・光熱費': '住居・光熱費',
  住宅: '住居・光熱費',
  通信費: '住居・光熱費',
  '健康・医療': '健康・美容',
  '衣服・美容': '健康・美容',
  '教養・教育': '自己投資',
  未分類: UNSORTED_CATEGORY,
};

// ---- 列の割り当て -----------------------------------------------------------

type Field =
  | 'date'
  | 'amount'
  | 'withdraw'
  | 'deposit'
  | 'memo'
  | 'category'
  | 'type'
  | 'satisfaction'
  | 'transfer'
  | 'target';

const SYNONYMS: Record<Field, string[]> = {
  date: [
    'date', '日付', '利用日', 'ご利用日', 'ご利用年月日', '利用年月日', '取引日',
    'お取引日', '年月日', '取扱日', 'お取扱日', '日時', '利用日時',
  ],
  amount: [
    'amount', '金額', '利用金額', 'ご利用金額', '支払金額', 'お支払金額',
    '支払総額', 'お支払総額', '取引金額', '支出',
  ],
  withdraw: [
    'お引出し', 'お引出金額', '引出金額', '出金', '出金金額', 'お支払い金額',
    'お支払い', '支払い金額', 'お引き出し', 'お引き出し金額', '引き出し',
  ],
  deposit: [
    'お預入れ', 'お預入金額', '預入金額', '入金', '入金金額', 'お預り金額',
    'お預かり金額', 'お預け入れ', 'お預け入れ金額', '収入',
  ],
  memo: [
    'memo', 'メモ', '内容', '摘要', 'お取引内容', '取引内容', '利用店名',
    'ご利用店名', 'ご利用先', '利用先', '利用店名商品名', 'ご利用店名及び商品名',
    'ご利用場所', '店名', '備考', 'description',
  ],
  category: ['category', 'カテゴリ', 'カテゴリー', '大項目', '費目'],
  type: ['type', '収支区分', '種別'],
  satisfaction: ['satisfaction', '満足度'],
  transfer: ['振替'],
  target: ['計算対象'],
};

const SYNONYM_KEYS: Record<Field, Set<string>> = Object.fromEntries(
  (Object.keys(SYNONYMS) as Field[]).map((f) => [
    f,
    new Set(SYNONYMS[f].map(headerKey)),
  ]),
) as Record<Field, Set<string>>;

type ColumnMap = Partial<Record<Field, number>>;

function mapHeader(row: string[]): ColumnMap {
  const map: ColumnMap = {};
  row.forEach((cell, i) => {
    const key = headerKey(cell);
    if (!key) return;
    for (const f of Object.keys(SYNONYM_KEYS) as Field[]) {
      if (map[f] === undefined && SYNONYM_KEYS[f].has(key)) {
        map[f] = i;
        return;
      }
    }
  });
  return map;
}

function isUsableHeader(map: ColumnMap): boolean {
  const hasAmount =
    map.amount !== undefined ||
    map.withdraw !== undefined ||
    map.deposit !== undefined;
  return map.date !== undefined && hasAmount;
}

/** ヘッダのないカード明細か: 1 列目が日付で、後ろに金額らしい列がある。 */
function headerlessLayout(lines: string[][]): ColumnMap | null {
  const sample = lines.filter((r) => parseJpDate(r[0]) !== null).slice(0, 5);
  if (sample.length === 0) return null;
  const amountIdx = sample[0].findIndex(
    (c, i) => i >= 2 && parseJpAmount(c) !== null,
  );
  if (amountIdx < 0) return null;
  return { date: 0, memo: 1, amount: amountIdx };
}

function detectFormat(map: ColumnMap, headerRow: string[]): CsvFormat {
  const keys = new Set(headerRow.map(headerKey));
  if (keys.has('date') && keys.has('type') && keys.has('category')) return 'worthit';
  if (keys.has('大項目') && map.target !== undefined) return 'moneyforward';
  if (map.withdraw !== undefined || map.deposit !== undefined) return 'bank';
  return 'card';
}

// ---- 本体 -------------------------------------------------------------------

function toSatisfaction(raw: string): Satisfaction | undefined {
  const s = norm(raw).toLowerCase();
  if (s === 'good' || s === '👍') return 'good';
  if (s === 'bad' || s === '👎') return 'bad';
  return undefined;
}

/**
 * どの形式の CSV でも ImportRow の配列にする。
 * 読めなかった行は errors に行番号つきで入れ、他の行の取り込みは続ける。
 */
export function parseAnyCsv(text: string): ImportParseResult {
  const lines = parseCsvLines(text).filter((r) => r.some((c) => c.trim() !== ''));
  const empty = (error: string): ImportParseResult => ({
    rows: [],
    errors: [error],
    malformed: true,
    format: null,
    skipped: 0,
  });
  if (lines.length === 0) return empty('CSVが空です');

  // ヘッダ行を先頭 15 行から探す
  let headerIdx = -1;
  let map: ColumnMap = {};
  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const m = mapHeader(lines[i]);
    if (isUsableHeader(m)) {
      headerIdx = i;
      map = m;
      break;
    }
  }

  let format: CsvFormat;
  if (headerIdx >= 0) {
    format = detectFormat(map, lines[headerIdx]);
  } else {
    const layout = headerlessLayout(lines);
    if (!layout) {
      return empty(
        '日付と金額の列が見つかりません（「日付」「利用日」「金額」「お引出し」などの列名が必要です）',
      );
    }
    map = layout;
    format = 'headerless';
  }

  const rows: ImportRow[] = [];
  const errors: string[] = [];
  let skipped = 0;
  const cell = (r: string[], f: Field) =>
    map[f] !== undefined ? norm(r[map[f] as number]) : '';

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const r = lines[i];
    const lineNo = i + 1;
    const dateRaw = cell(r, 'date');
    const date = parseJpDate(dateRaw);
    if (date === null) {
      // ヘッダなし形式では、名義人や合計の行が混ざるので黙って飛ばす
      if (format === 'headerless' || dateRaw === '') skipped += 1;
      else errors.push(`${lineNo}行目: 日付を読めません (${dateRaw})`);
      continue;
    }

    // マネーフォワード: 振替と計算対象外は家計に含めない
    if (format === 'moneyforward') {
      if (cell(r, 'transfer') === '1' || cell(r, 'target') === '0') {
        skipped += 1;
        continue;
      }
    }

    let type: TxType;
    let amount: number;
    if (map.withdraw !== undefined || map.deposit !== undefined) {
      const out = parseJpAmount(cell(r, 'withdraw')) ?? 0;
      const inn = parseJpAmount(cell(r, 'deposit')) ?? 0;
      if (out > 0) {
        type = 'expense';
        amount = out;
      } else if (inn > 0) {
        type = 'income';
        amount = inn;
      } else {
        skipped += 1;
        continue;
      }
    } else {
      const raw = cell(r, 'amount');
      const signed = parseJpAmount(raw);
      if (signed === null) {
        errors.push(`${lineNo}行目: 金額を読めません (${raw})`);
        continue;
      }
      if (signed === 0) {
        skipped += 1;
        continue;
      }
      if (format === 'worthit') {
        if (signed < 0) {
          errors.push(`${lineNo}行目: 金額を読めません (${raw})`);
          continue;
        }
        type = cell(r, 'type') === 'income' ? 'income' : 'expense';
        amount = signed;
      } else if (format === 'moneyforward') {
        // マネーフォワードは支出がマイナス
        type = signed < 0 ? 'expense' : 'income';
        amount = Math.abs(signed);
      } else {
        // カード明細: プラスが利用、マイナスは返金
        type = signed > 0 ? 'expense' : 'income';
        amount = Math.abs(signed);
      }
    }

    const memo = cell(r, 'memo').slice(0, 40);
    let category = cell(r, 'category');
    if (format === 'moneyforward' && category) {
      category = MF_CATEGORY_MAP[category] ?? category;
    }
    if (format === 'worthit' && !category) {
      errors.push(`${lineNo}行目: カテゴリが空です`);
      continue;
    }
    if (!category || category === UNSORTED_CATEGORY) {
      category = guessCategory(memo, type);
    }

    const satisfaction =
      type === 'expense' ? toSatisfaction(cell(r, 'satisfaction')) : undefined;
    rows.push({
      type,
      amount,
      category: category.slice(0, 20),
      memo,
      date,
      ...(satisfaction ? { satisfaction } : {}),
    });
  }

  return { rows, errors, malformed: false, format, skipped };
}
