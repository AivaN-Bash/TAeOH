import { useMemo, useState } from 'react'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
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
  parseScheduleEvents,
  type ScheduleEvent,
  type SiteCopy,
  type StreamCategory,
} from '@/data/siteCopy'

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
    <span className="inline-flex items-center gap-1 rounded-full border border-[#ffd699]/20 bg-[#ffd699]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#f3d9ae]">
      {icon}
      {category}
    </span>
  )
}

export function LiveScheduleSection({
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onSaveScheduleEvents,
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
      id="schedule"
      className="relative overflow-hidden border-t border-white/8 bg-[#14131a] py-16 text-[#f5efe6] sm:py-20"
    >
      {/* Cozy Late-Night Desk Lamp Overhead Glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Soft glowing desk-lamp bar at top center */}
        <div className="mx-auto h-[3px] w-44 rounded-full bg-gradient-to-r from-transparent via-[#ffd699]/80 to-transparent blur-[1px] sm:w-64" />
        {/* Warm dim amber lamp cone */}
        <div
          className="absolute -top-24 left-1/2 h-[420px] w-[min(100%,920px)] -translate-x-1/2"
          style={{
            background:
              'radial-gradient(ellipse 65% 60% at 50% 8%, rgba(255, 214, 153, 0.16) 0%, rgba(162, 136, 199, 0.09) 46%, transparent 78%)',
          }}
        />
        {/* Subtle lavender ambient rim behind the card */}
        <div className="absolute right-1/4 bottom-0 h-56 w-72 rounded-full bg-[#a288c7]/8 blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto w-[min(100%-32px,960px)] sm:w-[min(100%-48px,960px)]">
        {/* Compact Editorial Header */}
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#ffd699]/35 bg-white/8 px-3 py-1 text-[11px] font-semibold text-[#f3d9ae] backdrop-blur-sm transition hover:bg-[#a288c7] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Edit Heading Text
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#ffd699]/25 bg-[#ffd699]/10 text-[#ffd699] shadow-[0_0_18px_rgba(255,214,153,0.2)]">
                <CalendarIcon className="h-4 w-4" />
              </span>
              <h2 className="font-impact text-[clamp(32px,5vw,50px)] leading-none tracking-[0.015em] text-[#f8f3eb] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
                {siteCopy.scheduleTitle}
              </h2>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[#a8a0b5] sm:text-[14px]">
              {calendarEditing
                ? 'Tap any date on the calendar, type what you will stream, and tap Add — saves automatically!'
                : siteCopy.scheduleSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
            {isAdminLoggedIn && onSaveScheduleEvents && (
              <button
                type="button"
                onClick={() => {
                  setCalendarEditing(v => !v)
                  setSavedNotice(null)
                  setErrorNotice(null)
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[11.5px] font-semibold transition hover:-translate-y-0.5 ${
                  calendarEditing
                    ? 'bg-[#a288c7] text-white shadow-[0_0_20px_rgba(162,136,199,0.45)]'
                    : 'border border-[#ffd699]/30 bg-white/8 text-[#f3d9ae] hover:bg-[#a288c7] hover:text-white'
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
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-4 text-[11.5px] font-semibold text-[#f5efe6] backdrop-blur-sm transition hover:-translate-y-0.5 hover:border-[#ffd699]/40 hover:text-[#ffd699]"
            >
              <span>@taeotsunaide</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Interactive Dim-Lamp Calendar + Day Stream Details Card */}
        <div className="grid grid-cols-1 overflow-hidden rounded-3xl border border-white/12 bg-[#1c1a24]/92 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.7),0_0_55px_-18px_rgba(255,214,153,0.16)] backdrop-blur-md md:grid-cols-[auto_1fr]">
          {/* Left: Calendar Picker */}
          <div className="flex flex-col items-center justify-center border-b border-white/8 bg-[#181620]/90 p-4 sm:p-6 md:border-r md:border-b-0">
            <Calendar
              theme="dim"
              mode="single"
              selected={selectedDate}
              onSelect={date => {
                if (date) setSelectedDate(date)
              }}
              modifiers={{ hasLive: liveDates }}
              modifiersClassNames={{
                hasLive:
                  'font-bold [&>button]:bg-[#ffd699]/14 [&>button]:text-[#ffdfa8] [&>button]:ring-1 [&>button]:ring-[#ffd699]/40 [&[data-selected]>button]:bg-[#a288c7] [&[data-selected]>button]:text-white [&[data-selected]>button]:ring-0',
              }}
            />

            {/* Minimal Legend */}
            <div className="mt-3 flex items-center gap-4 text-[11px] font-medium text-[#9b93a8]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#a288c7]" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-[#ffd699]/60 bg-[#ffd699]/20" />
                Has Live Stream
              </span>
            </div>
          </div>

          {/* Right: Selected Day Details + Effortless Inline Editor */}
          <div className="flex flex-col justify-between p-5 sm:p-7">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9b93a8] uppercase">
                    {calendarEditing ? 'Editing Date' : 'Selected Date'}
                  </p>
                  <h3 className="mt-0.5 text-[20px] font-bold tracking-[-0.02em] text-[#f8f3eb] sm:text-[22px]">
                    {formattedSelectedDate}
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.08em] uppercase ${
                    selectedEvents.length > 0
                      ? 'bg-[#a288c7] text-white shadow-[0_0_16px_rgba(162,136,199,0.4)]'
                      : 'bg-white/8 text-[#a8a0b5]'
                  }`}
                >
                  {selectedEvents.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#ffd699]" />
                  )}
                  {selectedEvents.length > 0 ? 'Live Day' : 'Rest Day'}
                </span>
              </div>

              {/* Instant Saved / Error Feedback */}
              {savedNotice && (
                <div className="mt-3 flex items-center gap-1.5 rounded-xl border border-[#ffd699]/25 bg-[#ffd699]/10 px-3.5 py-2 text-[12px] font-semibold text-[#ffd699]">
                  <CheckIcon className="h-3.5 w-3.5" />
                  {savedNotice}
                </div>
              )}
              {errorNotice && (
                <div className="mt-3 rounded-xl border border-red-400/25 bg-red-500/10 px-3.5 py-2 text-[12px] font-semibold text-red-300">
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
                        className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-[#ffd699]/35 hover:bg-white/[0.06]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#ffd699]/18 px-2.5 py-0.5 text-[11px] font-bold text-[#ffdfa8] tabular-nums">
                              <ClockIcon className="h-3 w-3" />
                              {evt.time || 'TBA'}
                            </span>
                            <CategoryBadge category={evt.category} />
                          </div>

                          {calendarEditing ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleQuickDelete(evt.id)}
                              className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-300 transition hover:bg-red-500/25 disabled:opacity-40"
                            >
                              <Trash2Icon className="h-3 w-3" />
                              Remove
                            </button>
                          ) : (
                            <a
                              href={streamUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#c4b1e1] hover:text-[#ffd699] hover:underline"
                            >
                              {evt.platform}
                              <ArrowUpRightIcon className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <p className="mt-2 text-[15px] leading-snug font-bold text-[#f8f3eb] sm:text-[16px]">
                          {evt.title}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                !calendarEditing && (
                  <div className="mt-5 rounded-2xl border border-white/6 bg-white/[0.03] px-5 py-6 text-center">
                    <p className="text-[14px] font-semibold text-[#f5efe6]">Rest Day</p>
                    <p className="mt-1 text-[12.5px] text-[#9b93a8]">
                      No stream scheduled for this date. Tap a warm-lit date on the calendar!
                    </p>
                  </div>
                )
              )}

              {/* Effortless 1-Tap Inline Add Stream Form (Admin Only) */}
              {calendarEditing && (
                <form
                  onSubmit={handleQuickAdd}
                  className="mt-4 space-y-3 rounded-2xl border border-[#ffd699]/20 bg-white/[0.04] p-4"
                >
                  <p className="text-[12px] font-bold text-[#f3d9ae]">
                    Add a live stream on {shortSelectedDate}
                  </p>

                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    placeholder="What game or stream? (e.g. Persona 3 Reload)"
                    className="h-11 w-full rounded-xl border border-white/12 bg-[#14131a] px-3.5 text-[14px] text-[#f8f3eb] placeholder:text-[#9b93a8]/70 focus:border-[#ffd699]/60 focus:outline-none"
                  />

                  {/* Free-text Time Input */}
                  <div className="relative">
                    <ClockIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9b93a8]" />
                    <input
                      type="text"
                      value={newTime}
                      onChange={e => setNewTime(e.target.value)}
                      aria-label="Stream time"
                      placeholder="Time (e.g. 20:30, Late Night, TBA)"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#14131a] pr-3.5 pl-10 text-[13.5px] font-medium text-[#f8f3eb] placeholder:text-[#9b93a8]/70 focus:border-[#ffd699]/60 focus:outline-none"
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
                              : 'bg-white/8 text-[#c9c2d4] hover:bg-white/14 hover:text-white'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex rounded-full bg-white/8 p-0.5">
                      {(['YouTube', 'Twitch'] as const).map(plat => (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => setNewPlatform(plat)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            newPlatform === plat
                              ? 'bg-[#ffd699] text-[#14131a]'
                              : 'text-[#c9c2d4] hover:text-white'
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

            {/* Upcoming Live Quick-Jump Strip */}
            {upcomingEvents.length > 0 && (
              <div className="mt-6 border-t border-white/8 pt-4">
                <p className="mb-2.5 text-[11px] font-semibold tracking-[0.12em] text-[#9b93a8] uppercase">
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
                            ? 'bg-[#ffd699] text-[#14131a]'
                            : 'bg-white/8 text-[#e7e1d7] hover:bg-[#a288c7] hover:text-white'
                        }`}
                      >
                        <span className="shrink-0 tabular-nums">{shortLabel}</span>
                        <span className="max-w-[140px] truncate opacity-85">{evt.title}</span>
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
