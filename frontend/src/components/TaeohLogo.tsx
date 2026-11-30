import { cn } from '@/lib/utils'

interface TaeohLogoProps {
  className?: string
  size?: number
}

/**
 * Minimalist geometric emblem for TAeOH (camera aperture + starlight crest in Apple Purple).
 */
export function TaeohLogo({ className, size = 30 }: TaeohLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect width="40" height="40" rx="11" fill="#1D1D1F" />
      <path
        d="M20 7.5L22.9 17.1L32.5 20L22.9 22.9L20 32.5L17.1 22.9L7.5 20L17.1 17.1L20 7.5Z"
        fill="url(#taeoh-star-grad)"
      />
      <circle cx="20" cy="20" r="3.2" fill="#FFFFFF" />
      <defs>
        <linearGradient id="taeoh-star-grad" x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D982FF" />
          <stop offset="0.55" stopColor="#AF52DE" />
          <stop offset="1" stopColor="#5E5CE6" />
        </linearGradient>
      </defs>
    </svg>
  )
}
