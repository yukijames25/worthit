# RLS・サーバー関数の監査（2026-11-30）

対象: `supabase/schema.sql`（全文）、`api/` のサーバー関数すべて。方法はコードレビューとモックを使ったユニットテストだけです。**本番の Supabase / Stripe には接続していません。** ポリシーの挙動を実際の DB で確かめたわけではないので、migration は適用前にステージングで確認してください。

修正の migration: [`supabase/migrations/20261130_rls_hardening.sql`](../supabase/migrations/20261130_rls_hardening.sql)（**未適用**）

## 1. テーブルごとの RLS

| テーブル | RLS | select | insert | update | delete | 判定 |
|---|:-:|---|---|---|---|---|
| `transactions` | ✅ | 自分 or 同じ世帯 | 自分（世帯はメンバーのみ） | 自分 or 同じ世帯（**列の制限なし**） | 自分 | ⚠️ A1・A2 |
| `categories` | ✅ | 自分 | 自分 | 自分 | 自分 | OK |
| `recurring_rules` | ✅ | 自分 | 自分 | 自分 | 自分 | OK |
| `subscriptions` | ✅ | 自分 | なし（service_role のみ） | なし | なし | OK |
| `households` | ✅ | オーナー or メンバー | オーナー本人 | オーナー | オーナー | OK（※1） |
| `household_members` | ✅ | 自分 or 同じ世帯 | オーナーが自分を追加 | なし | 自分の脱退 | OK（※2） |
| `household_invitations` | ✅ | 作成者 | なし（API のみ） | なし | なし | OK |
| `notion_integrations` | ✅ | 自分 | 自分 | 自分 | 自分 | OK（※3） |
| `ai_usage` | ✅ | 自分 | なし（API のみ） | なし | なし | OK（※4） |
| `storage.objects`（receipts） | ✅ | 自分のフォルダ or **同じ世帯の人のフォルダ全体** | 自分のフォルダ | 自分のフォルダ | 自分のフォルダ | ⚠️ A3 |

※1 `update` に WITH CHECK はないが、省略時は USING が新しい行にも適用されるため、`owner_id` を他人に書き換えることはできない。
※2 オーナーが他のメンバーを外すポリシーはない（機能の不足。安全上の問題ではない）。
※3 Notion のトークンは平文で保存され、本人のブラウザに読み戻される。XSS があれば漏れる。Supabase Vault への移行を検討（今回は未対応）。
※4 回数のカウントは「読んでから書く」ので、同時に送ると 1 回分しか増えないことがある。無料枠の厳密さが必要なら `insert … on conflict do update set count = count + 1 returning count` の関数にする（今回は未対応）。

## 2. 見つけた問題と対応

| # | 重大度 | 内容 | 対応 |
|---|:-:|---|---|
| A1 | 高 | `transactions` の update ポリシーは「同じ世帯なら更新可」で列の制限がない。世帯メンバーが相手の記録の金額・メモを書き換えたり、`user_id` を自分に書き換えて乗っ取ったりできる。コメント上の意図は「👍/👎 を付けられる」だけ | migration A1: トリガーで「作者以外は `satisfaction` だけ」「`user_id` は変更不可」「入っていない世帯へは移せない」。update ポリシーに WITH CHECK を明示 |
| A2 | 高（データ消失） | `transactions.household_id` が `ON DELETE CASCADE`。オーナーが世帯を消す（またはアカウントを消す）と、**他のメンバーが世帯に付けた記録まで消える** | migration A2: `ON DELETE SET NULL` に変更（各自の個人の記録として残る） |
| A3 | 中（プライバシー） | レシート画像の読み取りが「同じ世帯の人のフォルダ全体」。世帯に共有していない個人の記録のレシートも相手から見える | migration A3: 「自分のフォルダ」または「世帯に付けた記録の画像」だけ |
| A4 | 低 | メモ・カテゴリの長さに上限がない | migration A4: `memo` 500 文字・`category` 100 文字（`NOT VALID` で既存行は検査しない） |
| S1 | 高（課金） | `/api/ai-coach` が無料枠の判定にクライアントの `isPro` を使っていた。`isPro: true` を送れば無料のまま無制限 | **修正済み**（コード）。`subscriptions` テーブルで判定 |
| S2 | 高（課金） | Stripe Webhook が Supabase への書き込みエラーを見ずに 200 を返していた。書き込みに失敗すると Stripe は再送せず、支払ったのに Pro にならない | **修正済み**。失敗時は 500 → Stripe が再送 |
| S3 | 高（課金） | Stripe SDK v22（API `2026-04-22`）では `current_period_end` がサブスクリプション本体ではなく items 側にある。本体の値は `undefined` → `new Date(NaN).toISOString()` が例外 → **サブスクリプション系のイベントがすべて 500** になっていた可能性が高い | **修正済み**。両方の形式を読み、無ければ null |
| S4 | 中 | Webhook がイベント本文の状態をそのまま書くため、到着順が入れ替わると古い状態で上書きされる（`checkout.session.completed` は常に `active` を書いていた） | **修正済み**。毎回サブスクリプションを Stripe から取り直して書く（再送・順序入れ替わりに対して冪等） |
| S5 | 中 | 招待の受諾で「使用済みか確認 → メンバー追加 → 使用済みにする」の間に競合があり、同じリンクを同時に複数人が使える | **修正済み**。条件付き更新で先にトークンを確保 |
| S6 | 低 | Notion の DB ID が検証なしで Notion API の URL パスに入る | **修正済み**。16 進 32 桁だけ許可 |
| S7 | 低 | Checkout の連打で Stripe の customer が重複作成されうる／Pro なのに二重契約できる | **修正済み**。冪等キー、Pro なら 409（画面はポータルへ） |
| S8 | 低 | 500 応答に DB・プロバイダのエラー文をそのまま返していた | **修正済み**。`internal_error` を返し、詳細はサーバーログへ |
| S9 | 低 | Stripe の戻り先 URL を `x-forwarded-host` から組み立てている | `APP_ORIGIN` 環境変数があればそれを使う（**本番で設定を推奨**） |

## 3. Stripe Webhook の確認結果

- **署名検証**: `stripe.webhooks.constructEvent(raw, header, STRIPE_WEBHOOK_SECRET)`。生の本文を読むため `bodyParser: false`。テストで、正しい署名＝200、別の秘密鍵・本文の改ざん・1 時間前のタイムスタンプ＝400 を確認（SDK の本物の検証処理を使用、ネットワークなし）。
- **冪等性**: イベント ID の記録テーブルは作らず、「毎回サブスクリプションを取り直して user_id をキーに upsert」で冪等にした。同じイベントを 2 回処理しても同じ行になることをテストで確認。
- **扱うイベント**: `checkout.session.completed` / `checkout.session.async_payment_succeeded` / `customer.subscription.created|updated|deleted|paused|resumed`。Stripe ダッシュボードの Webhook 設定でこれらを有効にしておく。
- **未対応**: `invoice.payment_failed` での利用者への通知（Stripe 側のメール設定で代替可）。

## 4. クライアント側（今回の変更に関係するもの）

- 送信キュー（`src/lib/outbox.ts`）は追加を `upsert(…, { onConflict: 'id', ignoreDuplicates: true })`（= `ON CONFLICT DO NOTHING`）で送る。必要なのは INSERT ポリシーだけで、既存の行は上書きしない。
- A1 の migration を当てると、世帯の相手の記録を**編集**しようとした場合は 42501 で拒否される。送信キューはこれを「拒否」として扱い、画面の変更を元に戻して通知する（👍/👎 は従来どおり通る）。
- RLS の USING で弾かれた update / delete は PostgREST では「0 件更新」でありエラーにならない。そのため画面上は成功に見え、次回の読み込みで元に戻る。現状の RLS では作者本人の記録しか編集・削除の UI に出ないので実害は小さいが、残課題として記録する。
