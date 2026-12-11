"use client"

import { useMemo } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  X,
} from 'lucide-react'
import { ShortcutsSection } from '@/features/home/components/ShortcutsSection'
import { SecondaryCategoryPage } from '@/features/home/components/secondary/SecondaryCategoryPage'
import { WallpaperSettingsPage } from '@/features/home/components/secondary/WallpaperSettingsPage'
import { useDeckNavigation } from '@/features/home/components/secondary/useDeckNavigation'
import { secondaryShortcutCategories } from '@/features/home/secondaryShortcuts'
import { cn } from '@/lib/utils'
import { useIsMounted } from '@/lib/useIsMounted'

interface SecondaryShortcutDeckProps {
  onClose?: () => void
}

export function SecondaryShortcutDeck({ onClose }: SecondaryShortcutDeckProps) {
  const isMounted = useIsMounted()
  const totalPages = secondaryShortcutCategories.length + 2

  const {
    activePage,
    direction,
    canPrev,
    canNext,
    swipeAreaRef,
    goToPage,
    goPrev,
    goNext,
    toggleDirection,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
  } = useDeckNavigation(totalPages)

  const activeDirection = isMounted ? direction : 'horizontal'

  const pageLabels = useMemo(
    () => ['我的快捷方式', ...secondaryShortcutCategories.map((category) => category.name), '壁纸设置'],
    [],
  )

  return (
    <section className="mx-auto w-full max-w-[1040px] space-y-3.5 sm:space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 px-1 text-white">
        <div className="space-y-0.5">
          <h2 className="text-lg font-medium tracking-tight text-white sm:text-xl">更多快捷方式</h2>
          <p className="text-xs text-white/68 sm:text-sm">按分类浏览常用站点，支持滑动、滚轮或方向键翻页。</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="cards inline-flex items-center rounded-full border border-white/16 p-1 [--card-hover-scale:1] [--card-active-scale:1]">
            <button
              type="button"
              className="focus-ring inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white/85 transition-colors duration-150 hover:bg-white/10 hover:text-white"
              onClick={toggleDirection}
              aria-label="切换翻页方向"
              title="切换翻页方向"
            >
              <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeDirection === 'horizontal' ? '左右翻页' : '上下翻页'}</span>
            </button>

            <span className="mx-0.5 hidden h-4 w-px bg-white/14 sm:inline-block" aria-hidden="true" />

            <div className="hidden items-center gap-0.5 sm:flex">
              <button
                type="button"
                className={cn(
                  'focus-ring inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors duration-150',
                  canPrev ? 'text-white/85 hover:bg-white/12 hover:text-white' : 'text-white/30 cursor-not-allowed',
                )}
                onClick={goPrev}
                disabled={!canPrev}
                aria-label="上一页"
              >
                {activeDirection === 'horizontal' ? (
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                className={cn(
                  'focus-ring inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full transition-colors duration-150',
                  canNext ? 'text-white/85 hover:bg-white/12 hover:text-white' : 'text-white/30 cursor-not-allowed',
                )}
                onClick={goNext}
                disabled={!canNext}
                aria-label="下一页"
              >
                {activeDirection === 'horizontal' ? (
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭抽屉"
              title="关闭（Esc）"
              className="cards focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/18 text-white/80 transition-[background-color,border-color,color] duration-150 [--card-hover-scale:1.04] hover:border-white/40 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* 单层高质感玻璃舞台：深邃底色压住背景透光，黄金高度避免底部大片空虚 */}
      <div className="cards overflow-hidden rounded-[26px] border border-white/16 !bg-[#0a0d18]/62 shadow-[0_28px_70px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.14)] sm:rounded-[30px] [--card-hover-scale:1] [--card-active-scale:1]">
        <div className="relative h-[min(52dvh,470px)] min-h-[340px] overflow-hidden">
          <div
            ref={swipeAreaRef}
            className={cn(
              'relative h-full w-full select-none',
              activeDirection === 'horizontal' ? 'touch-pan-y' : 'touch-pan-x',
            )}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            <div
              className={cn(
                'h-full w-full transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]',
                activeDirection === 'horizontal' ? 'flex flex-row' : 'flex flex-col',
              )}
              style={{
                transform:
                  activeDirection === 'horizontal'
                    ? `translate3d(-${activePage * 100}%, 0, 0)`
                    : `translate3d(0, -${activePage * 100}%, 0)`,
              }}
            >
              <section
                data-deck-page="true"
                className="h-full w-full shrink-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-6 sm:px-7 sm:pt-6"
              >
                <div className="mb-4 px-1">
                  <h3 className="text-base font-medium tracking-wide text-white sm:text-lg">我的快捷方式</h3>
                  <p className="mt-0.5 text-xs text-white/65 sm:text-sm">支持拖拽排序、右键菜单或点击更多按钮管理。</p>
                </div>
                <ShortcutsSection variant="deck" />
              </section>

              {secondaryShortcutCategories.map((category, idx) => {
                const pageIndex = idx + 1
                const shouldRender = Math.abs(pageIndex - activePage) <= 1
                return (
                  <SecondaryCategoryPage
                    key={category.id}
                    category={category}
                    shouldRender={shouldRender}
                  />
                )
              })}

              <WallpaperSettingsPage />
            </div>
          </div>
        </div>
      </div>

      <nav className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2" aria-label="分页导航">
        {pageLabels.map((label, index) => (
          <button
            key={label}
            type="button"
            aria-current={index === activePage ? 'page' : undefined}
            className={cn(
              'cards focus-ring cursor-pointer rounded-full border px-3.5 py-1.5 text-xs tracking-wide transition-[background-color,border-color,color,box-shadow] duration-200 [--card-hover-scale:1.03]',
              index === activePage
                ? 'border-white/45 !bg-white/20 text-white font-medium shadow-[0_6px_20px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.25)]'
                : 'border-white/14 !bg-[#0a0d18]/45 text-white/75 hover:border-white/30 hover:text-white',
            )}
            onClick={() => goToPage(index)}
          >
            {label}
          </button>
        ))}
      </nav>
    </section>
  )
}
