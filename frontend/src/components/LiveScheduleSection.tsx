import { memo, useMemo, useState } from 'react'
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  Gamepad2Icon,
  MicIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import { Calendar } from '@/components/ui/calendar'
import {
  DEFAULT_SITE_COPY,
  getBangkokTodayKey,
  parseScheduleEvents,
  type ScheduleEvent,
  type SiteCopy,
  type StreamCategory,
} from '@/data/siteCopy'
import { useSectionInView } from '@/lib/useInView'

interface LiveScheduleSectionProps {
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onSaveScheduleEvents?: (nextEvents: ScheduleEvent[]) => Promise<void>
  editMode?: boolean
  onEditSection?: () => void
}

const CATEGORIES: StreamCategory[] = ['Game', 'Singing', 'Collab', 'Chatting', 'Special']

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

export const LiveScheduleSection = memo(function LiveScheduleSection({
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onSaveScheduleEvents,
  editMode,
  onEditSection,
}: LiveScheduleSectionProps) {
  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const events = useMemo(
    () => parseScheduleEvents(siteCopy.scheduleEventsJson),
    [siteCopy.scheduleEventsJson]
  )

  const todayKey = getBangkokTodayKey()
  const upcomingEvents = useMemo(
    () => events.filter(e => e.date >= todayKey),
    [events, todayKey]
  )

  // Always open on Today (Asia/Bangkok) so visitors immediately see today's status & current month
  const [selectedDate, setSelectedDate] = useState<Date>(() => parseDateKey(todayKey))
  const [displayMonth, setDisplayMonth] = useState<Date>(() => parseDateKey(todayKey))

  // Effortless inline calendar edit mode (admin only)
  const [calendarEditing, setCalendarEditing] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newTime, setNewTime] = useState('21:00')
  const [newCategory, setNewCategory] = useState<StreamCategory>('Game')
  const [newPlatform, setNewPlatform] = useState<'YouTube' | 'Twitch'>('YouTube')
  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [errorNotice, setErrorNotice] = useState<string | null>(null)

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

  const todayLiveDates = useMemo(
    () => liveDates.filter(d => toDateKey(d) === todayKey),
    [liveDates, todayKey]
  )

  const todayDate = useMemo(() => parseDateKey(todayKey), [todayKey])
  const todayMonthShort = todayDate.toLocaleDateString('en-US', { month: 'short' })
  const todayDayNum = todayDate.getDate()
  const hasTodayLive = todayLiveDates.length > 0

  const selectedEvents = eventsByDate.get(selectedKey) ?? []

  const formattedSelectedDate = selectedDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })

  const shortSelectedDate = selectedDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })

  const persistEvents = async (nextEvents: ScheduleEvent[], message: string) => {
    if (!onSaveScheduleEvents) return
    setSaving(true)
    setErrorNotice(null)
    setSavedNotice(null)
    try {
      await onSaveScheduleEvents(nextEvents)
      setSavedNotice(message)
      window.setTimeout(() => setSavedNotice(null), 2600)
    } catch {
      setErrorNotice('Could not save — please sign in again in Studio.')
    } finally {
      setSaving(false)
    }
  }

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim() || saving) return
    const nextEvent: ScheduleEvent = {
      id: `evt-${Date.now()}`,
      date: selectedKey,
      time: newTime.trim() || '21:00',
      title: newTitle.trim(),
      category: newCategory,
      platform: newPlatform,
    }
    const nextEvents = [...events, nextEvent].sort(
      (a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '')
    )
    setNewTitle('')
    await persistEvents(nextEvents, `Added to ${shortSelectedDate}!`)
  }

  const handleQuickDelete = async (id: string) => {
    if (saving) return
    const nextEvents = events.filter(ev => ev.id !== id)
    await persistEvents(nextEvents, 'Removed stream!')
  }

  return (
    <section
      ref={sectionRef}
      id="schedule"
      data-offscreen={inView ? undefined : 'true'}
      className="border-t border-[#1d1d1f]/8 bg-[#ede7f6] py-14 text-[#1d1d1f] sm:py-18"
    >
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
                Edit Heading Text
              </button>
            )}
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2.5 sm:gap-y-1">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(todayDate)
                    setDisplayMonth(todayDate)
                  }}
                  title={hasTodayLive ? 'Jump to today — stream scheduled!' : 'Jump to today'}
                  aria-label={`Jump to today, ${todayMonthShort} ${todayDayNum}${hasTodayLive ? ' (stream today)' : ''}`}
                  className={`group relative inline-flex h-[42px] w-[42px] shrink-0 cursor-pointer appearance-none rounded-[11px] border-0 bg-transparent p-0 select-none transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-95 focus-visible:ring-2 focus-visible:ring-[#6f5894] focus-visible:ring-offset-2 focus-visible:ring-offset-[#ede7f6] focus-visible:outline-none sm:h-[46px] sm:w-[48px] sm:rounded-[12px] ${
                    hasTodayLive
                      ? 'shadow-[2.5px_2.5px_0px_#1d1d1f,0_6px_14px_-4px_rgba(141,114,181,0.42)] hover:shadow-[3.5px_3.5px_0px_#1d1d1f,0_8px_18px_-4px_rgba(141,114,181,0.5)]'
                      : 'shadow-[2.5px_2.5px_0px_#a288c7] hover:shadow-[3.5px_3.5px_0px_#a288c7]'
                  }`}
                >
                  <span
                    className={
                      hasTodayLive
                        ? 'p5-prism-tile flex h-full w-full rounded-[11px] sm:rounded-[12px]'
                        : 'flex h-full w-full'
                    }
                  >
                    <span
                      className={`isolate flex h-full w-full flex-col overflow-hidden bg-[#1d1d1f] ${
                        hasTodayLive
                          ? 'rounded-[9px] sm:rounded-[10px]'
                          : 'rounded-[11px] sm:rounded-[12px]'
                      }`}
                    >
                      <span className="flex h-[16px] w-full items-center justify-center bg-[#5a4280] pl-[0.05em] text-[10px] leading-none font-bold tracking-[0.05em] whitespace-nowrap text-white uppercase transition-colors duration-200 group-hover:bg-[#6f549b] sm:h-[18px] sm:text-[11px]">
                        {todayMonthShort}
                      </span>
                      <span className="flex w-full flex-1 items-center justify-center text-[15px] leading-none font-extrabold tracking-[-0.02em] whitespace-nowrap text-white tabular-nums sm:text-[17px]">
                        {todayDayNum}
                      </span>
                    </span>
                  </span>
                </button>
                <h2 className="font-impact text-[clamp(32px,5vw,50px)] leading-none tracking-[0.015em] text-[#1d1d1f] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
                  {siteCopy.scheduleTitle}
                </h2>
              </div>
              <span className="font-script script-prism-text inline-block rotate-0 pr-1 text-[21px] leading-tight font-bold select-none sm:-rotate-3 sm:pl-1 sm:text-[clamp(22px,3vw,29px)]">
                On Air · Starlight Calendar
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#6e6e73] sm:text-[14px]">
              {calendarEditing
                ? 'Tap any date on the calendar, type what you will stream, and tap Add — saves automatically!'
                : siteCopy.scheduleSubtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:flex-nowrap sm:self-end">
            {isAdminLoggedIn && onSaveScheduleEvents && (
              <button
                type="button"
                onClick={() => {
                  setCalendarEditing(v => !v)
                  setSavedNotice(null)
                  setErrorNotice(null)
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11.5px] font-semibold shadow-xs transition hover:-translate-y-0.5 ${
                  calendarEditing
                    ? 'bg-[#a288c7] text-white'
                    : 'border border-[#a288c7]/60 bg-white text-[#6f5894] hover:bg-[#a288c7] hover:text-white'
                }`}
              >
                {calendarEditing ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>Done</span>
                  </>
                ) : (
                  <>
                    <PencilIcon className="h-3.5 w-3.5" />
                    <span>Edit Calendar</span>
                  </>
                )}
              </button>
            )}

            <a
              href="https://x.com/taeotsunaide"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-white px-4 text-[11.5px] font-semibold text-[#1d1d1f] shadow-xs transition hover:-translate-y-0.5 hover:border-[#a288c7] hover:text-[#6f5894]"
            >
              <span>@taeotsunaide</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Interactive Calendar + Day Stream Details Card */}
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border-2 border-[#1d1d1f] bg-white shadow-[6px_6px_0px_#a288c7] md:grid-cols-[auto_1fr]">
          {/* Left: Calendar Picker */}
          <div className="flex flex-col items-center justify-center border-b border-[#1d1d1f]/10 bg-[#fbfafd] p-4 sm:p-6 md:border-r md:border-b-0">
            <Calendar
              mode="single"
              month={displayMonth}
              onMonthChange={setDisplayMonth}
              selected={selectedDate}
              onSelect={date => {
                if (date) {
                  setSelectedDate(date)
                  setDisplayMonth(date)
                }
              }}
              modifiers={{
                hasLive: liveDates,
                todayLive: todayLiveDates,
              }}
              modifiersClassNames={{
                hasLive:
                  'font-bold [&>button]:bg-[#1d1d1f] [&>button]:!text-white [&>button]:shadow-[0_3px_10px_-3px_rgba(29,29,31,0.38)] [&>button]:ring-0 hover:[&>button]:bg-[#2e2b36] hover:[&>button]:!text-white [&[data-outside]>button]:bg-[#1d1d1f]/70 [&[data-outside]>button]:!text-white/95 [&[data-selected]>button]:bg-[#a288c7] [&[data-selected]>button]:!text-white [&[data-selected]>button]:ring-2 [&[data-selected]>button]:ring-[#1d1d1f] [&[data-selected]>button]:ring-offset-2 [&[data-selected]>button]:ring-offset-[#fbfafd] [&[data-selected]>button]:shadow-[0_4px_14px_-2px_rgba(162,136,199,0.6)] [&[data-selected]>button]:hover:bg-[#8d72b5] [&[data-selected]>button]:hover:!text-white',
                todayLive: 'p5-prism-day [&>button]:ring-0',
              }}
            />

            {/* Minimal Legend */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[11px] font-medium text-[#6e6e73] not-italic">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#f2eef8] ring-[1.5px] ring-[#a288c7]" />
                Today
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#a288c7]" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1d1d1f]" />
                Live Stream
              </span>
            </div>
          </div>

          {/* Right: Selected Day Details + Effortless Inline Editor */}
          <div className="flex flex-col justify-between p-5 sm:p-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d1d1f]/8 pb-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#6e6e73] uppercase">
                    {calendarEditing ? 'Editing Date' : 'Selected Date'}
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

              {/* Instant Saved / Error Feedback */}
              {savedNotice && (
                <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#f2eef8] px-3.5 py-2 text-[12px] font-semibold text-[#6f5894]">
                  <CheckIcon className="h-3.5 w-3.5" />
                  {savedNotice}
                </div>
              )}
              {errorNotice && (
                <div className="mt-3 rounded-xl bg-red-50 px-3.5 py-2 text-[12px] font-semibold text-red-600">
                  {errorNotice}
                </div>
              )}

              {/* Existing Streams on Selected Date */}
              {selectedEvents.length > 0 ? (
                <ul className="mt-4 space-y-2.5">
                  {selectedEvents.map(evt => {
                    const streamUrl =
                      evt.platform === 'Twitch'
                        ? 'https://www.twitch.tv/t4eoh'
                        : 'https://www.youtube.com/c/TAeOH'

                    return (
                      <li
                        key={evt.id}
                        className="p5-prism-frame transition duration-300 hover:-translate-y-0.5"
                      >
                        <div className="flex flex-col gap-3 rounded-[14px] bg-[#fbfafd] p-4 lg:flex-row lg:items-center lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex -skew-x-6 items-center gap-1 rounded-md bg-[#1d1d1f] px-2.5 py-0.5 text-[11px] font-bold text-white tabular-nums shadow-[2px_2px_0px_#a288c7]">
                                  <ClockIcon className="h-3 w-3" />
                                  {evt.time || 'TBA'}
                                </span>
                                <CategoryBadge category={evt.category} />
                              </div>

                              {calendarEditing && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => void handleQuickDelete(evt.id)}
                                  className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 transition hover:bg-red-100 disabled:opacity-40"
                                >
                                  <Trash2Icon className="h-3 w-3" />
                                  Remove
                                </button>
                              )}
                            </div>
                            <p className="mt-2.5 text-[15px] leading-snug font-bold text-[#1d1d1f] sm:text-[16px]">
                              {evt.title}
                            </p>
                          </div>

                          {!calendarEditing && (
                            <a
                              href={streamUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-full border-2 border-[#1d1d1f] bg-[#1d1d1f] px-4 text-[12px] font-bold tracking-[0.04em] whitespace-nowrap text-white not-italic shadow-[2.5px_2.5px_0px_#a288c7] transition hover:bg-[#2c2735] hover:shadow-[3px_3px_0px_#8d72b5] active:scale-[0.98] lg:h-9.5 lg:w-auto"
                            >
                              {evt.platform === 'Twitch' ? (
                                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 fill-[#c084fc]" aria-hidden="true">
                                  <path d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z" />
                                </svg>
                              ) : (
                                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-[#ff3b5c]" aria-hidden="true">
                                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                                </svg>
                              )}
                              <span>Watch on {evt.platform}</span>
                              <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0 text-[#d4c4ec]" />
                            </a>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                !calendarEditing && (
                  <div className="mt-5 rounded-2xl bg-[#f5f5f7] px-5 py-6 text-center">
                    <p className="text-[14px] font-semibold text-[#1d1d1f]">Rest Day</p>
                    <p className="mt-1 text-[12.5px] text-[#6e6e73]">
                      No stream scheduled for this date. Check the highlighted dates on the calendar!
                    </p>
                  </div>
                )
              )}

              {/* Effortless 1-Tap Inline Add Stream Form (Admin Only) */}
              {calendarEditing && (
                <form
                  onSubmit={handleQuickAdd}
                  className="mt-4 space-y-3 rounded-2xl border border-[#a288c7]/40 bg-[#f7f4fb] p-4"
                >
                  <p className="text-[12px] font-bold text-[#6f5894]">
                    Add a live stream on {shortSelectedDate}
                  </p>

                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    placeholder="What game or stream? (e.g. Persona 3 Reload)"
                    className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-white px-3.5 text-[14px] text-[#1d1d1f] placeholder:text-[#6e6e73]/70 focus:border-[#a288c7] focus:outline-none"
                  />

                  {/* Free-text Time Input */}
                  <div className="relative">
                    <ClockIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6e6e73]" />
                    <input
                      type="text"
                      value={newTime}
                      onChange={e => setNewTime(e.target.value)}
                      aria-label="Stream time"
                      placeholder="Time (e.g. 20:30, Late Night, TBA)"
                      className="h-10 w-full rounded-xl border border-[#d2d2d7] bg-white pr-3.5 pl-10 text-[13.5px] font-medium text-[#1d1d1f] placeholder:text-[#6e6e73]/70 focus:border-[#a288c7] focus:outline-none"
                    />
                  </div>

                  {/* Quick Category + Platform Pills */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORIES.map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setNewCategory(cat)}
                          className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                            newCategory === cat
                              ? 'bg-[#a288c7] text-white'
                              : 'bg-white text-[#6e6e73] hover:text-[#1d1d1f]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex rounded-full bg-white p-0.5">
                      {(['YouTube', 'Twitch'] as const).map(plat => (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => setNewPlatform(plat)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            newPlatform === plat
                              ? 'bg-[#1d1d1f] text-white'
                              : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                          }`}
                        >
                          {plat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={saving || !newTitle.trim()}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#a288c7] text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#8d72b5] disabled:opacity-45"
                  >
                    <PlusIcon className="h-4 w-4" />
                    {saving ? 'Saving...' : `Add to ${shortSelectedDate}`}
                  </button>
                </form>
              )}
            </div>

            {/* Upcoming Live Quick-Jump Cards — Persona-inspired stacked date block + Starlight ticket layout */}
            {upcomingEvents.length > 0 && (
              <div
                className="mt-6 border-t border-[#1d1d1f]/10 pt-4 not-italic"
                style={{ fontFamily: "-apple-system, BlinkMacSystemFont, 'Kanit', 'Segoe UI', sans-serif" }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-1 -skew-x-12 rounded-[1px] bg-[#a288c7]"
                    />
                    <p className="text-[11px] font-bold tracking-[0.14em] text-[#1d1d1f] uppercase">
                      Upcoming Streams
                    </p>
                    <span className="inline-flex h-[19px] min-w-[22px] items-center justify-center rounded-md bg-[#16151a] px-1.5 text-[10px] leading-none font-bold text-white tabular-nums shadow-[2px_2px_0px_#a288c7]">
                      {upcomingEvents.length}
                    </span>
                  </div>
                  <span className="text-[10.5px] font-medium text-[#6e6e73]">
                    Tap to view
                  </span>
                </div>

                {(() => {
                  const visibleUpcoming = upcomingEvents.slice(0, 4)
                  const count = visibleUpcoming.length
                  const gridClass =
                    count === 1 ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'

                  return (
                    <div className={gridClass}>
                      {visibleUpcoming.map((evt, idx) => {
                        const isSelected = evt.date === selectedKey
                        const isNext = idx === 0
                        const spanFull = count === 3 && idx === 0
                        const d = parseDateKey(evt.date)
                        const monthShort = d
                          .toLocaleDateString('en-US', { month: 'short' })
                          .toUpperCase()
                        const dayNum = d.getDate()
                        const hasTime = Boolean(evt.time && evt.time.trim())

                        return (
                          <button
                            key={evt.id}
                            type="button"
                            onClick={() => {
                              setSelectedDate(d)
                              setDisplayMonth(d)
                            }}
                            className={`group relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-2xl border-[1.5px] p-2.5 text-left not-italic transition-[transform,box-shadow,background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:ring-offset-2 focus-visible:outline-none sm:gap-3.5 sm:p-3 ${
                              spanFull ? 'sm:col-span-2' : ''
                            } ${
                              isSelected
                                ? 'border-[#16151a] bg-[#16151a] text-white shadow-[4px_4px_0px_#a288c7]'
                                : isNext
                                  ? 'border-[#1d1d1f] bg-white text-[#1d1d1f] shadow-[3.5px_3.5px_0px_#a288c7] hover:shadow-[4.5px_4.5px_0px_#16151a]'
                                  : 'border-[#1d1d1f]/20 bg-[#fbfafd] text-[#1d1d1f] shadow-[3px_3px_0px_#dcd0ef] hover:border-[#1d1d1f] hover:bg-white hover:shadow-[4px_4px_0px_#a288c7]'
                            }`}
                          >
                            {/* Subtle Persona diagonal Starlight ribbon accent in upper-right corner */}
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute -top-5 -right-7 h-12 w-24 rotate-12 transition-opacity duration-200 ${
                                isSelected
                                  ? 'bg-gradient-to-r from-[#a288c7]/25 to-[#cbb3f2]/15 opacity-100'
                                  : isNext
                                    ? 'bg-gradient-to-r from-[#ede5f9] to-[#f7effc] opacity-95 group-hover:opacity-100'
                                    : 'bg-gradient-to-r from-[#f2eef8] to-transparent opacity-60 group-hover:opacity-100'
                              }`}
                            />

                            {/* Stacked Persona Tear-Off Date Block (mirrors Live Schedule header tile) */}
                            <span
                              className={`relative z-10 flex h-[44px] w-[44px] shrink-0 flex-col overflow-hidden rounded-[11px] border transition-colors duration-200 sm:h-[46px] sm:w-[46px] ${
                                isSelected
                                  ? 'border-[#d4c4ec]/45 bg-[#261b3d] shadow-[0_4px_12px_-3px_rgba(162,136,199,0.55)]'
                                  : 'border-[#16151a] bg-[#16151a] shadow-[2px_2px_0px_#c4b1e1] group-hover:shadow-[2.5px_2.5px_0px_#a288c7]'
                              }`}
                            >
                              <span
                                className={`flex h-[16px] w-full items-center justify-center text-[9.5px] leading-none font-bold tracking-[0.08em] uppercase transition-colors duration-200 ${
                                  isSelected
                                    ? 'bg-[#a288c7] text-white'
                                    : isNext
                                      ? 'bg-[#674c94] text-white group-hover:bg-[#7b5cb0]'
                                      : 'bg-[#4f3a73] text-white/95 group-hover:bg-[#674c94]'
                                }`}
                              >
                                {monthShort}
                              </span>
                              <span className="flex flex-1 items-center justify-center text-[16px] leading-none font-bold tracking-[-0.02em] text-white tabular-nums sm:text-[17px]">
                                {dayNum}
                              </span>
                            </span>

                            {/* Middle Info: Micro Status/Time/Category + Bold Stream Title */}
                            <span className="relative z-10 flex min-w-0 flex-1 flex-col gap-1">
                              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] leading-none font-semibold tracking-[0.04em]">
                                {isSelected ? (
                                  <span className="inline-flex items-center gap-1 text-[#cbb3f2] uppercase">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#cbb3f2]" />
                                    Viewing
                                  </span>
                                ) : isNext ? (
                                  <span className="inline-flex items-center gap-1 text-[#6f5894] uppercase">
                                    <span className="h-1.5 w-1.5 rounded-full bg-[#a288c7]" />
                                    Up Next
                                  </span>
                                ) : null}
                                {(isSelected || isNext) && (hasTime || evt.category) && (
                                  <span
                                    aria-hidden="true"
                                    className={isSelected ? 'text-white/30' : 'text-[#1d1d1f]/25'}
                                  >
                                    ·
                                  </span>
                                )}
                                {hasTime && (
                                  <span
                                    className={`tabular-nums ${
                                      isSelected ? 'text-white/85' : 'text-[#4b3c63]'
                                    }`}
                                  >
                                    {evt.time}
                                  </span>
                                )}
                                {hasTime && evt.category && (
                                  <span
                                    aria-hidden="true"
                                    className={isSelected ? 'text-white/30' : 'text-[#1d1d1f]/25'}
                                  >
                                    ·
                                  </span>
                                )}
                                {evt.category && (
                                  <span
                                    className={
                                      isSelected ? 'text-white/65' : 'text-[#6e6e73]'
                                    }
                                  >
                                    {evt.category}
                                  </span>
                                )}
                              </span>
                              <span
                                className={`truncate text-[14.5px] leading-snug font-bold tracking-[-0.01em] sm:text-[15px] ${
                                  isSelected ? 'text-white' : 'text-[#1d1d1f]'
                                }`}
                              >
                                {evt.title}
                              </span>
                            </span>

                            {/* Right Directional Cue */}
                            <span
                              aria-hidden="true"
                              className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-[transform,background-color,border-color,color] duration-200 ${
                                isSelected
                                  ? 'border-[#a288c7]/60 bg-[#a288c7] text-white'
                                  : 'border-[#1d1d1f]/12 bg-[#f2eef8] text-[#5a4280] group-hover:translate-x-0.5 group-hover:border-[#16151a] group-hover:bg-[#16151a] group-hover:text-white'
                              }`}
                            >
                              {isSelected ? (
                                <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} />
                              ) : (
                                <ChevronRightIcon className="h-4 w-4" strokeWidth={2.25} />
                              )}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
})
