"use client"

import React from 'react'
import { Calendar } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'

interface DigitSlotProps {
  digit: string
}

const DigitSlot: React.FC<DigitSlotProps> = ({ digit }) => {
  return (
    <div
      suppressHydrationWarning
      className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={digit}
          suppressHydrationWarning
          initial={{ y: '55%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '-55%', opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="w-full text-center inline-block leading-none will-change-transform"
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </div>
  )
}

interface DigitGroupProps {
  value: string | number
}

const DigitGroup: React.FC<DigitGroupProps> = ({ value }) => {
  const str = String(value).padStart(2, '0')
  return (
    <div className="inline-flex items-center justify-center shrink-0">
      <DigitSlot digit={str[0]} />
      <DigitSlot digit={str[1]} />
    </div>
  )
}

interface TimeHeaderProps {
  hour: string | number
  minute: string | number
  second: string | number
  dateStr: string
}

export function TimeHeaderSkeleton() {
  return (
    <div
      className="group relative z-40 mb-[6vh] cursor-default select-none text-center text-white opacity-0 pointer-events-none"
      aria-hidden="true"
    >
      <div className="font-clock flex items-center justify-center text-[clamp(3.2rem,8.5vw,6.8rem)] leading-none tracking-normal font-normal tabular-nums">
        <div className="inline-flex items-center justify-center shrink-0">
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
        </div>
        <span className="w-[0.32em] shrink-0 inline-flex items-center justify-center text-center opacity-80 select-none pb-[0.06em]">
          :
        </span>
        <div className="inline-flex items-center justify-center shrink-0">
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
        </div>
        <span className="w-[0.32em] shrink-0 inline-flex items-center justify-center text-center opacity-80 select-none pb-[0.06em]">
          :
        </span>
        <div className="inline-flex items-center justify-center shrink-0">
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
          <div className="relative inline-flex overflow-hidden h-[1.25em] w-[0.72em] shrink-0 items-center justify-center text-center">
            <span className="w-full text-center inline-block leading-none">0</span>
          </div>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-center gap-3 text-[clamp(1rem,1.5vw,1.2rem)] font-medium tracking-[0.28em] uppercase">
        <Calendar className="h-4 w-4 opacity-0" />
        <span>&nbsp;</span>
      </div>
    </div>
  )
}

export function TimeHeader({ hour, minute, second, dateStr }: TimeHeaderProps) {
  return (
    <div className="group relative z-40 mb-[5vh] sm:mb-[6vh] cursor-default select-none text-center text-white animate-fade duration-500">
      {/* 核心大数字时钟：柔和环境阴影保障亮色壁纸下的清晰可读性 */}
      <div
        suppressHydrationWarning
        className="font-clock flex items-center justify-center text-[clamp(3rem,8.5vw,6.6rem)] leading-none tracking-normal font-normal tabular-nums [text-shadow:0_4px_24px_rgba(0,0,0,0.28)] transition-transform duration-500 group-hover:scale-[1.03]"
      >
        <DigitGroup value={hour} />
        <span className="w-[0.32em] shrink-0 inline-flex items-center justify-center text-center opacity-80 select-none pb-[0.06em]">
          :
        </span>
        <DigitGroup value={minute} />
        <span className="w-[0.32em] shrink-0 inline-flex items-center justify-center text-center opacity-80 select-none pb-[0.06em]">
          :
        </span>
        <DigitGroup value={second} />
      </div>

      {/* 日期与星期 */}
      <div
        suppressHydrationWarning
        className="mt-4 sm:mt-5 flex items-center justify-center gap-2.5 text-[clamp(0.9rem,1.4vw,1.1rem)] font-medium text-white/88 tracking-[0.22em] [text-shadow:0_2px_10px_rgba(0,0,0,0.35)] transition-all duration-300 group-hover:tracking-[0.26em]"
      >
        <Calendar className="h-4 w-4 opacity-80" />
        {dateStr}
      </div>
    </div>
  )
}

