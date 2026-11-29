import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from '../i18n/useTranslation';
import { useSettings } from '../context/SettingsContext';
import { buildReport, recordError } from '../lib/diagnostics';

/**
 * 画面の描画中に例外が出たとき、真っ白な画面ではなく再読み込みと診断情報のコピーを出す。
 * 記録は LocalStorage / クラウドにあるので、再読み込みで失われることはない。
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    recordError('error', error);
    if (info.componentStack) {
      // コンポーネント名だけ（中身は含まれない）
      recordError('reported', `component stack: ${info.componentStack.split('\n').slice(0, 4).join(' <')}`);
    }
  }

  render() {
    if (this.state.failed) return <CrashScreen />;
    return this.props.children;
  }
}

function CrashScreen() {
  const { t } = useTranslation();
  const { locale } = useSettings();
  const [report, setReport] = useState<string | null>(null);

  const copy = async () => {
    const text = buildReport({ locale, authMode: 'unknown', pendingSync: 0, syncState: 'unknown' });
    setReport(text);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* 下に表示したものを手でコピーしてもらう */
    }
  };

  return (
    <div className="min-h-[100svh] flex items-center justify-center px-6 bg-app-gradient dark:bg-app-gradient-dark text-ink-900 dark:text-night-100">
      <div role="alert" className="max-w-sm w-full rounded-3xl p-6 bg-white dark:bg-night-800 shadow-ios-lg">
        <h1 className="text-[1.0625rem] font-bold">{t.crash_title}</h1>
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-600 dark:text-night-300">
          {t.crash_body}
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="tap-shrink min-h-11 rounded-2xl bg-brand-500 text-white font-bold text-[0.875rem]"
          >
            {t.crash_reload}
          </button>
          <button
            type="button"
            onClick={() => void copy()}
            className="tap-shrink min-h-11 rounded-2xl bg-ink-50 dark:bg-night-700 font-semibold text-[0.8125rem]"
          >
            {t.diag_copy}
          </button>
        </div>
        {report && (
          <textarea
            readOnly
            value={report}
            aria-label={t.diag_copy}
            className="mt-3 w-full h-40 text-[0.6875rem] font-mono rounded-xl p-2 bg-ink-50 dark:bg-night-900"
          />
        )}
      </div>
    </div>
  );
}
