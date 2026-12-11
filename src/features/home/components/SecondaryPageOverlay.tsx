"use client"

import { type ReactNode, useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

interface SecondaryPageOverlayProps {
  open: boolean
  onClose: () => void
  authSlot: ReactNode
  children: ReactNode
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/*
 * backdrop-filter 关键约束（务必遵守，否则模糊会失效或闪烁）：
 * 模糊层自身不能位于任何带 opacity / transform / filter 的祖先之下 ——
 * 这类祖先会建立新的 backdrop root，使后代 backdrop-filter 采样到空白。
 * 因此：淡入动画只由模糊层自己承担；内容层用 visibility 切换（visibility 不产生 backdrop root）。
 */
export function SecondaryPageOverlay({ open, onClose, authSlot, children }: SecondaryPageOverlayProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const container = dialogRef.current
    if (!container) {
      return
    }

    const raf = window.requestAnimationFrame(() => {
      const firstFocusable = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
      firstFocusable?.focus()
    })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') {
        return
      }
      // 抽屉内有 Radix 弹窗打开时交由弹窗自身焦点陷阱处理
      if (document.querySelector('[role="dialog"][data-state="open"]')) {
        return
      }

      const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null,
      )
      if (focusables.length === 0) {
        return
      }

      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null

      if (event.shiftKey) {
        if (!active || active === first || !container.contains(active)) {
          event.preventDefault()
          last.focus()
        }
      } else if (!active || active === last || !container.contains(active)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div
      className={cn('fixed inset-0 z-40', open ? 'pointer-events-auto' : 'pointer-events-none')}
      aria-hidden={!open}
    >
      {open && (
        <button
          type="button"
          tabIndex={-1}
          className="overlay-blur-mask absolute inset-0 cursor-default backdrop-blur-md [-webkit-backdrop-filter:blur(12px)]"
          aria-label="关闭抽屉"
          onClick={onClose}
        />
      )}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="更多快捷方式与壁纸设置"
        className={cn('pointer-events-none relative z-10 min-h-dvh', open ? 'visible' : 'invisible')}
      >
        <div className="pointer-events-none absolute top-4 right-4 left-4 flex justify-end sm:top-6 sm:right-6 sm:left-6">
          <div
            className={cn(open ? 'pointer-events-auto' : 'pointer-events-none')}
            onClick={(event) => event.stopPropagation()}
          >
            {authSlot}
          </div>
        </div>

        <div className="pointer-events-none flex min-h-dvh items-center justify-center px-3 pt-16 pb-5 sm:px-6 sm:py-16">
          <div
            className={cn('w-full max-w-[1060px]', open ? 'pointer-events-auto' : 'pointer-events-none')}
            onClick={(event) => event.stopPropagation()}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
