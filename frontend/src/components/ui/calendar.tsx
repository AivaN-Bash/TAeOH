import { ChevronLeft, ChevronRight } from 'lucide-react'
import * as React from 'react'
import { DayPicker } from 'react-day-picker'

import { cn } from '@/lib/utils'

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  components: userComponents,
  ...props
}: CalendarProps) {
  const defaultClassNames = {
    months: 'relative flex flex-col sm:flex-row gap-4',
    month: 'w-full',
    month_caption: 'relative mx-10 mb-2 flex h-9 items-center justify-center z-20',
    caption_label: 'text-[14px] font-bold tracking-[-0.01em] text-[#1d1d1f]',
    nav: 'absolute top-0 flex w-full justify-between z-10',
    button_previous:
      'inline-flex size-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894] p-0 cursor-pointer',
    button_next:
      'inline-flex size-9 items-center justify-center rounded-full text-[#6e6e73] transition hover:bg-[#f2eef8] hover:text-[#6f5894] p-0 cursor-pointer',
    weekday:
      'w-10 sm:w-11 pb-2 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6e6e73] not-italic',
    day_button:
      'relative mx-auto flex size-[34px] sm:size-[36px] cursor-pointer items-center justify-center whitespace-nowrap rounded-full p-0 text-[13.5px] font-medium not-italic tabular-nums text-[#1d1d1f] outline-offset-2 transition-[color,background-color,box-shadow,transform] duration-150 active:scale-95 focus:outline-none group-data-[disabled]:pointer-events-none focus-visible:z-10 hover:bg-[#f2eef8] hover:text-[#6f5894] group-data-[selected]:bg-[#a288c7] group-data-[selected]:text-white group-data-[selected]:font-bold group-data-[selected]:shadow-[0_4px_12px_-2px_rgba(162,136,199,0.55)] group-data-[selected]:hover:bg-[#8d72b5] group-data-[selected]:hover:text-white group-data-[disabled]:text-[#1d1d1f]/25 group-data-[disabled]:line-through group-data-[outside]:text-[#1d1d1f]/30 group-data-[outside]:group-data-[selected]:bg-[#a288c7] group-data-[outside]:group-data-[selected]:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#a288c7]',
    day: 'group p-[3px] text-center align-middle text-sm',
    range_start: 'range-start',
    range_end: 'range-end',
    range_middle: 'range-middle',
    today:
      '[&>button]:bg-[#f2eef8] [&>button]:font-bold [&>button]:text-[#5a4280] [&>button]:ring-[1.5px] [&>button]:ring-[#a288c7] [&[data-selected]>button]:bg-[#a288c7] [&[data-selected]>button]:text-white [&[data-selected]>button]:ring-0',
    outside: 'text-[#6e6e73]/40',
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
      className={cn('w-fit select-none not-italic', className)}
      classNames={mergedClassNames}
      components={mergedComponents}
      {...props}
    />
  )
}
Calendar.displayName = 'Calendar'

export { Calendar }
