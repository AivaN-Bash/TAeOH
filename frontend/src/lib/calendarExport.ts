export type DisplayTimezoneMode = 'ict' | 'local'

const CLOCK_TIME_RE = /^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function getViewerTimezoneShort(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date())
    const tz = parts.find(p => p.type === 'timeZoneName')?.value
    return tz && tz.trim().length > 0 ? tz : 'Local'
  } catch {
    return 'Local'
  }
}

export function isViewerInBangkokTimezone(): boolean {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return tz === 'Asia/Bangkok' || tz === 'Asia/Ho_Chi_Minh' || tz === 'Asia/Phnom_Penh'
  } catch {
    return false
  }
}

/**
 * Parses a TAeOH ICT (UTC+7) schedule date + clock time into a real UTC Date instance.
 * Returns null gracefully for non-clock labels like "TBA" or "Late Night".
 */
export function parseIctScheduleDateTime(dateKey: string, timeStr?: string): Date | null {
  const dateMatch = ISO_DATE_RE.exec((dateKey || '').trim())
  if (!dateMatch) return null
  const year = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const day = Number(dateMatch[3])
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null

  const cleanTime = (timeStr || '').trim()
  const timeMatch = CLOCK_TIME_RE.exec(cleanTime)
  if (!timeMatch) return null

  let hours = Number(timeMatch[1])
  const minutes = Number(timeMatch[2])
  const meridiem = timeMatch[3]?.toLowerCase()
  if (meridiem === 'pm' && hours < 12) hours += 12
  if (meridiem === 'am' && hours === 12) hours = 0
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null

  // Asia/Bangkok is fixed UTC+07:00 year-round (no DST)
  const utcMs = Date.UTC(year, month - 1, day, hours - 7, minutes, 0, 0)
  const parsed = new Date(utcMs)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/**
 * Parses an UpcomingEvent ISO string ("YYYY-MM-DDTHH:mm") assuming ICT (UTC+7) if no offset is present.
 */
export function parseUpcomingEventDate(eventDate: string): Date | null {
  const raw = (eventDate || '').trim()
  if (!raw) return null
  const hasExplicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  const normalized = hasExplicitZone ? raw : `${raw}+07:00`
  const parsed = new Date(normalized)
  if (!Number.isNaN(parsed.getTime())) return parsed
  const fallback = new Date(raw)
  return Number.isNaN(fallback.getTime()) ? null : fallback
}

export function formatScheduleTime(
  dateKey: string,
  rawTime: string,
  mode: DisplayTimezoneMode
): { timeLabel: string; dateShiftNote?: string; tzLabel: string; canExport: boolean } {
  const parsed = parseIctScheduleDateTime(dateKey, rawTime)
  if (!parsed) {
    return {
      timeLabel: rawTime || 'TBA',
      tzLabel: 'ICT',
      canExport: false,
    }
  }

  if (mode === 'ict') {
    const hhmm = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed)
    return {
      timeLabel: hhmm,
      tzLabel: 'ICT',
      canExport: true,
    }
  }

  const localTime = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed)

  const localDateKey = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(parsed)

  let dateShiftNote: string | undefined
  if (localDateKey !== dateKey) {
    dateShiftNote = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
    }).format(parsed)
  }

  return {
    timeLabel: localTime,
    dateShiftNote,
    tzLabel: getViewerTimezoneShort(),
    canExport: true,
  }
}

export function formatUpcomingDateBadge(
  eventDate: string,
  mode: DisplayTimezoneMode
): string {
  const parsed = parseUpcomingEventDate(eventDate)
  if (!parsed) return eventDate
  const opts: Intl.DateTimeFormatOptions = {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...(mode === 'ict' ? { timeZone: 'Asia/Bangkok' } : {}),
  }
  const formatted = new Intl.DateTimeFormat('en-US', opts).format(parsed)
  const tz = mode === 'ict' ? 'ICT' : getViewerTimezoneShort()
  return `${formatted} ${tz}`
}

function toIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}00Z`
  )
}

function escapeIcsText(input: string): string {
  return (input || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;')
}

export function buildGoogleCalendarUrl(opts: {
  title: string
  startDate: Date
  durationHours?: number
  details?: string
  location?: string
}): string {
  const endDate = new Date(opts.startDate.getTime() + (opts.durationHours ?? 2) * 3600_000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${toIcsUtcStamp(opts.startDate)}/${toIcsUtcStamp(endDate)}`,
    ...(opts.details ? { details: opts.details } : {}),
    ...(opts.location ? { location: opts.location } : {}),
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

export function downloadEventIcs(opts: {
  id: string
  title: string
  startDate: Date
  durationHours?: number
  description?: string
  url?: string
}) {
  const endDate = new Date(opts.startDate.getTime() + (opts.durationHours ?? 2) * 3600_000)
  const nowStamp = toIcsUtcStamp(new Date())
  const safeId = (opts.id || 'event').replace(/[^a-zA-Z0-9_-]/g, '')
  const safeUrl = opts.url ? opts.url.replace(/[\r\n]+/g, '').trim() : ''
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TAeOH//Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:taeoh-${safeId}@taeoh.live`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${toIcsUtcStamp(opts.startDate)}`,
    `DTEND:${toIcsUtcStamp(endDate)}`,
    `SUMMARY:${escapeIcsText(opts.title)}`,
    ...(opts.description ? [`DESCRIPTION:${escapeIcsText(opts.description)}`] : []),
    ...(safeUrl ? [`URL:${safeUrl}`, `LOCATION:${escapeIcsText(safeUrl)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  const blob = new Blob([`${lines.join('\r\n')}\r\n`], { type: 'text/calendar;charset=utf-8' })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = `taeoh-${safeId || 'stream'}.ics`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}
