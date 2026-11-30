import { ArrowRightIcon, ArrowUpRightIcon, ExternalLinkIcon, ShoppingBagIcon } from 'lucide-react'
import type { MerchItem } from '@/types'
import { cn } from '@/lib/utils'

interface MerchSectionProps {
  items: MerchItem[]
  mode?: 'home' | 'page'
  totalCount?: number
  onViewAll?: () => void
}

const STATUS_BADGE: Record<MerchItem['status'], string> = {
  AVAILABLE: 'In Stock',
  PRE_ORDER: 'Pre-Order Open',
  LIMITED: 'Limited Edition',
  COMING_SOON: 'Notify / Waitlist',
}

export function MerchSection({ items, mode = 'page', totalCount, onViewAll }: MerchSectionProps) {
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
            <p className="font-mono-tech mb-2 text-[11px] tracking-[0.22em] text-[#af52de] uppercase">
              {mode === 'home' ? '02 / FEATURED ON HOME' : 'LIMITED EDITION GOODS'} · GOOGLE FORM ORDER
            </p>
            <h2 className="font-impact text-[clamp(44px,7vw,88px)] leading-[0.9] tracking-[0.01em] text-[#1d1d1f] uppercase">
              {mode === 'home' ? 'FEATURED MERCH' : 'MERCHANDISE'}
            </h2>
          </div>

          {mode === 'home' && onViewAll ? (
            <button
              type="button"
              onClick={onViewAll}
              className="inline-flex h-12 items-center gap-2.5 self-start rounded-full bg-[#1d1d1f] px-6 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#af52de] md:self-end"
            >
              <span>View All {totalCount ?? items.length} Merch</span>
              <ArrowRightIcon className="h-4 w-4" />
            </button>
          ) : (
            <p className="max-w-md text-sm leading-relaxed text-[#6e6e73]">
              Official TAeOH collectibles crafted for Starlight Dreamers. Click{' '}
              <span className="font-semibold text-[#1d1d1f]">Buy · Google Form</span> on any item to
              reserve your drop directly.
            </p>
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
              return (
                <article
                  key={item.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-[#1d1d1f]/10 bg-white shadow-[0_24px_60px_-32px_rgba(29,29,31,0.22)] transition duration-500 hover:-translate-y-1 hover:border-[#af52de]/50"
                >
                  <div className="flex items-center justify-between border-b border-[#1d1d1f]/8 px-6 py-4">
                    <span className="font-mono-tech text-[11px] font-medium tracking-[0.18em] text-[#6e6e73] uppercase">
                      {item.editionLabel}
                    </span>
                    <span className="rounded-full bg-[#ede6f5] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[#7a29a8] uppercase">
                      {STATUS_BADGE[item.status]}
                    </span>
                  </div>

                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1d1d1f]">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1d1d1f]/65 via-transparent to-transparent" />
                    <span className="font-impact pointer-events-none absolute bottom-3 left-5 text-[54px] leading-none text-white/90 uppercase drop-shadow">
                      MERCH {num}*
                    </span>
                    <span className="font-mono-tech absolute right-5 bottom-4 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-[#1d1d1f] shadow">
                      {item.price}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-6 p-6 sm:p-8">
                    <div>
                      <h3 className="font-display text-2xl font-extrabold tracking-tight text-[#1d1d1f] sm:text-3xl">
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

                      <a
                        href={item.googleFormUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2.5 rounded-full bg-[#1d1d1f] px-6 py-3 text-xs font-bold tracking-[0.14em] text-white uppercase transition hover:bg-[#af52de]"
                      >
                        <ShoppingBagIcon className="h-4 w-4" />
                        <span>Buy · Google Form</span>
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Drop Alerts Banner on Merch Page */}
        {mode === 'page' && (
          <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-3xl bg-[#1d1d1f] p-8 text-white sm:flex-row sm:items-center sm:p-10">
            <div>
              <p className="font-mono-tech text-[11px] tracking-[0.2em] text-[#bf5af2] uppercase">
                STARLIGHT DROP ALERTS
              </p>
              <h3 className="font-serif-editorial mt-1 text-3xl sm:text-4xl">
                Want early access to the next TAeOH drop?
              </h3>
              <p className="mt-1.5 text-sm text-white/70">
                Fill out the official order &amp; pre-registration Google Form to reserve limited acrylic stands and vinyls.
              </p>
            </div>
            <a
              href={items[0]?.googleFormUrl || 'https://docs.google.com/forms'}
              target="_blank"
              rel="noreferrer"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#af52de] px-6 py-3.5 text-xs font-bold tracking-[0.16em] text-white uppercase transition hover:bg-[#bf5af2]"
            >
              <span>Open Order Form</span>
              <ArrowUpRightIcon className="h-4 w-4" />
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
