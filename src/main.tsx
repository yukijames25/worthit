import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SettingsProvider } from './context/SettingsContext'
import { AuthProvider } from './context/AuthContext'
import { CategoriesProvider } from './context/CategoriesContext'
import { HouseholdProvider } from './context/HouseholdContext'
import { ErrorBoundary } from './components/ErrorBoundary'
import { installErrorCapture } from './lib/diagnostics'

// 未処理のエラーを端末内に記録する（設定画面から診断情報としてコピーできる。送信はしない）
installErrorCapture()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <AuthProvider>
        <HouseholdProvider>
          <CategoriesProvider>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
          </CategoriesProvider>
        </HouseholdProvider>
      </AuthProvider>
    </SettingsProvider>
  </StrictMode>,
)
