# worthit 運用手順書

本番: <https://worthit-sigma.vercel.app>（Vercel、`main` への push で自動デプロイ）
構成: React PWA（Vercel 静的配信）＋ `api/` の Vercel Functions ＋ Supabase（認証・DB・Storage）＋ Stripe（Pro の月額課金）＋ Groq / Gemini（AI コーチ）

この文書のコマンドや画面名は 2026-11-30 時点のものです。各サービスの画面は変わるので、見つからないときは公式ドキュメントで確認してください。

---

## 0. 環境変数（Vercel → Project → Settings → Environment Variables）

| 変数 | 使う場所 | 公開してよいか | 備考 |
|---|---|:-:|---|
| `VITE_SUPABASE_URL` | ブラウザ・API | ○ | 未設定ならアプリは LocalStorage モードだけで動く |
| `VITE_SUPABASE_ANON_KEY` | ブラウザ | ○（RLS 前提） | |
| `SUPABASE_SERVICE_ROLE_KEY` | API のみ | **×** | RLS を素通りする。ブラウザに出さない（`VITE_` を付けない） |
| `STRIPE_SECRET_KEY` | API | **×** | テスト `sk_test_` / 本番 `sk_live_`（または制限付きキー `rk_live_`） |
| `STRIPE_WEBHOOK_SECRET` | API | **×** | `whsec_…`。エンドポイントごとに違う |
| `STRIPE_PRICE_ID` | API | ○ | `price_…` |
| `GROQ_API_KEY` / `GEMINI_API_KEY` | API | **×** | どちらか一方でも動く |
| `APP_ORIGIN` | API | ○ | **新規・設定推奨**。例 `https://worthit-sigma.vercel.app`。Stripe の戻り先 URL をこれに固定する |

秘密の値はリポジトリ・チャット・Issue に貼らない。ローカルでは `.env.local`（`.gitignore` 済み）。

---

## 1. 本番に出す前のチェックリスト

### コード
- [ ] `npm ci && npm run lint && npm test && npx tsc -p api/tsconfig.json --noEmit && npm run build` がすべて通る（GitHub Actions の `CI` と同じ）
- [ ] `npm run preview` で LocalStorage モードを一通り操作（記録の追加・編集・削除・取り消し、👍/👎、CSV の書き出しと取り込み、設定の「診断情報をコピー」）
- [ ] 機内モード（DevTools → Network → Offline）で記録 → 「オフラインです。N 件を送信待ち」が出る → オンラインに戻すと 0 件になる（**クラウドモード・ステージングで**）

### Supabase
- [ ] 本番に当てる migration（`supabase/migrations/`）を**先にステージングで**実行し、アプリで確認した
- [ ] 実行前にバックアップを取った（§4）
- [ ] Authentication → URL Configuration の Site URL / Redirect URLs に本番 URL（とプレビュー URL）が入っている

### Stripe
- [ ] 本番モードの商品・価格（`STRIPE_PRICE_ID`）が画面の表示価格と一致している
- [ ] Webhook エンドポイント `https://<本番>/api/stripe-webhook` に次のイベントが登録されている:
      `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
      `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`,
      `customer.subscription.paused`, `customer.subscription.resumed`
- [ ] カスタマーポータル（Settings → Billing → Customer portal）で「解約」を有効にした
- [ ] テストモードで 購入 → Pro になる → ポータルで解約 → 期間終了で無料に戻る、を通した（テストカード `4242 4242 4242 4242`）
- [ ] Stripe のアカウント情報に、特定商取引法の表記ページ・利用規約・プライバシーポリシーの URL を登録した

### 法務（`public/legal/`）
- [ ] 3 ページの【要記入】【要確認】をすべて埋め、上部の「雛形です」の注意書きを削除した
- [ ] 価格・自動更新・解約方法・返金の記載が、購入画面（`UpgradeSheet`）と Stripe の設定と一致している

### Vercel
- [ ] 環境変数（§0）が Production に入っている。`APP_ORIGIN` を設定した
- [ ] プレビューデプロイで動作確認してから `main` にマージする

---

## 2. デプロイ

1. ブランチで作業し、PR を作る。GitHub Actions の `CI`（lint・テスト・API の型検査・ビルド）が緑になるのを確認。
2. Vercel が PR ごとにプレビュー URL を作る。プレビューで確認（プレビューの環境変数は Preview 環境のもの。**本番の Stripe 鍵を Preview に入れない**）。
3. `main` にマージ → Vercel が本番に自動デプロイ。
4. デプロイ後 10 分の確認:
   - 本番を開き、更新バナー（「新しいバージョン」）が出たら反映して再読み込み
   - 設定 → 診断情報をコピー → `build:` 行のコミット SHA が今回のものか
   - Vercel → Deployments → 該当デプロイ → Functions のログに `[...] internal_error` 系が増えていないか
   - Stripe → Developers → Webhooks → エンドポイントの直近の配信が 2xx か

**DB の migration とコードの順序**: 新しい列・テーブルを使うコードは、migration を本番に当ててからデプロイする。逆（列を消す）はコードを先に。今回の `20261130_rls_hardening.sql` はコード側の変更を必要としないので、どちらが先でもよい。

---

## 3. ロールバック

### アプリ（Vercel）
1. Vercel → Deployments → 直前の正常なデプロイ → `…` → **Promote to Production**（または Instant Rollback）。数秒で切り替わる。
2. 利用者の端末には Service Worker が新しい版をキャッシュしている。旧版に戻した後も、利用者が開き直すと更新チェック（5 分おき）で旧版の配信に切り替わる。
3. 原因のコミットを `git revert` して PR → `main` へ。`main` を force push で巻き戻さない。

### 送信キューへの影響
クラウドモードの未送信の記録は利用者の端末（LocalStorage の `worthit.outbox.v1.<userId>`）にあり、デプロイやロールバックでは消えない。キューの形式（`OutboxOp`）を変える変更は、古い形式も読めるようにしてから出すこと。

### DB（migration）
- migration は `begin; … commit;` で囲んである。途中で失敗すれば何も変わらない。
- 当てた後に戻す場合は、元のポリシー・制約を `supabase/schema.sql` から該当部分だけ再実行する（schema.sql は冪等）。例: A1 を戻す → `drop trigger transactions_guard_update on public.transactions;` と schema.sql の update ポリシー部分を再実行。
- データを壊した場合は §4 のバックアップから復元。

---

## 4. Supabase のバックアップ

- **自動バックアップ**: Supabase のプランによって日次バックアップの有無・保持日数・PITR（任意時点への復元）が違う。Dashboard → Database → Backups で、**いまのプランで何日分あるかを確認しておく**（無料プランでは十分でないことがある）。
- **手動バックアップ（migration の前に必ず）**:
  ```sh
  # 接続文字列は Dashboard → Project Settings → Database（パスワードはその場で入力）
  pg_dump "$SUPABASE_DB_URL" --schema=public --format=custom --file=worthit-$(date +%Y%m%d-%H%M).dump
  ```
  Storage（レシート画像）は pg_dump に入らない。必要なら Dashboard の Storage から、または Supabase CLI / S3 互換 API で `receipts` バケットを別途コピーする。
- バックアップファイルには全利用者の記録が入る。暗号化した場所に置き、リポジトリやクラウドの共有フォルダに置かない。
- **復元の練習**: 年に 1 回、別プロジェクトに `pg_restore` して、アプリから読めるか確かめる。

---

## 5. 鍵のローテーション

### Stripe シークレットキー
1. Stripe → Developers → API keys → **Roll key**（古い鍵の失効までの猶予を選べる。例: 1 時間）。可能なら必要な権限だけの制限付きキー（customers・checkout sessions・billing portal・subscriptions の read）を新しく作る。
2. Vercel の `STRIPE_SECRET_KEY` を新しい値に更新 → **Redeploy**（環境変数は再デプロイで反映）。
3. Checkout と ポータル が開けることを確認してから、古い鍵の猶予が切れるのを待つ。

### Stripe Webhook 署名シークレット
1. Stripe → Webhooks → エンドポイント → **Roll secret**（猶予期間中は新旧どちらの署名も付く）。
2. Vercel の `STRIPE_WEBHOOK_SECRET` を更新 → Redeploy。
3. 「Send test webhook」で 200 を確認。

### Supabase
- `SUPABASE_SERVICE_ROLE_KEY` / anon キー: Dashboard → Project Settings → API（JWT secret の再生成や新しい API キー方式への移行）。**anon キーを変えると、利用者のアプリが新しいビルドを読むまでログインが切れる**ので、Vercel の値を更新して即 Redeploy する。漏えいの疑いがあるときは迷わず変える。
- DB のパスワード: Project Settings → Database → Reset database password。

### Groq / Gemini
各ダッシュボードで新しいキーを作る → Vercel を更新して Redeploy → 古いキーを削除。

### 漏えいが疑われるとき
1. まず該当の鍵を失効（上記）。2. Vercel の Functions ログ、Stripe のイベント、Supabase の Logs で不審な操作を確認。3. 利用者のデータに影響があれば、個人情報保護委員会への報告・本人への通知が必要か判断する（個人情報保護法）。

---

## 6. 障害時の確認順

利用者から「記録が消えた」「保存できない」と言われたら、まず**診断情報**（設定 → アプリについて → 診断情報をコピー）を送ってもらう。`mode`・`sync`・`storage failure`・エラー一覧で、どこを見るべきかが絞れる。

| 順 | 見る場所 | 確認すること |
|---:|---|---|
| 1 | 診断情報 | `mode`（ローカル / クラウド）、`sync: pending=N`（未送信がある）、`storage failure`（端末の容量不足・プライベートブラウズ）、エラーの種類 |
| 2 | Vercel → Deployments | 直前にデプロイがあったか。あればロールバック（§3）を最優先で検討 |
| 3 | <https://status.supabase.com> / <https://status.stripe.com> / <https://www.vercel-status.com> | 外部サービスの障害 |
| 4 | Vercel → Logs（Functions） | `[stripe-webhook…]`・`[checkout…]`・`[ai-coach…]` の `internal_error`。メッセージで DB か外部 API かを判断 |
| 5 | Supabase → Logs（API / Postgres） | 401（JWT）・42501（RLS で拒否）・42P01（テーブルがない = migration 未適用）・5xx |
| 6 | Stripe → Webhooks | 配信の失敗と応答コード。500 が続くなら 4・5 を見る。直したら「Resend」で再送 |

### よくある症状
- **「オフラインです。N 件を送信待ち」が消えない**: 端末がオンラインなのに残るなら、サーバー側（Supabase の障害・JWT 切れ）。再ログインで直ることが多い。未送信分は端末に残っているので、**利用者にアプリのデータ削除やログアウト後の再インストールをさせない**。
- **「サーバーに拒否されたため取り消しました」**: RLS や制約で拒否された（例: 世帯から外された後にその世帯へ記録）。通知の「理由」に Postgres のエラー文が出る。
- **支払ったのに Pro にならない**: Stripe の Webhook 配信を確認。500 なら Vercel ログ。直したら Stripe から Resend。`subscriptions` テーブルの該当行の `status` / `plan` を確認。
- **AI コーチが 502**: Groq / Gemini の障害かキーの失効。片方のキーだけでも動く。

---

## 7. 定期作業

| 頻度 | 作業 |
|---|---|
| 毎週 | Stripe の Webhook 失敗件数、Vercel の Functions エラー件数を見る |
| 毎月 | `npm audit` と依存の更新（PR で CI を通す）。Supabase の使用量（DB サイズ・Storage・MAU）と無料枠の残り |
| 四半期 | バックアップから別プロジェクトへの復元を試す。鍵のローテーション |
| 法令・料金の変更時 | `public/legal/` の改定日と本文、購入画面の表示を更新 |

---

## デモ公開中（Pro 準備中）の状態と、販売を始める手順（2026-11-30 追記）

**いまの状態**
- Pro（月額 ¥480 の予定）は「準備中」。購入ボタンは出ず、`/api/checkout` も 503 を返す（`PRO_SALES_OPEN` が `1` でない限り）。
- CSV インポートは無料。
- 世帯の共有（招待・参加）は、サーバーで Pro と確かめられた人だけ（`api/_pro.ts`）。準備中のあいだは新しい共有が作られない。
- ログアウト時に、端末に残った送信キュー（未送信の記録）を消す。未送信があるときは確認を出す。
- 法務ページは「YukiDev（個人開発）」名義で記入済み。2026-12-11 から端末内だけのデモ版として公開しているため、特商法の表記は外し、プライバシーポリシーと利用規約はデモ版向けに短くした（ログイン・クラウド版の文面は git の履歴にある）。特商法の雛形は `docs/legal-templates/tokushoho.template.html`。
- デモ版（Supabase 未設定）では、AI コーチ・世帯共有・Notion 連携・レシート画像・招待受け取りの入口を出さない（`mode === 'cloud-disabled'`、画像はログイン中だけ）。

**販売を始めるとき**
1. `supabase/migrations/20261130_rls_hardening.sql` を（バックアップのあと）本番に当てる。世帯共有の権限の穴（他人の記録の書き換え、世帯削除で他人の記録が消える、共有していないレシートが見える）がふさがる。**これを当てるまで販売しない。**
2. `docs/legal-templates/tokushoho.template.html` の【要記入】を埋めて `public/legal/tokushoho.html` として置き、設定画面の法務リンクに戻す。プライバシーポリシーと利用規約も、ログイン・決済を含む版に戻す。利用規約 第3条を、料金・自動更新・解約・返金の条文に戻す（雛形は git の履歴 `2b91243` にある）。
3. Vercel の環境変数に `VITE_PRO_SALES_OPEN=1`（画面）と `PRO_SALES_OPEN=1`（API）を両方入れ、`APP_ORIGIN` も設定して再デプロイ。
4. Stripe のテストモードで 購入 → Pro になる → 解約 を一通り試してから、本番の鍵に切り替える。
