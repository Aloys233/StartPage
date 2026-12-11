"use client"

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import type { SearchEngine } from '../types'

interface SearchEngineSelectProps {
  engine: SearchEngine
  engines: SearchEngine[]
  showEngineMenu: boolean
  portalContainer?: HTMLElement | null
  onClose: () => void
  onToggle: () => void
  onSelect: (engine: SearchEngine) => void
}

export function SearchEngineSelect({
  engine,
  engines,
  showEngineMenu,
  portalContainer,
  onClose,
  onToggle,
  onSelect,
}: SearchEngineSelectProps) {
  const CurrentIcon = engine.icon
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const isPortal = Boolean(portalContainer)

  useEffect(() => {
    if (!showEngineMenu) {
      return
    }
    const activeIndex = Math.max(
      0,
      engines.findIndex((item) => item.id === engine.id),
    )
    const raf = window.requestAnimationFrame(() => {
      itemRefs.current[activeIndex]?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [engine.id, engines, showEngineMenu])

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const cols = 2
    let nextIndex: number | null = null

    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % engines.length
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + engines.length) % engines.length
    } else if (event.key === 'ArrowDown') {
      nextIndex = (index + cols) % engines.length
    } else if (event.key === 'ArrowUp') {
      nextIndex = (index - cols + engines.length) % engines.length
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      triggerRef.current?.focus()
      return
    }

    if (nextIndex !== null) {
      event.preventDefault()
      itemRefs.current[nextIndex]?.focus()
    }
  }

  const menuDropdown = (
    <AnimatePresence>
      {showEngineMenu && (
        <motion.div
          key="engine-dropdown-menu"
          role="menu"
          aria-label="搜索引擎列表"
          initial={{ opacity: 0, scale: 0.95, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{
            duration: 0.18,
            ease: [0.16, 1, 0.3, 1],
          }}
          style={{ transformOrigin: 'top left' }}
          className={cn(
            'z-50 w-[308px] max-w-[calc(100vw-2rem)] rounded-[22px] p-2.5 text-white glass-popover select-none',
            isPortal ? 'absolute top-[68px] left-1.5 sm:top-[76px] sm:left-3' : 'absolute top-[calc(100%+8px)] left-0',
          )}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between px-3 pt-1 pb-1.5 text-[11px] font-medium tracking-[0.12em] text-white/55">
            <span>切换搜索引擎</span>
            <span className="font-mono text-[10px] tracking-normal text-white/45">{engines.length} 项</span>
          </div>

          <div className="mx-1.5 mb-2 border-t border-white/10" />

          <div className="grid grid-cols-2 gap-1.5">
            {engines.map((item, index) => {
              const ItemIcon = item.icon
              const isSelected = engine.id === item.id

              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    itemRefs.current[index] = node
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onKeyDown={(event) => handleMenuKeyDown(event, index)}
                  onClick={() => onSelect(item)}
                  className={cn(
                    'group focus-ring flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all duration-150',
                    isSelected
                      ? 'border border-white/22 bg-white/18 text-white shadow-sm'
                      : 'border border-transparent text-white/75 hover:border-white/12 hover:bg-white/10 hover:text-white active:scale-[0.98]',
                  )}
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center text-base transition-transform duration-150 group-hover:scale-110"
                    style={{ color: item.color }}
                  >
                    <ItemIcon />
                  </span>
                  <span className="flex-1 truncate text-[13px] font-medium leading-none">
                    {item.name}
                  </span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-white/90" />
                  )}
                </button>
              )
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className="relative w-auto shrink-0 sm:w-[168px]">
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          'focus-ring flex h-12 w-full cursor-pointer select-none items-center gap-2 rounded-[20px] border px-3 text-white transition-all duration-150 sm:h-14 sm:gap-2.5 sm:rounded-[24px] sm:px-4',
          showEngineMenu
            ? 'border-white/30 bg-white/20 shadow-[0_0_20px_rgba(255,255,255,0.08)]'
            : 'border-white/12 bg-white/10 hover:border-white/24 hover:bg-white/15 active:scale-[0.98]',
        )}
        aria-label={`选择搜索引擎，当前为 ${engine.name}`}
        aria-haspopup="menu"
        aria-expanded={showEngineMenu}
        onClick={onToggle}
      >
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center text-base"
          style={{ color: engine.color }}
        >
          <CurrentIcon />
        </span>
        <span className="hidden flex-1 truncate text-left text-[15px] font-medium leading-none tracking-wide sm:inline">
          {engine.name}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]',
            showEngineMenu && 'rotate-180 opacity-95',
          )}
        />
      </button>

      {portalContainer ? createPortal(menuDropdown, portalContainer) : menuDropdown}
    </div>
  )
}
