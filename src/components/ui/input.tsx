"use client"

import * as React from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ref, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-12 w-full rounded-xl border border-white/16 bg-white/[0.06] px-4 text-sm text-white outline-none transition-[border-color,background-color,box-shadow] duration-200 placeholder:text-white/50 focus:border-white/40 focus:bg-white/[0.1] focus-visible:ring-2 focus-visible:ring-white/30 aria-invalid:border-red-400/80',
        className,
      )}
      {...props}
    />
  )
}
