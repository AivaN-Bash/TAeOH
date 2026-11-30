import { JOURNEY_TIMELINE, STATS } from '@/data/seed'
import { ArrowUpRightIcon } from 'lucide-react'

export function AboutSection() {
  return (
    <section id="about" className="bg-[#1d1d1f] py-20 text-[#f5f5f7] sm:py-28">
      <div className="mx-auto w-[min(100%-32px,1440px)] sm:w-[min(100%-48px,1440px)] lg:w-[min(100%-80px,1440px)]">
        {/* Top Editorial Banner */}
        <div className="grid grid-cols-1 gap-10 border-b border-white/12 pb-16 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="font-mono-tech mb-3 text-[11px] tracking-[0.22em] text-[#bf5af2] uppercase">
              03 / ABOUT TAeOH テオ
            </p>
            <h2 className="font-impact text-[clamp(44px,7vw,86px)] leading-[0.9] uppercase">
              THE STORY BEHIND THE VOICE
            </h2>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#a1a1a6]">
              คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? — Blending Thai warmth with Japanese vocaloid
              and modern electronic pop, TAeOH builds late-night musical worlds with the Starlight Dreamers community.
            </p>
          </div>
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#2d2d2f] lg:col-span-5">
            <img
              src="/images/Body.jpg"
              alt="TAeOH key visual"
              className="aspect-[16/9] w-full object-cover object-top"
            />
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 gap-6 border-b border-white/12 py-12 md:grid-cols-4">
          {STATS.map(stat => (
            <div key={stat.label}>
              <p className="font-impact text-[clamp(40px,5vw,64px)] leading-none text-[#bf5af2]">
                {stat.value}
              </p>
              <p className="font-mono-tech mt-2 text-[11px] tracking-[0.18em] text-[#a1a1a6] uppercase">
                {stat.label}
              </p>
            </div>
          ))}
        </div>

        {/* Timeline Grid */}
        <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {JOURNEY_TIMELINE.map(item => (
            <div
              key={item.year}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:border-[#bf5af2]/50 hover:bg-white/[0.06]"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-[11px] tracking-[0.18em] text-[#bf5af2] uppercase">
                    {item.code}
                  </span>
                  <span className="font-impact text-2xl tracking-wide text-white/90">{item.year}</span>
                </div>
                <h3 className="font-serif-editorial mt-5 text-3xl text-white">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#a1a1a6]">{item.body}</p>
              </div>
              <div className="mt-6 h-[2px] w-10 bg-[#af52de]" />
            </div>
          ))}
        </div>

        {/* Footer Strip */}
        <footer className="mt-20 flex flex-col items-start justify-between gap-4 border-t border-white/12 pt-8 text-xs text-[#a1a1a6] sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="font-display text-base font-extrabold tracking-tight text-white uppercase">
              TAeOH テオ
            </span>
            <span className="text-white/30">·</span>
            <span className="font-mono-tech text-[11px] uppercase">React + Spring Boot + Supabase</span>
          </div>
          <a
            href="https://www.youtube.com/c/TAeOH"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-white transition hover:text-[#bf5af2]"
          >
            <span>Subscribe on YouTube</span>
            <ArrowUpRightIcon className="h-3.5 w-3.5" />
          </a>
        </footer>
      </div>
    </section>
  )
}
