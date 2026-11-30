import { useRef } from 'react'
import { m, useScroll, useSpring, useTransform } from 'motion/react'
import { JOURNEY_TIMELINE, STATS } from '@/data/seed'

const DEPTH_CHAPTERS = JOURNEY_TIMELINE.map((item, idx) => ({
  ...item,
  depth: ['-50m', '-140m', '-260m', '-400m'][idx] ?? `-${(idx + 1) * 100}m`,
  stat: STATS[idx],
}))

export function DeepDiveTimeline() {
  const containerRef = useRef<HTMLDivElement>(null)

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  })

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 24,
    mass: 0.5,
  })

  // Falling / sinking character motion
  const characterY = useTransform(smoothProgress, [0, 1], ['-4%', '8%'])
  const characterScale = useTransform(smoothProgress, [0, 0.5, 1], [0.92, 1.03, 1.1])
  const characterRotate = useTransform(smoothProgress, [0, 0.5, 1], [-5, 2, 6])
  const characterOpacity = useTransform(smoothProgress, [0, 0.12, 0.9, 1], [0.35, 0.88, 0.88, 0.5])

  // Rising bubbles parallax (moving UP creates the illusion of diving DOWN)
  const bubblesFastY = useTransform(smoothProgress, [0, 1], ['25%', '-45%'])
  const bubblesSlowY = useTransform(smoothProgress, [0, 1], ['15%', '-25%'])

  // Depth bar fill
  const railScaleY = useTransform(smoothProgress, [0, 1], [0.05, 1])

  return (
    <section
      id="timeline"
      ref={containerRef}
      aria-label="TAeOH Deep Dive Story Timeline"
      className="relative bg-gradient-to-b from-[#f5f5f7] via-[#130c1f] via-[9%] to-[#050507] text-[#f5f5f7]"
    >
      {/* Top Surface Intro before submerging */}
      <div className="mx-auto w-[min(100%-32px,1440px)] pt-20 pb-10 text-center sm:w-[min(100%-48px,1440px)] sm:pt-28">
        <p className="font-mono-tech text-[11px] tracking-[0.26em] text-[#bf5af2] uppercase">
          SCROLL TO DESCEND · TAeOH CHRONICLE
        </p>
        <h2 className="font-impact mt-3 text-[clamp(44px,8vw,96px)] leading-[0.9] text-white uppercase drop-shadow-[0_8px_30px_rgba(175,82,222,0.35)]">
          DIVE INTO THE STORY
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-white/70 sm:text-base">
          คุณพร้อมเป็นส่วนหนึ่งในเรื่องราวของผมหรือยังครับ? Keep scrolling to sink through every chapter from 2021 to today.
        </p>
      </div>

      {/* Deep Dive Scroll Stage */}
      <div className="relative">
        {/* Sticky Falling Character Backdrop */}
        <div className="pointer-events-none sticky top-0 z-0 flex h-[100svh] w-full items-center justify-center overflow-hidden">
          {/* Subtle abyssal purple glow behind TAeOH */}
          <div
            aria-hidden="true"
            className="absolute h-[55vmin] w-[55vmin] rounded-full bg-[#af52de]/18 blur-[120px]"
          />

          {/* Rising light bubbles (parallax layer 1) */}
          <m.div
            aria-hidden="true"
            style={{ y: bubblesSlowY }}
            className="absolute inset-0"
          >
            <span className="absolute top-[18%] left-[16%] h-2 w-2 rounded-full bg-white/35 blur-[0.5px]" />
            <span className="absolute top-[42%] right-[20%] h-3 w-3 rounded-full bg-[#bf5af2]/40 blur-[1px]" />
            <span className="absolute top-[68%] left-[24%] h-1.5 w-1.5 rounded-full bg-white/40" />
            <span className="absolute top-[82%] right-[28%] h-2.5 w-2.5 rounded-full bg-white/25 blur-[0.5px]" />
          </m.div>

          {/* Rising light bubbles (parallax layer 2 - faster) */}
          <m.div
            aria-hidden="true"
            style={{ y: bubblesFastY }}
            className="absolute inset-0"
          >
            <span className="absolute top-[28%] right-[14%] h-1.5 w-1.5 rounded-full bg-white/50" />
            <span className="absolute top-[55%] left-[12%] h-2.5 w-2.5 rounded-full bg-[#bf5af2]/45 blur-[1px]" />
            <span className="absolute top-[76%] right-[16%] h-2 w-2 rounded-full bg-white/35" />
            <span className="absolute top-[92%] left-[38%] h-3 w-3 rounded-full bg-white/20 blur-[1px]" />
          </m.div>

          {/* TAeOH Falling Artwork (timelines.png) */}
          <m.img
            src="/images/timelines.png"
            alt="TAeOH diving deep into starlight memories"
            style={{
              y: characterY,
              scale: characterScale,
              rotate: characterRotate,
              opacity: characterOpacity,
            }}
            className="max-h-[82svh] w-auto max-w-[92vw] object-contain mix-blend-lighten select-none [mask-image:radial-gradient(ellipse_78%_78%_at_50%_50%,#000_55%,transparent_100%)]"
          />

          {/* Vertical Depth Progress Rail (right edge) */}
          <div className="absolute top-1/2 right-4 hidden -translate-y-1/2 flex-col items-center gap-3 sm:right-8 md:flex">
            <span className="font-mono-tech text-[10px] tracking-[0.2em] text-white/45 uppercase">
              0m
            </span>
            <div className="relative h-44 w-[2px] overflow-hidden rounded-full bg-white/15">
              <m.div
                style={{ scaleY: railScaleY, transformOrigin: 'top' }}
                className="h-full w-full bg-gradient-to-b from-[#d982ff] via-[#af52de] to-[#5e5ce6]"
              />
            </div>
            <span className="font-mono-tech text-[10px] tracking-[0.2em] text-[#bf5af2] uppercase">
              400m
            </span>
          </div>
        </div>

        {/* Scrolling Story Chapters layered over the sticky dive */}
        <div className="relative z-10 mx-auto -mt-[82svh] w-[min(100%-32px,1200px)] space-y-[36svh] pb-[22svh] sm:w-[min(100%-48px,1200px)] sm:space-y-[42svh]">
          {DEPTH_CHAPTERS.map((chapter, idx) => {
            const alignRight = idx % 2 === 1
            return (
              <m.article
                key={chapter.year}
                initial={{ opacity: 0, y: 48 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: false, amount: 0.35 }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                className={`flex w-full ${alignRight ? 'md:justify-end' : 'md:justify-start'}`}
              >
                <div className="w-full max-w-[440px] rounded-[28px] border border-white/12 bg-[#0c0a12]/72 p-6 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-8">
                  {/* Depth + Chapter Pill */}
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono-tech inline-flex items-center gap-2 rounded-full border border-[#bf5af2]/35 bg-[#af52de]/15 px-3 py-1 text-[11px] font-medium tracking-[0.16em] text-[#e5c1f5] uppercase">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#bf5af2]" />
                      DEPTH {chapter.depth}
                    </span>
                    <span className="font-mono-tech text-[11px] tracking-[0.18em] text-white/45 uppercase">
                      {chapter.code}
                    </span>
                  </div>

                  {/* Year + Title */}
                  <div className="mt-5 flex items-baseline gap-3">
                    <span className="font-impact text-[42px] leading-none text-[#bf5af2] sm:text-[52px]">
                      {chapter.year}
                    </span>
                    <h3 className="font-serif-editorial text-[30px] leading-tight text-white sm:text-[34px]">
                      {chapter.title}
                    </h3>
                  </div>

                  {/* Description */}
                  <p className="mt-3.5 text-[14px] leading-relaxed text-white/75 sm:text-[15px]">
                    {chapter.body}
                  </p>

                  {/* Milestone Stat Pill */}
                  {chapter.stat && (
                    <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
                      <span className="font-mono-tech text-[11px] tracking-[0.16em] text-white/50 uppercase">
                        {chapter.stat.label}
                      </span>
                      <span className="font-display text-xl font-extrabold text-white">
                        {chapter.stat.value}
                      </span>
                    </div>
                  )}
                </div>
              </m.article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
