import type { Locale } from '../types';

/**
 * フラットな key→翻訳のマップ。
 * 値は ja/en の組。値補間が必要な場合は `{key}` 形式を使い、t(key, { key: value }) で展開。
 */
export interface Strings {
  // App / Header
  appName: string;
  appTagline: string;

  // Screen titles
  screen_statement_title: string;
  screen_statement_subtitle: string;
  screen_advice_title: string;
  screen_advice_subtitle: string;
  screen_result_title: string;
  screen_result_subtitle: string;
  screen_settings_title: string;
  screen_settings_subtitle: string;

  // Bottom nav
  nav_statement: string;
  nav_advice: string;
  nav_result: string;
  nav_settings: string;

  // Statement
  balance: string;
  income: string;
  expense: string;
  net: string;
  satisfaction: string;
  searchPlaceholder: string;
  filter_all: string;
  filter_expense: string;
  filter_income: string;
  filter_unrated: string;
  empty_title: string;
  empty_body: string;
  empty_addBtn: string;
  empty_seedBtn: string;
  noMatch: string;

  // Statement budget card
  budget_setupCta: string;
  budget_setupSubtle: string;
  budget_month: string;
  budget_change: string;
  budget_over: string;
  budget_remaining: string;
  budget_elapsed: string;
  budget_projected: string;

  // Input sheet
  addTitle: string;
  type_expense: string;
  type_income: string;
  amount: string;
  date: string;
  category: string;
  newCategory: string;
  backToPresets: string;
  customCategoryPlaceholder: string;
  memo: string;
  memoOptional: string;
  memoExpensePlaceholder: string;
  memoIncomePlaceholder: string;
  save: string;
  cancel: string;
  close: string;
  delete: string;

  // Advice screen
  recommend_title: string;
  recommend_subtitle: string;
  warning_title: string;
  warning_subtitle: string;
  pie_title: string;
  monthlyTrend_title: string;
  monthlyReview_title: string;
  monthlyReview_topCat: string;
  monthlyReview_addEval: string;
  monthlyReview_high: string;
  monthlyReview_low: string;
  monthlyReview_mid: string;
  rec_emptyGood: string;
  rec_emptyBad: string;
  rec_reasonGood: string;
  rec_reasonBad: string;
  rec_amount: string;
  yourType: string;

  // Result
  conf: string;
  youAre: string;
  outline: string;
  aiCoach: string;
  strengths: string;
  blindspots: string;
  axes_title: string;
  topCategories: string;
  satisfaction_summary: string;
  fulfilled_label: string;
  regret_label: string;
  fulfilled_hint: string;
  regret_hint: string;
  reset_all: string;

  // Settings
  settings_accountTitle: string;
  settings_logout: string;
  settings_logoutPendingConfirm: string;
  settings_loginToSync: string;
  settings_login: string;
  account_signed_in: string;
  account_local: string;
  account_local_body: string;
  account_cloud_disabled: string;
  account_cloud_disabled_body: string;
  account_unauthed: string;
  account_unauthed_body: string;

  settings_budgetTitle: string;
  settings_budgetSubtitle: string;
  settings_budgetCurrent: string;
  settings_budgetResetPreset: string;
  settings_budgetSaved: string;

  settings_customizeTitle: string;
  settings_categoryManage: string;
  settings_categorySubtle: string;
  settings_recurring: string;
  settings_recurringSubtle: string;
  settings_recurringCount: string;

  settings_appearance: string;
  settings_appearance_sub: string;
  theme_light: string;
  theme_light_desc: string;
  theme_dark: string;
  theme_dark_desc: string;
  theme_system: string;
  theme_system_desc: string;

  settings_fontTitle: string;
  settings_fontSubtitle: string;
  font_sm: string;
  font_md: string;
  font_lg: string;
  font_note: string;

  settings_langTitle: string;
  settings_langSubtitle: string;
  lang_ja: string;
  lang_en: string;

  settings_dataTitle: string;
  settings_dataCloud: string;
  settings_dataLocal: string;
  settings_recordCount: string;
  settings_count_unit: string;
  settings_export: string;
  settings_import: string;
  settings_deleteAll: string;
  confirm_deleteAll: string;

  settings_about: string;
  about_body: string;

  // Login
  login_tagline: string;
  feature_statement_t: string;
  feature_statement_b: string;
  feature_rate_t: string;
  feature_rate_b: string;
  feature_ai_t: string;
  feature_ai_b: string;
  feature_sync_t: string;
  feature_sync_b: string;
  login_google: string;
  login_localOnly: string;
  login_footnote_cloud: string;
  login_footnote_local: string;

  // Migration prompt
  mig_title: string;
  mig_body: string;
  mig_records: string;
  mig_expSum: string;
  mig_incSum: string;
  mig_uploadBtn: string;
  mig_dismissBtn: string;

  // Update banner
  update_title: string;
  update_body: string;
  update_button: string;

  // Boot
  booting: string;
  loading: string;

  // Recurring
  recurring_addBtn: string;
  recurring_emptyTitle: string;
  recurring_emptyBody: string;
  recurring_note: string;
  recurring_dayLabel: string;
  recurring_dayHint: string;
  recurring_nextDue: string;
  recurring_pause: string;
  recurring_resume: string;
  recurring_categoryPh: string;
  recurring_memoPh: string;
  recurring_monthly_marker: string;
  recurring_marker_suffix: string;

  // Category manager
  cat_managerTitle: string;
  cat_addNew: string;
  cat_editBtn: string;
  cat_preview: string;
  cat_labelHint: string;
  cat_kindLabel: string;
  cat_kindHint: string;
  cat_emojiLabel: string;
  cat_colorLabel: string;
  cat_preset: string;
  cat_custom: string;
  cat_managerNote: string;

  // Import
  import_title: string;
  import_body: string;
  import_addedCount: string;
  import_dupCount: string;
  import_errCount: string;
  import_previewTitle: string;
  import_btn: string;
  import_btnEmpty: string;
  import_errorsHeader: string;

  // Misc
  income_badge: string;
  thumb_good: string;
  thumb_bad: string;

  // v2: 明細
  nav_label: string;
  unrated_nudge: string;
  unrated_nudge_cta: string;
  onboard_step1_t: string;
  onboard_step1_b: string;
  onboard_step2_t: string;
  onboard_step2_b: string;
  onboard_step3_t: string;
  onboard_step3_b: string;
  row_edit: string;
  satisfaction_meter: string;
  toast_added: string;
  toast_updated: string;
  toast_deleted: string;
  toast_undo: string;

  // v2: 記録シート
  editTitle: string;
  update: string;
  deleteThis: string;
  confirm_deleteOne: string;
  quick_title: string;
  date_today: string;
  date_yesterday: string;
  keepOpen: string;
  saved_inline: string;

  // v2: 月の振り返り
  recap_title: string;
  recap_prev: string;
  recap_next: string;
  recap_good: string;
  recap_bad: string;
  recap_unrated: string;
  recap_count: string;
  recap_satisfaction: string;
  recap_delta_up: string;
  recap_delta_down: string;
  recap_delta_same: string;
  recap_head_empty: string;
  recap_head_unrated: string;
  recap_head_great: string;
  recap_head_mixed: string;
  recap_head_regretful: string;
  recap_regretShare: string;
  recap_best: string;
  recap_regrets: string;
  recap_rateCta: string;

  // v2: 具体的なアドバイス
  advice_keep_title: string;
  advice_keep_sub: string;
  advice_cut_title: string;
  advice_cut_sub: string;
  advice_cut_main: string;
  advice_cut_action: string;
  advice_keep_main: string;
  advice_keep_action: string;
  advice_example: string;
  advice_tentative: string;

  // v2: CSV インポート
  import_format: string;
  import_fmt_worthit: string;
  import_fmt_bank: string;
  import_fmt_card: string;
  import_fmt_moneyforward: string;
  import_fmt_headerless: string;
  import_skipped: string;
  import_guessNote: string;
  import_failed: string;

  // 送信キュー・保存失敗の通知
  sync_offline_pending: string;
  sync_error_pending: string;
  sync_syncing: string;
  sync_retry: string;
  sync_unsaved: string;
  sync_rejected_add: string;
  sync_rejected_update: string;
  sync_rejected_delete: string;
  sync_rejected_deleteAll: string;
  sync_image_failed: string;
  sync_detail: string;
  storage_failed_quota: string;
  storage_failed_unavailable: string;
  dismiss: string;

  // 診断情報・法務リンク・エラー画面
  diag_copy: string;
  diag_copied: string;
  diag_copyFailed: string;
  diag_note: string;
  legal_privacy: string;
  legal_terms: string;
  legal_tokushoho: string;
  crash_title: string;
  crash_body: string;
  crash_reload: string;

  // 購入前の確認・法務リンク
  upgrade_legalNote: string;

  // Pro 販売開始前（準備中）
  pro_comingSoonBadge: string;
  pro_comingSoonCta: string;
  pro_comingSoonNote: string;

  // 直書きだった日本語（購入・設定・移行・画像・読み込みエラー）
  pro_feat_csv: string;
  pro_feat_charts: string;
  pro_feat_pdf: string;
  pro_feat_catBudget: string;
  pro_feat_future: string;
  pro_loginFirst: string;
  pro_upgrade: string;
  pro_isProFeature: string;
  pro_monthlyPlan: string;
  pro_perMonth: string;
  pro_cancelAnytime: string;
  pro_redirecting: string;
  pro_stripeNote: string;
  pro_status_pastDue: string;
  pro_status_trialing: string;
  pro_status_active: string;
  pro_nextRenewal: string;
  pro_manage: string;
  pro_pitch: string;
  pro_learnMore: string;
  set_aiCoachBadge: string;
  set_aiCoachTitle: string;
  set_aiCoachSub: string;
  set_catBudget: string;
  set_countUnit: string;
  set_catBudgetSubPro: string;
  set_catBudgetSubFree: string;
  set_payslip: string;
  set_payslipSub: string;
  set_household: string;
  set_householdSub: string;
  set_notion: string;
  set_notionSub: string;
  set_pdf: string;
  set_pdfGenerating: string;
  pdf_failed: string;
  mig_aria: string;
  img_failed: string;
  img_preview: string;
  img_receipt: string;
  img_view: string;
  load_error_title: string;
  load_error_body: string;

  // Pro の価格表示
  pro_pitchPrice: string;
}

const ja: Strings = {
  appName: 'worthit',
  appTagline: '満足度から未来の買い物を最適化する家計簿',

  screen_statement_title: '明細',
  screen_statement_subtitle: '記録を時系列で振り返る',
  screen_advice_title: 'アドバイス',
  screen_advice_subtitle: '満足度から次の一手を提案',
  screen_result_title: 'パーソナリティ',
  screen_result_subtitle: 'お金が語る、あなたの輪郭',
  screen_settings_title: '設定',
  screen_settings_subtitle: 'アカウントと表示',

  nav_statement: '明細',
  nav_advice: 'アドバイス',
  nav_result: '診断',
  nav_settings: '設定',

  balance: '今月の収支',
  income: '収入',
  expense: '支出',
  net: '差引',
  satisfaction: '満足度',
  searchPlaceholder: 'カテゴリやメモで検索…',
  filter_all: 'すべて',
  filter_expense: '支出のみ',
  filter_income: '収入のみ',
  filter_unrated: '未評価',
  empty_title: 'まずは最初の記録を',
  empty_body:
    '収入や支出を記録すると、ここに利用明細のように並びます。買い物のあとは「買ってよかった👍 / 後悔👎」をワンタップで残せます。',
  empty_addBtn: '+ 記録する',
  empty_seedBtn: 'まずはサンプルデータで試してみる',
  noMatch: '該当する記録がありませんでした。',

  budget_setupCta: '月の予算を設定して進捗を見る',
  budget_setupSubtle: '{month}の支出 {amount}',
  budget_month: '{month} の予算',
  budget_change: '変更',
  budget_over: '予算超過 {amount}',
  budget_remaining: '残り {amount}',
  budget_elapsed: '{elapsed}/{total}日経過',
  budget_projected: '月末予想 {amount}',

  addTitle: '記録を追加',
  type_expense: '💸 支出',
  type_income: '💰 収入',
  amount: '金額',
  date: '日付',
  category: 'カテゴリ',
  newCategory: '+ 新しいカテゴリ',
  backToPresets: 'プリセットに戻る',
  customCategoryPlaceholder: '例：サブスク、旅行、コーヒー…',
  memo: 'メモ',
  memoOptional: '（任意）',
  memoExpensePlaceholder: '例：お気に入りのカフェでランチ',
  memoIncomePlaceholder: '例：5月分の給料',
  save: '記録する',
  cancel: 'キャンセル',
  close: '閉じる',
  delete: '削除',

  recommend_title: 'あなたを幸せにするお金の使い方',
  recommend_subtitle: '満足度の高いカテゴリ',
  warning_title: '注意すべき無駄遣い',
  warning_subtitle: '後悔の声が多いカテゴリ',
  pie_title: '支出の内訳',
  monthlyTrend_title: '過去6ヶ月の推移',
  monthlyReview_title: '{month} の振り返り',
  monthlyReview_topCat: 'この月のいちばんの支出は',
  monthlyReview_addEval: ' 👍👎をつけると、来月の提案がより的確になります。',
  monthlyReview_high: ' 満たされる使い方ができてます！',
  monthlyReview_low: ' 後悔の比重が高め。買う前にひと呼吸を。',
  monthlyReview_mid: ' 評価を増やして傾向を掴みましょう。',
  rec_emptyGood:
    '👍 評価がまだ少ないか、特に目立つカテゴリがありません。記録に「買ってよかった」をつけると、ここに推奨が表示されます。',
  rec_emptyBad: '👎 評価された支出のうち、後悔がついたカテゴリはまだありません。',
  rec_reasonGood: '満足度 {pct}% — 自分を幸せにする支出として続ける価値があります。',
  rec_reasonBad: '後悔率 {pct}% — 次に手が伸びたら、買う前にひと呼吸。',
  rec_amount: '記録合計 {amount}',
  yourType: 'あなたの性格タイプ',

  conf: 'CONF',
  youAre: 'YOU ARE',
  outline: 'あなたの輪郭',
  aiCoach: 'AI Coach',
  strengths: '得意なこと',
  blindspots: '気にすべきこと',
  axes_title: '性格軸スコア',
  topCategories: '支出のトップ3',
  satisfaction_summary: '満足度サマリー',
  fulfilled_label: '満たされ度',
  regret_label: '後悔率',
  fulfilled_hint: '評価のうち good の割合',
  regret_hint: '評価のうち bad の割合',
  reset_all: '記録をリセットして最初から',

  settings_accountTitle: 'アカウント',
  settings_logout: 'ログアウト',
  settings_logoutPendingConfirm: 'まだクラウドに送れていない記録の操作が {n} 件あります。ログアウトすると、ほかの人に見られないよう端末から消します（送られません）。オンラインに戻ってから送るなら「キャンセル」を押してください。ログアウトしますか？',
  settings_loginToSync: 'Googleでログインしてクラウド同期',
  settings_login: 'ログイン',
  account_signed_in: 'ログイン中',
  account_local: 'ローカルモード',
  account_local_body: 'この端末のブラウザのみに保存されています',
  account_cloud_disabled: 'デモ版：この端末に保存',
  account_cloud_disabled_body:
    'いまはログインとクラウド同期をお休みしています。記録はこの端末のブラウザにだけ保存され、外には送られません。「CSVでエクスポート」でバックアップできます。',
  account_unauthed: '未ログイン',
  account_unauthed_body: 'Google でログインすると複数端末で同期できます',

  settings_budgetTitle: '月の予算',
  settings_budgetSubtitle: '目安を決めると進捗バーで超過を予測します',
  settings_budgetCurrent: '現在: {amount} / 月',
  settings_budgetResetPreset: '予算なしに戻す',
  settings_budgetSaved: '保存しました',

  settings_customizeTitle: 'カスタマイズ',
  settings_categoryManage: 'カテゴリを管理',
  settings_categorySubtle: '絵文字・色・名前を自分仕様に',
  settings_recurring: '定期取引',
  settings_recurringSubtle: '家賃やサブスクを毎月自動で記録',
  settings_recurringCount: '{count}件',

  settings_appearance: '外観',
  settings_appearance_sub: 'ライト/ダーク/システムから選べます',
  theme_light: 'ライト',
  theme_light_desc: '常に明るい配色',
  theme_dark: 'ダーク',
  theme_dark_desc: '夜に優しい配色',
  theme_system: 'システム',
  theme_system_desc: 'OSの設定に合わせる',

  settings_fontTitle: '文字サイズ',
  settings_fontSubtitle: '読みやすい大きさを選べます',
  font_sm: '小',
  font_md: '中',
  font_lg: '大',
  font_note: '選んだサイズは即座に反映され、次回開いたときも保持されます。',

  settings_langTitle: '言語',
  settings_langSubtitle: 'インターフェースの言語を切り替えます',
  lang_ja: '日本語',
  lang_en: 'English',

  settings_dataTitle: 'データ',
  settings_dataCloud: 'クラウド (Supabase) に保存されています',
  settings_dataLocal: 'このブラウザ内に保存されています',
  settings_recordCount: '記録件数',
  settings_count_unit: '件',
  settings_export: 'CSVでエクスポート',
  settings_import: 'CSVをインポート',
  settings_deleteAll: 'すべての記録を削除',
  confirm_deleteAll: '記録をすべて削除します。よろしいですか？',

  settings_about: 'アプリについて',
  about_body:
    '「過去の支出に対する満足度」をもとに{strong}。👍👎をつけるほど推奨と警告の精度が上がります。',

  login_tagline: '満足度から未来の買い物を最適化する家計簿',
  feature_statement_t: '銀行明細風の記録',
  feature_statement_b: '収入も支出も時系列でひと目に。',
  feature_rate_t: '満足度ワンタップ',
  feature_rate_b: '買ったあとに「よかった/後悔」を残すだけ。',
  feature_ai_t: 'AIアドバイス',
  feature_ai_b: '続けるべき支出と、控えるべき支出を提案。',
  feature_sync_t: 'どの端末でも同期',
  feature_sync_b: 'ログインすればPCとスマホで同じデータを使えます。',
  login_google: 'Google でログイン',
  login_localOnly: 'ログインせずローカルで使う',
  login_footnote_cloud:
    'ログインするとSupabaseの安全なデータベースに記録が保存されます。',
  login_footnote_local: 'ローカルモードはこの端末のブラウザに保存します。',

  mig_title: 'ローカルの記録をクラウドにアップロードしますか？',
  mig_body:
    'この端末にある記録を、ログイン中のアカウントに紐づけて Supabase に保存します。完了後はすべての端末で同じデータを使えるようになります。',
  mig_records: '記録件数',
  mig_expSum: '支出合計',
  mig_incSum: '収入合計',
  mig_uploadBtn: 'アップロードする',
  mig_dismissBtn: 'アップロードせずにクラウドの状態で続ける（この端末の記録は消えません）',

  update_title: '新しいバージョンがあります',
  update_body: 'タップで最新を読み込みます',
  update_button: '更新する',

  booting: 'worthit を起動中…',
  loading: '読み込み中…',

  recurring_addBtn: '定期取引を追加',
  recurring_emptyTitle: '定期取引が登録されていません',
  recurring_emptyBody:
    '家賃・サブスクなど、毎月発生する取引を登録すると自動で明細に追加されるようになります。',
  recurring_note:
    '毎月の家賃やサブスクをここに登録しておくと、指定日が来た時に自動で記録されます。アプリを開いた時にチェックして反映するので、起動が無い月は自動挿入されません（最大3か月分まで遡って補完）。',
  recurring_dayLabel: '毎月の発生日',
  recurring_dayHint: '月末に存在しない日（例：2月30日）はその月の最終日に丸めて記録します。',
  recurring_nextDue: '次回: {date}',
  recurring_pause: '停止',
  recurring_resume: '再開',
  recurring_categoryPh: '例：家賃、Netflix',
  recurring_memoPh: '例：5月分の家賃',
  recurring_monthly_marker: '毎月{day}日',
  recurring_marker_suffix: '（定期）',

  cat_managerTitle: 'カテゴリの管理',
  cat_addNew: '新しいカテゴリを追加',
  cat_editBtn: '編集',
  cat_preview: 'プレビュー',
  cat_labelHint: 'ラベル',
  cat_kindLabel: '種別',
  cat_kindHint: '（性格診断ロジックに影響）',
  cat_emojiLabel: '絵文字',
  cat_colorLabel: 'カラー',
  cat_preset: 'プリセット',
  cat_custom: 'カスタム',
  cat_managerNote:
    'プリセットを編集すると、同じラベルで色や絵文字が上書きされます。削除はカスタムカテゴリのみ可能です。',

  import_title: 'CSVをインポートしますか？',
  import_body:
    '以下の件数を既存の記録に追加します。重複する記録（日付・金額・カテゴリ・メモが完全一致）は自動でスキップします。',
  import_addedCount: '追加件数',
  import_dupCount: '重複スキップ',
  import_errCount: 'エラー行',
  import_previewTitle: 'プレビュー (最初の{n}件)',
  import_btn: '{n}件を追加',
  import_btnEmpty: '追加できる行がありません',
  import_errorsHeader: '読み取れなかった行',

  income_badge: '収入',
  thumb_good: '買ってよかった',
  thumb_bad: '買わなきゃよかった',

  nav_label: 'メインメニュー',
  unrated_nudge: '未評価の支出が{n}件あります',
  unrated_nudge_cta: '👍👎をつける',
  onboard_step1_t: '使ったら記録',
  onboard_step1_b: '金額とカテゴリだけ。10秒で終わります。',
  onboard_step2_t: 'あとで 👍 か 👎',
  onboard_step2_b: '買ってよかったかどうかを、ワンタップで残します。',
  onboard_step3_t: '月末に振り返り',
  onboard_step3_b: '続けたい出費と、後悔しがちな出費が金額でわかります。',
  row_edit: '{label}を編集',
  satisfaction_meter: '👍 {good}件・未評価 {neutral}件・👎 {bad}件',
  toast_added: '記録しました',
  toast_updated: '更新しました',
  toast_deleted: '削除しました',
  toast_undo: '取り消す',

  editTitle: '記録を編集',
  update: '更新する',
  deleteThis: 'この記録を削除',
  confirm_deleteOne: 'この記録を削除しますか？',
  quick_title: 'いつもの',
  date_today: '今日',
  date_yesterday: '昨日',
  keepOpen: '続けて記録する',
  saved_inline: '記録しました。続けてどうぞ。',

  recap_title: '{month}の振り返り',
  recap_prev: '前の月',
  recap_next: '次の月',
  recap_good: '買ってよかった',
  recap_bad: '後悔',
  recap_unrated: '未評価',
  recap_count: '{n}件',
  recap_satisfaction: '満足度 {pct}%',
  recap_delta_up: '先月より +{n}pt',
  recap_delta_down: '先月より −{n}pt',
  recap_delta_same: '先月と同じ',
  recap_head_empty: 'この月の支出はまだありません。',
  recap_head_unrated:
    'まだ評価がありません。👍👎をつけると、ここにこの月の傾向が出ます。',
  recap_head_great: '使ったお金の多くが満足につながっています。',
  recap_head_mixed: '満足と後悔が入り混じった月です。後悔の中身を見てみましょう。',
  recap_head_regretful: '後悔のほうが多い月でした。下の買い物が見直しの候補です。',
  recap_regretShare: '支出の{pct}%（{amount}）が後悔に回りました。',
  recap_best: '買ってよかったもの',
  recap_regrets: '後悔した買い物',
  recap_rateCta: '未評価の{n}件に 👍👎 をつける',

  advice_keep_title: '続けてよい支出',
  advice_keep_sub: '👍 が多いカテゴリ（直近90日）',
  advice_cut_title: '見直したい支出',
  advice_cut_sub: '👎 が多いカテゴリ（直近90日）',
  advice_cut_main:
    '評価した{rated}回のうち{bad}回が 👎。後悔した額は合計{amount}、1回あたり約{per}です。',
  advice_cut_action:
    '次の1か月、{category}を1回だけ見送ると約{per}。毎月続ければ1年で約{yearly}が残ります。',
  advice_keep_main:
    '評価した{rated}回のうち{good}回が 👍。満足した額は合計{amount}、1回あたり約{per}です。',
  advice_keep_action:
    'ここは削らなくて大丈夫です。節約するなら、{category}より先に「見直したい支出」から。',
  advice_example: 'いちばん大きかったのは「{memo}」。',
  advice_tentative:
    'まだ評価が{rated}件なので参考程度に。あと{more}件つけると傾向がはっきりします。',

  import_format: '読み取った形式: {format}（{encoding}）',
  import_fmt_worthit: 'worthit のエクスポート',
  import_fmt_bank: '銀行の入出金明細',
  import_fmt_card: 'クレジットカード明細',
  import_fmt_moneyforward: 'マネーフォワード ME',
  import_fmt_headerless: 'カード明細（見出し行なし）',
  import_skipped: '対象外（振替・合計行など）',
  import_guessNote:
    'カテゴリは店名から推測しています。「未分類」になった記録は、取り込んだあとでタップして直せます。',
  import_failed: 'CSVを読み取れませんでした: {reason}',

  // 送信キュー・保存失敗の通知
  sync_offline_pending: 'オフラインです。{n} 件を送信待ち。接続が戻ると自動で送ります。',
  sync_error_pending: '{n} 件をまだクラウドに送れていません。自動で再送します。',
  sync_syncing: '送信中…（{n} 件）',
  sync_retry: '今すぐ再送',
  sync_unsaved: '送信待ちの記録をこの端末に保存できていません。アプリを閉じる前に接続を確認してください。',
  sync_rejected_add: '「{label}」をクラウドに保存できなかったため、記録を取り消しました。お手数ですが入力し直してください。',
  sync_rejected_update: '「{label}」の変更を保存できなかったため、元に戻しました。',
  sync_rejected_delete: '「{label}」を削除できなかったため、元に戻しました。',
  sync_rejected_deleteAll: '全削除を完了できませんでした。最新の状態を読み込み直します。',
  sync_image_failed: '「{label}」のレシート画像を送れませんでした。記録そのものは保存されています。',
  sync_detail: '理由',
  storage_failed_quota: '端末の保存容量がいっぱいで、記録を保存できませんでした。設定の「CSVエクスポート」でバックアップし、不要なデータを消してください。',
  storage_failed_unavailable: 'この端末に記録を保存できません（プライベートブラウズ、またはサイトデータのブロック）。アプリを閉じると記録が消えます。',
  dismiss: '閉じる',

  // 診断情報・法務リンク・エラー画面
  diag_copy: '不具合報告用の診断情報をコピー',
  diag_copied: 'コピーしました。不具合報告に貼り付けてください。',
  diag_copyFailed: 'コピーできませんでした。下の内容を選択してコピーしてください。',
  diag_note: '端末の種類・エラーの種類と発生場所だけを含みます。記録の中身・メールアドレス・ユーザーIDは含みません。送信はされません。',
  legal_privacy: 'プライバシーポリシー',
  legal_terms: '利用規約',
  legal_tokushoho: '特定商取引法に基づく表記',
  crash_title: '問題が発生しました',
  crash_body: '画面を表示できませんでした。記録は端末またはクラウドに残っています。再読み込みしても直らない場合は、診断情報をコピーして報告してください。',
  crash_reload: '再読み込み',

  // 購入前の確認・法務リンク
  upgrade_legalNote: '月額の自動更新です。購入すると {terms} に同意したものとみなします。料金・解約・返金は {tokushoho} をご確認ください。',

  pro_comingSoonBadge: '準備中',
  pro_comingSoonCta: 'Pro は準備中です',
  pro_comingSoonNote: 'いまはデモ公開中のため、Pro の購入はまだできません。料金は月額 ¥480 の予定です。無料の機能はすべてそのまま使えます。',

  // 直書きだった日本語（購入・設定・移行・画像・読み込みエラー）
  pro_feat_csv: '📥 CSVインポート',
  pro_feat_charts: '📊 年間チャート + カスタム期間',
  pro_feat_pdf: '📄 PDFレポート',
  pro_feat_catBudget: '💰 カテゴリ別予算',
  pro_feat_future: '🎯 これからの新機能',
  pro_loginFirst: 'Pro プランにアップグレードするにはまず Google でログインしてください。',
  pro_upgrade: 'Pro にアップグレード',
  pro_isProFeature: 'は Pro 機能です',
  pro_monthlyPlan: '月額プラン',
  pro_perMonth: '/ 月',
  pro_cancelAnytime: 'いつでもキャンセル可能。次の請求日まで Pro 機能を使えます。',
  pro_redirecting: 'Stripe へ移動中…',
  pro_stripeNote: '決済は Stripe を経由します。クレジットカード情報を worthit が保持することはありません。',
  pro_status_pastDue: '⚠️ お支払いが滞っています',
  pro_status_trialing: 'トライアル中',
  pro_status_active: 'アクティブ',
  pro_nextRenewal: '次回更新: {date}',
  pro_manage: '購読を管理 (Stripe)',
  pro_pitch: '年間チャート・カテゴリ別予算・PDFレポート（準備中）。',
  pro_learnMore: '詳しく見る',
  set_aiCoachBadge: 'NEW · 無料3回/月',
  set_aiCoachTitle: 'AI パーソナル FP',
  set_aiCoachSub: 'あなたの支出傾向と満足度から、優しくアドバイス',
  set_catBudget: 'カテゴリ別予算',
  set_countUnit: '{n}件',
  set_catBudgetSubPro: '外食・趣味など、カテゴリごとに月の上限を設定',
  set_catBudgetSubFree: 'カテゴリごとに上限を設定 (Pro 限定)',
  set_payslip: '給与明細チェック',
  set_payslipSub: '明細の数字を公開の料率と突き合わせる（端末内で計算・保存なし）',
  set_household: '家族グループ',
  set_householdSub: '家族や同居人とトランザクションを共有',
  set_notion: 'Notion 自動同期',
  set_notionSub: '記録を Notion データベースにも自動保存',
  set_pdf: 'PDFレポートをダウンロード',
  set_pdfGenerating: 'PDF生成中…',
  pdf_failed: 'PDF 生成に失敗しました: {msg}',
  mig_aria: 'ローカルデータの移行',
  img_failed: '画像を読み込めませんでした',
  img_preview: '画像プレビュー',
  img_receipt: 'レシート',
  img_view: 'レシート画像を見る',
  load_error_title: '⚠️ クラウドから記録を読み込めませんでした',
  load_error_body: '通信状況を確認してください。接続が戻ると自動で読み直します。この端末で送信待ちの記録は残っています。',

  // Pro の価格表示
  pro_pitchPrice: '月額 {price} の予定です（いまは準備中で購入できません）。',
};

const en: Strings = {
  appName: 'worthit',
  appTagline: 'A budget that learns from your satisfaction',

  screen_statement_title: 'Statement',
  screen_statement_subtitle: 'Your records, in order',
  screen_advice_title: 'Advice',
  screen_advice_subtitle: 'Your next move, by satisfaction',
  screen_result_title: 'Personality',
  screen_result_subtitle: 'What your money says about you',
  screen_settings_title: 'Settings',
  screen_settings_subtitle: 'Account & display',

  nav_statement: 'Records',
  nav_advice: 'Advice',
  nav_result: 'Type',
  nav_settings: 'Settings',

  balance: 'This month',
  income: 'Income',
  expense: 'Expense',
  net: 'Net',
  satisfaction: 'Satisfaction',
  searchPlaceholder: 'Search categories or memos…',
  filter_all: 'All',
  filter_expense: 'Expenses',
  filter_income: 'Income',
  filter_unrated: 'Unrated',
  empty_title: 'Start with one entry',
  empty_body:
    'Once you log income or expenses, they appear here like a bank statement. After a purchase, leave a 👍 or 👎 in a single tap.',
  empty_addBtn: '+ Add entry',
  empty_seedBtn: 'Try with sample data first',
  noMatch: 'No records matched.',

  budget_setupCta: 'Set a monthly budget to track progress',
  budget_setupSubtle: '{month} spend {amount}',
  budget_month: 'Budget for {month}',
  budget_change: 'Edit',
  budget_over: 'Over by {amount}',
  budget_remaining: '{amount} left',
  budget_elapsed: 'Day {elapsed} / {total}',
  budget_projected: 'Projected {amount}',

  addTitle: 'Add entry',
  type_expense: '💸 Expense',
  type_income: '💰 Income',
  amount: 'Amount',
  date: 'Date',
  category: 'Category',
  newCategory: '+ New category',
  backToPresets: 'Back to presets',
  customCategoryPlaceholder: 'e.g. Subscription, Trip, Coffee…',
  memo: 'Memo',
  memoOptional: '(optional)',
  memoExpensePlaceholder: 'e.g. Lunch at my usual cafe',
  memoIncomePlaceholder: 'e.g. May payroll',
  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  delete: 'Delete',

  recommend_title: 'Spending that makes you happy',
  recommend_subtitle: 'Categories with high satisfaction',
  warning_title: 'Watch out for waste',
  warning_subtitle: 'Categories with frequent regret',
  pie_title: 'Expense breakdown',
  monthlyTrend_title: 'Last 6 months',
  monthlyReview_title: '{month} in review',
  monthlyReview_topCat: 'Your biggest spend this month was',
  monthlyReview_addEval:
    ' Add 👍👎 ratings to make next month\'s advice sharper.',
  monthlyReview_high: ' Spending that lands well — keep it up!',
  monthlyReview_low: ' Lots of regret. Try pausing before the next buy.',
  monthlyReview_mid: ' Add more ratings to surface the pattern.',
  rec_emptyGood:
    "👍 Not enough ratings yet, or no standout categories. Tap 'good' on purchases you valued, and they'll appear here.",
  rec_emptyBad: '👎 No categories with regret yet.',
  rec_reasonGood: 'Satisfaction {pct}% — worth keeping in your routine.',
  rec_reasonBad: 'Regret {pct}% — pause for a breath before the next one.',
  rec_amount: 'Total recorded {amount}',
  yourType: 'Your type',

  conf: 'CONF',
  youAre: 'YOU ARE',
  outline: 'Your outline',
  aiCoach: 'AI Coach',
  strengths: 'Strengths',
  blindspots: 'Blind spots',
  axes_title: 'Personality axes',
  topCategories: 'Top 3 categories',
  satisfaction_summary: 'Satisfaction summary',
  fulfilled_label: 'Fulfilled',
  regret_label: 'Regret',
  fulfilled_hint: 'good / (good + bad)',
  regret_hint: 'bad / (good + bad)',
  reset_all: 'Reset all records',

  settings_accountTitle: 'Account',
  settings_logout: 'Sign out',
  settings_logoutPendingConfirm: '{n} change(s) to your records have not reached the cloud yet. Signing out removes them from this device so nobody else can see them (they will not be sent). Press Cancel to send them once you are back online. Sign out?',
  settings_loginToSync: 'Sign in with Google to sync',
  settings_login: 'Sign in',
  account_signed_in: 'Signed in',
  account_local: 'Local mode',
  account_local_body: 'Records are kept only on this device.',
  account_cloud_disabled: 'Demo: saved on this device',
  account_cloud_disabled_body:
    'Sign-in and cloud sync are paused for now. Your records stay in this browser only and are never sent anywhere. Use “Export CSV” to back them up.',
  account_unauthed: 'Signed out',
  account_unauthed_body: 'Sign in with Google to sync across devices.',

  settings_budgetTitle: 'Monthly budget',
  settings_budgetSubtitle:
    'Set a target and the progress bar will project overrun.',
  settings_budgetCurrent: 'Current: {amount} / month',
  settings_budgetResetPreset: 'Clear budget',
  settings_budgetSaved: 'Saved',

  settings_customizeTitle: 'Customize',
  settings_categoryManage: 'Manage categories',
  settings_categorySubtle: 'Emojis, colors, and names — your way',
  settings_recurring: 'Recurring',
  settings_recurringSubtle: 'Auto-log rent and subscriptions',
  settings_recurringCount: '{count} items',

  settings_appearance: 'Appearance',
  settings_appearance_sub: 'Light, dark, or system',
  theme_light: 'Light',
  theme_light_desc: 'Always bright',
  theme_dark: 'Dark',
  theme_dark_desc: 'Easy on the eyes at night',
  theme_system: 'System',
  theme_system_desc: 'Follow OS setting',

  settings_fontTitle: 'Font size',
  settings_fontSubtitle: 'Pick a comfortable size',
  font_sm: 'Small',
  font_md: 'Medium',
  font_lg: 'Large',
  font_note: 'Size applies instantly and is remembered next time.',

  settings_langTitle: 'Language',
  settings_langSubtitle: 'Switch the interface language',
  lang_ja: '日本語',
  lang_en: 'English',

  settings_dataTitle: 'Data',
  settings_dataCloud: 'Synced to Supabase cloud',
  settings_dataLocal: 'Stored in this browser only',
  settings_recordCount: 'Records',
  settings_count_unit: 'entries',
  settings_export: 'Export as CSV',
  settings_import: 'Import CSV',
  settings_deleteAll: 'Delete all records',
  confirm_deleteAll: 'Delete all records? This cannot be undone.',

  settings_about: 'About',
  about_body:
    'Built around "how satisfied you were with each purchase" — {strong}. The more 👍👎 you leave, the sharper the recommendations.',

  login_tagline: 'Optimise tomorrow\'s spending from yesterday\'s satisfaction',
  feature_statement_t: 'Bank-statement view',
  feature_statement_b: 'Income and expenses, in order at a glance.',
  feature_rate_t: 'One-tap satisfaction',
  feature_rate_b: 'After buying, just leave a 👍 or 👎.',
  feature_ai_t: 'AI-style advice',
  feature_ai_b: 'See what to keep doing — and what to ease off.',
  feature_sync_t: 'Sync across devices',
  feature_sync_b: 'Sign in and use the same data on phone and laptop.',
  login_google: 'Continue with Google',
  login_localOnly: 'Use without an account',
  login_footnote_cloud:
    'Signed-in data is stored securely in Supabase.',
  login_footnote_local: 'Local mode keeps data in this browser only.',

  mig_title: 'Upload local records to the cloud?',
  mig_body:
    'Records on this device will be linked to your signed-in account in Supabase. Once uploaded, you can use the same data on every device.',
  mig_records: 'Records',
  mig_expSum: 'Total expense',
  mig_incSum: 'Total income',
  mig_uploadBtn: 'Upload',
  mig_dismissBtn: "Continue with cloud data (this device's records are kept)",

  update_title: 'New version available',
  update_body: 'Tap to reload',
  update_button: 'Update',

  booting: 'Starting worthit…',
  loading: 'Loading…',

  recurring_addBtn: 'Add recurring',
  recurring_emptyTitle: 'No recurring entries yet',
  recurring_emptyBody:
    'Add monthly entries like rent or subscriptions and they will be logged automatically.',
  recurring_note:
    'Register monthly rent or subscriptions here and they\'ll be logged on the chosen day. Auto-logging checks when you open the app (it can catch up the last 3 months if you were away).',
  recurring_dayLabel: 'Day of month',
  recurring_dayHint:
    'Days that don\'t exist in a month (e.g. Feb 30) are rounded down to that month\'s last day.',
  recurring_nextDue: 'Next: {date}',
  recurring_pause: 'Pause',
  recurring_resume: 'Resume',
  recurring_categoryPh: 'e.g. Rent, Netflix',
  recurring_memoPh: 'e.g. May rent',
  recurring_monthly_marker: 'Every {day}th',
  recurring_marker_suffix: ' (recurring)',

  cat_managerTitle: 'Manage categories',
  cat_addNew: 'Add a category',
  cat_editBtn: 'Edit',
  cat_preview: 'Preview',
  cat_labelHint: 'Label',
  cat_kindLabel: 'Kind',
  cat_kindHint: '(affects personality scoring)',
  cat_emojiLabel: 'Emoji',
  cat_colorLabel: 'Color',
  cat_preset: 'Preset',
  cat_custom: 'Custom',
  cat_managerNote:
    'Editing a preset overrides its color or emoji for the same label. Only custom categories can be deleted.',

  import_title: 'Import CSV?',
  import_body:
    'Rows below will be added to your existing records. Exact duplicates (date + amount + category + memo) are skipped automatically.',
  import_addedCount: 'New rows',
  import_dupCount: 'Duplicates skipped',
  import_errCount: 'Errors',
  import_previewTitle: 'Preview (first {n})',
  import_btn: 'Add {n} rows',
  import_btnEmpty: 'No rows to add',
  import_errorsHeader: 'Skipped rows',

  income_badge: 'income',
  thumb_good: 'I am glad I bought this',
  thumb_bad: 'I wish I had not',

  nav_label: 'Main menu',
  unrated_nudge: '{n} expenses are not rated yet',
  unrated_nudge_cta: 'Rate them',
  onboard_step1_t: 'Log it when you spend',
  onboard_step1_b: 'Just an amount and a category. Ten seconds.',
  onboard_step2_t: 'Rate it later: 👍 or 👎',
  onboard_step2_b: 'One tap to say whether it was worth it.',
  onboard_step3_t: 'Review at month end',
  onboard_step3_b: 'See, in yen, what to keep and what you tend to regret.',
  row_edit: 'Edit {label}',
  satisfaction_meter: '👍 {good} · unrated {neutral} · 👎 {bad}',
  toast_added: 'Saved',
  toast_updated: 'Updated',
  toast_deleted: 'Deleted',
  toast_undo: 'Undo',

  editTitle: 'Edit entry',
  update: 'Update',
  deleteThis: 'Delete this entry',
  confirm_deleteOne: 'Delete this entry?',
  quick_title: 'Your usuals',
  date_today: 'Today',
  date_yesterday: 'Yesterday',
  keepOpen: 'Keep adding',
  saved_inline: 'Saved. Add the next one.',

  recap_title: '{month} recap',
  recap_prev: 'Previous month',
  recap_next: 'Next month',
  recap_good: 'Worth it',
  recap_bad: 'Regret',
  recap_unrated: 'Unrated',
  recap_count: '{n}',
  recap_satisfaction: 'Satisfaction {pct}%',
  recap_delta_up: '+{n} pt vs last month',
  recap_delta_down: '−{n} pt vs last month',
  recap_delta_same: 'Same as last month',
  recap_head_empty: 'No expenses in this month yet.',
  recap_head_unrated:
    'Nothing rated yet. Add 👍👎 and this month’s pattern will show up here.',
  recap_head_great: 'Most of what you spent turned into satisfaction.',
  recap_head_mixed: 'A mix of good buys and regrets. Take a look at the regrets.',
  recap_head_regretful:
    'More regret than satisfaction this month. The purchases below are the ones to rethink.',
  recap_regretShare: '{pct}% of your spending ({amount}) went to regrets.',
  recap_best: 'Glad I bought',
  recap_regrets: 'Regrets',
  recap_rateCta: 'Rate the {n} unrated expenses',

  advice_keep_title: 'Keep doing this',
  advice_keep_sub: 'Categories with mostly 👍 (last 90 days)',
  advice_cut_title: 'Worth rethinking',
  advice_cut_sub: 'Categories with mostly 👎 (last 90 days)',
  advice_cut_main:
    '{bad} of {rated} rated purchases were 👎. That is {amount} in regrets, about {per} each.',
  advice_cut_action:
    'Skip {category} once next month and you keep about {per}. Do that every month and it is about {yearly} a year.',
  advice_keep_main:
    '{good} of {rated} rated purchases were 👍. That is {amount} well spent, about {per} each.',
  advice_keep_action:
    'No need to cut here. If you want to save, start with “Worth rethinking” before {category}.',
  advice_example: 'The biggest one was “{memo}”.',
  advice_tentative:
    'Only {rated} rated so far, so treat this as a hint. {more} more and the pattern gets clearer.',

  import_format: 'Detected format: {format} ({encoding})',
  import_fmt_worthit: 'worthit export',
  import_fmt_bank: 'Bank statement',
  import_fmt_card: 'Credit card statement',
  import_fmt_moneyforward: 'Money Forward ME',
  import_fmt_headerless: 'Card statement (no header row)',
  import_skipped: 'Skipped (transfers, totals, etc.)',
  import_guessNote:
    'Categories are guessed from the shop name. Tap an “未分類” entry after importing to fix it.',
  import_failed: 'Could not read the CSV: {reason}',

  // 送信キュー・保存失敗の通知
  sync_offline_pending: 'You\'re offline. {n} change(s) waiting — they\'ll sync when you reconnect.',
  sync_error_pending: '{n} change(s) not synced yet. Retrying automatically.',
  sync_syncing: 'Syncing… ({n})',
  sync_retry: 'Retry now',
  sync_unsaved: 'Pending changes could not be saved on this device. Reconnect before closing the app.',
  sync_rejected_add: '"{label}" was rejected by the server, so it was removed. Please enter it again.',
  sync_rejected_update: 'Couldn\'t save changes to "{label}", so they were reverted.',
  sync_rejected_delete: 'Couldn\'t delete "{label}", so it was restored.',
  sync_rejected_deleteAll: 'Couldn\'t delete all records. Reloading the latest data.',
  sync_image_failed: 'Couldn\'t upload the receipt for "{label}". The record itself is saved.',
  sync_detail: 'Reason',
  storage_failed_quota: 'This device is out of storage, so your records couldn\'t be saved. Export a CSV backup from Settings and free up space.',
  storage_failed_unavailable: 'Records can\'t be saved on this device (private browsing or blocked site data). They\'ll be lost when you close the app.',
  dismiss: 'Dismiss',

  // 診断情報・法務リンク・エラー画面
  diag_copy: 'Copy diagnostics for a bug report',
  diag_copied: 'Copied. Paste it into your bug report.',
  diag_copyFailed: 'Couldn\'t copy. Select the text below and copy it.',
  diag_note: 'Includes only device info and error types/locations. No records, email address or user ID. Nothing is sent.',
  legal_privacy: 'Privacy Policy',
  legal_terms: 'Terms of Service',
  legal_tokushoho: 'Legal Notice (Specified Commercial Transactions Act)',
  crash_title: 'Something went wrong',
  crash_body: 'The screen couldn\'t be shown. Your records are still saved. If reloading doesn\'t help, copy the diagnostics and report the issue.',
  crash_reload: 'Reload',

  // 購入前の確認・法務リンク
  upgrade_legalNote: 'This is a monthly auto-renewing subscription. By purchasing you agree to the {terms}. See the {tokushoho} for price, cancellation and refunds.',

  pro_comingSoonBadge: 'Coming soon',
  pro_comingSoonCta: 'Pro is coming soon',
  pro_comingSoonNote: 'This is a public demo, so Pro can’t be purchased yet. The planned price is ¥480/month. All free features work as usual.',

  // 直書きだった日本語（購入・設定・移行・画像・読み込みエラー）
  pro_feat_csv: '📥 CSV import',
  pro_feat_charts: '📊 Yearly charts + custom ranges',
  pro_feat_pdf: '📄 PDF reports',
  pro_feat_catBudget: '💰 Per-category budgets',
  pro_feat_future: '🎯 Upcoming features',
  pro_loginFirst: 'Please sign in with Google before upgrading to Pro.',
  pro_upgrade: 'Upgrade to Pro',
  pro_isProFeature: 'is a Pro feature',
  pro_monthlyPlan: 'Monthly plan',
  pro_perMonth: '/ month',
  pro_cancelAnytime: 'Cancel anytime. Pro stays active until the next billing date.',
  pro_redirecting: 'Redirecting to Stripe…',
  pro_stripeNote: 'Payments are processed by Stripe. worthit never stores your card details.',
  pro_status_pastDue: '⚠️ Payment overdue',
  pro_status_trialing: 'Trial',
  pro_status_active: 'Active',
  pro_nextRenewal: 'Renews on {date}',
  pro_manage: 'Manage subscription (Stripe)',
  pro_pitch: 'Yearly charts, per-category budgets and PDF reports (coming soon).',
  pro_learnMore: 'Learn more',
  set_aiCoachBadge: 'NEW · 3 free/month',
  set_aiCoachTitle: 'AI money coach',
  set_aiCoachSub: 'Gentle advice based on your spending and satisfaction',
  set_catBudget: 'Per-category budgets',
  set_countUnit: '{n}',
  set_catBudgetSubPro: 'Set a monthly limit per category, e.g. dining or hobbies',
  set_catBudgetSubFree: 'Set limits per category (Pro)',
  set_payslip: 'Payslip check',
  set_payslipSub: 'Compare your payslip with published rates (calculated on device, nothing saved)',
  set_household: 'Family group',
  set_householdSub: 'Share records with family or housemates',
  set_notion: 'Notion auto-sync',
  set_notionSub: 'Also save records to a Notion database',
  set_pdf: 'Download PDF report',
  set_pdfGenerating: 'Generating PDF…',
  pdf_failed: 'Couldn\'t create the PDF: {msg}',
  mig_aria: 'Move local data',
  img_failed: 'Couldn\'t load the image',
  img_preview: 'Image preview',
  img_receipt: 'Receipt',
  img_view: 'View receipt',
  load_error_title: '⚠️ Couldn\'t load records from the cloud',
  load_error_body: 'Check your connection — we\'ll reload automatically when you\'re back online. Pending records on this device are kept.',

  // Pro の価格表示
  pro_pitchPrice: 'Planned at {price}/month (coming soon, not on sale yet).',
};

export const TRANSLATIONS: Record<Locale, Strings> = { ja, en };

/** `{key}` を置換した上で文字列を返す。 */
export function format(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`,
  );
}
