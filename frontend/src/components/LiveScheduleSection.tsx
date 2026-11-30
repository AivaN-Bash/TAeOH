import { useMemo, useState } from 'react'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  ClockIcon,
  Gamepad2Icon,
  MicIcon,
  PencilIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import {
  DEFAULT_SITE_COPY,
  parseScheduleEvents,
  type ScheduleEvent,
  type SiteCopy,
  type StreamCategory,
} from '@/data/siteCopy'

interface LiveScheduleSectionProps {
  siteCopy?: SiteCopy
  editMode?: boolean
  onEditSection?: () => void
}

function toDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

function CategoryBadge({ category }: { category: StreamCategory }) {
  const icon =
    category === 'Game' ? (
      <Gamepad2Icon className="h-3 w-3" />
    ) : category === 'Singing' ? (
      <MicIcon className="h-3 w-3" />
    ) : category === 'Collab' ? (
      <UsersIcon className="h-3 w-3" />
    ) : (
      <SparklesIcon className="h-3 w-3" />
    )

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f2eef8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6f5894]">
      {icon}
      {category}
    </span>
  )
}

export function LiveScheduleSection({
  siteCopy = DEFAULT_SITE_COPY,
  editMode,
  onEditSection,
}: LiveScheduleSectionProps) {
  const events = useMemo(
    () => parseScheduleEvents(siteCopy.scheduleEventsJson),
    [siteCopy.scheduleEventsJson]
  )

  const todayKey = toDateKey(new Date())
  const upcomingEvents = useMemo(
    () => events.filter(e => e.date >= todayKey),
    [events, todayKey]
  )

  // Default to the next upcoming live date if available, otherwise today
  const [selectedDate, setSelectedDate] = useState<Date>(() =>
    upcomingEvents[0] ? parseDateKey(upcomingEvents[0].date) : new Date()
  )

  const selectedKey = toDateKey(selectedDate)

  const eventsByDate = useMemo(() => {
    const map = new Map<string, ScheduleEvent[]>()
    for (const evt of events) {
      const list = map.get(evt.date) ?? []
      list.push(evt)
      map.set(evt.date, list)
    }
    return map
  }, [events])

  const liveDates = useMemo(
    () => Array.from(eventsByDate.keys()).map(parseDateKey),
    [eventsByDate]
  )

  const selectedEvents = eventsByDate.get(selectedKey) ?? []

  const formattedSelectedDate = selectedDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })

  return (
    <section id="schedule" className="border-t border-[#1d1d1f]/8 bg-[#ede7f6] py-14 text-[#1d1d1f] sm:py-18">
      <div className="mx-auto w-[min(100%-32px,960px)] sm:w-[min(100%-48px,960px)]">
        {/* Compact Editorial Header */}
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white px-3 py-1 text-[11px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Edit Live Schedule
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#6f5894] shadow-xs">
                <CalendarIcon className="h-4 w-4" />
              </span>
              <h2 className="font-impact text-[clamp(32px,5vw,50px)] leading-none tracking-[0.015em] text-[#1d1d1f] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
                {siteCopy.scheduleTitle}
              </h2>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6e6e73] sm:text-[14px]">
              {siteCopy.scheduleSubtitle}
            </p>
          </div>

          <a
            href="https://x.com/taeotsunaide"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-full border border-[#1d1d1f]/15 bg-white px-4 text-[11.5px] font-semibold text-[#1d1d1f] shadow-xs transition hover:-translate-y-0.5 hover:border-[#a288c7] hover:text-[#6f5894] sm:self-end"
          >
            <span>@taeotsunaide</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Interactive Calendar + Day Stream Details Card */}
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border-2 border-[#1d1d1f] bg-white shadow-[6px_6px_0px_#a288c7] md:grid-cols-[auto_1fr]">
          {/* Left: Calendar Picker */}
          <div className="flex flex-col items-center justify-center border-b border-[#1d1d1f]/10 bg-[#fbfafd] p-4 sm:p-6 md:border-r md:border-b-0">
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={date => {
                if (date) setSelectedDate(date)
              }}
              modifiers={{ hasLive: liveDates }}
              modifiersClassNames={{
                hasLive:
                  'font-bold [&>button]:bg-[#f2eef8] [&>button]:text-[#6f5894] [&>button]:ring-1 [&>button]:ring-[#a288c7]/45 [&[data-selected]>button]:bg-[#a288c7] [&[data-selected]>button]:text-white [&[data-selected]>button]:ring-0',
              }}
            />

            {/* Minimal Legend */}
            <div className="mt-3 flex items-center gap-4 text-[11px] font-medium text-[#6e6e73]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#a288c7]" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-[#a288c7] bg-[#f2eef8]" />
                Has Live Stream
              </span>
            </div>
          </div>

          {/* Right: Selected Day Details + Upcoming Streams */}
          <div className="flex flex-col justify-between p-5 sm:p-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d1d1f]/8 pb-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#6e6e73] uppercase">
                    Selected Date
                  </p>
                  <h3 className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-[#1d1d1f] sm:text-[22px]">
                    {formattedSelectedDate}
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.08em] uppercase ${
                    selectedEvents.length > 0
                      ? 'bg-[#a288c7] text-white'
                      : 'bg-[#f5f5f7] text-[#6e6e73]'
                  }`}
                >
                  {selectedEvents.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                  )}
                  {selectedEvents.length > 0 ? 'Live Day' : 'Rest Day'}
                </span>
              </div>

              {selectedEvents.length > 0 ? (
                <ul className="mt-5 space-y-3">
                  {selectedEvents.map(evt => {
                    const streamUrl =
                      evt.platform === 'Twitch'
                        ? 'https://www.twitch.tv/t4eoh'
                        : 'https://www.youtube.com/c/TAeOH'

                    return (
                      <li
                        key={evt.id}
                        className="rounded-2xl border border-[#1d1d1f]/10 bg-[#fbfafd] p-4 transition hover:border-[#a288c7]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#1d1d1f] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                              <ClockIcon className="h-3 w-3" />
                              {evt.time || 'TBA'}
                            </span>
                            <CategoryBadge category={evt.category} />
                          </div>
                          <a
                            href={streamUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#6f5894] hover:underline"
                          >
                            {evt.platform}
                            <ArrowUpRightIcon className="h-3 w-3" />
                          </a>
                        </div>
                        <p className="mt-2.5 text-[15px] leading-snug font-bold text-[#1d1d1f] sm:text-[16px]">
                          {evt.title}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="mt-5 rounded-2xl bg-[#f5f5f7] px-5 py-6 text-center">
                  <p className="text-[14px] font-semibold text-[#1d1d1f]">Rest Day</p>
                  <p className="mt-1 text-[12.5px] text-[#6e6e73]">
                    No stream scheduled for this date. Check the highlighted dates on the calendar!
                  </p>
                </div>
              )}
            </div>

            {/* Upcoming Live Quick-Jump Strip */}
            {upcomingEvents.length > 0 && (
              <div className="mt-6 border-t border-[#1d1d1f]/8 pt-4">
                <p className="mb-2.5 text-[11px] font-semibold tracking-[0.12em] text-[#6e6e73] uppercase">
                  Upcoming Streams ({upcomingEvents.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {upcomingEvents.slice(0, 4).map(evt => {
                    const isSelected = evt.date === selectedKey
                    const d = parseDateKey(evt.date)
                    const shortLabel = d.toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })

                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => setSelectedDate(d)}
                        className={`inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold transition ${
                          isSelected
                            ? 'bg-[#1d1d1f] text-white'
                            : 'bg-[#f2eef8] text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
                        }`}
                      >
                        <span className="shrink-0 tabular-nums">{shortLabel}</span>
                        <span className="truncate max-w-[140px] opacity-85">{evt.title}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
