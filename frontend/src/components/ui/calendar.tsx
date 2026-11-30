import { ChevronLeft, ChevronRight } from 'lucide-react'
import * as React from 'react'
import { DayPicker } from 'react-day-picker'

import { cn } from '@/lib/utils'

export type CalendarProps = React.ComponentProps<typeof DayPicker> & {
  theme?: 'light' | 'dim'
}

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  components: userComponents,
  theme = 'light',
  ...props
}: CalendarProps) {
  const isDim = theme === 'dim'

  const defaultClassNames = {
    months: 'relative flex flex-col sm:flex-row gap-4',
    month: 'w-full',
    month_caption: 'relative mx-10 mb-2 flex h-9 items-center justify-center z-20',
    caption_label: isDim
      ? 'text-[14px] font-bold tracking-[-0.01em] text-[#f5efe6]'
      : 'text-[14px] font-bold tracking-[-0.01em] text-[#1d1d1f]',
    nav: 'absolute top-0 flex w-full justify-between z-10',
    button_previous: isDim
      ? 'inline-flex size-9 items-center justify-center rounded-full text-[#a69eb2] transition hover:bg-white/10 hover:text-[#f5efe6] p-0 cursor-pointer'
      : 'inline-flex size-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894] p-0 cursor-pointer',
    button_next: isDim
      ? 'inline-flex size-9 items-center justify-center rounded-full text-[#a69eb2] transition hover:bg-white/10 hover:text-[#f5efe6] p-0 cursor-pointer'
      : 'inline-flex size-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894] p-0 cursor-pointer',
    weekday: isDim
      ? 'size-9 sm:size-10 p-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#9b93a8]'
      : 'size-9 sm:size-10 p-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73]',
    day_button: isDim
      ? 'relative flex size-9 sm:size-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl p-0 text-[13.5px] font-medium text-[#e9e3d9] outline-offset-2 transition-[color,background-color,box-shadow,transform] duration-150 focus:outline-none group-data-[disabled]:pointer-events-none focus-visible:z-10 hover:bg-[#ffd699]/14 hover:text-[#fff6e8] group-data-[selected]:bg-[#a288c7] group-data-[selected]:text-white group-data-[selected]:font-bold group-data-[selected]:shadow-[0_4px_14px_-2px_rgba(162,136,199,0.65)] group-data-[disabled]:text-white/20 group-data-[disabled]:line-through group-data-[outside]:text-white/20 group-data-[outside]:group-data-[selected]:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ffd699]/70'
      : 'relative flex size-9 sm:size-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl p-0 text-[13.5px] font-medium text-[#1d1d1f] outline-offset-2 transition-[color,background-color,box-shadow,transform] duration-150 focus:outline-none group-data-[disabled]:pointer-events-none focus-visible:z-10 hover:bg-[#f2eef8] hover:text-[#6f5894] group-data-[selected]:bg-[#a288c7] group-data-[selected]:text-white group-data-[selected]:font-bold group-data-[selected]:shadow-[0_4px_12px_-2px_rgba(162,136,199,0.55)] group-data-[disabled]:text-[#1d1d1f]/25 group-data-[disabled]:line-through group-data-[outside]:text-[#1d1d1f]/25 group-data-[outside]:group-data-[selected]:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#a288c7]',
    day: 'group size-9 sm:size-10 px-0 text-sm',
    range_start: 'range-start',
    range_end: 'range-end',
    range_middle: 'range-middle',
    today: isDim
      ? '*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-10 *:after:size-[4px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-[#ffd699] [&[data-selected]:not(.range-middle)>*]:after:bg-white *:after:transition-colors'
      : '*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-10 *:after:size-[4px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-[#1d1d1f] [&[data-selected]:not(.range-middle)>*]:after:bg-white *:after:transition-colors',
    outside: isDim
      ? 'text-white/25 data-selected:bg-[#a288c7]/25 data-selected:text-white'
      : 'text-[#6e6e73]/40 data-selected:bg-[#f2eef8] data-selected:text-[#6f5894]',
    hidden: 'invisible',
    week_number: 'size-9 p-0 text-xs font-medium text-[#6e6e73]',
  }

  const mergedClassNames: typeof defaultClassNames = Object.keys(defaultClassNames).reduce(
    (acc, key) => ({
      ...acc,
      [key]: classNames?.[key as keyof typeof classNames]
        ? cn(
            defaultClassNames[key as keyof typeof defaultClassNames],
            classNames[key as keyof typeof classNames]
          )
        : defaultClassNames[key as keyof typeof defaultClassNames],
    }),
    {} as typeof defaultClassNames
  )

  const defaultComponents = {
    Chevron: (chevronProps: { orientation?: string; className?: string; size?: number; disabled?: boolean }) => {
      if (chevronProps.orientation === 'left') {
        return <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" />
      }
      return <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
    },
  }

  const mergedComponents = {
    ...defaultComponents,
    ...userComponents,
  }

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('w-fit select-none', className)}
      classNames={mergedClassNames}
      components={mergedComponents}
      {...props}
    />
  )
}
Calendar.displayName = 'Calendar'

export { Calendar }
