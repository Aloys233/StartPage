"use client"

import * as React from 'react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'h-12 w-full rounded-xl border border-white/16 bg-white/[0.06] px-4 text-sm text-white outline-none transition-all placeholder:text-white/45 focus:border-white/40 focus:bg-white/[0.1] focus-visible:ring-2 focus-visible:ring-white/30 aria-invalid:border-red-400/80',
          className,
        )}
        {...props}
      />
    )
  },
)
Input.displayName = 'Input'
