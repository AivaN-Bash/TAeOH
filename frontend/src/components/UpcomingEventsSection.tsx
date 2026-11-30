import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react'
import {
  DEFAULT_SITE_COPY,
  parseUpcomingEvents,
  type SiteCopy,
  type UpcomingEvent,
} from '@/data/siteCopy'

const Calendar = lazy(() => import('@/components/ui/calendar').then(mod => ({ default: mod.Calendar })))
const PhotoUploader = lazy(() =>
  import('@/components/PhotoUploader').then(mod => ({ default: mod.PhotoUploader }))
)

interface UpcomingEventsSectionProps {
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onSaveUpcomingEvents?: (nextEvents: UpcomingEvent[]) => Promise<void>
}

const MAX_EVENTS = 4
const RIBBON_COLORS = ['#a288c7', '#9da8e8', '#b89fd6', '#8d72b5']
const DROP_OFFSETS = [0, 10, 4, 12]

interface CountdownParts {
  days: string
  hours: string
  minutes: string
  seconds: string
  isPast: boolean
}

/** Parses "YYYY-MM-DDTHH:mm" reliably into local epoch ms across Chrome, Safari, and iOS */
function parseLocalDateTimeMs(targetIso: string): number {
  const m = targetIso.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (m) {
    return new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      m[6] ? Number(m[6]) : 0
    ).getTime()
  }
  return new Date(targetIso).getTime()
}

function getCountdown(targetIso: string, nowMs: number): CountdownParts {
  const targetMs = parseLocalDateTimeMs(targetIso)
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    return { days: '00', hours: '00', minutes: '00', seconds: '00', isPast: true }
  }
  const diff = Math.floor((targetMs - nowMs) / 1000)
  const days = Math.floor(diff / 86400)
  const hours = Math.floor((diff % 86400) / 3600)
  const minutes = Math.floor((diff % 3600) / 60)
  const seconds = diff % 60
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
    isPast: false,
  }
}

function formatEventDate(targetIso: string): string {
  const ms = parseLocalDateTimeMs(targetIso)
  if (!Number.isFinite(ms)) return targetIso
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  })
}

/** Smartly normalizes user-typed date strings (YYYY-MM-DD, YYYY/M/D, DD/MM/YYYY) into YYYY-MM-DD */
function normalizeDateInput(raw: string): string | null {
  const s = raw.trim()
  if (!s) return null
  // YYYY-MM-DD or YYYY/M/D
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (m) {
    const y = Number(m[1])
    const mo = Number(m[2])
    const d = Number(m[3])
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
    return null
  }
  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)
  if (m) {
    const d = Number(m[1])
    const mo = Number(m[2])
    const y = Number(m[3])
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    }
  }
  return null
}

/** Smartly normalizes user-typed time strings ("20:00", "20.30", "8pm", "8:30 pm", "2000") into HH:mm */
function normalizeTimeInput(raw: string): string | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null
  // e.g. 8pm, 8:30pm, 8.30 am
  let m = s.match(/^(\d{1,2})(?:[:.](\d{1,2}))?\s*(am|pm)$/)
  if (m) {
    let h = Number(m[1])
    const min = m[2] ? Number(m[2]) : 0
    const meridiem = m[3]
    if (h < 1 || h > 12 || min < 0 || min > 59) return null
    if (meridiem === 'pm' && h !== 12) h += 12
    if (meridiem === 'am' && h === 12) h = 0
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
  }
  // e.g. 20:00, 9:5, 20.30
  m = s.match(/^(\d{1,2})[:.](\d{1,2})$/)
  if (m) {
    const h = Number(m[1])
    const min = Number(m[2])
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    }
    return null
  }
  // e.g. 2000 -> 20:00
  m = s.match(/^(\d{2})(\d{2})$/)
  if (m) {
    const h = Number(m[1])
    const min = Number(m[2])
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    }
  }
  return null
}

function EventDateTimePicker({
  value,
  onChange,
}: {
  value: string
  onChange: (isoLocal: string) => void
}) {
  const [initDate, initTime] = value.includes('T') ? value.split('T') : [value, '20:00']
  const [dateText, setDateText] = useState(initDate || '')
  const [timeText, setTimeText] = useState((initTime || '20:00').slice(0, 5))
  const [openCal, setOpenCal] = useState(false)
  const [hint, setHint] = useState<string | null>(null)
  const [lastProp, setLastProp] = useState(value)
  const wrapRef = useRef<HTMLDivElement>(null)

  if (value !== lastProp) {
    setLastProp(value)
    const [d, t] = value.includes('T') ? value.split('T') : [value, '20:00']
    setDateText(d || '')
    setTimeText((t || '20:00').slice(0, 5))
    setHint(null)
  }

  useEffect(() => {
    if (!openCal) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenCal(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [openCal])

  const commitDate = (raw: string) => {
    const norm = normalizeDateInput(raw)
    if (norm) {
      setDateText(norm)
      setHint(null)
      const safeTime = normalizeTimeInput(timeText) ?? '20:00'
      onChange(`${norm}T${safeTime}`)
    } else {
      setHint('Use YYYY-MM-DD (e.g. 2026-12-03) or pick from calendar')
    }
  }

  const commitTime = (raw: string) => {
    const norm = normalizeTimeInput(raw)
    if (norm) {
      setTimeText(norm)
      setHint(null)
      const safeDate = normalizeDateInput(dateText)
      if (safeDate) onChange(`${safeDate}T${norm}`)
    } else {
      setHint('Use 24h time like 20:00 or 8:30pm')
    }
  }

  const selectedDateObj = (() => {
    const norm = normalizeDateInput(dateText)
    if (!norm) return undefined
    const [y, m, d] = norm.split('-').map(Number)
    return new Date(y, m - 1, d)
  })()

  const previewLabel = (() => {
    const normDate = normalizeDateInput(dateText)
    const normTime = normalizeTimeInput(timeText)
    if (!normDate || !normTime) return null
    const d = new Date(`${normDate}T${normTime}`)
    if (Number.isNaN(d.getTime())) return null
    return `${d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })} at ${normTime}`
  })()

  return (
    <div ref={wrapRef} className="relative">
      <label className="mb-1 block text-[12px] font-semibold text-[#1d1d1f]">
        Date &amp; Time <span className="font-normal text-[#6e6e73]">(Type or pick on calendar)</span>
      </label>

      <div className="grid grid-cols-[1fr_108px] gap-2">
        {/* Date Input + Pale Lavender Calendar Popover Trigger */}
        <div className="relative flex items-center">
          <input
            type="text"
            required
            value={dateText}
            onChange={e => setDateText(e.target.value)}
            onBlur={e => commitDate(e.target.value)}
            placeholder="YYYY-MM-DD"
            aria-label="Event date (YYYY-MM-DD)"
            className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] pr-10 pl-3.5 text-[13.5px] font-medium tabular-nums focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpenCal(v => !v)}
            aria-label="Pick date from calendar"
            title="Pick date from calendar"
            className={`absolute right-1.5 grid h-8 w-8 place-items-center rounded-xl transition ${
              openCal
                ? 'bg-[#a288c7] text-white'
                : 'text-[#6f5894] hover:bg-[#f2eef8]'
            }`}
          >
            <CalendarIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Smart Auto-Correcting Time Input */}
        <div className="relative flex items-center">
          <ClockIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#6e6e73]" />
          <input
            type="text"
            required
            value={timeText}
            onChange={e => setTimeText(e.target.value)}
            onBlur={e => commitTime(e.target.value)}
            placeholder="20:00"
            aria-label="Event time (e.g. 20:00 or 8pm)"
            className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] pr-3 pl-8 text-[13.5px] font-medium tabular-nums focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Live Guide / Auto-Correction Feedback */}
      {hint ? (
        <p className="mt-1 text-[11px] font-medium text-amber-600">{hint}</p>
      ) : previewLabel ? (
        <p className="mt-1 text-[11px] font-medium text-[#6f5894]">
          ✓ Countdown target: {previewLabel}
        </p>
      ) : (
        <p className="mt-1 text-[11px] text-[#6e6e73]">
          Format: <span className="font-semibold">2026-12-03</span> and <span className="font-semibold">20:00</span> (or <span className="font-semibold">8pm</span>)
        </p>
      )}

      {/* Matching Pale-Lavender Calendar Popover */}
      {openCal && (
        <div className="absolute right-0 z-50 mt-2 rounded-2xl border-2 border-[#1d1d1f] bg-white p-3 shadow-[5px_5px_0px_#a288c7] sm:left-0 sm:right-auto">
          <Suspense fallback={<div className="h-[280px] w-[260px]" />}>
            <Calendar
              mode="single"
              selected={selectedDateObj}
              onSelect={d => {
                if (!d) return
                const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
                setDateText(isoDate)
                setHint(null)
                const safeTime = normalizeTimeInput(timeText) ?? '20:00'
                onChange(`${isoDate}T${safeTime}`)
                setOpenCal(false)
              }}
            />
          </Suspense>
        </div>
      )}
    </div>
  )
}

/** Self-contained 1-second countdown so only these 4 tiles re-render each second */
const EventCountdown = memo(function EventCountdown({
  targetIso,
  onExpire,
}: {
  targetIso: string
  onExpire: () => void
}) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  const expiredRef = useRef(false)

  useEffect(() => {
    expiredRef.current = false
    const id = window.setInterval(() => {
      const now = Date.now()
      setNowMs(now)
      if (!expiredRef.current && parseLocalDateTimeMs(targetIso) <= now) {
        expiredRef.current = true
        onExpire()
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [targetIso, onExpire])

  const countdown = getCountdown(targetIso, nowMs)

  return (
    <div className="mt-3.5">
      <p className="mb-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/65">
        <ClockIcon className="h-3 w-3 text-[#c4b1e1]" />
        {countdown.isPast ? 'Event started:' : 'Event starts in:'}
      </p>

      <div className="grid grid-cols-4 gap-1.5">
        {[
          { value: countdown.days, label: 'Days' },
          { value: countdown.hours, label: 'Hrs' },
          { value: countdown.minutes, label: 'Min' },
          { value: countdown.seconds, label: 'Sec' },
        ].map((unit, idx) => (
          <div
            key={unit.label}
            className={`flex flex-col items-center justify-center rounded-xl border py-2 ${
              idx === 3
                ? 'border-[#a288c7]/45 bg-[#231f2e]'
                : 'border-white/8 bg-white/[0.06]'
            }`}
          >
            <span className="text-[15px] leading-none font-bold text-white tabular-nums xl:text-[16px]">
              {unit.value}
            </span>
            <span className="mt-1 text-[9.5px] font-medium text-white/55">
              {unit.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
})

const HangingEventCard = memo(function HangingEventCard({
  event,
  index,
  totalCount,
  isNearest,
  editing,
  onEdit,
  onDelete,
  onExpire,
}: {
  event: UpcomingEvent
  index: number
  totalCount: number
  isNearest: boolean
  editing: boolean
  onEdit: (ev: UpcomingEvent) => void
  onDelete: (id: string) => void
  onExpire: () => void
}) {
  const prefersReduced = useReducedMotion()
  const ribbonColor = RIBBON_COLORS[index % RIBBON_COLORS.length]
  const extraDrop = DROP_OFFSETS[index % DROP_OFFSETS.length]
  const restTilt = index % 2 === 0 ? -1.1 : 1.1

  const rawPullY = useMotionValue(0)
  const rawSwing = useMotionValue(restTilt)
  const pullY = useSpring(rawPullY, { stiffness: 260, damping: 18, mass: 0.8 })
  const swing = useSpring(rawSwing, { stiffness: 120, damping: 11, mass: 1.1 })
  const cordScaleY = useTransform(pullY, y => Math.max(1, (18 + y) / 18))

  const dragStartRef = useRef<{ x: number; y: number } | null>(null)

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return
    if ((e.target as HTMLElement).closest('a, button')) return
    dragStartRef.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current || prefersReduced) return
    const dx = e.clientX - dragStartRef.current.x
    const dy = Math.max(0, e.clientY - dragStartRef.current.y)
    // Soft rubber-band stretch on pull-down
    const stretched = Math.min(46, dy * 0.45)
    rawPullY.set(stretched)
    rawSwing.set(Math.max(-9, Math.min(9, -dx * 0.06)))
  }

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return
    dragStartRef.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    rawPullY.set(0)
    rawSwing.set(restTilt)
  }

  const widthClass =
    totalCount >= 4
      ? 'w-[274px] sm:w-[280px] lg:w-[238px] xl:w-[274px]'
      : totalCount === 3
        ? 'w-[280px] sm:w-[292px] lg:w-[284px] xl:w-[300px]'
        : 'w-[284px] sm:w-[306px]'

  return (
    <div className={`relative flex shrink-0 snap-center flex-col items-center ${widthClass}`}>
      {/* Metallic Ring Hooked Around Top Rail */}
      <span
        aria-hidden="true"
        className="relative z-10 -mt-[11px] h-[20px] w-[12px] rounded-full border-[2.5px] border-[#d4d4d8] bg-transparent shadow-sm"
      />

      {/* Swinging Pendulum Assembly */}
      <m.div
        style={{ rotate: prefersReduced ? 0 : swing, transformOrigin: '50% 0px' }}
        onMouseEnter={() => {
          if (!prefersReduced && !dragStartRef.current) {
            rawSwing.set(index % 2 === 0 ? 2.4 : -2.4)
          }
        }}
        onMouseLeave={() => {
          if (!prefersReduced && !dragStartRef.current) {
            rawSwing.set(restTilt)
          }
        }}
        className="flex w-full flex-col items-center"
      >
        {/* Woven Pale-Lavender Lanyard Strap */}
        <div
          aria-hidden="true"
          className="relative -mt-1 w-[15px] shadow-sm"
          style={{
            height: `${24 + extraDrop}px`,
            background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.2) 0 1px, transparent 1px 3px), linear-gradient(90deg, color-mix(in srgb, ${ribbonColor} 78%, #1d1d1f), ${ribbonColor} 45%, color-mix(in srgb, ${ribbonColor} 85%, white) 55%, ${ribbonColor})`,
          }}
        >
          <span className="absolute inset-y-0 right-[2px] left-[2px] border-x border-dashed border-white/40" />
        </div>

        {/* Metal Crimp + Retractable Reel */}
        <span
          aria-hidden="true"
          className="-mt-0.5 h-[6px] w-[19px] rounded-[2px] bg-gradient-to-r from-[#52525b] via-[#e4e4e7] to-[#52525b] shadow-xs"
        />
        <span
          aria-hidden="true"
          className="relative -mt-0.5 grid h-[22px] w-[22px] place-items-center rounded-full bg-gradient-to-br from-[#3f3f46] to-[#18181b] shadow-md"
        >
          <span className="h-[8px] w-[8px] rounded-full bg-gradient-to-br from-[#f4f4f5] to-[#71717a]" />
        </span>

        {/* Elastic Retractable Cord */}
        <m.span
          aria-hidden="true"
          style={{ scaleY: prefersReduced ? 1 : cordScaleY, transformOrigin: '50% 0%' }}
          className="h-[16px] w-[2px] bg-[#1d1d1f]/65"
        />

        {/* Plastic Badge Clip + Dark Editorial Event Card */}
        <m.div
          style={{ y: prefersReduced ? 0 : pullY }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative -mt-1 flex w-full cursor-grab flex-col items-center touch-pan-x active:cursor-grabbing"
        >
          {/* Badge Clip */}
          <span
            aria-hidden="true"
            className="z-20 -mb-2.5 h-[14px] w-[32px] rounded-t-md bg-gradient-to-b from-[#d4d4d8] to-[#71717a] shadow-sm"
            style={{ clipPath: 'polygon(22% 0, 78% 0, 100% 75%, 94% 100%, 6% 100%, 0 75%)' }}
          />

          {/* Event Card (Adapted from Reference + TAeOH Pale Lavender Theme) */}
          <article
            className={
              isNearest
                ? 'p5-prism-pass relative w-full text-white transition duration-300'
                : 'relative w-full overflow-hidden rounded-[26px] border border-white/12 bg-[#16151a] p-3.5 text-white shadow-[0_22px_44px_-16px_rgba(29,29,31,0.45)] transition duration-300 hover:border-[#a288c7]/60'
            }
          >
            <div className={isNearest ? 'relative overflow-hidden rounded-[22.5px] bg-[#16151a] p-3.5' : ''}>
              {/* Punched Lanyard Slot */}
              <div className="mb-2.5 flex justify-center">
                <span
                  aria-hidden="true"
                  className="h-[7px] w-[38px] rounded-full bg-[#f5f5f7] shadow-[inset_0_1.5px_3px_rgba(0,0,0,0.45)]"
                />
              </div>

              {/* Cover Photo */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] bg-[#24222b]">
                <img
                  src={event.imageUrl || '/images/Song_1.jpg'}
                  alt={event.title}
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover select-none"
                />
                {isNearest && (
                  <span className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#d4c4ec]/50 bg-[#16151a]/80 px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-[#f3ebff] uppercase shadow-sm backdrop-blur-md">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#d4c4ec] shadow-[0_0_8px_#d4c4ec]" />
                    Up Next
                  </span>
                )}
                {editing && (
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onEdit(event)}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-white/95 px-2.5 text-[11px] font-semibold text-[#1d1d1f] shadow-md transition hover:bg-[#a288c7] hover:text-white"
                    >
                      <PencilIcon className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(event.id)}
                      aria-label={`Remove ${event.title}`}
                      className="grid h-8 w-8 place-items-center rounded-full bg-white/95 text-red-600 shadow-md transition hover:bg-red-600 hover:text-white"
                    >
                      <Trash2Icon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Event Info */}
              <div className="px-1 pt-3.5 pb-1">
                <h3 className="truncate text-[16.5px] leading-tight font-bold tracking-[-0.02em] text-white xl:text-[18px]">
                  {event.title}
                </h3>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-white/60">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <CalendarIcon className="h-3 w-3 text-[#c4b1e1]" />
                    {formatEventDate(event.eventDate)}
                  </span>
                  {event.subtitle && (
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <SparklesIcon className="h-3 w-3 shrink-0 text-[#c4b1e1]" />
                      <span className="truncate">{event.subtitle}</span>
                    </span>
                  )}
                </div>

                {/* Live Ticking Countdown (isolated 1s tick) */}
                <EventCountdown targetIso={event.eventDate} onExpire={onExpire} />

                {/* Action CTA Button */}
                <a
                  href={event.ctaUrl || 'https://www.youtube.com/c/TAeOH'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3.5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#f5f5f7] text-[12.5px] font-semibold text-[#1d1d1f] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
                >
                  <span>{event.ctaLabel || 'Set Reminder'}</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </article>
        </m.div>
      </m.div>
    </div>
  )
})

export function UpcomingEventsSection({
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onSaveUpcomingEvents,
}: UpcomingEventsSectionProps) {
  const allEvents = useMemo(
    () => parseUpcomingEvents(siteCopy.upcomingEventsJson),
    [siteCopy.upcomingEventsJson]
  )

  const [expiryTick, setExpiryTick] = useState(() => Date.now())
  const handleEventExpire = useCallback(() => setExpiryTick(Date.now()), [])

  // Automatically hide/remove events once their countdown reaches zero (max 4)
  const events = useMemo(
    () =>
      allEvents
        .filter(ev => {
          const ts = parseLocalDateTimeMs(ev.eventDate)
          return Number.isFinite(ts) && ts > expiryTick
        })
        .slice(0, MAX_EVENTS),
    [allEvents, expiryTick]
  )

  // Prefer the backend-computed nearestUpcomingEventId; fall back to earliest active event if offline or just expired
  const nearestEventId = useMemo(() => {
    const serverId = siteCopy.nearestUpcomingEventId?.trim()
    if (serverId && events.some(ev => ev.id === serverId)) {
      return serverId
    }
    let bestId: string | null = null
    let bestTs = Infinity
    for (const ev of events) {
      const ts = parseLocalDateTimeMs(ev.eventDate)
      if (Number.isFinite(ts) && ts < bestTs) {
        bestTs = ts
        bestId = ev.id
      }
    }
    return bestId
  }, [events, siteCopy.nearestUpcomingEventId])

  const railRef = useRef<HTMLDivElement>(null)
  const [activeSlide, setActiveSlide] = useState(0)

  useEffect(() => {
    if (activeSlide >= events.length && events.length > 0) {
      setActiveSlide(events.length - 1)
    }
  }, [activeSlide, events.length])

  const handleRailScroll = () => {
    const el = railRef.current
    if (!el || events.length <= 1) return
    const ratio = el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)
    setActiveSlide(Math.round(ratio * (events.length - 1)))
  }

  const scrollToSlide = (idx: number) => {
    const el = railRef.current
    if (!el) return
    const card = el.children[idx] as HTMLElement | undefined
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }

  const prunedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!isAdminLoggedIn || !onSaveUpcomingEvents) return
    if (events.length < allEvents.length) {
      const sig = `${allEvents.length}:${events.map(e => e.id).join(',')}`
      if (prunedRef.current === sig) return
      prunedRef.current = sig
      void onSaveUpcomingEvents(events).catch(() => {})
    }
  }, [isAdminLoggedIn, onSaveUpcomingEvents, events, allEvents.length])
  const [editing, setEditing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    return `${d.toISOString().slice(0, 10)}T20:00`
  })
  const [subtitle, setSubtitle] = useState('YouTube Live')
  const [imageUrl, setImageUrl] = useState('')
  const [ctaLabel, setCtaLabel] = useState('Set Reminder')
  const [ctaUrl, setCtaUrl] = useState('https://www.youtube.com/c/TAeOH')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const resetForm = () => {
    setEditingId(null)
    setTitle('')
    const d = new Date()
    d.setDate(d.getDate() + 3)
    setEventDate(`${d.toISOString().slice(0, 10)}T20:00`)
    setSubtitle('YouTube Live')
    setImageUrl('')
    setCtaLabel('Set Reminder')
    setCtaUrl('https://www.youtube.com/c/TAeOH')
  }

  const startEdit = (ev: UpcomingEvent) => {
    setEditingId(ev.id)
    setTitle(ev.title)
    setEventDate(ev.eventDate)
    setSubtitle(ev.subtitle)
    setImageUrl(ev.imageUrl)
    setCtaLabel(ev.ctaLabel)
    setCtaUrl(ev.ctaUrl)
  }

  const persist = async (next: UpcomingEvent[], msg: string) => {
    if (!onSaveUpcomingEvents) return
    setSaving(true)
    setNotice(null)
    setErrorMsg(null)
    try {
      await onSaveUpcomingEvents(next)
      setNotice(msg)
      window.setTimeout(() => setNotice(null), 2600)
    } catch {
      setErrorMsg('Could not save — please sign in again in Studio.')
    } finally {
      setSaving(false)
    }
  }

  const atLimit = !editingId && events.length >= MAX_EVENTS

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !eventDate || saving || atLimit) return
    const targetMs = parseLocalDateTimeMs(eventDate)
    if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
      setErrorMsg('Please choose a future date & time so the countdown can run.')
      return
    }
    const nextItem: UpcomingEvent = {
      id: editingId ?? `up-${Date.now()}`,
      title: title.trim(),
      eventDate,
      subtitle: subtitle.trim() || 'YouTube Live',
      imageUrl: imageUrl || '/images/Song_1.jpg',
      ctaLabel: ctaLabel.trim() || 'Set Reminder',
      ctaUrl: ctaUrl.trim() || 'https://www.youtube.com/c/TAeOH',
    }
    const nextList = editingId
      ? events.map(ev => (ev.id === editingId ? nextItem : ev))
      : [...events, nextItem].slice(0, MAX_EVENTS)
    resetForm()
    await persist(nextList, editingId ? 'Event updated!' : 'Event added!')
  }

  const handleDelete = async (id: string) => {
    if (saving) return
    const nextList = events.filter(ev => ev.id !== id)
    if (editingId === id) resetForm()
    await persist(nextList, 'Event removed!')
  }

  return (
    <section
      id="upcoming-events"
      className="relative overflow-hidden bg-[#f5f5f7] py-16 text-[#1d1d1f] sm:py-22"
    >
      {/* Sleek flowing prism glow edge separating Hero and Upcoming Events */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 w-full">
        <div className="animate-prism h-[4px] w-full bg-[linear-gradient(90deg,#8d72b5,#a288c7,#8b9ae8,#d99bc9,#8d72b5)] bg-[length:220%_100%]" />
        <div className="animate-prism absolute top-0 left-1/2 h-6 w-4/5 -translate-x-1/2 rounded-full bg-[linear-gradient(90deg,#8d72b5,#a288c7,#8b9ae8,#d99bc9,#8d72b5)] bg-[length:220%_100%] opacity-55 blur-xl" />
      </div>
      {/* Subtle Apple Dot Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage: 'radial-gradient(rgba(29,29,31,0.12) 1px, transparent 1.2px)',
          backgroundSize: '20px 20px',
          maskImage: 'radial-gradient(closest-side at 50% 50%, #000 50%, transparent)',
          WebkitMaskImage: 'radial-gradient(closest-side at 50% 50%, #000 50%, transparent)',
        }}
      />

      <div className="relative z-10 mx-auto w-[min(100%-32px,1180px)] sm:w-[min(100%-48px,1180px)]">
        {/* Header Row */}
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-impact text-[clamp(34px,5.5vw,58px)] leading-[0.92] tracking-[0.015em] text-[#1d1d1f] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
              {siteCopy.upcomingTitle}
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#6e6e73] sm:text-[14.5px]">
              {editing
                ? 'Add a new event below or click Edit on any hanging card — auto-saves immediately!'
                : siteCopy.upcomingSubtitle}
            </p>
          </div>

          {isAdminLoggedIn && onSaveUpcomingEvents && (
            <button
              type="button"
              onClick={() => {
                setEditing(v => !v)
                setNotice(null)
                setErrorMsg(null)
              }}
              className={`inline-flex h-9 items-center gap-1.5 self-start rounded-full px-4 text-[11.5px] font-semibold shadow-xs transition hover:-translate-y-0.5 sm:self-end ${
                editing
                  ? 'bg-[#a288c7] text-white'
                  : 'border border-[#a288c7]/60 bg-white text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
              }`}
            >
              {editing ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5" />
                  <span>Done</span>
                </>
              ) : (
                <>
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit Events</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Effortless Inline Event Editor (Admin Only) */}
        {editing && (
          <form
            onSubmit={handleSubmit}
            className="mb-10 rounded-3xl border-2 border-[#1d1d1f] bg-white p-5 shadow-[5px_5px_0px_#a288c7] sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-bold text-[#1d1d1f]">
                {editingId ? 'Edit Upcoming Event' : `Add New Upcoming Event (${events.length}/${MAX_EVENTS})`}
              </p>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[12px] font-semibold text-[#6f5894] hover:underline"
                >
                  Cancel Edit
                </button>
              ) : atLimit ? (
                <span className="rounded-full bg-[#f2eef8] px-3 py-1 text-[11px] font-semibold text-[#6f5894]">
                  Max {MAX_EVENTS} reached — edit or remove a card below
                </span>
              ) : null}
            </div>

            {notice && (
              <div className="mb-4 flex items-center gap-1.5 rounded-xl bg-[#f2eef8] px-3.5 py-2 text-[12px] font-semibold text-[#6f5894]">
                <CheckIcon className="h-3.5 w-3.5" />
                {notice}
              </div>
            )}
            {errorMsg && (
              <div className="mb-4 rounded-xl bg-red-50 px-3.5 py-2 text-[12px] font-semibold text-red-600">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
              <Suspense fallback={<div className="aspect-[16/10] w-full rounded-2xl bg-[#f5f5f7]" />}>
                <PhotoUploader label="Drop Your Event Photo" value={imageUrl} onChange={setImageUrl} />
              </Suspense>

              <div className="flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[12px] font-semibold text-[#1d1d1f]">
                        Event Name
                      </label>
                      <input
                        required
                        value={title}
                        onChange={e => setTitle(e.target.value)}
                        placeholder="e.g. Starlight Acoustic Night"
                        className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] px-4 text-[14px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <EventDateTimePicker value={eventDate} onChange={setEventDate} />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#6e6e73]">
                        Short Note
                      </label>
                      <input
                        value={subtitle}
                        onChange={e => setSubtitle(e.target.value)}
                        placeholder="YouTube Live"
                        className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[13px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#6e6e73]">
                        Button Text
                      </label>
                      <input
                        value={ctaLabel}
                        onChange={e => setCtaLabel(e.target.value)}
                        placeholder="Set Reminder"
                        className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[13px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[12px] font-medium text-[#6e6e73]">
                        Link URL
                      </label>
                      <input
                        type="url"
                        value={ctaUrl}
                        onChange={e => setCtaUrl(e.target.value)}
                        placeholder="https://youtube.com/..."
                        className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[13px] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={saving || !title.trim() || atLimit}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#a288c7] px-7 text-[13.5px] font-semibold text-white shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-45 sm:flex-none"
                  >
                    <PlusIcon className="h-4 w-4" />
                    {saving ? 'Saving...' : editingId ? 'Save Changes' : atLimit ? `Max ${MAX_EVENTS} Events` : 'Add Event'}
                  </button>
                  {editingId && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="inline-flex h-11 items-center justify-center rounded-full bg-[#f5f5f7] px-5 text-[13px] font-semibold text-[#6e6e73] transition hover:text-[#1d1d1f]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Metallic Hanging Rail + Swinging Event Passes */}
      <div className="relative z-10 mt-2 w-full">
        {/* Continuous Brushed Metallic Rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative mx-auto h-[10px] w-[min(100%-24px,1240px)] rounded-full shadow-[0_6px_14px_rgba(29,29,31,0.16)]"
          style={{
            background:
              'linear-gradient(to bottom, #e4e4e7 0%, #ffffff 22%, #a1a1aa 58%, #52525b 100%)',
          }}
        >
          {/* Left & Right Wall Brackets */}
          <span className="absolute top-1/2 left-1 hidden h-7 w-3.5 -translate-y-1/2 rounded-[3px] bg-gradient-to-r from-[#d4d4d8] via-[#71717a] to-[#3f3f46] shadow-md sm:block" />
          <span className="absolute top-1/2 right-1 hidden h-7 w-3.5 -translate-y-1/2 rounded-[3px] bg-gradient-to-r from-[#d4d4d8] via-[#71717a] to-[#3f3f46] shadow-md sm:block" />
        </div>

        {/* Cards Row — Smooth Swipe Carousel on Mobile, Centered Hanging Rail on Desktop */}
        {events.length === 0 ? (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-[#1d1d1f]/10 bg-white px-6 py-12 text-center">
            <p className="text-[15px] font-bold text-[#1d1d1f]">No upcoming events yet</p>
            <p className="mt-1 text-[13px] text-[#6e6e73]">
              Check back soon or follow @taeotsunaide on X for new announcements!
            </p>
          </div>
        ) : (
          <div
            ref={railRef}
            onScroll={handleRailScroll}
            className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pt-0 pb-8 [scrollbar-width:none] sm:gap-5 sm:px-8 lg:justify-center lg:gap-4 xl:gap-6 [&::-webkit-scrollbar]:hidden"
          >
            {events.map((ev, idx) => (
              <HangingEventCard
                key={ev.id}
                event={ev}
                index={idx}
                totalCount={events.length}
                isNearest={ev.id === nearestEventId}
                editing={editing}
                onEdit={startEdit}
                onDelete={id => void handleDelete(id)}
                onExpire={handleEventExpire}
              />
            ))}
          </div>
        )}

        {events.length > 1 && (
          <div className="mt-2 flex flex-col items-center gap-2 lg:hidden">
            <div className="flex items-center gap-2" role="group" aria-label="Event carousel navigation">
              <button
                type="button"
                aria-label="Previous event"
                disabled={activeSlide <= 0}
                onClick={() => scrollToSlide(Math.max(0, activeSlide - 1))}
                className="grid h-10 w-10 place-items-center rounded-full border border-[#1d1d1f]/12 bg-white text-[#1d1d1f] shadow-xs transition active:scale-95 disabled:opacity-35"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1 rounded-full bg-white/90 px-2 py-1 shadow-xs">
                {events.map((ev, idx) => (
                  <button
                    key={ev.id}
                    type="button"
                    aria-label={`Show ${ev.title}`}
                    aria-current={activeSlide === idx}
                    onClick={() => scrollToSlide(idx)}
                    className="grid h-8 min-w-[28px] place-items-center rounded-full px-1 transition active:scale-90"
                  >
                    <span
                      className={`block h-2.5 rounded-full transition-all duration-300 ${
                        activeSlide === idx ? 'w-7 bg-[#a288c7]' : 'w-2.5 bg-[#1d1d1f]/25'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Next event"
                disabled={activeSlide >= events.length - 1}
                onClick={() => scrollToSlide(Math.min(events.length - 1, activeSlide + 1))}
                className="grid h-10 w-10 place-items-center rounded-full border border-[#1d1d1f]/12 bg-white text-[#1d1d1f] shadow-xs transition active:scale-95 disabled:opacity-35"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] font-medium text-[#6e6e73]">
              Swipe or tap arrows to browse · Pull card to tug
            </p>
          </div>
        )}
      </div>
    </section>
  )
}
