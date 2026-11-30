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
              return (
                <article
                  key={item.id}
                  className={cn(
                    'group flex flex-col overflow-hidden rounded-3xl border-2 border-[#1d1d1f] bg-white shadow-[6px_6px_0px_#1d1d1f] transition duration-300',
                    isSoldOut
                      ? 'opacity-95'
                      : 'hover:-translate-y-1.5 hover:shadow-[10px_10px_0px_#a288c7]'
                  )}
                >
                  <div className="flex items-center justify-between border-b border-[#1d1d1f]/10 px-6 py-4">
                    <span className="inline-flex -skew-x-6 rounded-md bg-[#1d1d1f] px-2.5 py-1 text-[11px] font-bold tracking-[0.12em] text-white tabular-nums uppercase">
                      MERCH {num}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-3 py-1 text-[11px] font-semibold',
                        isSoldOut
                          ? 'bg-[#1d1d1f]/8 text-[#6e6e73]'
                          : 'bg-[#f2eef8] text-[#6f5894]'
                      )}
                    >
                      {STATUS_BADGE[item.status]}
                    </span>
                  </div>

                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1d1d1f]">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        'h-full w-full object-cover transition duration-500',
                        isSoldOut
                          ? 'scale-[1.01] grayscale opacity-40 brightness-90'
                          : 'group-hover:scale-105'
                      )}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d1d1f]/65 via-transparent to-transparent" />

                    {/* Apple-Editorial Geometric Cross Sold Out Overlay */}
                    {isSoldOut && (
                      <div
                        aria-label="Sold out"
                        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#16151a]/38 backdrop-blur-[1.5px]"
                      >
                        <div className="relative flex flex-col items-center justify-center">
                          {/* Adapted minimalist 4-way diagonal cross-arrow emblem */}
                          <svg
                            viewBox="0 0 88 96"
                            aria-hidden="true"
                            className="h-20 w-20 text-white/88 drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)] sm:h-24 sm:w-24"
                            fill="none"
                          >
                            {/* Clean top architectural bar */}
                            <rect x="14" y="6" width="60" height="10" rx="3" fill="currentColor" opacity="0.92" />
                            {/* Crisp 4-way geometric diagonal cross with corner arrowheads */}
                            <path
                              d="M22 26 L66 70 M66 26 L22 70"
                              stroke="currentColor"
                              strokeWidth="6.5"
                              strokeLinecap="round"
                            />
                            {/* Four corner chevrons */}
                            <path
                              d="M20 42 V24 H38 M50 24 H68 V42 M68 54 V72 H50 M38 72 H20 V54"
                              stroke="currentColor"
                              strokeWidth="6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>

                          {/* Frosted Apple Sold Out Pill */}
                          <span className="mt-1.5 inline-flex -skew-x-6 items-center rounded-md border border-[#1d1d1f]/15 bg-white/95 px-3.5 py-1 text-[11px] font-extrabold tracking-[0.18em] text-[#1d1d1f] uppercase shadow-[3px_3px_0px_#a288c7] backdrop-blur-md">
                            SOLD OUT
                          </span>
                        </div>
                      </div>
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
                          <span>Buy · Google Form</span>
                          <ExternalLinkIcon className="h-3.5 w-3.5" />
                        </a>
                      )}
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
