import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ArrowLeftIcon, RefreshCwIcon, WrenchIcon } from 'lucide-react'
import { TaeohLogo } from '@/components/TaeohLogo'
import { isChunkLoadError, triggerSafeChunkReload } from '@/lib/chunkRecovery'

interface StatusScreenProps {
  badge?: string
  title?: string
  description?: string
  onGoHome?: () => void
  onReload?: () => void
}

export function StatusScreen({
  badge = 'WORK IN PROGRESS',
  title = 'STAGE UNDER CONSTRUCTION',
  description = 'This page is currently being crafted or encountered an unexpected hiccup. Head back home or refresh to continue exploring.',
  onGoHome,
  onReload,
}: StatusScreenProps) {
  return (
    <div
      style={{
        minHeight: 'calc(100svh - 76px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#f5f5f7',
        color: '#1d1d1f',
        fontFamily: "'Kanit', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        padding: '64px 16px',
      }}
      className="flex min-h-[calc(100svh-76px)] w-full items-center justify-center bg-[#f5f5f7] px-4 py-16 text-[#1d1d1f]"
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '512px',
          borderRadius: '28px',
          border: '2px solid #1d1d1f',
          backgroundColor: '#ffffff',
          padding: '32px',
          boxShadow: '8px 8px 0px #1d1d1f',
        }}
        className="relative w-full max-w-lg overflow-hidden rounded-[28px] border-2 border-[#1d1d1f] bg-white p-8 shadow-[8px_8px_0px_#1d1d1f] sm:p-10"
      >
        {/* Subtle angled purple kinetic ribbon */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-12 h-28 w-56 rotate-12 bg-gradient-to-r from-[#a288c7] to-[#9da8e8] opacity-90"
        />

        <div className="relative flex items-center gap-3">
          <TaeohLogo size={36} />
          <span className="-skew-x-6 rounded-md bg-[#1d1d1f] px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-white uppercase">
            {badge}
          </span>
        </div>

        <div className="relative mt-6">
          <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f2eef8] text-[#a288c7]">
            <WrenchIcon className="h-5 w-5" />
          </div>
          <h1 className="font-impact text-[clamp(34px,6vw,48px)] leading-[0.95] text-[#1d1d1f] uppercase">
            {title}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#6e6e73]">
            {description}
          </p>
        </div>

        <div className="relative mt-8 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              if (onGoHome) {
                onGoHome()
              } else {
                window.location.href = '/'
              }
            }}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.12em] text-white uppercase transition hover:bg-[#a288c7]"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>Back to Home</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (onReload) {
                onReload()
              } else {
                window.location.reload()
              }
            }}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-[#1d1d1f]/20 bg-[#f5f5f7] px-5 text-xs font-bold tracking-[0.12em] text-[#1d1d1f] uppercase transition hover:border-[#a288c7] hover:text-[#a288c7]"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>Reload</span>
          </button>
        </div>
      </div>
    </div>
  )
}

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('TAeOH UI ErrorBoundary caught:', error, info)
    if (isChunkLoadError(error)) {
      triggerSafeChunkReload()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <StatusScreen
          badge="RECOVERY MODE"
          title="SOMETHING WENT OFF-BEAT"
          description="We caught an unexpected glitch so the page won't go blank. Tap Reload or Back to Home to jump right back in."
          onGoHome={() => {
            this.setState({ hasError: false })
            window.history.pushState({}, '', '/')
            window.location.reload()
          }}
        />
      )
    }
    return this.props.children
  }
}
