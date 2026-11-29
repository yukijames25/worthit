import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { diffImport, parseCsv, transactionsToCsv } from './csv';
import {
  decodeCsvBytes,
  guessCategory,
  parseAnyCsv,
  parseJpAmount,
  parseJpDate,
} from './csvImport';
import { toDateKey } from './format';

/** テスト用: Shift_JIS のバイト列（「利用日,利用店名,利用金額」+ 1 行）。 */
const SJIS_CARD = new Uint8Array([
  0x97, 0x98, 0x97, 0x70, 0x93, 0xfa, 0x2c, // 利用日,
  0x97, 0x98, 0x97, 0x70, 0x93, 0x58, 0x96, 0xbc, 0x2c, // 利用店名,
  0x97, 0x98, 0x97, 0x70, 0x8b, 0xe0, 0x8a, 0x7a, 0x0d, 0x0a, // 利用金額\r\n
  0x32, 0x30, 0x32, 0x36, 0x2f, 0x31, 0x31, 0x2f, 0x30, 0x33, 0x2c, // 2026/11/03,
  0x83, 0x8d, 0x81, 0x5b, 0x83, 0x5c, 0x83, 0x93, 0x2c, // ローソン,
  0x34, 0x38, 0x30, 0x0d, 0x0a, // 480
]);

describe('decodeCsvBytes', () => {
  it('UTF-8 はそのまま読む', () => {
    const bytes = new TextEncoder().encode('日付,金額\n2026/11/03,480\n');
    expect(decodeCsvBytes(bytes).encoding).toBe('utf-8');
  });

  it('UTF-8 として不正なら Shift_JIS として読む', () => {
    const { text, encoding } = decodeCsvBytes(SJIS_CARD);
    expect(encoding).toBe('shift_jis');
    expect(text).toContain('利用店名');
    expect(text).toContain('ローソン');
  });

  it('Shift_JIS のカード明細を最後まで取り込める', () => {
    const { rows } = parseAnyCsv(decodeCsvBytes(SJIS_CARD).text);
    expect(rows).toEqual([
      {
        type: 'expense',
        amount: 480,
        category: '食費',
        memo: 'ローソン',
        date: new Date(2026, 10, 3, 12).getTime(),
      },
    ]);
  });
});

describe('parseJpAmount', () => {
  it.each([
    ['1,280', 1280],
    ['¥1,280', 1280],
    ['1280円', 1280],
    ['１２８０', 1280],
    ['-500', -500],
    ['▲500', -500],
    ['－500', -500],
    ['0', 0],
  ])('%s → %d', (raw, want) => {
    expect(parseJpAmount(raw)).toBe(want);
  });

  it('空・文字列は null', () => {
    expect(parseJpAmount('')).toBeNull();
    expect(parseJpAmount(undefined)).toBeNull();
    expect(parseJpAmount('abc')).toBeNull();
  });
});

describe('parseJpDate', () => {
  it.each([
    ['2026/11/3', '2026-11-03'],
    ['2026-11-03', '2026-11-03'],
    ['2026年11月3日', '2026-11-03'],
    ['20261103', '2026-11-03'],
    ['26/11/03', '2026-11-03'],
    ['2026/11/03 12:34', '2026-11-03'],
    ['２０２６／１１／０３', '2026-11-03'],
  ])('%s → %s', (raw, want) => {
    const ts = parseJpDate(raw);
    expect(ts).not.toBeNull();
    expect(toDateKey(ts as number)).toBe(want);
  });

  it('存在しない日付・日付でない文字列は null', () => {
    expect(parseJpDate('2026/02/30')).toBeNull();
    expect(parseJpDate('2026/13/01')).toBeNull();
    expect(parseJpDate('合計')).toBeNull();
    expect(parseJpDate('')).toBeNull();
  });
});

describe('guessCategory', () => {
  it.each([
    ['セブン-イレブン 渋谷店', '食費'],
    ['ｲｵﾝ ｽｰﾊﾟｰ', '食費'],
    ['スターバックス', '外食・カフェ'],
    ['ガスト 新宿店', '外食・カフェ'],
    ['東京ガス', '住居・光熱費'],
    ['モバイルSuica', '交通'],
    ['NETFLIX.COM', '趣味・娯楽'],
    ['イオンシネマ', '趣味・娯楽'],
    ['マツモトキヨシ', '健康・美容'],
    ['よくわからない店', '未分類'],
  ])('%s → %s', (memo, want) => {
    expect(guessCategory(memo)).toBe(want);
  });

  it('入金は給与を見分け、それ以外は「入金」', () => {
    expect(guessCategory('ｷﾕｳﾖ ｶ)ﾔﾏﾀﾞ', 'income')).toBe('給料');
    expect(guessCategory('振込 タナカ', 'income')).toBe('入金');
  });
});

describe('parseAnyCsv: クレジットカード明細', () => {
  it('ヘッダつき（ご利用年月日 / ご利用店名 / ご利用金額）', () => {
    const csv = [
      'ご利用年月日,ご利用店名,ご利用金額,支払区分',
      '2026/11/01,スターバックス,"1,280",1回',
      '2026/11/02,AMAZON.CO.JP,3480,1回',
      '2026/11/05,返金 AMAZON.CO.JP,-3480,1回',
    ].join('\r\n');
    const r = parseAnyCsv(csv);
    expect(r.format).toBe('card');
    expect(r.malformed).toBe(false);
    expect(r.rows.map((x) => [x.type, x.amount, x.category])).toEqual([
      ['expense', 1280, '外食・カフェ'],
      ['expense', 3480, '未分類'],
      ['income', 3480, '入金'],
    ]);
  });

  it('ヘッダなし（1 行目が名義、最後が合計）', () => {
    const csv = [
      'ヤマダ タロウ 様,4980-****-****-1234,ＶＩＳＡ',
      '2026/11/03,ローソン,480,１,１,480,',
      '2026/11/04,ＪＲ東日本 モバイルＳｕｉｃａ,2000,１,１,2000,',
      ',,,,,2480,',
    ].join('\n');
    const r = parseAnyCsv(csv);
    expect(r.format).toBe('headerless');
    expect(r.errors).toEqual([]);
    expect(r.skipped).toBe(2);
    expect(r.rows.map((x) => [x.amount, x.category, x.memo])).toEqual([
      [480, '食費', 'ローソン'],
      [2000, '交通', 'JR東日本 モバイルSuica'],
    ]);
  });
});

describe('parseAnyCsv: 銀行の入出金明細', () => {
  it('前置き行を飛ばし、出金と入金を分ける', () => {
    const csv = [
      '口座番号,普通 1234567',
      '照会期間,2026/11/01～2026/11/30',
      '',
      '日付,摘要,お引出し,お預入れ,残高',
      '2026年11月10日,ｶ-ﾄﾞ ｾﾌﾞﾝ,"10,000",,"152,300"',
      '2026年11月25日,ｷﾕｳﾖ ｶ)ﾔﾏﾀﾞｼﾖｳｼﾞ,,"98,400","250,700"',
      '2026年11月27日,東京電力,"4,820",,"245,880"',
    ].join('\r\n');
    const r = parseAnyCsv(csv);
    expect(r.format).toBe('bank');
    expect(r.errors).toEqual([]);
    expect(r.rows.map((x) => [x.type, x.amount, x.category])).toEqual([
      ['expense', 10000, '未分類'],
      ['income', 98400, '給料'],
      ['expense', 4820, '住居・光熱費'],
    ]);
    expect(toDateKey(r.rows[1].date)).toBe('2026-11-25');
  });

  it('出金も入金も空の行は読み飛ばす', () => {
    const csv = ['取引日,お取引内容,出金金額,入金金額', '2026/11/01,繰越,,'].join('\n');
    const r = parseAnyCsv(csv);
    expect(r.rows).toHaveLength(0);
    expect(r.skipped).toBe(1);
  });
});

describe('parseAnyCsv: マネーフォワード ME のエクスポート', () => {
  const csv = [
    '"計算対象","日付","内容","金額（円）","保有金融機関","大項目","中項目","メモ","振替","ID"',
    '"1","2026/11/03","セブン-イレブン","-648","財布","食費","食料品","","0","a1"',
    '"1","2026/11/25","給与 カ)ヤマダ","230000","みずほ銀行","収入","給与","","0","a2"',
    '"0","2026/11/26","カード引き落とし","-54000","みずほ銀行","未分類","未分類","","1","a3"',
    '"1","2026/11/27","書籍","-1980","楽天カード","教養・教育","書籍","","0","a4"',
    '"1","2026/11/28","ジム","-7700","楽天カード","特別な支出","その他","","0","a5"',
  ].join('\n');

  it('マイナスを支出に、振替と計算対象外を除外する', () => {
    const r = parseAnyCsv(csv);
    expect(r.format).toBe('moneyforward');
    expect(r.skipped).toBe(1);
    expect(r.rows.map((x) => [x.type, x.amount, x.category])).toEqual([
      ['expense', 648, '食費'],
      ['income', 230000, '収入'],
      ['expense', 1980, '自己投資'],
      ['expense', 7700, '特別な支出'],
    ]);
  });
});

describe('parseAnyCsv: worthit 自身のエクスポート', () => {
  const tx = (over: Partial<Transaction>): Transaction => ({
    id: Math.random().toString(36),
    type: 'expense',
    amount: 1000,
    category: '外食・カフェ',
    memo: '',
    date: new Date(2026, 10, 15, 12).getTime(),
    satisfaction: 'neutral',
    ...over,
  });

  it('満足度を保ったまま往復できる', () => {
    const original = [
      tx({ memo: 'ランチ', satisfaction: 'good' }),
      tx({ memo: '衝動買い', category: '浪費', satisfaction: 'bad', amount: 1450 }),
      tx({ memo: '未評価' }),
      tx({ type: 'income', category: '給料', amount: 98000 }),
    ];
    const r = parseAnyCsv(transactionsToCsv(original));
    expect(r.format).toBe('worthit');
    expect(r.rows).toHaveLength(4);
    const bySat = Object.fromEntries(r.rows.map((x) => [x.memo, x.satisfaction]));
    expect(bySat['ランチ']).toBe('good');
    expect(bySat['衝動買い']).toBe('bad');
    expect(bySat['未評価']).toBeUndefined();
    // 取り込み済みのデータと照合すると全件が重複になる
    expect(diffImport(r.rows, original)).toEqual({ fresh: [], duplicates: 4 });
  });

  it('従来の parseCsv も満足度を返す', () => {
    const { rows } = parseCsv(transactionsToCsv([tx({ satisfaction: 'good' })]));
    expect(rows[0].satisfaction).toBe('good');
  });
});

describe('parseAnyCsv: エラー処理', () => {
  it('空のファイル', () => {
    const r = parseAnyCsv('');
    expect(r.malformed).toBe(true);
    expect(r.format).toBeNull();
  });

  it('日付も金額もわからないファイル', () => {
    const r = parseAnyCsv('名前,住所\n山田,東京\n');
    expect(r.malformed).toBe(true);
    expect(r.errors[0]).toContain('日付と金額の列');
  });

  it('読めない行だけを行番号つきで報告し、残りは取り込む', () => {
    const csv = [
      '利用日,利用店名,利用金額',
      '2026/11/01,ドトール,420',
      'きのう,ドトール,420',
      '2026/11/03,ドトール,よんひゃく',
    ].join('\n');
    const r = parseAnyCsv(csv);
    expect(r.rows).toHaveLength(1);
    expect(r.errors).toEqual([
      '3行目: 日付を読めません (きのう)',
      '4行目: 金額を読めません (よんひゃく)',
    ]);
  });
});
