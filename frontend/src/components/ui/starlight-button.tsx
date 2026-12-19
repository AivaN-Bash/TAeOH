import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface BaseProps {
  children: ReactNode
  className?: string
}

type StarlightButtonProps =
  | (BaseProps & { href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | (BaseProps & { href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)

const STARLIGHT_CLASSES = cn(
  'group relative inline-flex h-12 cursor-pointer items-center justify-center gap-2.5 rounded-full px-7 text-[13px] font-semibold tracking-[0.04em] text-white transition duration-200 hover:brightness-110 active:scale-[0.98]',
  '[-webkit-background-clip:padding-box,border-box,border-box] [background-clip:padding-box,border-box,border-box] [-webkit-background-origin:border-box] [background-origin:border-box] [border:2px_solid_transparent]',
  // Static Apple-Purple / Indigo / Lilac / Rose prism border (button stays completely stationary)
  'bg-[linear-gradient(#1d1d1f,#1d1d1f),linear-gradient(#1d1d1f_55%,rgba(29,29,31,0.5)_85%,rgba(29,29,31,0)),linear-gradient(90deg,#a288c7,#9da8e8,#d4c4ec,#e5b8dc,#a288c7)]',
  // Soft static underglow (zero animation or blur repaint)
  'shadow-[0_10px_28px_-6px_rgba(162,136,199,0.55),0_4px_12px_-2px_rgba(229,184,220,0.3)] hover:shadow-[0_12px_32px_-4px_rgba(162,136,199,0.75)]'
)

/**
 * Adapted prism-glow CTA button in TAeOH's Apple-Purple palette.
 */
export function StarlightButton(props: StarlightButtonProps) {
  if ('href' in props && props.href) {
    const { href, className, children, ...rest } = props
    return (
      <a href={href} className={cn(STARLIGHT_CLASSES, className)} {...rest}>
        {children}
      </a>
    )
  }

  const { className, children, ...rest } = props as BaseProps & ButtonHTMLAttributes<HTMLButtonElement>
  return (
    <button className={cn(STARLIGHT_CLASSES, className)} {...rest}>
      {children}
    </button>
  )
}
