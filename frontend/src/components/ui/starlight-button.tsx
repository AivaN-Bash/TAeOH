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
  'group relative inline-flex h-12 cursor-pointer items-center justify-center gap-2.5 rounded-full px-7 text-[13px] font-semibold tracking-[0.04em] text-white transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.98]',
  'animate-prism bg-[length:220%_100%] [background-clip:padding-box,border-box,border-box] [background-origin:border-box] [border:2px_solid_transparent]',
  // Flowing Apple-Purple / Indigo / Lilac / Rose prism border
  'bg-[linear-gradient(#1d1d1f,#1d1d1f),linear-gradient(#1d1d1f_55%,rgba(29,29,31,0.5)_85%,rgba(29,29,31,0)),linear-gradient(90deg,#a288c7,#9da8e8,#d4c4ec,#e5b8dc,#a288c7)]',
  // Soft flowing underglow
  'before:pointer-events-none before:absolute before:-bottom-2 before:left-1/2 before:-z-10 before:h-1/2 before:w-4/5 before:-translate-x-1/2 before:rounded-full before:animate-prism before:bg-[linear-gradient(90deg,#a288c7,#9da8e8,#d4c4ec,#e5b8dc,#a288c7)] before:bg-[length:220%_100%] before:opacity-75 before:blur-md before:transition-opacity group-hover:before:opacity-100'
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
