import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { CalendarIcon } from 'lucide-react'

const Calendar = lazy(() => import('@/components/ui/calendar').then(mod => ({ default: mod.Calendar })))

interface TypedDateInputProps {
  value: string // "YYYY-MM-DD" or ""
  onChange: (isoDate: string) => void
  allowEmpty?: boolean
  guideEmpty?: string
  guideValidPrefix?: string
  compact?: boolean
}

function splitIsoDate(iso: string): { dd: string; mm: string; yyyy: string } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim())
  if (!m) return { dd: '', mm: '', yyyy: '' }
  return { yyyy: m[1], mm: m[2], dd: m[3] }
}

function validateParts(ddRaw: string, mmRaw: string, yyyyRaw: string): string | null {
  if (!ddRaw || !mmRaw || yyyyRaw.length !== 4) return null
  const d = Number(ddRaw)
  const m = Number(mmRaw)
  const y = Number(yyyyRaw)
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y)) return null
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const maxDay = new Date(y, m, 0).getDate()
  if (d > maxDay) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function parsePastedDate(raw: string): { dd: string; mm: string; yyyy: string; iso: string } | null {
  const s = raw.trim()
  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)
  if (m) {
    const iso = validateParts(m[3], m[2], m[1])
    if (iso) {
      const parts = splitIsoDate(iso)
      return { ...parts, iso }
    }
  }
  // DD/MM/YYYY or DD-MM-YYYY
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s)
  if (m) {
    const iso = validateParts(m[1], m[2], m[3])
    if (iso) {
      const parts = splitIsoDate(iso)
      return { ...parts, iso }
    }
  }
  return null
}

export function TypedDateInput({
  value,
  onChange,
  allowEmpty = true,
  guideEmpty = 'Format: DD / MM / YYYY (e.g. 18 / 11 / 2025) or click calendar',
  guideValidPrefix = 'Date set:',
  compact = false,
}: TypedDateInputProps) {
  const initial = splitIsoDate(value)
  const [dd, setDd] = useState(initial.dd)
  const [mm, setMm] = useState(initial.mm)
  const [yyyy, setYyyy] = useState(initial.yyyy)
  const [lastProp, setLastProp] = useState(value)
  const [openCal, setOpenCal] = useState(false)

  const wrapRef = useRef<HTMLDivElement>(null)
  const ddRef = useRef<HTMLInputElement>(null)
  const mmRef = useRef<HTMLInputElement>(null)
  const yyyyRef = useRef<HTMLInputElement>(null)

  if (value !== lastProp) {
    setLastProp(value)
    const next = splitIsoDate(value)
    setDd(next.dd)
    setMm(next.mm)
    setYyyy(next.yyyy)
  }

  useEffect(() => {
    if (!openCal) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenCal(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCal(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [openCal])

  const syncUp = (nextDd: string, nextMm: string, nextYyyy: string) => {
    if (!nextDd && !nextMm && !nextYyyy) {
      if (allowEmpty) {
        setLastProp('')
        onChange('')
      }
      return
    }
    const validIso = validateParts(nextDd, nextMm, nextYyyy)
    if (validIso) {
      setLastProp(validIso)
      onChange(validIso)
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = parsePastedDate(e.clipboardData.getData('text'))
    if (pasted) {
      e.preventDefault()
      setDd(pasted.dd)
      setMm(pasted.mm)
      setYyyy(pasted.yyyy)
      setLastProp(pasted.iso)
      onChange(pasted.iso)
    }
  }

  const validIso = validateParts(dd, mm, yyyy)
  const hasAnyInput = Boolean(dd || mm || yyyy)
  const isInvalidOrPartial = hasAnyInput && !validIso

  const formattedPreview = (() => {
    if (!validIso) return null
    const [y, m, d] = validIso.split('-').map(Number)
    const dateObj = new Date(y, m - 1, d)
    return dateObj.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  })()

  const selectedDateObj = (() => {
    if (!validIso) return undefined
    const [y, m, d] = validIso.split('-').map(Number)
    return new Date(y, m - 1, d)
  })()

  return (
    <div ref={wrapRef} className="relative">
      <div
        className={`flex items-center justify-between rounded-2xl border transition focus-within:bg-white ${
          compact ? 'h-10 px-2.5' : 'h-11 px-3'
        } ${
          isInvalidOrPartial && yyyy.length === 4 && dd.length >= 1 && mm.length >= 1
            ? 'border-amber-400 bg-white'
            : 'border-[#d2d2d7] bg-[#fbfbfd] focus-within:border-[#a288c7]'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 text-[14px] font-semibold tabular-nums">
          <input
            ref={ddRef}
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={dd}
            onPaste={handlePaste}
            onChange={e => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
              setDd(digits)
              syncUp(digits, mm, yyyy)
              if (digits.length === 2) {
                mmRef.current?.focus()
                mmRef.current?.select()
              }
            }}
            onBlur={() => {
              if (dd.length === 1 && dd !== '0') {
                const padded = `0${dd}`
                setDd(padded)
                syncUp(padded, mm, yyyy)
              }
            }}
            placeholder="DD"
            aria-label="Day (DD)"
            className="w-[34px] rounded-md bg-transparent py-1 text-center text-[#1d1d1f] placeholder:font-medium placeholder:text-[#86868b] focus:bg-[#f2eef8] focus:text-[#6f5894] focus:outline-none"
          />
          <span className="text-[#86868b] select-none">/</span>
          <input
            ref={mmRef}
            type="text"
            inputMode="numeric"
            maxLength={2}
            value={mm}
            onPaste={handlePaste}
            onChange={e => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
              setMm(digits)
              syncUp(dd, digits, yyyy)
              if (digits.length === 2) {
                yyyyRef.current?.focus()
                yyyyRef.current?.select()
              }
            }}
            onKeyDown={e => {
              if (e.key === 'Backspace' && !mm) {
                ddRef.current?.focus()
              }
            }}
            onBlur={() => {
              if (mm.length === 1 && mm !== '0') {
                const padded = `0${mm}`
                setMm(padded)
                syncUp(dd, padded, yyyy)
              }
            }}
            placeholder="MM"
            aria-label="Month (MM)"
            className="w-[36px] rounded-md bg-transparent py-1 text-center text-[#1d1d1f] placeholder:font-medium placeholder:text-[#86868b] focus:bg-[#f2eef8] focus:text-[#6f5894] focus:outline-none"
          />
          <span className="text-[#86868b] select-none">/</span>
          <input
            ref={yyyyRef}
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={yyyy}
            onPaste={handlePaste}
            onChange={e => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 4)
              setYyyy(digits)
              syncUp(dd, mm, digits)
            }}
            onKeyDown={e => {
              if (e.key === 'Backspace' && !yyyy) {
                mmRef.current?.focus()
              }
            }}
            placeholder="YYYY"
            aria-label="Year (YYYY)"
            className="w-[52px] rounded-md bg-transparent py-1 text-center text-[#1d1d1f] placeholder:font-medium placeholder:text-[#86868b] focus:bg-[#f2eef8] focus:text-[#6f5894] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setOpenCal(v => !v)}
          aria-label="Pick date from calendar"
          title="Pick date from calendar"
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition ${
            openCal ? 'bg-[#a288c7] text-white' : 'text-[#6f5894] hover:bg-[#f2eef8]'
          }`}
        >
          <CalendarIcon className="h-4 w-4" />
        </button>
      </div>

      {/* Contextual Guideline / Live Validation */}
      {validIso && formattedPreview ? (
        <p className="mt-1 text-[11px] font-medium text-[#6f5894]">
          ✓ {guideValidPrefix} <span className="font-semibold">{formattedPreview}</span>
        </p>
      ) : isInvalidOrPartial ? (
        <p className="mt-1 text-[11px] font-medium text-amber-600">
          Enter Day (01–31) / Month (01–12) / Year (e.g. 25 / 11 / 2025)
        </p>
      ) : (
        <p className="mt-1 text-[11px] text-[#6e6e73]">{guideEmpty}</p>
      )}

      {openCal && (
        <div className="absolute right-0 z-50 mt-2 rounded-2xl border-2 border-[#1d1d1f] bg-white p-3 shadow-[5px_5px_0px_#a288c7] sm:left-0 sm:right-auto">
          <Suspense fallback={<div className="h-[280px] w-[260px]" />}>
            <Calendar
              mode="single"
              selected={selectedDateObj}
              onSelect={d => {
                if (!d) return
                const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                const parts = splitIsoDate(iso)
                setDd(parts.dd)
                setMm(parts.mm)
                setYyyy(parts.yyyy)
                setLastProp(iso)
                onChange(iso)
                setOpenCal(false)
              }}
            />
          </Suspense>
        </div>
      )}
    </div>
  )
}
