import { TaeohLogo } from '@/components/TaeohLogo'

const PLATFORMS = [
  {
    name: 'YouTube',
    href: 'https://www.youtube.com/c/TAeOH',
    color: '#FF0033',
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
  {
    name: 'Spotify',
    href: '#songs',
    color: '#1DB954',
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
        <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.72 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
      </svg>
    ),
  },
  {
    name: 'X',
    href: 'https://x.com',
    color: '#F5F5F7',
    icon: (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    name: 'Instagram',
    href: 'https://instagram.com',
    color: '#E1306C',
    icon: (
      <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
      </svg>
    ),
  },
  {
    name: 'Merch',
    href: '#merch',
    color: '#BF5AF2',
    icon: <TaeohLogo size={28} />,
  },
]

export function BrandStrip() {
  return (
    <footer className="relative bg-[#0b0b0c] text-[#f5f5f7]">
      {/* Smooth Persona 5 Royal-inspired purple shadow wave along the top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative -mt-8 h-9 w-full overflow-hidden bg-transparent sm:-mt-10 sm:h-11"
      >
        {/* Back Apple-Purple shadow wave (2 identical cycles for seamless -50% loop) */}
        <svg
          viewBox="0 0 2880 60"
          preserveAspectRatio="none"
          className="animate-wave-slow absolute bottom-0 left-0 h-full w-[200%]"
        >
          <path
            d="M0,26 C360,4 720,48 1080,26 C1260,15 1350,20 1440,26 C1800,4 2160,48 2520,26 C2700,15 2790,20 2880,26 L2880,60 L0,60 Z"
            fill="#af52de"
            fillOpacity="0.65"
          />
        </svg>

        {/* Secondary Indigo-Violet accent wave */}
        <svg
          viewBox="0 0 2880 60"
          preserveAspectRatio="none"
          className="animate-wave-fast absolute bottom-0 left-0 h-full w-[200%]"
        >
          <path
            d="M0,33 C360,50 720,12 1080,33 C1260,43 1350,38 1440,33 C1800,50 2160,12 2520,33 C2700,43 2790,38 2880,33 L2880,60 L0,60 Z"
            fill="#5e5ce6"
            fillOpacity="0.45"
          />
        </svg>

        {/* Foreground dark ink wave crest */}
        <svg
          viewBox="0 0 2880 60"
          preserveAspectRatio="none"
          className="animate-wave-slow absolute bottom-0 left-0 h-full w-[200%]"
          style={{ animationDuration: '13s' }}
        >
          <path
            d="M0,39 C360,22 720,54 1080,39 C1260,31 1350,35 1440,39 C1800,22 2160,54 2520,39 C2700,31 2790,35 2880,39 L2880,60 L0,60 Z"
            fill="#0b0b0c"
          />
        </svg>
      </div>

      <div className="mx-auto flex w-[min(100%-32px,1440px)] flex-wrap items-center justify-center gap-10 py-10 sm:gap-16 sm:py-12">
        {PLATFORMS.map(item => (
          <a
            key={item.name}
            href={item.href}
            target={item.href.startsWith('http') ? '_blank' : undefined}
            rel={item.href.startsWith('http') ? 'noreferrer' : undefined}
            className="group flex flex-col items-center gap-2.5 transition duration-300 hover:-translate-y-1"
          >
            <span
              className="transition duration-300 group-hover:scale-110"
              style={{ color: item.color }}
            >
              {item.icon}
            </span>
            <span className="text-[12px] font-medium tracking-wide text-white/75 transition group-hover:text-white">
              {item.name}
            </span>
          </a>
        ))}
      </div>
    </footer>
  )
}
