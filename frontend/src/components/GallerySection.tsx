import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'motion/react'
import {
  ArrowUpRightIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { ScrollReveal } from '@/components/ScrollReveal'
import { DEFAULT_GALLERY_PLACEHOLDERS, DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'
import type { GalleryItem, GalleryItemPayload } from '@/types'
import { useSectionInView } from '@/lib/useInView'
import { cn } from '@/lib/utils'

const PhotoUploader = lazy(() =>
  import('@/components/PhotoUploader').then(mod => ({ default: mod.PhotoUploader }))
)

interface GallerySectionProps {
  items: GalleryItem[]
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onCreateItem?: (payload: GalleryItemPayload) => Promise<GalleryItem>
  onUpdateItem?: (id: string, payload: GalleryItemPayload) => Promise<GalleryItem>
  onDeleteItem?: (id: string) => Promise<void>
}

const FLOW_TILTS = [-1.8, 1.4, -1.1, 1.7, -1.5, 1.2] as const
const APPLE_EASE = [0.22, 1, 0.36, 1] as const

export const GallerySection = memo(function GallerySection({
  items,
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
}: GallerySectionProps) {
  const { ref: sectionRef, inView } = useSectionInView<HTMLElement>()
  const prefersReduced = useReducedMotion()

  const isUsingPlaceholders = items.length === 0
  const displayItems = useMemo(
    () => (isUsingPlaceholders ? DEFAULT_GALLERY_PLACEHOLDERS : items),
    [isUsingPlaceholders, items]
  )

  // Ensure the seamless marquee track always has enough cards per half to fill ultrawide monitors smoothly
  const flowBaseItems = useMemo(() => {
    if (displayItems.length === 0) return []
    const out: GalleryItem[] = []
    while (out.length < Math.max(6, displayItems.length)) {
      for (const item of displayItems) {
        out.push(item)
        if (out.length >= Math.max(6, displayItems.length)) break
      }
    }
    return out
  }, [displayItems])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [flowPausedByUser, setFlowPausedByUser] = useState(false)

  // Admin editor sheet state
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftArtist, setDraftArtist] = useState('')
  const [draftArtistUrl, setDraftArtistUrl] = useState('')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftImageUrl, setDraftImageUrl] = useState('/images/Body.jpg')
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const selectedIndex = useMemo(
    () => (selectedId ? displayItems.findIndex(i => i.id === selectedId) : -1),
    [displayItems, selectedId]
  )
  const selectedItem = selectedIndex >= 0 ? displayItems[selectedIndex] : null

  const stepSelected = useCallback(
    (delta: -1 | 1) => {
      if (displayItems.length <= 1 || selectedIndex < 0) return
      const nextIdx = (selectedIndex + delta + displayItems.length) % displayItems.length
      setSelectedId(displayItems[nextIdx].id)
    },
    [displayItems, selectedIndex]
  )

  // Keyboard navigation for Spotlight Lightbox & Admin Sheet
  useEffect(() => {
    if (!selectedItem && !editorOpen) return undefined
    const onKeyDown = (e: KeyboardEvent) => {
      if (editorOpen) {
        if (e.key === 'Escape' && !saving) setEditorOpen(false)
        return
      }
      if (e.key === 'Escape') setSelectedId(null)
      else if (e.key === 'ArrowRight') stepSelected(1)
      else if (e.key === 'ArrowLeft') stepSelected(-1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedItem, editorOpen, saving, stepSelected])

  // Lock body scroll cleanly while Lightbox or Admin Sheet is open
  useEffect(() => {
    if (!selectedItem && !editorOpen) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [selectedItem, editorOpen])

  const openAddSheet = () => {
    setEditingItem(null)
    setDraftTitle('')
    setDraftArtist('')
    setDraftArtistUrl('')
    setDraftDescription('')
    setDraftImageUrl('/images/Body.jpg')
    setFormError(null)
    setConfirmDelete(false)
    setEditorOpen(true)
  }

  const openEditSheet = (item: GalleryItem) => {
    setSelectedId(null)
    setEditingItem(item)
    setDraftTitle(item.title)
    setDraftArtist(item.artist)
    setDraftArtistUrl(item.artistUrl || '')
    setDraftDescription(item.description || '')
    setDraftImageUrl(item.imageUrl)
    setFormError(null)
    setConfirmDelete(false)
    setEditorOpen(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving) return
    const title = draftTitle.trim()
    const artist = draftArtist.trim()
    const artistUrl = draftArtistUrl.trim()
    const description = draftDescription.trim()
    const imageUrl = draftImageUrl.trim()

    if (!title) {
      setFormError('Please enter a title for this fan art.')
      return
    }
    if (!artist) {
      setFormError('Please enter who drew this fan art (artist name or @handle).')
      return
    }
    if (!imageUrl) {
      setFormError('Please upload a photo or paste an image URL.')
      return
    }
    if (artistUrl && !/^https?:\/\/\S+$/.test(artistUrl)) {
      setFormError('Artist link must start with https:// or http:// (or leave blank).')
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      const payload: GalleryItemPayload = {
        title,
        artist,
        artistUrl,
        description,
        imageUrl,
      }
      if (editingItem && onUpdateItem) {
        await onUpdateItem(editingItem.id, payload)
      } else if (onCreateItem) {
        await onCreateItem(payload)
      }
      setEditorOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save artwork. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!editingItem || !onDeleteItem || saving) return
    setSaving(true)
    setFormError(null)
    try {
      await onDeleteItem(editingItem.id)
      setEditorOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not delete artwork.')
    } finally {
      setSaving(false)
    }
  }

  const canAdminManage = Boolean(isAdminLoggedIn && onCreateItem)
  const marqueePaused = Boolean(flowPausedByUser || selectedItem || editorOpen || prefersReduced)
  const isRealSavedItem = Boolean(editingItem && /^\d+$/.test(editingItem.id))

  return (
    <section
      ref={sectionRef}
      id="gallery"
      data-offscreen={inView ? undefined : 'true'}
      className="min-h-[calc(100svh-56px)] bg-[#f5f5f7] py-14 text-[#1d1d1f] sm:py-20"
    >
      {/* 1. Editorial Header */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <ScrollReveal className="mb-10 flex flex-col gap-5 border-b border-[#1d1d1f]/12 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4 sm:gap-y-1">
              <h1 className="font-impact text-[clamp(44px,7vw,88px)] leading-[0.9] tracking-[0.01em] text-[#1d1d1f] uppercase [text-shadow:0.045em_0.045em_0_#a288c7]">
                {siteCopy.galleryPageTitle}
              </h1>
              <span className="font-script script-prism-text inline-block rotate-0 pr-1 text-[22px] leading-tight font-bold select-none sm:-rotate-3 sm:text-[clamp(24px,3.6vw,34px)]">
                Starlight Polaroids · {displayItems.length} {displayItems.length === 1 ? 'Piece' : 'Pieces'}
              </span>
            </div>
            {isUsingPlaceholders && canAdminManage && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7]/50 bg-[#f2eef8] px-3 py-1 text-[11.5px] font-semibold text-[#6f5894] not-italic">
                <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Showing placeholder Polaroids — tap Add Fan Art to publish your real gallery</span>
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-3 md:items-end">
            <p className="max-w-md text-sm leading-relaxed text-[#6e6e73] md:text-right">
              {siteCopy.galleryPageSubtitle}
            </p>
            {canAdminManage && (
              <button
                type="button"
                onClick={openAddSheet}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-[#1d1d1f] bg-[#1d1d1f] px-5 text-xs font-bold tracking-[0.1em] text-white uppercase not-italic shadow-[3.5px_3.5px_0px_#a288c7] transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:shadow-[4.5px_4.5px_0px_#1d1d1f] active:translate-y-0 active:scale-[0.98]"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Add Fan Art</span>
              </button>
            )}
          </div>
        </ScrollReveal>
      </div>

      {/* 2. Slow Seamless Looping Polaroid Stream ("Photo Flow By") */}
      {flowBaseItems.length > 0 && (
        <ScrollReveal delay={70} className="mb-14 w-full">
          <div className="mx-auto mb-4 flex w-[min(100%-32px,1440px)] items-center justify-between gap-3 sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
            <div className="flex items-center gap-2 not-italic">
              <span aria-hidden="true" className="h-3.5 w-1 -skew-x-12 rounded-[1px] bg-[#a288c7]" />
              <span className="text-[11px] font-extrabold tracking-[0.16em] text-[#1d1d1f] uppercase">
                Polaroid Reel
              </span>
              <span className="hidden text-[11.5px] font-medium text-[#6e6e73] sm:inline">
                · Tap any snapshot to inspect
              </span>
            </div>

            {!prefersReduced && (
              <button
                type="button"
                onClick={() => setFlowPausedByUser(p => !p)}
                aria-label={flowPausedByUser ? 'Resume Polaroid flow' : 'Pause Polaroid flow'}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-white px-3 text-[11px] font-semibold text-[#1d1d1f] not-italic shadow-xs transition hover:border-[#a288c7] hover:text-[#6f5894] active:scale-95"
              >
                {flowPausedByUser ? (
                  <>
                    <PlayIcon className="h-3 w-3 fill-current" />
                    <span>Play</span>
                  </>
                ) : (
                  <>
                    <PauseIcon className="h-3 w-3 fill-current" />
                    <span>Pause</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div
            className="gallery-marquee relative w-full overflow-hidden py-4"
            data-paused={marqueePaused ? 'true' : undefined}
          >
            {/* Soft #f5f5f7 edge fades */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[#f5f5f7] to-transparent sm:w-16 lg:w-24"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[#f5f5f7] to-transparent sm:w-16 lg:w-24"
            />

            <div className="gallery-polaroid-track flex w-max items-center">
              {[0, 1].map(loopCopy => (
                <div
                  key={loopCopy}
                  aria-hidden={loopCopy === 1 ? true : undefined}
                  className="flex shrink-0 items-center gap-5 pr-5 sm:gap-6 sm:pr-6"
                >
                  {flowBaseItems.map((item, idx) => {
                    const tilt = FLOW_TILTS[idx % FLOW_TILTS.length]
                    return (
                      <button
                        key={`${loopCopy}-${item.id}-${idx}`}
                        type="button"
                        tabIndex={loopCopy === 1 ? -1 : 0}
                        onClick={() => setSelectedId(item.id)}
                        style={{ ['--polaroid-tilt' as string]: `${tilt}deg` }}
                        className="gallery-flow-card group relative flex w-[228px] shrink-0 cursor-pointer flex-col overflow-hidden rounded-[18px] border-[1.5px] border-[#1d1d1f] bg-white p-2.5 pb-3.5 text-left not-italic shadow-[4px_4px_0px_#c4b1e1,0_14px_26px_-14px_rgba(29,29,31,0.22)] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none sm:w-[258px] lg:w-[276px]"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[11px] bg-[#16151a]">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                          />
                        </div>
                        <div className="mt-2.5 px-1">
                          <p className="truncate text-[13.5px] leading-snug font-bold tracking-[-0.01em] text-[#1d1d1f]">
                            {item.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11.5px] font-semibold text-[#6f5894]">
                            by {item.artist}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>
      )}

      {/* 3. Symmetrical Polaroid Grid (Adapted from LayoutGrid for all platforms) */}
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        <ScrollReveal className="mb-6 flex items-center justify-between gap-3 not-italic">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3.5 w-1 -skew-x-12 rounded-[1px] bg-[#1d1d1f]" />
            <h2 className="text-[11.5px] font-extrabold tracking-[0.16em] text-[#1d1d1f] uppercase">
              Polaroid Collection
            </h2>
            <span className="inline-flex h-[19px] min-w-[22px] items-center justify-center rounded-md bg-[#16151a] px-1.5 text-[10px] leading-none font-bold text-white tabular-nums shadow-[2px_2px_0px_#a288c7]">
              {displayItems.length}
            </span>
          </div>
          <span className="text-[11.5px] font-medium text-[#6e6e73]">
            {isUsingPlaceholders ? 'Placeholder set' : 'Community showcase'}
          </span>
        </ScrollReveal>

        <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {displayItems.map((item, idx) => (
            <ScrollReveal
              key={item.id}
              delay={Math.min((idx % 3) * 60, 180)}
              scale
              className="flex flex-col"
            >
              <article
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(item.id)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedId(item.id)
                  }
                }}
                className="group relative flex flex-1 cursor-pointer flex-col overflow-hidden rounded-[22px] border-2 border-[#1d1d1f] bg-white p-3 pb-4 text-left not-italic shadow-[5px_5px_0px_#1d1d1f] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[9px_9px_0px_#a288c7] focus-visible:ring-2 focus-visible:ring-[#a288c7] focus-visible:outline-none active:scale-[0.99]"
              >
                {/* Symmetrical 4:3 Polaroid Photo Window */}
                <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-[14px] border border-[#1d1d1f]/10 bg-[#16151a]">
                  <img
                    src={item.imageUrl}
                    alt={`${item.title} by ${item.artist}`}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
                  />
                  {/* Subtle LayoutGrid-style reveal hint on hover */}
                  <div className="pointer-events-none absolute inset-0 flex items-end justify-between bg-gradient-to-t from-[#12101a]/75 via-[#12101a]/15 to-transparent p-3 opacity-0 transition-opacity duration-250 group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold tracking-[0.06em] text-[#1d1d1f] uppercase shadow-sm">
                      <SparklesIcon className="h-3 w-3 text-[#a288c7]" />
                      <span>Inspect Polaroid</span>
                    </span>
                  </div>

                  {/* Admin 1-Tap Edit Pill */}
                  {canAdminManage && (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation()
                        openEditSheet(item)
                      }}
                      className="absolute top-2.5 right-2.5 z-10 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[#1d1d1f]/15 bg-white/95 px-3 text-[11px] font-bold tracking-[0.05em] text-[#6f5894] uppercase shadow-md transition hover:bg-[#1d1d1f] hover:text-white active:scale-95"
                    >
                      <PencilIcon className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {/* Symmetrical Polaroid Chin: Title + Illustrator Credit + Uniform 2-Line Excerpt */}
                <div className="mt-3.5 flex flex-1 flex-col px-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[16px] leading-snug font-bold tracking-[-0.015em] text-[#1d1d1f]">
                      {item.title}
                    </h3>
                    <span className="mt-0.5 shrink-0 font-mono text-[10.5px] font-semibold text-[#8e8e93] tabular-nums">
                      #{String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6f5894]">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#a288c7]" aria-hidden="true" />
                    <span className="truncate">Art by {item.artist}</span>
                  </p>

                  <p className="mt-2 line-clamp-2 min-h-[2.7em] text-[13px] leading-relaxed text-[#5c5c64]">
                    {item.description || 'Fan art shared in the TAeOH Starlight Polaroid collection.'}
                  </p>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>
      </div>

      {/* 4. LayoutGrid-Studied Spotlight Polaroid Lightbox (Fixed Overlay, Works at Any Scroll Position) */}
      <AnimatePresence>
        {selectedItem && (
          <m.div
            key="gallery-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedItem.title} by ${selectedItem.artist}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.22 }}
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-[#0d0b14]/78 p-3 backdrop-blur-sm sm:p-6"
          >
            <m.div
              key={selectedItem.id}
              initial={prefersReduced ? false : { opacity: 0, scale: 0.93, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: prefersReduced ? 0 : 0.3, ease: APPLE_EASE }}
              onClick={e => e.stopPropagation()}
              className="relative flex max-h-[92svh] w-full max-w-[780px] flex-col overflow-hidden rounded-[26px] border-2 border-[#1d1d1f] bg-white p-3.5 pb-4 text-left not-italic shadow-[8px_8px_0px_#a288c7,0_32px_80px_-20px_rgba(0,0,0,0.55)] sm:p-5"
            >
              {/* Full Uncropped Artwork Stage */}
              <div className="relative flex min-h-[220px] w-full items-center justify-center overflow-hidden rounded-[18px] bg-[#16151a]">
                <img
                  src={selectedItem.imageUrl}
                  alt={`${selectedItem.title} by ${selectedItem.artist}`}
                  className="max-h-[52svh] w-full object-contain sm:max-h-[58svh]"
                />

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="Close artwork preview"
                  className="absolute top-3 right-3 z-20 grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/85 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95"
                >
                  <XIcon className="h-4 w-4" />
                </button>

                {/* Prev / Next Polaroid Navigation */}
                {displayItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => stepSelected(-1)}
                      aria-label="Previous fan art"
                      className="absolute top-1/2 left-3 z-20 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/80 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95 sm:h-10 sm:w-10"
                    >
                      <ChevronLeftIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepSelected(1)}
                      aria-label="Next fan art"
                      className="absolute top-1/2 right-3 z-20 grid h-9 w-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-white/15 bg-[#16151a]/80 text-white shadow-lg transition hover:bg-[#a288c7] active:scale-95 sm:h-10 sm:w-10"
                    >
                      <ChevronRightIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Sliding SelectedCard-Style Polaroid Caption Panel */}
              <m.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReduced ? 0 : 0.28, delay: prefersReduced ? 0 : 0.06, ease: APPLE_EASE }}
                className="mt-4 overflow-y-auto px-1 pb-1"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[20px] leading-tight font-bold tracking-[-0.02em] text-[#1d1d1f] sm:text-[23px]">
                      {selectedItem.title}
                    </h3>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f2eef8] px-3 py-1 text-[12px] font-bold text-[#6f5894]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#a288c7]" aria-hidden="true" />
                        <span>Illustrated by {selectedItem.artist}</span>
                      </span>
                      {selectedItem.artistUrl && (
                        <a
                          href={selectedItem.artistUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#1d1d1f]/15 bg-white px-3 py-1 text-[11.5px] font-bold text-[#1d1d1f] transition hover:border-[#a288c7] hover:text-[#6f5894]"
                        >
                          <span>Artist Link</span>
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#f5f5f7] px-2.5 py-1 font-mono text-[11px] font-bold text-[#6e6e73] tabular-nums">
                      {String(selectedIndex + 1).padStart(2, '0')} / {String(displayItems.length).padStart(2, '0')}
                    </span>
                    {canAdminManage && (
                      <button
                        type="button"
                        onClick={() => openEditSheet(selectedItem)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-3.5 text-[11px] font-bold tracking-[0.06em] text-white uppercase transition hover:bg-[#a288c7]"
                      >
                        <PencilIcon className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedItem.description && (
                  <p className="mt-3 whitespace-pre-line text-[14px] leading-relaxed text-[#4b4b52]">
                    {selectedItem.description}
                  </p>
                )}
              </m.div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 5. Effortless Admin Fan Art Add / Edit / Delete Sheet */}
      <AnimatePresence>
        {editorOpen && canAdminManage && (
          <m.div
            key="gallery-admin-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={editingItem ? 'Edit Fan Art' : 'Add Fan Art'}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReduced ? 0 : 0.2 }}
            onClick={() => !saving && setEditorOpen(false)}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          >
            <m.div
              initial={prefersReduced ? false : { opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: prefersReduced ? 0 : 0.26, ease: APPLE_EASE }}
              onClick={e => e.stopPropagation()}
              className="relative flex max-h-[92svh] w-full max-w-[580px] flex-col overflow-hidden rounded-t-[28px] bg-white text-[#1d1d1f] not-italic shadow-[0_32px_90px_-20px_rgba(0,0,0,0.45)] sm:max-h-[90vh] sm:rounded-[28px]"
            >
              <div className="flex items-center justify-between border-b border-[#1d1d1f]/10 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-[10.5px] font-bold tracking-[0.14em] text-[#6f5894] uppercase">
                    Fan Art Studio
                  </p>
                  <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[#1d1d1f]">
                    {editingItem
                      ? isRealSavedItem
                        ? 'Edit Fan Art Polaroid'
                        : 'Publish Fan Art Polaroid'
                      : 'Add New Fan Art'}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setEditorOpen(false)}
                  aria-label="Close editor"
                  className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-[#f5f5f7] text-[#1d1d1f] transition hover:bg-[#1d1d1f] hover:text-white disabled:opacity-40"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleSave}
                className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-6"
              >
                {formError && (
                  <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-red-600">
                    {formError}
                  </div>
                )}

                <Suspense
                  fallback={
                    <div className="flex h-40 items-center justify-center rounded-2xl border border-[#d2d2d7] bg-[#f5f5f7] text-xs font-medium text-[#6e6e73]">
                      Loading photo uploader…
                    </div>
                  }
                >
                  <PhotoUploader
                    label="Fan Art Image (Upload & Crop)"
                    value={draftImageUrl}
                    onChange={setDraftImageUrl}
                    aspect="16/10"
                  />
                </Suspense>

                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                    Or Paste Image URL
                  </label>
                  <input
                    type="text"
                    value={draftImageUrl}
                    onChange={e => setDraftImageUrl(e.target.value)}
                    placeholder="https://... or /images/Body.jpg"
                    className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                      Artwork Title <span className="text-[#a288c7]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={200}
                      value={draftTitle}
                      onChange={e => setDraftTitle(e.target.value)}
                      placeholder="e.g. Under Lavender Skies"
                      className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                      Drawn By (Artist) <span className="text-[#a288c7]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={draftArtist}
                      onChange={e => setDraftArtist(e.target.value)}
                      placeholder="e.g. @artist_handle"
                      className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                    Artist Link <span className="font-normal text-[#6e6e73]">(Optional — X, IG, Pixiv)</span>
                  </label>
                  <input
                    type="url"
                    maxLength={1000}
                    value={draftArtistUrl}
                    onChange={e => setDraftArtistUrl(e.target.value)}
                    placeholder="https://x.com/artist_handle"
                    className="h-11 w-full rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 text-[14px] text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-[#1d1d1f]">
                    Description / Story About This Fan Art
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={draftDescription}
                    onChange={e => setDraftDescription(e.target.value)}
                    placeholder="Share a note about the fan art, special occasion, or message for the artist..."
                    className="w-full resize-y rounded-xl border border-[#d2d2d7] bg-[#fbfbfd] px-3.5 py-2.5 text-[14px] leading-relaxed text-[#1d1d1f] focus:border-[#a288c7] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1d1d1f]/10 pt-4">
                  {isRealSavedItem && onDeleteItem ? (
                    confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete()}
                          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                          <span>Confirm Delete</span>
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDelete(false)}
                          className="h-10 cursor-pointer rounded-full px-3 text-[12px] font-semibold text-[#6e6e73] hover:text-[#1d1d1f]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-4 text-[12px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                      >
                        <Trash2Icon className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    )
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEditorOpen(false)}
                      className="h-10 cursor-pointer rounded-full border border-[#d2d2d7] bg-white px-4 text-[12.5px] font-semibold text-[#1d1d1f] transition hover:bg-[#f5f5f7] disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1d1d1f] px-6 text-[12.5px] font-bold text-white shadow-[3px_3px_0px_#a288c7] transition hover:bg-[#a288c7] disabled:opacity-50"
                    >
                      <span>{saving ? 'Saving…' : editingItem ? 'Save Changes' : 'Publish Artwork'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </section>
  )
})
