import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { StatementScreen } from './components/StatementScreen';
import { InputSheet } from './components/InputSheet';
import { LoginScreen } from './components/LoginScreen';
import { MigrationPrompt } from './components/MigrationPrompt';
import { UpdateBanner } from './components/UpdateBanner';
import { SyncStatusBar } from './components/SyncStatusBar';
import { HouseholdSwitcher } from './components/HouseholdSwitcher';
import { InviteAcceptPrompt } from './components/InviteAcceptPrompt';
import { generatePdfFromNode } from './utils/pdfReport';
import { toDateKey } from './utils/format';
import { PAYSLIP_MEMO } from './utils/payslip';
import { countImagesThisMonth } from './utils/image';
import { useTransactions } from './hooks/useTransactions';
import { useAuth } from './context/AuthContext';
import { useCategories } from './context/CategoriesContext';
import { useBudget } from './hooks/useBudget';
import { useUpdateChecker } from './hooks/useUpdateChecker';
import { useRecurring } from './hooks/useRecurring';
import { useSubscription } from './hooks/useSubscription';
import { diagnose } from './utils/scoring';
import { useTranslation } from './i18n/useTranslation';
import { format } from './i18n/translations';
import type { ScreenId, Transaction } from './types';

// recharts / heavy result tree は遅延ロード
const AdviceScreen = lazy(() =>
  import('./components/AdviceScreen').then((m) => ({ default: m.AdviceScreen })),
);
const ResultScreen = lazy(() =>
  import('./components/ResultScreen').then((m) => ({ default: m.ResultScreen })),
);
const SettingsScreen = lazy(() =>
  import('./components/SettingsScreen').then((m) => ({
    default: m.SettingsScreen,
  })),
);

// 開くまで要らないシート類も遅延ロード（初回ロードの JS を減らす）
const CategoryManager = lazy(() =>
  import('./components/CategoryManager').then((m) => ({
    default: m.CategoryManager,
  })),
);
const RecurringManager = lazy(() =>
  import('./components/RecurringManager').then((m) => ({
    default: m.RecurringManager,
  })),
);
const CategoryBudgetEditor = lazy(() =>
  import('./components/CategoryBudgetEditor').then((m) => ({
    default: m.CategoryBudgetEditor,
  })),
);
const HouseholdManager = lazy(() =>
  import('./components/HouseholdManager').then((m) => ({
    default: m.HouseholdManager,
  })),
);
const NotionSettings = lazy(() =>
  import('./components/NotionSettings').then((m) => ({
    default: m.NotionSettings,
  })),
);
const AiCoachSheet = lazy(() =>
  import('./components/AiCoachSheet').then((m) => ({ default: m.AiCoachSheet })),
);
const UpgradeSheet = lazy(() =>
  import('./components/pro/UpgradeSheet').then((m) => ({
    default: m.UpgradeSheet,
  })),
);
const ImageLightbox = lazy(() =>
  import('./components/ImageLightbox').then((m) => ({
    default: m.ImageLightbox,
  })),
);
const PayslipCheckSheet = lazy(() =>
  import('./components/PayslipCheckSheet').then((m) => ({
    default: m.PayslipCheckSheet,
  })),
);
const PdfReportTemplate = lazy(() =>
  import('./components/PdfReportTemplate').then((m) => ({
    default: m.PdfReportTemplate,
  })),
);

function useScreenMeta() {
  const { t } = useTranslation();
  return useMemo<Record<ScreenId, { title: string; subtitle: string }>>(
    () => ({
      statement: {
        title: t.screen_statement_title,
        subtitle: t.screen_statement_subtitle,
      },
      advice: {
        title: t.screen_advice_title,
        subtitle: t.screen_advice_subtitle,
      },
      result: {
        title: t.screen_result_title,
        subtitle: t.screen_result_subtitle,
      },
      settings: {
        title: t.screen_settings_title,
        subtitle: t.screen_settings_subtitle,
      },
    }),
    [t],
  );
}

export default function App() {
  const { mode, loading } = useAuth();
  const { hasUpdate, apply } = useUpdateChecker();

  let body: React.ReactNode;
  if (loading) {
    body = <BootSplash />;
  } else if (mode === 'unauthenticated') {
    body = <LoginScreen />;
  } else {
    body = <Shell />;
  }

  return (
    <>
      {body}
      <UpdateBanner show={hasUpdate} onApply={apply} />
    </>
  );
}

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}

/** PDF テンプレートが遅延ロード・描画されるまで待つ。 */
function waitForNode(
  ref: React.RefObject<HTMLDivElement | null>,
  timeoutMs = 8000,
): Promise<HTMLDivElement> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const tick = () => {
      if (ref.current) {
        resolve(ref.current);
      } else if (performance.now() - started > timeoutMs) {
        reject(new Error('PDF template did not render in time'));
      } else {
        requestAnimationFrame(tick);
      }
    };
    tick();
  });
}

function Shell() {
  const { t } = useTranslation();
  const screenMeta = useScreenMeta();
  const [screen, setScreen] = useState<ScreenId>('statement');
  const [inputOpen, setInputOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [statementFilter, setStatementFilter] = useState<'all' | 'unrated'>(
    'all',
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const [categoryEditorOpen, setCategoryEditorOpen] = useState(false);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState<{ open: boolean; feature?: string }>(
    { open: false },
  );
  const [categoryBudgetOpen, setCategoryBudgetOpen] = useState(false);
  const [pdfJob, setPdfJob] = useState<{ monthRef: number } | null>(null);
  const [lightboxPath, setLightboxPath] = useState<string | null>(null);
  const [householdMgrOpen, setHouseholdMgrOpen] = useState(false);
  const [notionOpen, setNotionOpen] = useState(false);
  const [aiCoachOpen, setAiCoachOpen] = useState(false);
  const [payslipOpen, setPayslipOpen] = useState(false);
  const pdfTemplateRef = useRef<HTMLDivElement>(null);
  const subscription = useSubscription();
  const { user } = useAuth();
  const {
    transactions,
    totals,
    add,
    update,
    restore,
    remove,
    cycleSatisfaction,
    reset,
    seed,
    migrationCandidate,
    acceptMigration,
    dismissMigration,
    loading: txLoading,
    error: txError,
    sync,
    retrySync,
    notices: syncNotices,
    dismissNotice,
  } = useTransactions();
  const { budget, setBudget, perCategory, setCategoryBudget } = useBudget();
  const { customsMap, expensePresets } = useCategories();
  const recurring = useRecurring();

  // 起動時に定期取引の期限切れを自動補完
  useEffect(() => {
    if (txLoading || recurring.loading) return;
    if (migrationCandidate !== null) return; // 移行プロンプト表示中は走らせない
    void recurring.applyDue(add);
  }, [txLoading, recurring.loading, migrationCandidate, recurring, add]);

  // 送信待ちの記録を端末にも保存できていないときは、閉じる前にブラウザの確認を出す
  useEffect(() => {
    if (!(sync.pending > 0 && sync.unsaved)) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [sync.pending, sync.unsaved]);

  // トーストは 5 秒で自動的に消す
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const showToast = (message: string, undo?: () => void) =>
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message, undo }));

  const result = useMemo(
    () => diagnose(transactions, customsMap),
    [transactions, customsMap],
  );
  const hasResult = result !== null;

  const imageCountThisMonth = useMemo(
    () => countImagesThisMonth(transactions),
    [transactions],
  );

  const openAdd = () => {
    setEditing(null);
    setInputOpen(true);
  };

  const goTo = (next: ScreenId) => {
    if (next !== 'statement') setStatementFilter('all');
    setScreen(next);
  };

  const handleReset = () => {
    if (
      typeof window !== 'undefined' &&
      window.confirm(t.confirm_deleteAll)
    ) {
      reset();
      goTo('statement');
    }
  };

  const showFab =
    screen === 'statement' && transactions.length > 0 && !inputOpen;

  return (
    <div
      className={[
        'min-h-[100svh] text-ink-900 dark:text-night-100',
        'bg-app-gradient dark:bg-app-gradient-dark',
        'transition-colors duration-300',
      ].join(' ')}
    >
      <div className="mx-auto max-w-md min-h-[100svh] flex flex-col">
        <Header
          title={screenMeta[screen].title}
          subtitle={screenMeta[screen].subtitle}
          rightSlot={
            <div className="flex items-center gap-2">
              <HouseholdSwitcher
                onManage={() => setHouseholdMgrOpen(true)}
              />
              <BrandBadge />
            </div>
          }
        />

        <SyncStatusBar
          sync={sync}
          notices={syncNotices}
          onRetry={retrySync}
          onDismissNotice={dismissNotice}
        />

        <main className="flex-1 overflow-y-auto app-scroll">
          {screen === 'statement' && (
            <StatementScreen
              key={`statement-${statementFilter}`}
              transactions={transactions}
              budget={budget}
              loadError={txError}
              onCycleSatisfaction={cycleSatisfaction}
              onEdit={(tx) => {
                setEditing(tx);
                setInputOpen(true);
              }}
              onAdd={openAdd}
              onSeed={seed}
              onOpenSettings={() => goTo('settings')}
              onOpenImage={(path) => setLightboxPath(path)}
              initialFilter={statementFilter}
            />
          )}
          {screen === 'advice' && (
            <Suspense fallback={<ScreenFallback />}>
              <AdviceScreen
                key="advice"
                transactions={transactions}
                expense={totals.expense}
                income={totals.income}
                result={result}
                onOpenResult={() => goTo('result')}
                onRateUnrated={() => {
                  setStatementFilter('unrated');
                  setScreen('statement');
                }}
                isPro={subscription.isPro}
                onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
                onOpenPayslip={() => setPayslipOpen(true)}
                recurringRules={recurring.rules}
                onJumpToRecurring={() => {
                  // Pro 限定の遷移: 定期取引マネージャを開く
                  goTo('settings');
                  setRecurringOpen(true);
                }}
              />
            </Suspense>
          )}
          {screen === 'result' && (
            <Suspense fallback={<ScreenFallback />}>
              <ResultScreen
                key="result"
                result={result}
                totalSpent={totals.expense}
                onBackToStatement={() => goTo('statement')}
                onReset={handleReset}
              />
            </Suspense>
          )}
          {screen === 'settings' && (
            <Suspense fallback={<ScreenFallback />}>
              <SettingsScreen
                key="settings"
                transactionCount={transactions.length}
                transactions={transactions}
                budget={budget}
                onSetBudget={setBudget}
                onReset={handleReset}
                onOpenCategoryEditor={() => setCategoryEditorOpen(true)}
                onOpenRecurring={() => setRecurringOpen(true)}
                recurringCount={recurring.rules.length}
                onImportCsv={(rows) => {
                  for (const r of rows) add(r);
                }}
                isPro={subscription.isPro}
                planStatus={subscription.status}
                currentPeriodEnd={subscription.currentPeriodEnd}
                onUpgrade={(feature) =>
                  setUpgradeOpen({ open: true, feature })
                }
                perCategoryBudgetCount={Object.keys(perCategory).length}
                onOpenCategoryBudgets={() => {
                  if (subscription.isPro) {
                    setCategoryBudgetOpen(true);
                  } else {
                    setUpgradeOpen({
                      open: true,
                      feature: t.set_catBudget,
                    });
                  }
                }}
                onOpenHousehold={() => setHouseholdMgrOpen(true)}
                onOpenNotion={() => setNotionOpen(true)}
                onOpenAiCoach={() => setAiCoachOpen(true)}
                onOpenPayslip={() => setPayslipOpen(true)}
                syncInfo={{ pending: sync.pending, state: sync.state }}
                pdfGenerating={pdfJob !== null}
                onGeneratePdf={async () => {
                  if (!subscription.isPro) {
                    setUpgradeOpen({ open: true, feature: t.set_pdf });
                    return;
                  }
                  if (pdfJob) return;
                  const now = Date.now();
                  // テンプレートは生成のあいだだけ描画する
                  setPdfJob({ monthRef: now });
                  try {
                    const node = await waitForNode(pdfTemplateRef);
                    await generatePdfFromNode({
                      node,
                      filename: `worthit-report-${toDateKey(now)}.pdf`,
                    });
                  } catch (e) {
                    window.alert(
                      format(t.pdf_failed, {
                        msg: e instanceof Error ? e.message : String(e),
                      }),
                    );
                  } finally {
                    setPdfJob(null);
                  }
                }}
              />
            </Suspense>
          )}
        </main>

        <BottomNav active={screen} onChange={goTo} hasResult={hasResult} />
      </div>

      {/* 追加ボタン。スクロール位置に関係なく常に画面右下に固定する。
          （transform の付いた要素の中に置くと fixed が効かなくなるので、ここに置く） */}
      {showFab && (
        <div className="fixed z-20 inset-x-0 bottom-[6.5rem] pointer-events-none">
          <div className="mx-auto max-w-md px-5 flex justify-end">
            <button
              type="button"
              data-fab
              onClick={openAdd}
              aria-label={t.addTitle}
              className={[
                'tap-shrink pointer-events-auto rounded-full size-14 flex items-center justify-center',
                'bg-gradient-to-br from-brand-500 to-brand-400 text-white shadow-ios-lg',
                'hover:from-brand-400 hover:to-brand-500',
              ].join(' ')}
            >
              <Plus size={26} strokeWidth={2.6} />
            </button>
          </div>
        </div>
      )}

      <InputSheet
        open={inputOpen}
        onClose={() => setInputOpen(false)}
        transactions={transactions}
        editing={editing}
        onSubmit={(input) => {
          const created = add(input);
          showToast(t.toast_added, () => remove(created.id));
        }}
        onUpdate={(id, patch) => {
          update(id, patch);
          showToast(t.toast_updated);
        }}
        onDelete={(id) => {
          const target = transactions.find((tx) => tx.id === id);
          remove(id);
          showToast(
            t.toast_deleted,
            target ? () => restore(target) : undefined,
          );
        }}
        isPro={subscription.isPro}
        imageCountThisMonth={imageCountThisMonth}
        onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
      />

      {toast && !inputOpen && (
        <div
          className="fixed z-30 inset-x-0 bottom-[11rem] px-5 pointer-events-none"
          role="status"
          aria-live="polite"
        >
          <div
            data-toast
            className={[
              'mx-auto max-w-[17rem] pointer-events-auto rounded-2xl pl-4 pr-1.5 py-1.5 flex items-center justify-between gap-2 animate-fade-in',
              'bg-ink-900 text-white shadow-ios-lg',
              'dark:bg-night-100 dark:text-night-900',
            ].join(' ')}
          >
            <span className="text-[0.8125rem] font-semibold">
              ✓ {toast.message}
            </span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
                className="min-h-11 px-3 rounded-xl text-[0.8125rem] font-bold text-brand-300 dark:text-brand-600"
              >
                {t.toast_undo}
              </button>
            ) : (
              <span className="min-h-11" />
            )}
          </div>
        </div>
      )}

      <InviteAcceptPrompt />

      <MigrationPrompt
        open={migrationCandidate !== null}
        candidate={migrationCandidate ?? []}
        onAccept={() => void acceptMigration()}
        onDismiss={dismissMigration}
      />

      <Suspense fallback={null}>
        {lightboxPath && (
          <ImageLightbox
            path={lightboxPath}
            onClose={() => setLightboxPath(null)}
          />
        )}

        {householdMgrOpen && (
          <HouseholdManager
            open
            onClose={() => setHouseholdMgrOpen(false)}
            isPro={subscription.isPro}
            onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
          />
        )}

        {notionOpen && (
          <NotionSettings open onClose={() => setNotionOpen(false)} />
        )}

        {aiCoachOpen && (
          <AiCoachSheet
            open
            onClose={() => setAiCoachOpen(false)}
            transactions={transactions}
            result={result}
            isPro={subscription.isPro}
            onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
          />
        )}

        {payslipOpen && (
          <PayslipCheckSheet
            onClose={() => setPayslipOpen(false)}
            transactions={transactions}
            onRecordIncome={(amount, date) => {
              const created = add({
                type: 'income',
                amount,
                category: '給料',
                memo: PAYSLIP_MEMO,
                date,
              });
              showToast(t.toast_added, () => remove(created.id));
            }}
            onUpdateIncome={(tx, amount) => {
              update(tx.id, {
                type: tx.type,
                amount,
                category: tx.category,
                memo: tx.memo,
                date: tx.date,
              });
              showToast(t.toast_updated);
            }}
          />
        )}

        {categoryEditorOpen && (
          <CategoryManager
            open
            onClose={() => setCategoryEditorOpen(false)}
            isPro={subscription.isPro}
            onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
          />
        )}

        {recurringOpen && (
          <RecurringManager
            open
            onClose={() => setRecurringOpen(false)}
            rules={recurring.rules}
            onAdd={recurring.add}
            onUpdate={recurring.update}
            onRemove={recurring.remove}
            onToggle={recurring.toggleActive}
            isPro={subscription.isPro}
            onUpgrade={(feature) => setUpgradeOpen({ open: true, feature })}
          />
        )}

        {categoryBudgetOpen && (
          <CategoryBudgetEditor
            open
            onClose={() => setCategoryBudgetOpen(false)}
            categories={expensePresets}
            perCategory={perCategory}
            onSet={setCategoryBudget}
          />
        )}

        {upgradeOpen.open && (
          <UpgradeSheet
            open
            feature={upgradeOpen.feature}
            onClose={() => setUpgradeOpen({ open: false })}
          />
        )}

        {/* PDF用の非表示テンプレート (html2canvas で画像化される)。生成中だけ描画 */}
        {pdfJob && (
          <div
            style={{
              position: 'fixed',
              left: -10000,
              top: 0,
              opacity: 0,
              pointerEvents: 'none',
            }}
            aria-hidden
          >
            <PdfReportTemplate
              ref={pdfTemplateRef}
              monthRef={pdfJob.monthRef}
              transactions={transactions}
              result={result}
              userName={
                (user?.user_metadata?.full_name as string | undefined) ??
                (user?.user_metadata?.name as string | undefined) ??
                user?.email ??
                null
              }
            />
          </div>
        )}
      </Suspense>
    </div>
  );
}

function ScreenFallback() {
  const { t } = useTranslation();
  return (
    <div className="px-5 pt-12 animate-fade-in">
      <div className="mx-auto size-10 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-xl shadow-ios animate-pulse">
        🪙
      </div>
      <p className="mt-3 text-center text-[0.75rem] text-ink-500 dark:text-night-300">
        {t.loading}
      </p>
    </div>
  );
}

function BootSplash() {
  const { t } = useTranslation();
  return (
    <div className="min-h-[100svh] flex items-center justify-center bg-app-gradient dark:bg-app-gradient-dark">
      <div className="flex flex-col items-center gap-3 animate-fade-in">
        <div className="size-14 rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-3xl shadow-ios-lg animate-float">
          🪙
        </div>
        <div className="text-[0.75rem] text-ink-500 dark:text-night-300">
          {t.booting}
        </div>
      </div>
    </div>
  );
}

function BrandBadge() {
  return (
    <div
      className={[
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 border shadow-ios',
        'bg-white/70 backdrop-blur-md border-white',
        'dark:bg-night-800/70 dark:border-night-700 dark:shadow-ios-dark',
      ].join(' ')}
    >
      <span className="size-1.5 rounded-full bg-brand-500 animate-pulse" />
      <span className="text-[0.625rem] font-bold tracking-[0.18em] uppercase text-ink-700 dark:text-night-200">
        worthit
      </span>
    </div>
  );
}
