"use client"

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { LayoutGrid } from 'lucide-react'
import { SecondaryPageOverlay } from '@/features/home/components/SecondaryPageOverlay'
import { isTypingTarget } from '@/features/home/shortcuts'

// 延迟加载二级抽屉桌面，跳过服务端渲染，避免首屏加载多余资源
const SecondaryShortcutDeck = dynamic(
  () => import('@/features/home/components/SecondaryShortcutDeck').then((m) => m.SecondaryShortcutDeck),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[56vh] min-h-[360px] items-center justify-center text-white/50">
        <div
          className="h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-white/80"
          aria-label="正在加载…"
        />
      </div>
    ),
  },
)

/**
 * 仅允许在页面空白背景处通过右键唤起二级抽屉，
 * 保留快捷方式卡片右键菜单、按钮、输入框与弹窗内的正常交互。
 */
const isBlankCanvasContextTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) {
    return false
  }
  if (isTypingTarget(target)) {
    return false
  }
  if (
    target.closest(
      'button, a, [role="button"], [role="menu"], [role="dialog"], [data-shortcut-card="true"], [data-search-bar="true"]',
    )
  ) {
    return false
  }
  return true
}

export function SecondaryPage() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const openSecondaryPage = () => {
    setOpen(true)
  }

  const closeSecondaryPage = () => {
    setOpen(false)
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus()
    })
  }

  useEffect(() => {
    if (typeof document === 'undefined') {
      return
    }

    const root = document.documentElement
    if (open) {
      root.classList.add('secondary-page-open')
    } else {
      root.classList.remove('secondary-page-open')
    }

    return () => {
      root.classList.remove('secondary-page-open')
    }
  }, [open])

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (open) {
        return
      }
      if (!isBlankCanvasContextTarget(event.target)) {
        return
      }
      event.preventDefault()
      openSecondaryPage()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (open) {
        if (event.key === 'Escape') {
          // 优先交由内部打开的弹窗或菜单消费 Escape
          if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) {
            return
          }
          event.preventDefault()
          closeSecondaryPage()
        }
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      // 支持 Shift + Space 或 Alt + G 快捷键打开二级抽屉
      if ((event.shiftKey && event.code === 'Space') || (event.altKey && event.key.toLowerCase() === 'g')) {
        event.preventDefault()
        openSecondaryPage()
      }
    }

    window.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <>
      {!open && (
        <button
          ref={triggerRef}
          type="button"
          onClick={openSecondaryPage}
          aria-label="打开更多快捷方式与壁纸设置"
          title="更多快捷方式与壁纸设置（空白处右键或 Shift+空格）"
          className="cards focus-ring fixed right-[max(1.25rem,env(safe-area-inset-right))] bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-20 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white/80 shadow-lg [--card-hover-scale:1.05] hover:border-white/40 hover:text-white sm:right-[max(1.5rem,env(safe-area-inset-right))] sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        </button>
      )}

      <SecondaryPageOverlay open={open} onClose={closeSecondaryPage}>
        {/* 关闭时卸载抽屉内容，防止隐形 backdrop-filter 导致返回主页时残留模糊快照 */}
        {open ? <SecondaryShortcutDeck onClose={closeSecondaryPage} /> : null}
      </SecondaryPageOverlay>
    </>
  )
}
