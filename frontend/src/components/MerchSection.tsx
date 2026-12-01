import { ArrowRightIcon, ArrowUpRightIcon, ExternalLinkIcon, PencilIcon, ShoppingBagIcon } from 'lucide-react'
import { StarlightButton } from '@/components/ui/starlight-button'
import { DEFAULT_SITE_COPY, type SiteCopy } from '@/data/siteCopy'
import type { MerchItem } from '@/types'
import { cn } from '@/lib/utils'

interface MerchSectionProps {
  items: MerchItem[]
  mode?: 'home' | 'page'
  totalCount?: number
  onViewAll?: () => void
  siteCopy?: SiteCopy
  isAdminLoggedIn?: boolean
  onManageMerch?: () => void
  editMode?: boolean
  onEditSection?: () => void
}

const STATUS_BADGE: Record<MerchItem['status'], string> = {
  AVAILABLE: 'In Stock',
  PRE_ORDER: 'Pre-Order Open',
  LIMITED: 'Limited Edition',
  COMING_SOON: 'Notify / Waitlist',
  SOLD_OUT: 'Sold Out',
}

const STATUS_VISUAL: Record<
  MerchItem['status'],
  {
    stamp: string
    centered: boolean
    imgClass: string
    scrimClass: string
    frameClass: string
    pillClass: string
  }
> = {
  SOLD_OUT: {
    stamp: 'SOLD OUT',
    centered: true,
    imgClass: 'scale-[1.01] grayscale opacity-40 brightness-90',
    scrimClass: 'bg-[#16151a]/42 backdrop-blur-[1.5px]',
    frameClass: 'border-white/90 bg-[#1d1d1f]/85 text-white shadow-[4px_4px_0px_#a288c7]',
    pillClass: 'bg-[#1d1d1f]/8 text-[#6e6e73]',
  },
  COMING_SOON: {
    stamp: 'COMING SOON',
    centered: true,
    imgClass: 'scale-[1.02] opacity-60 saturate-75 blur-[1.5px]',
    scrimClass: 'bg-[#2a2138]/38 backdrop-blur-[2px]',
    frameClass: 'border-[#d4c4ec] bg-[#1d1d1f]/82 text-[#f2eef8] shadow-[4px_4px_0px_#9da8e8]',
    pillClass: 'bg-[#ece9f9] text-[#5c64b0]',
  },
  PRE_ORDER: {
    stamp: 'PRE-ORDER',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-br from-[#a288c7]/22 via-transparent to-[#1d1d1f]/55',
    frameClass: 'border-white/90 bg-[#a288c7]/95 text-white shadow-[3px_3px_0px_#1d1d1f]',
    pillClass: 'bg-[#f2eef8] text-[#6f5894]',
  },
  LIMITED: {
    stamp: 'LIMITED',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-br from-[#F4A7C8]/22 via-[#B983C7]/12 to-[#1d1d1f]/55',
    frameClass:
      'bg-gradient-to-br from-[#F8CBE0] via-[#D8B4E8] to-[#B8D4EE] text-[#2A1E35]',
    pillClass:
      'border border-[#c4b1e1] bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] text-[#2A1E35]',
  },
  AVAILABLE: {
    stamp: 'IN STOCK',
    centered: false,
    imgClass: 'group-hover:scale-105',
    scrimClass: 'bg-gradient-to-t from-[#1d1d1f]/55 via-transparent to-transparent',
    frameClass: 'border-[#1d1d1f] bg-white/95 text-[#1d1d1f] shadow-[3px_3px_0px_#a288c7]',
    pillClass: 'bg-[#eef6f1] text-[#2b6a46]',
  },
}

export function MerchSection({
  items,
  mode = 'page',
  totalCount,
  onViewAll,
  siteCopy = DEFAULT_SITE_COPY,
  isAdminLoggedIn = false,
  onManageMerch,
  editMode,
  onEditSection,
}: MerchSectionProps) {
  return (
    <section
      id="merch"
      className={cn(
        'bg-[#f5f5f7] text-[#1d1d1f]',
        mode === 'page' ? 'min-h-[calc(100svh-56px)] py-14 sm:py-20' : 'py-20 sm:py-28'
      )}
    >
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Section Header */}
        <div className="mb-14 flex flex-col gap-5 border-b border-[#1d1d1f]/12 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            {editMode && onEditSection && (
              <button
                type="button"
                onClick={onEditSection}
                className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#a288c7] bg-white px-3 py-1 text-[11px] font-semibold text-[#6f5894] shadow-sm transition hover:bg-[#a288c7] hover:text-white"
              >
                <PencilIcon className="h-3 w-3" />
                Edit Merch Text
              </button>
            )}
            <h2 className="font-impact text-[clamp(44px,7vw,88px)] leading-[0.9] tracking-[0.01em] text-[#1d1d1f] uppercase [text-shadow:0.045em_0.045em_0_#a288c7]">
              {mode === 'home' ? siteCopy.homeMerchTitle : siteCopy.pageMerchTitle}
            </h2>
          </div>

          {mode === 'home' && onViewAll ? (
            <div className="flex flex-wrap items-center gap-2.5 self-start md:self-end">
              {isAdminLoggedIn && onManageMerch && (
                <button
                  type="button"
                  onClick={onManageMerch}
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#a288c7]/60 bg-white px-5 text-xs font-bold tracking-[0.1em] text-[#6f5894] uppercase shadow-xs transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit Merch</span>
                </button>
              )}
              <button
                type="button"
                onClick={onViewAll}
                className="inline-flex h-11 items-center gap-2.5 rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#a288c7]"
              >
                <span>View All {totalCount ?? items.length} Merch</span>
                <ArrowRightIcon className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-2.5 md:items-end">
              {isAdminLoggedIn && onManageMerch && (
                <button
                  type="button"
                  onClick={onManageMerch}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#a288c7]/60 bg-white px-4 text-[11.5px] font-bold tracking-[0.08em] text-[#6f5894] uppercase shadow-xs transition hover:-translate-y-0.5 hover:bg-[#a288c7] hover:text-white"
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                  <span>Edit / Reorder Merch</span>
                </button>
              )}
              <p className="max-w-md text-sm leading-relaxed text-[#6e6e73] md:text-right">
                {siteCopy.merchPageSubtitle}
              </p>
            </div>
          )}
        </div>

        {/* Editorial Split Merch Cards */}
        {items.length === 0 ? (
          <div className="rounded-3xl border border-[#1d1d1f]/10 bg-white px-6 py-16 text-center">
            <p className="font-display text-2xl font-extrabold uppercase">
              {mode === 'home' ? 'No merch selected for Home yet' : 'No merchandise available yet'}
            </p>
            <p className="mt-2 text-sm text-[#6e6e73]">
              Open Admin Studio to toggle which merch drops appear on the Home page.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            {items.map((item, idx) => {
              const num = String(idx + 1).padStart(2, '0')
              const isSoldOut = item.status === 'SOLD_OUT'
              const isComingSoon = item.status === 'COMING_SOON'
              const isLimited = item.status === 'LIMITED'
              const visual = STATUS_VISUAL[item.status] ?? STATUS_VISUAL.PRE_ORDER
              return (
                <article
                  key={item.id}
                  className={cn(
                    'group flex flex-col transition duration-300',
                    isLimited
                      ? 'p5-prism-card hover:-translate-y-1.5'
                      : cn(
                          'overflow-hidden rounded-3xl border-2 border-[#1d1d1f] bg-white shadow-[6px_6px_0px_#1d1d1f]',
                          isSoldOut
                            ? 'opacity-95'
                            : 'hover:-translate-y-1.5 hover:shadow-[10px_10px_0px_#a288c7]'
                        )
                  )}
                >
                  <div
                    className={cn(
                      'flex flex-1 flex-col',
                      isLimited && 'overflow-hidden rounded-[20px] bg-white'
                    )}
                  >
                    <div className="flex items-center justify-between border-b border-[#1d1d1f]/10 px-6 py-4">
                      <span className="inline-flex -skew-x-6 rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] text-white tabular-nums uppercase">
                        MERCH {num}
                      </span>
                      {isLimited ? (
                        <span className="p5-prism-pill inline-flex">
                          <span className="rounded-full bg-gradient-to-r from-[#FDF1F6] via-[#F3EAF9] to-[#EDF4FC] px-3 py-1 text-[11px] leading-none font-semibold text-[#2A1E35]">
                            {STATUS_BADGE[item.status]}
                          </span>
                        </span>
                      ) : (
                        <span className={cn('rounded-full px-3 py-1 text-[11px] font-semibold', visual.pillClass)}>
                          {STATUS_BADGE[item.status]}
                        </span>
                      )}
                    </div>

                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1d1d1f]">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className={cn('h-full w-full object-cover transition duration-500', visual.imgClass)}
                      />
                      <div className={cn('pointer-events-none absolute inset-0', visual.scrimClass)} />

                      {/* Status-Matched Impact-Font Frame Stamp */}
                      {visual.centered ? (
                        <div
                          aria-label={STATUS_BADGE[item.status]}
                          className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        >
                          <span
                            className={cn(
                              'font-impact inline-flex -skew-x-6 items-center rounded-xl border-2 px-6 py-2 text-[clamp(24px,3.8vw,34px)] leading-none tracking-[0.08em] uppercase backdrop-blur-md',
                              visual.frameClass
                            )}
                          >
                            {visual.stamp}
                          </span>
                        </div>
                      ) : isLimited ? (
                        <span className="p5-prism-badge pointer-events-none absolute top-3.5 left-4 z-10 inline-flex -skew-x-6 sm:top-4 sm:left-5">
                          <span
                            className={cn(
                              'font-impact inline-flex items-center rounded-[9.5px] px-4 py-1.5 text-[17px] leading-none tracking-[0.07em] uppercase sm:px-4.5 sm:py-2 sm:text-[21px]',
                              visual.frameClass
                            )}
                          >
                            {visual.stamp}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'font-impact pointer-events-none absolute top-3.5 left-4 inline-flex -skew-x-6 items-center rounded-xl border-2 px-4 py-1.5 text-[17px] leading-none tracking-[0.07em] uppercase backdrop-blur-md sm:top-4 sm:left-5 sm:px-4.5 sm:py-2 sm:text-[21px]',
                            visual.frameClass
                          )}
                        >
                          {visual.stamp}
                        </span>
                      )}

                      <span
                        className={cn(
                          'absolute right-5 bottom-4 -skew-x-6 rounded-lg border border-[#1d1d1f] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1d1d1f] shadow-[3px_3px_0px_#1d1d1f]',
                          isSoldOut && 'line-through opacity-70'
                        )}
                      >
                        {item.price}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
                    <div>
                      <h3
                        className={cn(
                          'text-[22px] leading-tight font-bold tracking-[-0.025em] sm:text-[26px]',
                          isSoldOut ? 'text-[#6e6e73]' : 'text-[#1d1d1f]'
                        )}
                      >
                        {item.name}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#6e6e73]">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1d1d1f]/8 pt-5">
                      <div className="font-mono-tech text-xs text-[#6e6e73]">
                        ITEM {num} / {String(items.length).padStart(2, '0')}
                      </div>

                      {isSoldOut ? (
                        <span
                          aria-disabled="true"
                          className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-[#e8e8ed] px-6 py-3 text-xs font-bold tracking-[0.14em] text-[#6e6e73] uppercase select-none"
                        >
                          <ShoppingBagIcon className="h-4 w-4 opacity-60" />
                          <span>Sold Out</span>
                        </span>
                      ) : (
                        <a
                          href={item.googleFormUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2.5 rounded-full bg-[#1d1d1f] px-6 py-3 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#a288c7]"
                        >
                          <ShoppingBagIcon className="h-4 w-4" />
                          <span>{isComingSoon ? 'Notify · Google Form' : 'Buy · Google Form'}</span>
                          <ExternalLinkIcon className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Compact Modern Drop Alerts Card on Merch Page */}
        {mode === 'page' && (
          <div className="mx-auto mt-14 flex max-w-3xl flex-col items-start justify-between gap-6 rounded-[24px] border-2 border-[#1d1d1f] bg-[#16151a] px-6 py-6 text-white shadow-[5px_5px_0px_#a288c7] sm:flex-row sm:items-center sm:px-8 sm:py-7">
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-[19px] leading-snug font-bold tracking-[-0.02em] text-white sm:text-[22px]">
                {siteCopy.dropAlertTitle}
              </h3>
              <p className="text-[13.5px] leading-relaxed text-white/65">
                {siteCopy.dropAlertSubtitle}
              </p>
            </div>
            <div className="shrink-0">
              <StarlightButton
                href={items[0]?.googleFormUrl || 'https://docs.google.com/forms'}
                target="_blank"
                rel="noreferrer"
                className="h-11 px-6 text-[12.5px]"
              >
                <span>{siteCopy.dropAlertButton}</span>
                <ArrowUpRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </StarlightButton>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
