"use client"

import { useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Shortcut } from '@/api/shortcuts'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ShortcutIcon } from '@/features/home/components/ShortcutIcon'
import { normalizeUrl } from '@/features/home/url'
import { cn } from '@/lib/utils'

interface ShortcutsGridProps {
  shortcuts: Shortcut[]
  blockedBySearch: boolean
  surface: 'floating' | 'embedded'
  onEditShortcut: (shortcut: Shortcut) => void
  onDeleteShortcut: (shortcut: Shortcut, index: number) => void
  onCopyShortcutUrl: (url: string) => void
  onMoveShortcutPrev: (id: string) => void
  onMoveShortcutNext: (id: string) => void
  onReorderShortcuts: (nextShortcuts: Shortcut[]) => void
  onAddShortcut: () => void
  getHostname: (url: string) => string
}

export function ShortcutsGrid({
  shortcuts,
  blockedBySearch,
  surface,
  onEditShortcut,
  onDeleteShortcut,
  onCopyShortcutUrl,
  onMoveShortcutPrev,
  onMoveShortcutNext,
  onReorderShortcuts,
  onAddShortcut,
  getHostname,
}: ShortcutsGridProps) {
  const isEmbedded = surface === 'embedded'
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const handleDropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null)
      setDragOverId(null)
      return
    }

    const fromIndex = shortcuts.findIndex((item) => item.id === draggingId)
    const toIndex = shortcuts.findIndex((item) => item.id === targetId)
    if (fromIndex < 0 || toIndex < 0) {
      setDraggingId(null)
      setDragOverId(null)
      return
    }

    const next = [...shortcuts]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    onReorderShortcuts(next)
    setDraggingId(null)
    setDragOverId(null)
  }

  return (
    <div
      inert={blockedBySearch || undefined}
      className={cn(
        isEmbedded
          ? 'relative z-10 grid w-full max-w-[960px] grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] sm:gap-x-6 sm:gap-y-7'
          : 'relative z-10 flex w-full max-w-[840px] flex-wrap justify-center gap-x-4 gap-y-5 sm:gap-x-7 sm:gap-y-7',
        blockedBySearch && 'pointer-events-none select-none',
        draggingId && 'select-none',
      )}
      onClick={(event) => event.stopPropagation()}
    >
      {shortcuts.map((shortcut, index) => {
        const isFirst = index === 0
        const isLast = index === shortcuts.length - 1
        const isMenuOpen = openMenuId === shortcut.id
        const isDragging = draggingId === shortcut.id
        const isDragOver = dragOverId === shortcut.id && draggingId !== shortcut.id
        const safeHref = normalizeUrl(shortcut.url) ?? '#'

        return (
          <div
            key={shortcut.id}
            data-shortcut-card="true"
            draggable
            onDragStart={(event) => {
              setOpenMenuId(null)
              setDraggingId(shortcut.id)
              event.dataTransfer.effectAllowed = 'move'
              event.dataTransfer.setData('text/plain', shortcut.id)
            }}
            onDragOver={(event) => {
              if (!draggingId) return
              event.preventDefault()
              event.dataTransfer.dropEffect = 'move'
              if (dragOverId !== shortcut.id) {
                setDragOverId(shortcut.id)
              }
            }}
            onDragLeave={() => {
              if (dragOverId === shortcut.id) {
                setDragOverId(null)
              }
            }}
            onDrop={(event) => {
              event.preventDefault()
              handleDropOn(shortcut.id)
            }}
            onDragEnd={() => {
              setDraggingId(null)
              setDragOverId(null)
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setOpenMenuId(shortcut.id)
            }}
            className={cn(
              'group relative flex w-[74px] flex-col items-center sm:w-[88px] transition-opacity duration-200',
              isEmbedded && 'mx-auto',
              isDragging && 'opacity-40',
            )}
          >
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              className="group/icon focus-ring flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl outline-none"
              aria-label={`打开 ${shortcut.title}`}
              title={`${shortcut.title} · ${getHostname(shortcut.url)}`}
            >
              <div
                className={cn(
                  'flex h-16 w-16 items-center justify-center overflow-hidden rounded-[20px] transition-[transform,background-color,border-color,box-shadow] duration-200 sm:h-20 sm:w-20 sm:rounded-[24px]',
                  isEmbedded
                    ? 'surface-subtle shadow-sm group-hover/icon:scale-[1.04] group-active/icon:scale-[0.97]'
                    : 'cards border border-white/15 shadow-xl [--card-hover-scale:1.05] [--card-active-scale:0.96]',
                  isDragOver && 'ring-2 ring-white/70 scale-[1.06]',
                )}
              >
                <div className="text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-transform duration-200 group-hover/icon:scale-108">
                  <ShortcutIcon title={shortcut.title} url={shortcut.url} icon={shortcut.icon} />
                </div>
              </div>

              <span className="w-full truncate px-0.5 text-center text-[13px] font-medium tracking-wide text-white/95 [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_2px_10px_rgba(0,0,0,0.75)] transition-colors duration-150 group-hover/icon:text-white">
                {shortcut.title}
              </span>
            </a>

            <DropdownMenu
              open={isMenuOpen}
              onOpenChange={(next) => {
                setOpenMenuId(next ? shortcut.id : null)
              }}
            >
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`${shortcut.title} 更多操作`}
                  onClick={(event) => event.stopPropagation()}
                  className={cn(
                    'focus-ring absolute -top-1.5 -right-1 z-20 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-black/60 text-white/80 shadow-md transition-[opacity,transform,background-color,color] duration-150 hover:bg-black/80 hover:text-white',
                    isMenuOpen
                      ? 'opacity-100 scale-100'
                      : 'opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 [@media(hover:none)]:opacity-100 [@media(hover:none)]:scale-100',
                  )}
                >
                  <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={6} className="w-36">
                <DropdownMenuItem
                  onClick={(event) => {
                    event.stopPropagation()
                    onEditShortcut(shortcut)
                  }}
                >
                  <Pencil className="mr-2 h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                  <span>编辑</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isFirst}
                  onClick={(event) => {
                    event.stopPropagation()
                    onMoveShortcutPrev(shortcut.id)
                  }}
                >
                  <ArrowLeft className="mr-2 h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                  <span>前移一位</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isLast}
                  onClick={(event) => {
                    event.stopPropagation()
                    onMoveShortcutNext(shortcut.id)
                  }}
                >
                  <ArrowRight className="mr-2 h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                  <span>后移一位</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(event) => {
                    event.stopPropagation()
                    onCopyShortcutUrl(shortcut.url)
                  }}
                >
                  <Copy className="mr-2 h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                  <span>复制链接</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-red-300 focus:bg-red-500/20 focus:text-red-200"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDeleteShortcut(shortcut, index)
                  }}
                >
                  <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                  <span>删除</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      })}

      <div className={cn('flex w-[74px] flex-col items-center sm:w-[88px]', isEmbedded && 'mx-auto')}>
        <button
          type="button"
          className="group/add focus-ring flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl outline-none"
          onClick={onAddShortcut}
          aria-label="添加快捷方式"
        >
          <div
            className={cn(
              'flex h-16 w-16 items-center justify-center rounded-[20px] border border-dashed border-white/25 transition-[transform,background-color,border-color] duration-200 group-hover/add:border-white/50 sm:h-20 sm:w-20 sm:rounded-[24px]',
              isEmbedded
                ? 'bg-white/[0.03] group-hover/add:bg-white/[0.08]'
                : 'cards bg-black/18 group-hover/add:bg-black/32 [--card-hover-scale:1.05] [--card-active-scale:0.96]',
            )}
          >
            <Plus
              aria-hidden="true"
              className="h-7 w-7 stroke-[1.6] text-white/55 transition-[transform,color] duration-200 group-hover/add:rotate-90 group-hover/add:text-white/90 sm:h-8 sm:w-8"
            />
          </div>
          <span className="w-full truncate px-0.5 text-center text-[13px] font-medium tracking-wide text-white/80 [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_2px_10px_rgba(0,0,0,0.75)] transition-colors duration-150 group-hover/add:text-white">
            添加
          </span>
        </button>
      </div>
    </div>
  )
}
