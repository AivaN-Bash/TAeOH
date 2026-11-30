import { useEffect, useState } from 'react'
import { ArrowUpRightIcon, CalendarIcon, Maximize2Icon, PencilIcon, XIcon } from 'lucide-react'
import { DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'

interface LiveScheduleSectionProps {
  siteCopy?: SiteCopy
  editMode?: boolean
  onEditSection?: () => void
}

export function LiveScheduleSection({
  siteCopy = DEFAULT_SITE_COPY,
  editMode,
  onEditSection,
}: LiveScheduleSectionProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false)

  useEffect(() => {
    if (!lightboxOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxOpen])

  const imageSrc = siteCopy.scheduleImageUrl || '/images/live-schedule.jpg'

  return (
    <section id="schedule" className="border-t border-[#1d1d1f]/8 bg-[#f5f5f7] py-12 text-[#1d1d1f] sm:py-16">
      <div className="mx-auto w-[min(100%-32px,920px)] sm:w-[min(100%-48px,920px)]">
        {/* Compact Editorial Header */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white px-3 py-1 text-[11px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Change Schedule Photo
              </button>
            )}
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#f2eef8] text-[#6f5894]">
                <CalendarIcon className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-impact text-[clamp(30px,5vw,48px)] leading-none tracking-[0.015em] text-[#1d1d1f] uppercase [text-shadow:0.04em_0.04em_0_#a288c7]">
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

        {/* Clean Framed 16:9 Schedule Graphic — Tap to Zoom on Mobile & Desktop */}
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="Open full-size weekly live schedule"
          className="group relative block w-full overflow-hidden rounded-2xl border-2 border-[#1d1d1f] bg-white text-left shadow-[5px_5px_0px_#a288c7] transition duration-300 hover:-translate-y-1 hover:shadow-[8px_8px_0px_#a288c7] sm:rounded-3xl"
        >
          <div className="relative aspect-video w-full overflow-hidden bg-[#f2eef8]">
            <img
              src={imageSrc}
              alt={`${siteCopy.scheduleTitle} — TAeOH weekly stream schedule`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.015]"
            />
            <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-[#1d1d1f]/80 px-3 py-1.5 text-[11px] font-semibold text-white opacity-90 backdrop-blur-md transition group-hover:bg-[#1d1d1f] sm:opacity-0 sm:group-hover:opacity-100">
              <Maximize2Icon className="h-3 w-3" />
              Tap to zoom
            </span>
          </div>
        </button>
      </div>

      {/* Fullscreen Lightbox for Easy Mobile Reading */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Weekly Live Schedule"
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1d1d1f]/85 p-3 backdrop-blur-md sm:p-6"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close schedule preview"
            className="fixed top-4 right-4 z-[95] grid h-10 w-10 place-items-center rounded-full bg-white/95 text-[#1d1d1f] shadow-lg transition hover:bg-[#a288c7] hover:text-white"
          >
            <XIcon className="h-5 w-5" />
          </button>
          <img
            src={imageSrc}
            alt={`${siteCopy.scheduleTitle} full view`}
            onClick={e => e.stopPropagation()}
            className="max-h-[90svh] max-w-full rounded-2xl border-2 border-white/20 object-contain shadow-2xl"
          />
        </div>
      )}
    </section>
  )
}
