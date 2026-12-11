"use client"

import * as React from 'react'
import { cn } from '@/lib/utils'

type ButtonVariant = 'default' | 'glass' | 'ghost' | 'danger'

interface ButtonProps extends React.ComponentProps<'button'> {
  variant?: ButtonVariant
}

const variantClasses: Record<ButtonVariant, string> = {
  default:
    'bg-white/92 text-[#0b0e18] shadow-[0_8px_24px_rgba(0,0,0,0.34),inset_0_1px_0_rgba(255,255,255,0.85)] hover:bg-white active:scale-[0.98]',
  glass:
    'cards border border-white/20 text-white shadow-lg [--card-hover-scale:1.03] hover:border-white/38 hover:bg-black/38',
  ghost:
    'bg-transparent text-white/70 hover:bg-white/10 hover:text-white',
  danger:
    'border border-red-400/35 bg-red-500/20 text-red-200 hover:bg-red-500/30 hover:text-white active:scale-[0.98]',
}

export function Button({ className, variant = 'default', ref, ...props }: ButtonProps) {
  return (
    <button
      ref={ref}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center rounded-2xl font-medium transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-white/55 disabled:pointer-events-none disabled:opacity-45',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  )
}
