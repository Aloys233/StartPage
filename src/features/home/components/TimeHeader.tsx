"use client"

import { memo } from 'react'
import { Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

const CONTAINER_CLASSES = 'group relative z-40 mb-[4.5vh] sm:mb-[5.5vh] cursor-default select-none text-center text-white'
const CLOCK_CLASSES =
  'font-clock flex items-center justify-center text-[clamp(3.1rem,8.5vw,6.4rem)] leading-none tracking-[-0.02em] font-normal tabular-nums'
const DATE_CLASSES =
  'mt-3.5 sm:mt-4 flex items-center justify-center gap-2 text-[clamp(0.875rem,1.25vw,1.02rem)] font-normal tracking-[0.18em]'

interface DigitSlotProps {
  digit: string
}

const DigitSlot = memo(function DigitSlot({ digit }: DigitSlotProps) {
  return (
    <div
      suppressHydrationWarning
      className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center overflow-hidden text-center"
    >
      <span
        key={digit}
        suppressHydrationWarning
        className="animate-digit-roll inline-block w-full text-center leading-none will-change-transform"
      >
        {digit}
      </span>
    </div>
  )
})

interface DigitGroupProps {
  value: string
  muted?: boolean
}

const DigitGroup = memo(function DigitGroup({ value, muted = false }: DigitGroupProps) {
  const str = value.padStart(2, '0')
  return (
    <div className={cn('inline-flex shrink-0 items-center justify-center', muted && 'text-white/55')}>
      <DigitSlot digit={str[0]} />
      <DigitSlot digit={str[1]} />
    </div>
  )
})

interface TimeHeaderProps {
  hour: string
  minute: string
  second: string
  dateStr: string
}

/** 骨架屏与真实时钟严格共享排版与间距类，消除水合时的布局偏移（CLS）。 */
export function TimeHeaderSkeleton() {
  return (
    <div className={`${CONTAINER_CLASSES} pointer-events-none opacity-0`} aria-hidden="true">
      <div className={CLOCK_CLASSES}>
        <div className="inline-flex shrink-0 items-center justify-center">
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
        </div>
        <span className="inline-flex w-[0.26em] shrink-0 items-center justify-center pb-[0.06em] text-center opacity-45">
          :
        </span>
        <div className="inline-flex shrink-0 items-center justify-center">
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
        </div>
        <span className="inline-flex w-[0.26em] shrink-0 items-center justify-center pb-[0.06em] text-center opacity-38">
          :
        </span>
        <div className="inline-flex shrink-0 items-center justify-center">
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
          <div className="relative inline-flex h-[1.22em] w-[0.65em] shrink-0 items-center justify-center text-center">
            <span className="inline-block w-full leading-none">0</span>
          </div>
        </div>
      </div>
      <div className={DATE_CLASSES}>
        <Calendar className="h-3.5 w-3.5 opacity-0" aria-hidden="true" />
        <span>&nbsp;</span>
      </div>
    </div>
  )
}

export function TimeHeader({ hour, minute, second, dateStr }: TimeHeaderProps) {
  return (
    <div className={`${CONTAINER_CLASSES} animate-fade duration-500`}>
      {/* 核心大数字时钟：使用不继承的外层 drop-shadow 替代 text-shadow，避免被 DigitSlot 的 overflow-hidden 裁出矩形暗框 */}
      <div
        suppressHydrationWarning
        className={`${CLOCK_CLASSES} drop-shadow-[0_6px_24px_rgba(0,0,0,0.34)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.02]`}
      >
        <DigitGroup value={hour} />
        <span className="inline-flex w-[0.26em] shrink-0 select-none items-center justify-center pb-[0.06em] text-center text-white/45">
          :
        </span>
        <DigitGroup value={minute} />
        <span className="inline-flex w-[0.26em] shrink-0 select-none items-center justify-center pb-[0.06em] text-center text-white/36">
          :
        </span>
        <DigitGroup value={second} muted />
      </div>

      {/* 日期与星期 */}
      <div
        suppressHydrationWarning
        className={`${DATE_CLASSES} text-white/82 [text-shadow:0_2px_12px_rgba(0,0,0,0.45)] transition-opacity duration-200 group-hover:text-white`}
      >
        <Calendar className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
        <span>{dateStr}</span>
      </div>
    </div>
  )
}
