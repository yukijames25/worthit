# kyuyo-check core（取り込み元の記録）

給与明細チェックの計算本体。別リポジトリ `kyuyo-check` の `core/` をそのままコピーしています。
**このフォルダの `core/*.js` は直接編集しないでください。** 直すときは kyuyo-check 側を直し、ここへコピーし直します。

| 項目 | 値 |
|---|---|
| 取り込み元 | [`yukijames25/kyuyo-check`](https://github.com/yukijames25/kyuyo-check) |
| コミット | `998c490d105313963deb1a1a789d774aeed350ac`（"Payslip checker core, offline HTML UI, tests and stand-in results"） |
| バージョン | 0.2.0（package.json） |
| 取り込み日 | 2026-11-30 |
| データの確認日 | `DATA_CHECKED = '2026-11-30'`（core/data.js） |
| ライセンス | MIT（`LICENSE`） |

SHA-256:

```
fc0ac1b08593dae4711733fbcfcb80bcd4f389266657d890a255cf9cdb494c90  core/checks.js
8c9829aca4e398329c83811634c1d24c64a0d495bb75020c5ea2f37f6a559f81  core/data.js
0f5e1254f5b01601eaee1cd7eb661f65a0583abb19fc15152c7a06a5e73827bf  core/index.js
b9269ce8d05ecb798482697eacc6677f12fec417d9184f5ef9ecd2b871d101ec  core/util.js
```

- `core/index.d.ts` だけは worthit 側で書いた型定義です（API は kyuyo-check の `docs/API.md`）。
- core は通信・保存・グローバルの書き換えをしません。worthit でも明細の数字はブラウザの中だけで計算します。
- 収録している料率の期間を過ぎたら（例: 源泉所得税は 2026 年 1〜12 月支払い分）、kyuyo-check を更新して取り込み直してください。期間外の日付は `skip` になります。
