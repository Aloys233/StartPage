"use client"

import { useMemo } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Image as ImageIcon,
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
    maxPageIndex,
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
    <section className="mx-auto w-full max-w-[1060px] space-y-3 sm:space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 text-white">
        <div className="space-y-0.5">
          <h2 className="text-base font-medium tracking-wide text-white/95 sm:text-lg">更多快捷方式</h2>
          <p className="text-xs text-white/62 sm:text-sm">按分类浏览常用站点，支持滑动、滚轮或方向键翻页。</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            className={cn(
              'cards focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition [--card-hover-scale:1.02] sm:px-3.5 sm:py-2',
              activePage === maxPageIndex
                ? 'border-white/45 bg-white/20 text-white'
                : 'border-white/18 bg-black/25 text-white/85 hover:border-white/40 hover:text-white',
            )}
            onClick={() => goToPage(maxPageIndex)}
            aria-label="壁纸设置"
          >
            <ImageIcon className="h-3.5 w-3.5 text-white/80" />
            <span>壁纸设置</span>
          </button>

          <button
            type="button"
            className="cards focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/18 bg-black/25 px-3 py-1.5 text-xs font-medium text-white/85 transition [--card-hover-scale:1.02] hover:border-white/40 hover:text-white sm:px-3.5 sm:py-2"
            onClick={toggleDirection}
            aria-label="切换翻页方向"
            title="切换翻页方向"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>{activeDirection === 'horizontal' ? '左右翻页' : '上下翻页'}</span>
          </button>

          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              className={cn(
                'cards focus-ring inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border text-white transition [--card-hover-scale:1.03]',
                canPrev ? 'border-white/24 hover:border-white/45' : 'border-white/10 text-white/35 cursor-not-allowed',
              )}
              onClick={goPrev}
              disabled={!canPrev}
              aria-label="上一页"
            >
              {activeDirection === 'horizontal' ? <ArrowLeft className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
            </button>

            <button
              type="button"
              className={cn(
                'cards focus-ring inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border text-white transition [--card-hover-scale:1.03]',
                canNext ? 'border-white/24 hover:border-white/45' : 'border-white/10 text-white/35 cursor-not-allowed',
              )}
              onClick={goNext}
              disabled={!canNext}
              aria-label="下一页"
            >
              {activeDirection === 'horizontal' ? <ArrowRight className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭抽屉"
              title="关闭（Esc）"
              className="cards focus-ring inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 text-white/80 transition [--card-hover-scale:1.03] hover:border-white/45 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <div className="cards rounded-[26px] border border-white/15 p-2 shadow-2xl sm:rounded-[30px] sm:p-3 [--card-hover-scale:1] [--card-active-scale:1]">
        {/* 单层毛玻璃容器：内部所有子页面与子卡片使用 .surface-subtle，避免嵌套 backdrop-filter */}
        <div className="relative h-[min(62dvh,640px)] min-h-[320px] overflow-hidden rounded-[20px] border border-white/10 sm:rounded-[22px]">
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
                'h-full w-full transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)]',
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
                className="h-full w-full shrink-0 overflow-y-auto px-4 pt-4 pb-8 sm:px-6 sm:pt-5"
              >
                <div className="mb-4 px-1">
                  <h3 className="text-base font-medium tracking-wide text-white sm:text-lg">我的快捷方式</h3>
                  <p className="mt-0.5 text-xs text-white/60 sm:text-sm">支持拖拽排序、右键菜单或点击更多按钮管理。</p>
                </div>
                <ShortcutsSection staticView inSurface />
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
              'cards focus-ring cursor-pointer rounded-full border px-3 py-1.5 text-xs tracking-wide transition-all duration-200 [--card-hover-scale:1.03] sm:px-3.5',
              index === activePage
                ? 'border-white/45 bg-white/22 text-white font-medium shadow-md'
                : 'border-white/14 bg-black/28 text-white/70 hover:border-white/30 hover:text-white',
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
