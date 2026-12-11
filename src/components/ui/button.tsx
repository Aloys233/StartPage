"use client"

import * as React from 'react'
import { cn } from '@/lib/utils'

type ButtonVariant = 'default' | 'glass' | 'ghost' | 'danger'

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
}

const variantClasses: Record<ButtonVariant, string> = {
  default:
    'bg-white text-black shadow-lg shadow-black/20 hover:bg-white/92 active:scale-[0.98]',
  glass:
    'cards border border-white/20 text-white shadow-lg [--card-hover-scale:1.03] hover:border-white/38 hover:bg-black/38',
  ghost:
    'bg-transparent text-white/65 hover:bg-white/10 hover:text-white',
  danger:
    'border border-red-400/35 bg-red-500/20 text-red-200 hover:bg-red-500/30 hover:text-white active:scale-[0.98]',
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex cursor-pointer items-center justify-center rounded-2xl font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-white/55 disabled:pointer-events-none disabled:opacity-45',
          variantClasses[variant],
          className,
        )}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'
