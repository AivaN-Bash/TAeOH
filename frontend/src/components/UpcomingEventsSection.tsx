import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { m, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  GlobeIcon,
  PencilIcon,
  PlusIcon,
  RadioIcon,
  Trash2Icon,
} from 'lucide-react'
import { AppleShowcaseStage } from '@/components/AppleMotion'
import { HandwritingHighlightBadge } from '@/components/HandwritingHighlightBadge'
import { PhotoUploader } from '@/components/PhotoUploader'
import { ScrollReveal } from '@/components/ScrollReveal'
import { TypedDateInput } from '@/components/TypedDateInput'
import {
  DEFAULT_SITE_COPY,
  parseUpcomingEvents,
  type SiteCopy,
  type UpcomingEvent,
} from '@/data/siteCopy'
import type { UpcomingEventPayload } from '@/lib/api'
import {
  downloadEventIcs,
  formatUpcomingDateBadge,
  getViewerTimezoneShort,
  isViewerInBangkokTimezone,
  parseUpcomingEventDate,
  type DisplayTimezoneMode,
} from '@/lib/calendarExport'
import { useSectionInView } from '@/lib/useInView'
import { safeExternalHref } from '@/lib/utils'

interface UpcomingEventsSectionProps {
  events?: UpcomingEvent[]
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onCreateEvent?: (payload: UpcomingEventPayload) => Promise<UpcomingEvent>
  onUpdateEvent?: (id: string, payload: UpcomingEventPayload) => Promise<UpcomingEvent>
  onDeleteEvent?: (id: string) => Promise<void>
}

const MAX_EVENTS = 30
const RIBBON_COLORS = ['#a288c7', '#9da8e8', '#b89fd6', '#8d72b5']
const DROP_OFFSETS = [0, 10, 4, 12]

interface CountdownParts {
  days: string
  hours: string
  minutes: string
  seconds: string
  isPast: boolean
}

/** Parses "YYYY-MM-DDTHH:mm" in Asia/Bangkok (+07:00) to match backend db.js across all viewer timezones. */
function parseLocalDateTimeMs(targetIso: string): number {
  const s = targetIso.trim()
  if (!s) return NaN
  if (s.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(s)) {
    return Date.parse(s)
  }
  const normalized = s.replace(' ', 'T')
  const withSec = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized) ? `${normalized}:00` : normalized
  const bkk = Date.parse(`${withSec}+07:00`)
  return Number.isFinite(bkk) ? bkk : Date.parse(normalized)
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

/** Smartly normalizes user-typed time strings ("20:00", "20.30", "8pm", "8:30 pm", "2000") into HH:mm */
function normalizeTimeInput(raw: string): string | null {
  const s = raw.trim().toLowerCase()
  if (!s) return null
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
  m = s.match(/^(\d{1,2})[:.](\d{1,2})$/)
  if (m) {
    const h = Number(m[1])
    const min = Number(m[2])
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    }
    return null
  }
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
  const [isoDate, setIsoDate] = useState(initDate || '')
  const [timeText, setTimeText] = useState((initTime || '20:00').slice(0, 5))
  const [timeHint, setTimeHint] = useState<string | null>(null)
  const [lastProp, setLastProp] = useState(value)

  if (value !== lastProp) {
    setLastProp(value)
    const [d, t] = value.includes('T') ? value.split('T') : [value, '20:00']
    setIsoDate(d || '')
    setTimeText((t || '20:00').slice(0, 5))
    setTimeHint(null)
  }

  const handleDateChange = (nextIso: string) => {
    setIsoDate(nextIso)
    if (nextIso) {
      const safeTime = normalizeTimeInput(timeText) ?? '20:00'
      const combined = `${nextIso}T${safeTime}`
      setLastProp(combined)
      onChange(combined)
    }
  }

  const handleTimeChange = (raw: string) => {
    setTimeText(raw)
    const norm = normalizeTimeInput(raw)
    if (norm && isoDate) {
      setTimeHint(null)
      const combined = `${isoDate}T${norm}`
      setLastProp(combined)
      onChange(combined)
    }
  }

  const handleTimeBlur = (raw: string) => {
    const norm = normalizeTimeInput(raw)
    if (norm) {
      setTimeText(norm)
      setTimeHint(null)
      if (isoDate) {
        const combined = `${isoDate}T${norm}`
        setLastProp(combined)
        onChange(combined)
      }
    } else {
      setTimeHint('Use 24h time like 20:00 or 8:30pm')
    }
  }

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_118px]">
      <div>
        <label className="mb-1 block text-[12px] font-semibold text-[#1d1d1f]">
          Event Date <span className="font-normal text-[#6e6e73]">(DD / MM / YYYY)</span>
        </label>
        <TypedDateInput
          value={isoDate}
          onChange={handleDateChange}
          allowEmpty={false}
          guideEmpty="Type DD / MM / YYYY or pick from calendar"
          guideValidPrefix="Countdown:"
        />
      </div>

      <div>
        <label className="mb-1 block text-[12px] font-semibold text-[#1d1d1f]">
          Time <span className="font-normal text-[#6e6e73]">(24h)</span>
        </label>
        <div className="relative flex items-center">
          <ClockIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#6e6e73]" />
          <input
            type="text"
            required
            value={timeText}
            onChange={e => handleTimeChange(e.target.value)}
            onBlur={e => handleTimeBlur(e.target.value)}
            placeholder="20:00"
            aria-label="Event time (e.g. 20:00 or 8pm)"
            className="h-11 w-full rounded-2xl border border-[#d2d2d7] bg-[#fbfbfd] pr-3 pl-8 text-[13.5px] font-semibold tabular-nums focus:border-[#a288c7] focus:bg-white focus:outline-none"
          />
        </div>
        {timeHint ? (
          <p className="mt-1 text-[11px] font-medium text-amber-600">{timeHint}</p>
        ) : (
          <p className="mt-1 text-[11px] text-[#6e6e73]">e.g. 20:00 or 8pm</p>
        )}
      </div>
    </div>
  )
}

/** Self-contained 1-second countdown that pauses when off-screen or tab is hidden */
const EventCountdown = memo(function EventCountdown({
  targetIso,
  active,
  onExpire,
}: {
  targetIso: string
  active: boolean
  onExpire: () => void
}) {
  const [nowMs, setNowMs] = useState(() => Date.now())
  const expiredRef = useRef(false)

  useEffect(() => {
    expiredRef.current = false
  }, [targetIso])

  useEffect(() => {
    if (!active) return undefined
    const tick = () => {
      const now = Date.now()
      setNowMs(now)
      if (!expiredRef.current && parseLocalDateTimeMs(targetIso) <= now) {
        expiredRef.current = true
        onExpire()
      }
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [targetIso, active, onExpire])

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
            <span
              key={idx === 3 ? `sec-${unit.value}` : unit.label}
              className={`inline-block text-[15px] leading-none font-bold text-white tabular-nums xl:text-[16px] ${
                idx === 3 ? 'taeoh-chrono-tick' : ''
              }`}
            >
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
  inView,
  editing,
  tzMode,
  onEdit,
  onDelete,
  onExpire,
}: {
  event: UpcomingEvent
  index: number
  totalCount: number
  isNearest: boolean
  inView: boolean
  editing: boolean
  tzMode: DisplayTimezoneMode
  onEdit: (ev: UpcomingEvent) => void
  onDelete: (id: string) => void
  onExpire: () => void
}) {
  const prefersReduced = useReducedMotion()
  const ribbonColor = RIBBON_COLORS[index % RIBBON_COLORS.length]
  const extraDrop = DROP_OFFSETS[index % DROP_OFFSETS.length]
  const restTilt = index % 2 === 0 ? -1.1 : 1.1
  const resolvedCtaUrl = safeExternalHref(event.ctaUrl, 'https://www.youtube.com/c/TAeOH')
  const parsedEventDate = useMemo(
    () => parseUpcomingEventDate(event.eventDate),
    [event.eventDate]
  )

  const rawPullY = useMotionValue(0)
  const rawSwing = useMotionValue(restTilt)
  const pullY = useSpring(rawPullY, { stiffness: 260, damping: 18, mass: 0.8 })
  const swing = useSpring(rawSwing, { stiffness: 120, damping: 11, mass: 1.1 })
  const cordScaleY = useTransform(pullY, y => Math.max(1, (18 + y) / 18))

  const dragStartRef = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null)

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced) return
    if ((e.target as HTMLElement).closest('a, button')) return
    dragStartRef.current = { x: e.clientX, y: e.clientY, axis: null }
    // On mouse, capture immediately for lanyard tug; on touch, let horizontal swipe pass through cleanly!
    if (e.pointerType === 'mouse') {
      e.currentTarget.setPointerCapture(e.pointerId)
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current
    if (!start || prefersReduced) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y

    if (e.pointerType !== 'mouse' && start.axis === null) {
      if (Math.abs(dx) > Math.abs(dy) + 6) {
        start.axis = 'x'
      } else if (dy > Math.abs(dx) + 8) {
        start.axis = 'y'
      } else {
        return
      }
    }
    if (start.axis === 'x') return

    const clampedDy = Math.max(0, dy)
    const stretched = Math.min(46, clampedDy * 0.45)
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
      ? 'w-[274px] max-w-[calc(100vw-44px)] sm:w-[280px] lg:w-[236px] xl:w-[272px]'
      : totalCount === 3
        ? 'w-[280px] max-w-[calc(100vw-44px)] sm:w-[292px] lg:w-[284px] xl:w-[300px]'
        : 'w-[284px] max-w-[calc(100vw-44px)] sm:w-[306px]'

  // Snap every 4th card on desktop so whole-row page slides align cleanly on 4-card boundaries
  const snapClass = index % 4 === 0 ? 'snap-center lg:snap-start' : 'snap-center lg:snap-none'

  return (
    <div className={`relative flex shrink-0 flex-col items-center ${snapClass} ${widthClass}`}>
      {/* Metallic Ring Hooked Around Top Rail */}
      <span
        aria-hidden="true"
        className="relative z-10 -mt-[11px] h-[20px] w-[12px] rounded-full border-[2.5px] border-[#d4d4d8] bg-transparent shadow-sm"
      />

      {/* Swinging Pendulum Assembly */}
      <div
        className={
          prefersReduced
            ? 'flex w-full flex-col items-center'
            : 'taeoh-lanyard-sway flex w-full flex-col items-center'
        }
        style={
          prefersReduced
            ? undefined
            : {
                animationDuration: `${7.8 + (index % 3) * 0.9}s`,
                animationDelay: `${-(index * 1.45)}s`,
              }
        }
      >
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
            backgroundColor: ribbonColor,
            backgroundImage: `repeating-linear-gradient(135deg, rgba(255,255,255,0.2) 0 1px, transparent 1px 3px), linear-gradient(90deg, color-mix(in srgb, ${ribbonColor} 78%, #1d1d1f), ${ribbonColor} 45%, color-mix(in srgb, ${ribbonColor} 85%, white) 55%, ${ribbonColor})`,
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
            style={{
              WebkitClipPath: 'polygon(22% 0, 78% 0, 100% 75%, 94% 100%, 6% 100%, 0 75%)',
              clipPath: 'polygon(22% 0, 78% 0, 100% 75%, 94% 100%, 6% 100%, 0 75%)',
            }}
          />

          {/* Event Card — Nearest Event Features Vivid Dual-Wave Prism Aura */}
          <article
            className={
              isNearest
                ? 'p5-prism-pass w-full text-white transition duration-300'
                : 'relative w-full overflow-hidden rounded-[26px] border border-white/12 bg-[#16151a] p-3.5 text-white shadow-[0_22px_44px_-16px_rgba(29,29,31,0.45)] transition duration-300 hover:border-[#a288c7]/60'
            }
          >
            <div className={isNearest ? 'relative overflow-hidden rounded-[23px] bg-[#16151a] p-3.5' : ''}>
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
                  <span className="p5-prism-pill pointer-events-none absolute top-2.5 left-2.5 inline-flex shadow-md">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1a1326]/95 px-2.5 py-1 text-[10px] font-extrabold tracking-[0.11em] text-[#fdf7ff] uppercase">
                      <span className="h-2 w-2 rounded-full bg-[#ff9fd2] shadow-[0_0_10px_#ff9fd2]" />
                      Up Next
                    </span>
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
                    <CalendarIcon className="h-3 w-3 shrink-0 text-[#c4b1e1]" />
                    {formatUpcomingDateBadge(event.eventDate, tzMode)}
                  </span>
                  {event.subtitle && (
                    <span className="inline-flex min-w-0 items-center gap-1 truncate">
                      <RadioIcon className="h-3 w-3 shrink-0 text-[#c4b1e1]" />
                      <span className="truncate">{event.subtitle}</span>
                    </span>
                  )}
                </div>

                {/* Live Ticking Countdown */}
                <EventCountdown targetIso={event.eventDate} active={inView} onExpire={onExpire} />

                {/* Action CTA + 1-Tap .ics Calendar Export */}
                <div className="mt-3.5 flex items-center gap-1.5">
                  <a
                    href={resolvedCtaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#f5f5f7] px-3 text-[12.5px] font-semibold text-[#1d1d1f] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
                  >
                    <span className="truncate">{event.ctaLabel || 'Set Reminder'}</span>
                    <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0" />
                  </a>
                  {parsedEventDate && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadEventIcs({
                          id: `upcoming-${event.id}`,
                          title: `TAeOH · ${event.title}`,
                          startDate: parsedEventDate,
                          durationHours: 2,
                          description: event.subtitle || 'TAeOH Upcoming Event',
                          url: resolvedCtaUrl,
                        })
                      }
                      title="Download calendar file (.ics)"
                      aria-label={`Add ${event.title} to calendar (.ics)`}
                      className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/[0.08] px-2.5 text-[11.5px] font-semibold text-white/90 transition hover:border-[#a288c7] hover:bg-[#a288c7] hover:text-white active:scale-95 focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none"
                    >
                      <CalendarPlusIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>.ics</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </article>
        </m.div>
      </m.div>
      </div>
    </div>
  )
})

export const UpcomingEventsSection = memo(function UpcomingEventsSection({
  events: propEvents,
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: UpcomingEventsSectionProps) {
  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const allEvents = useMemo(
    () => propEvents ?? parseUpcomingEvents(siteCopy.upcomingEventsJson),
    [propEvents, siteCopy.upcomingEventsJson]
  )

  const [expiryTick, setExpiryTick] = useState(() => Date.now())
  const handleEventExpire = useCallback(() => setExpiryTick(Date.now()), [])

  // Active future events sorted chronologically so UP NEXT is always first
  const events = useMemo(
    () =>
      [...allEvents]
        .filter(ev => {
          const ts = parseLocalDateTimeMs(ev.eventDate)
          return Number.isFinite(ts) && ts > expiryTick
        })
        .sort((a, b) => parseLocalDateTimeMs(a.eventDate) - parseLocalDateTimeMs(b.eventDate))
        .slice(0, MAX_EVENTS),
    [allEvents, expiryTick]
  )

  // Clean up expired events in PostgreSQL automatically when admin is signed in
  const prunedIdsRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!isAdminLoggedIn || !onDeleteEvent) return
    const expired = allEvents.filter(ev => {
      const ts = parseLocalDateTimeMs(ev.eventDate)
      return Number.isFinite(ts) && ts <= expiryTick && /^\d+$/.test(ev.id)
    })
    for (const exp of expired) {
      if (prunedIdsRef.current.has(exp.id)) continue
      prunedIdsRef.current.add(exp.id)
      void onDeleteEvent(exp.id).catch(() => {})
    }
  }, [allEvents, expiryTick, isAdminLoggedIn, onDeleteEvent])

  // Prefer backend-computed nearestUpcomingEventId; fall back to earliest active event
  const nearestEventId = useMemo(() => {
    const serverId = siteCopy.nearestUpcomingEventId?.trim()
    if (serverId && events.some(ev => ev.id === serverId)) {
      return serverId
    }
    return events[0]?.id ?? null
  }, [events, siteCopy.nearestUpcomingEventId])

  // Smooth Responsive Carousel State (Whole-Row Slide on Desktop, Card/Row Swipe on Mobile)
  const railRef = useRef<HTMLDivElement>(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)
  const [pageIdx, setPageIdx] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [isDesktopViewport, setIsDesktopViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )

  const syncCarouselMetrics = useCallback(() => {
    const el = railRef.current
    const desktop = typeof window !== 'undefined' && window.innerWidth >= 1024
    setIsDesktopViewport(desktop)
    if (!el || events.length <= 1) {
      setCanPrev(false)
      setCanNext(false)
      setPageIdx(0)
      setPageCount(1)
      return
    }
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
    setCanPrev(el.scrollLeft > 8)
    setCanNext(el.scrollLeft < maxScroll - 8)

    if (desktop) {
      const pages = Math.max(1, Math.ceil(events.length / 4))
      setPageCount(pages)
      if (maxScroll <= 8 || pages <= 1) {
        setPageIdx(0)
      } else {
        const ratio = Math.min(1, Math.max(0, el.scrollLeft / maxScroll))
        setPageIdx(Math.round(ratio * (pages - 1)))
      }
    } else {
      setPageCount(events.length)
      if (maxScroll <= 8) {
        setPageIdx(0)
      } else {
        const ratio = Math.min(1, Math.max(0, el.scrollLeft / maxScroll))
        setPageIdx(Math.round(ratio * (events.length - 1)))
      }
    }
  }, [events.length])

  useEffect(() => {
    syncCarouselMetrics()
    const el = railRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => syncCarouselMetrics())
    ro.observe(el)
    window.addEventListener('resize', syncCarouselMetrics)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', syncCarouselMetrics)
    }
  }, [syncCarouselMetrics, events.length])

  const scrollRailTo = (el: HTMLDivElement, left: number) => {
    const clamped = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, left))
    try {
      el.scrollTo({ left: clamped, behavior: 'smooth' })
    } catch {
      el.scrollLeft = clamped
    }
  }

  const centerCardInRail = (el: HTMLDivElement, card: HTMLElement) => {
    const targetLeft = card.offsetLeft - (el.clientWidth - card.clientWidth) / 2
    scrollRailTo(el, targetLeft)
  }

  const slideByDirection = (dir: -1 | 1) => {
    const el = railRef.current
    if (!el) return
    if (isDesktopViewport) {
      // Whole-row slide on desktop (4 cards per row)
      const step = Math.max(320, el.clientWidth * 0.96)
      scrollRailTo(el, el.scrollLeft + dir * step)
    } else {
      // Card-by-card on phone, multi-card on tablet (horizontal-only so Mobile Safari never scrolls vertically)
      const targetIdx = Math.max(0, Math.min(events.length - 1, pageIdx + dir))
      const card = el.children[targetIdx] as HTMLElement | undefined
      if (card) {
        centerCardInRail(el, card)
      } else {
        scrollRailTo(el, el.scrollLeft + dir * Math.max(260, el.clientWidth * 0.85))
      }
    }
  }

  const jumpToPage = (targetPage: number) => {
    const el = railRef.current
    if (!el) return
    if (isDesktopViewport) {
      const firstCardOfRow = el.children[targetPage * 4] as HTMLElement | undefined
      if (firstCardOfRow) {
        scrollRailTo(el, firstCardOfRow.offsetLeft - 16)
      } else {
        scrollRailTo(el, targetPage * el.clientWidth)
      }
    } else {
      const card = el.children[targetPage] as HTMLElement | undefined
      if (card) {
        centerCardInRail(el, card)
      }
    }
  }

  const [tzMode, setTzMode] = useState<DisplayTimezoneMode>('local')
  const viewerTzShort = useMemo(() => getViewerTimezoneShort(), [])
  const inBangkokTz = useMemo(() => isViewerInBangkokTimezone(), [])
  const localTzButtonLabel =
    !inBangkokTz && viewerTzShort.length <= 6 ? viewerTzShort : 'Local'

  const canManage = Boolean(isAdminLoggedIn && (onCreateEvent || onUpdateEvent))
  const [editing, setEditing] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [eventDate, setEventDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T20:00`
  })
  const [subtitle, setSubtitle] = useState('YouTube Live')
  const [imageUrl, setImageUrl] = useState('')
  const [ctaLabel, setCtaLabel] = useState('Set Reminder')
  const [ctaUrl, setCtaUrl] = useState('https://www.youtube.com/c/TAeOH')
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const noticeTimerRef = useRef<number | null>(null)

  const isInlineEditing = Boolean(canManage && editing)

  useEffect(() => {
    if (!isAdminLoggedIn) {
      setEditing(false)
      setEditingId(null)
    }
  }, [isAdminLoggedIn])

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current)
      }
    },
    []
  )

  const scheduleNoticeClear = (ms: number) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current)
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null)
      noticeTimerRef.current = null
    }, ms)
  }

  const defaultFutureIso = () => {
    const d = new Date()
    d.setDate(d.getDate() + 3)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T20:00`
  }

  const resetForm = () => {
    setEditingId(null)
    setTitle('')
    setEventDate(defaultFutureIso())
    setSubtitle('YouTube Live')
    setImageUrl('')
    setCtaLabel('Set Reminder')
    setCtaUrl('https://www.youtube.com/c/TAeOH')
  }

  const startEdit = (ev: UpcomingEvent) => {
    setErrorMsg(null)
    setNotice(null)
    setEditingId(ev.id)
    setTitle(ev.title)
    setEventDate(ev.eventDate)
    setSubtitle(ev.subtitle)
    setImageUrl(ev.imageUrl)
    setCtaLabel(ev.ctaLabel)
    setCtaUrl(ev.ctaUrl)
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
    const payload: UpcomingEventPayload = {
      title: title.trim(),
      eventDate: eventDate.trim().replace(' ', 'T'),
      subtitle: subtitle.trim() || 'YouTube Live',
      imageUrl: imageUrl || '/images/Song_1.jpg',
      ctaLabel: ctaLabel.trim() || 'Set Reminder',
      ctaUrl: ctaUrl.trim() || 'https://www.youtube.com/c/TAeOH',
    }

    setSaving(true)
    setNotice(null)
    setErrorMsg(null)
    try {
      if (editingId && onUpdateEvent) {
        await onUpdateEvent(editingId, payload)
        setNotice('Event updated & saved to database!')
      } else if (onCreateEvent) {
        await onCreateEvent(payload)
        setNotice('New event added & saved to database!')
      }
      resetForm()
      scheduleNoticeClear(3000)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setErrorMsg(`Could not save event (${msg})`)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (saving || !onDeleteEvent) return
    setSaving(true)
    setNotice(null)
    setErrorMsg(null)
    try {
      if (editingId === id) resetForm()
      await onDeleteEvent(id)
      setNotice('Event removed from database!')
      scheduleNoticeClear(2600)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error'
      setErrorMsg(`Could not remove event (${msg})`)
    } finally {
      setSaving(false)
    }
  }

  const showCarouselControls = pageCount > 1 || canPrev || canNext

  return (
    <section
      ref={sectionRef}
      id="upcoming-events"
      data-offscreen={inView ? undefined : 'true'}
      className="relative overflow-hidden bg-[#f5f5f7] py-16 text-[#1d1d1f] sm:py-22"
    >
      {/* Sleek flowing prism glow edge separating Hero and Upcoming Events (zero-blur GPU-composited) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 w-full overflow-hidden">
        <div className="animate-prism h-[4px] w-[200%] bg-[linear-gradient(90deg,#8d72b5,#a288c7,#8b9ae8,#d99bc9,#8d72b5,#a288c7,#8b9ae8,#d99bc9,#8d72b5)]" />
        <div
          className="pointer-events-none absolute top-0 left-1/2 h-9 w-full max-w-[960px] -translate-x-1/2 opacity-45"
          style={{
            background:
              'radial-gradient(ellipse 52% 100% at 50% 0%, rgba(162, 136, 199, 0.72) 0%, rgba(139, 154, 232, 0.3) 48%, transparent 76%)',
          }}
        />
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
        <ScrollReveal variant="headline" className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-3.5 sm:gap-y-2.5">
              <h2 className="font-impact text-[clamp(34px,5.5vw,58px)] leading-[0.95] tracking-[0.015em] text-[#1d1d1f] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
                {siteCopy.upcomingTitle}
              </h2>
              <span className="font-script inline-flex flex-wrap items-baseline gap-x-2.5 gap-y-2 text-[21px] leading-snug font-bold select-none sm:text-[clamp(23px,2.9vw,30px)]">
                {events.length > 0 ? (
                  <>
                    <span className="script-prism-text">Live Countdowns ·</span>
                    <HandwritingHighlightBadge text={`${events.length} Active`} variant="obsidian" />
                  </>
                ) : (
                  <>
                    <span className="script-prism-text">Live</span>
                    <HandwritingHighlightBadge text="Countdowns" variant="obsidian" />
                  </>
                )}
              </span>
            </div>
            <p className="mt-3.5 text-[13.5px] leading-relaxed text-[#6e6e73] sm:text-[14.5px]">
              {isInlineEditing
                ? 'Add new events or click Edit on any hanging card — saves directly to database!'
                : siteCopy.upcomingSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:justify-end sm:self-end">
            {/* Compact P5R Timezone Segmented Pill (Viewer Local TZ first vs ICT UTC+7) */}
            <div
              role="group"
              aria-label="Upcoming events timezone display"
              className="inline-flex h-9 items-center rounded-full border-2 border-[#1d1d1f] bg-white p-0.5 shadow-[2.5px_2.5px_0px_#a288c7]"
            >
              <GlobeIcon className="mr-1 ml-2 h-3.5 w-3.5 shrink-0 text-[#6f5894]" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={tzMode === 'local'}
                title={`Your local timezone (${viewerTzShort})`}
                onClick={() => setTzMode('local')}
                className={`h-7 cursor-pointer rounded-full px-2.5 text-[11px] font-bold tracking-[0.03em] whitespace-nowrap transition focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none ${
                  tzMode === 'local'
                    ? 'bg-[#1d1d1f] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                {localTzButtonLabel}
              </button>
              <button
                type="button"
                aria-pressed={tzMode === 'ict'}
                title="Bangkok Time (ICT · UTC+7)"
                onClick={() => setTzMode('ict')}
                className={`h-7 cursor-pointer rounded-full px-2.5 text-[11px] font-bold tracking-[0.03em] whitespace-nowrap transition focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none ${
                  tzMode === 'ict'
                    ? 'bg-[#1d1d1f] text-white'
                    : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                }`}
              >
                ICT
              </button>
            </div>

            {/* Desktop Header Row Slide Buttons when > 4 events */}
            {events.length > 4 && (
              <div className="hidden items-center gap-1.5 lg:flex">
                <button
                  type="button"
                  aria-label="Slide to previous row of events"
                  disabled={!canPrev}
                  onClick={() => slideByDirection(-1)}
                  className="grid h-9 w-9 place-items-center rounded-full border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[2.5px_2.5px_0px_#a288c7] transition hover:bg-[#a288c7] hover:text-white active:translate-y-0.5 disabled:border-[#1d1d1f]/15 disabled:bg-white/60 disabled:text-[#1d1d1f]/30 disabled:shadow-none"
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </button>
                <span className="px-1.5 text-[11.5px] font-bold tracking-wide text-[#6f5894] tabular-nums">
                  Row {pageIdx + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label="Slide to next row of events"
                  disabled={!canNext}
                  onClick={() => slideByDirection(1)}
                  className="grid h-9 w-9 place-items-center rounded-full border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[2.5px_2.5px_0px_#a288c7] transition hover:bg-[#a288c7] hover:text-white active:translate-y-0.5 disabled:border-[#1d1d1f]/15 disabled:bg-white/60 disabled:text-[#1d1d1f]/30 disabled:shadow-none"
                >
                  <ChevronRightIcon className="h-4 w-4" />
                </button>
              </div>
            )}

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditing(v => !v)
                  setNotice(null)
                  setErrorMsg(null)
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11.5px] font-semibold shadow-xs transition ${
                  isInlineEditing
                    ? 'bg-[#a288c7] text-white'
                    : 'border border-[#a288c7]/60 bg-white text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
                }`}
              >
                {isInlineEditing ? (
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
        </ScrollReveal>

        {/* Inline Event Editor (Admin Only — Persists to PostgreSQL upcoming_events) */}
        {isInlineEditing && (
          <form
            onSubmit={handleSubmit}
            className="mb-10 rounded-3xl border-2 border-[#1d1d1f] bg-white p-5 shadow-[5px_5px_0px_#a288c7] sm:p-6"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-bold text-[#1d1d1f]">
                {editingId ? 'Edit Upcoming Event' : `Add New Upcoming Event (${events.length} active)`}
              </p>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[12px] font-semibold text-[#6f5894] hover:underline"
                >
                  Cancel Edit
                </button>
              ) : (
                <span className="rounded-full bg-[#f2eef8] px-3 py-1 text-[11px] font-semibold text-[#6f5894]">
                  4 per row · extra events slide smoothly left / right
                </span>
              )}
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
              <PhotoUploader label="Drop Your Event Photo" value={imageUrl} onChange={setImageUrl} />

              <div className="flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                  <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_1.15fr]">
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
                      <p className="mt-1 text-[11px] text-[#6e6e73]">Shown prominently on the pass</p>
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
                    {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Event'}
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

      {/* Metallic Hanging Rail + Swinging Event Passes — Apple scroll-linked scale-to-focus stage */}
      <AppleShowcaseStage fromScale={0.964} fromY={22} className="relative z-10 mt-2 w-full">
        {/* Continuous Brushed Metallic Rail */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative mx-auto h-[10px] w-[min(100%-24px,1240px)] rounded-full shadow-[0_6px_14px_rgba(29,29,31,0.16)]"
          style={{
            background:
              'linear-gradient(to bottom, #e4e4e7 0%, #ffffff 22%, #a1a1aa 58%, #52525b 100%)',
          }}
        >
          <span className="absolute top-1/2 left-1 hidden h-7 w-3.5 -translate-y-1/2 rounded-[3px] bg-gradient-to-r from-[#d4d4d8] via-[#71717a] to-[#3f3f46] shadow-md sm:block" />
          <span className="absolute top-1/2 right-1 hidden h-7 w-3.5 -translate-y-1/2 rounded-[3px] bg-gradient-to-r from-[#d4d4d8] via-[#71717a] to-[#3f3f46] shadow-md sm:block" />
        </div>

        {/* Cards Row — Smooth Swipe on Mobile + Whole-Row Slide on Desktop */}
        {events.length === 0 ? (
          <div className="mx-auto mt-10 max-w-md rounded-3xl border border-[#1d1d1f]/10 bg-white px-6 py-12 text-center">
            <p className="text-[15px] font-bold text-[#1d1d1f]">No upcoming events yet</p>
            <p className="mt-1 text-[13px] text-[#6e6e73]">
              Check back soon or follow @taeotsunaide on X for new announcements!
            </p>
          </div>
        ) : (
          <div className="relative mx-auto max-w-[1220px]">
            {/* Desktop Side Quick-Slide Arrows when > 4 events */}
            {events.length > 4 && (
              <>
                <button
                  type="button"
                  aria-label="Previous events row"
                  disabled={!canPrev}
                  onClick={() => slideByDirection(-1)}
                  className="absolute top-[235px] left-1 z-30 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] hover:text-white active:scale-95 disabled:pointer-events-none disabled:opacity-0 xl:grid"
                >
                  <ChevronLeftIcon className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next events row"
                  disabled={!canNext}
                  onClick={() => slideByDirection(1)}
                  className="absolute top-[235px] right-1 z-30 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border-2 border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] hover:text-white active:scale-95 disabled:pointer-events-none disabled:opacity-0 xl:grid"
                >
                  <ChevronRightIcon className="h-5 w-5" />
                </button>
              </>
            )}

            <div
              ref={railRef}
              onScroll={syncCarouselMetrics}
              className={`flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pt-0 pb-12 [scrollbar-width:none] sm:gap-5 sm:px-8 lg:gap-4 xl:gap-5 xl:px-7 [&::-webkit-scrollbar]:hidden ${
                events.length <= 2 ? 'md:justify-center' : ''
              } ${
                events.length <= 4 ? 'lg:justify-center' : 'lg:justify-start'
              }`}
            >
              {events.map((ev, idx) => (
                <HangingEventCard
                  key={ev.id}
                  event={ev}
                  index={idx}
                  totalCount={events.length}
                  isNearest={ev.id === nearestEventId}
                  inView={inView}
                  editing={isInlineEditing}
                  tzMode={tzMode}
                  onEdit={startEdit}
                  onDelete={id => void handleDelete(id)}
                  onExpire={handleEventExpire}
                />
              ))}
            </div>
          </div>
        )}

        {/* Theme-Matched Carousel Bar — Visible on Mobile (2+ cards) & Desktop (5+ cards) */}
        {events.length > 1 && showCarouselControls && (
          <div
            className={`relative z-10 -mt-1 flex flex-col items-center gap-2 px-4 ${
              events.length <= 4 ? 'lg:hidden' : ''
            }`}
          >
            <div
              className="inline-flex items-center gap-2 rounded-full border-2 border-[#1d1d1f] bg-white px-2.5 py-1.5 shadow-[4px_4px_0px_#a288c7]"
              role="group"
              aria-label="Upcoming events slide controls"
            >
              <button
                type="button"
                aria-label="Slide left"
                disabled={!canPrev && pageIdx <= 0}
                onClick={() => slideByDirection(-1)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#f2eef8] px-3 text-[11.5px] font-bold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white active:scale-95 disabled:opacity-35 disabled:hover:bg-[#f2eef8] disabled:hover:text-[#6f5894]"
              >
                <ChevronLeftIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>

              <div className="flex items-center gap-1 px-1">
                {Array.from({ length: pageCount }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={isDesktopViewport ? `Row ${idx + 1}` : `Event ${idx + 1}`}
                    aria-current={pageIdx === idx}
                    onClick={() => jumpToPage(idx)}
                    className="grid h-7 min-w-[22px] place-items-center rounded-full px-0.5 transition active:scale-90"
                  >
                    <span
                      className={`block h-2.5 rounded-full transition-all duration-300 ${
                        pageIdx === idx
                          ? 'w-7 bg-[#a288c7] shadow-[0_0_8px_rgba(162,136,199,0.7)]'
                          : 'w-2.5 bg-[#1d1d1f]/20 hover:bg-[#a288c7]/50'
                      }`}
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Slide right"
                disabled={!canNext && pageIdx >= pageCount - 1}
                onClick={() => slideByDirection(1)}
                className="inline-flex h-8 items-center gap-1 rounded-full bg-[#f2eef8] px-3 text-[11.5px] font-bold text-[#6f5894] transition hover:bg-[#a288c7] hover:text-white active:scale-95 disabled:opacity-35 disabled:hover:bg-[#f2eef8] disabled:hover:text-[#6f5894]"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="text-[11px] font-medium text-[#6e6e73]">
              {isDesktopViewport
                ? `Showing row ${pageIdx + 1} of ${pageCount} · ${events.length} upcoming events`
                : `Swipe left/right or tap Prev · Next (${pageIdx + 1} / ${events.length})`}
            </p>
          </div>
        )}
      </AppleShowcaseStage>
    </section>
  )
})
