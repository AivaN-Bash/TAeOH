import { cn } from '@/lib/utils'

interface TaeohLogoProps {
  className?: string
  size?: number
}

/**
 * Minimalist Polaroid Camera logo mark for TAeOH with a crisp Apple-Purple P5R-inspired offset shadow.
 */
export function TaeohLogo({ className, size = 34 }: TaeohLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      {/* Crisp Apple-Purple offset shadow */}
      <rect x="6.5" y="7.5" width="32" height="32" rx="10" fill="#A288C7" />
      {/* Minimal Polaroid Camera Body */}
      <rect x="4" y="5" width="32" height="32" rx="10" fill="#1D1D1F" />
      {/* Inner geometric camera outline */}
      <rect x="7" y="8" width="26" height="26" rx="7.2" stroke="#FFFFFF" strokeWidth="2.4" />
      {/* Purple flash dot */}
      <circle cx="27.5" cy="13.5" r="2.1" fill="#C4B1E1" />
      {/* Minimal top-left viewfinder bar */}
      <rect x="11.5" y="12.2" width="5.5" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.9" />
      {/* Center lens */}
      <circle cx="20" cy="22" r="6.4" stroke="#FFFFFF" strokeWidth="2.6" />
      <circle cx="20" cy="22" r="2.3" fill="#C4B1E1" />
      {/* Polaroid film slot accent */}
      <rect x="14.5" y="30.6" width="11" height="1.6" rx="0.8" fill="#FFFFFF" opacity="0.55" />
    </svg>
  )
}
