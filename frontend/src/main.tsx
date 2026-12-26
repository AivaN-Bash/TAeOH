import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { clearBootReloadParam, installChunkRecoveryListeners } from '@/lib/chunkRecovery'

clearBootReloadParam()
installChunkRecoveryListeners()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
)

;(window as Window & { __TAEOH_MOUNTED__?: boolean }).__TAEOH_MOUNTED__ = true
