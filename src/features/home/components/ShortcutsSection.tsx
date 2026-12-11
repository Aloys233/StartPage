'use client'

import { useEffect, useState } from 'react'
import type { Shortcut } from '@/api/shortcuts'
import { ShortcutDialog, type ShortcutFormError } from '@/features/home/components/ShortcutDialog'
import { ShortcutsGrid } from '@/features/home/components/ShortcutsGrid'
import {
  MAX_SHORTCUT_ICON_LENGTH,
  MAX_SHORTCUT_TITLE_LENGTH,
  MAX_SHORTCUT_URL_LENGTH,
  MAX_SHORTCUTS_COUNT,
} from '@/features/home/constants'
import { getSearchUiState, subscribeSearchUiState } from '@/features/home/searchUiState'
import {
  addShortcut,
  editShortcut,
  initShortcutsStore,
  removeShortcut,
  reorderShortcuts,
  restoreShortcut,
  useShortcutsSnapshot,
} from '@/features/home/shortcutsStore'
import { showToast } from '@/features/home/toastStore'
import { buildFaviconUrl, getHostname, normalizeUrl, openExternalLink } from '@/features/home/url'
import { useIsMounted } from '@/lib/useIsMounted'
import { cn } from '@/lib/utils'

interface ShortcutsSectionProps {
  staticView?: boolean
  inSurface?: boolean
}

export function ShortcutsSection({ staticView = false, inSurface = false }: ShortcutsSectionProps) {
  const isMounted = useIsMounted()
  const { items: shortcuts, status } = useShortcutsSnapshot()
  const [showDialog, setShowDialog] = useState(false)
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add')
  const [dialogForm, setDialogForm] = useState({ title: '', url: '' })
  const [dialogError, setDialogError] = useState<ShortcutFormError | null>(null)
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(null)
  const [searchUiState, setLocalSearchUiState] = useState(getSearchUiState())

  useEffect(() => subscribeSearchUiState(setLocalSearchUiState), [])

  // 数据源、持久化与云端同步全部由 store 负责，这里只做初始化
  useEffect(() => {
    initShortcutsStore()
  }, [])

  const openAddDialog = () => {
    setDialogMode('add')
    setEditingShortcutId(null)
    setDialogForm({ title: '', url: '' })
    setDialogError(null)
    setShowDialog(true)
  }

  const editShortcutItem = (shortcut: Shortcut) => {
    setDialogMode('edit')
    setEditingShortcutId(shortcut.id)
    setDialogForm({ title: shortcut.title, url: shortcut.url })
    setDialogError(null)
    setShowDialog(true)
  }

  const deleteShortcutItem = (shortcut: Shortcut, index: number) => {
    removeShortcut(shortcut.id)
    showToast({
      message: `已移除「${shortcut.title}」`,
      actionLabel: '撤销',
      onAction: () => {
        restoreShortcut(
          { title: shortcut.title, url: shortcut.url, icon: shortcut.icon },
          index,
        )
      },
    })
  }

  const copyShortcutUrl = (url: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) {
      showToast({ message: '当前环境不支持复制剪贴板' })
      return
    }
    void navigator.clipboard
      .writeText(url)
      .then(() => {
        showToast({ message: '已复制链接' })
      })
      .catch(() => {
        showToast({ message: '复制链接失败，请手动复制' })
      })
  }

  const moveShortcut = (id: string, direction: -1 | 1) => {
    const currentIndex = shortcuts.findIndex((item) => item.id === id)
    if (currentIndex < 0) {
      return
    }

    const nextIndex = currentIndex + direction
    if (nextIndex < 0 || nextIndex >= shortcuts.length) {
      return
    }

    const reordered = [...shortcuts]
    const [moved] = reordered.splice(currentIndex, 1)
    reordered.splice(nextIndex, 0, moved)
    reorderShortcuts(reordered)
  }

  const saveShortcut = () => {
    const title = dialogForm.title.trim()
    const normalizedUrl = normalizeUrl(dialogForm.url)

    if (!title) {
      setDialogError({ field: 'title', message: '请输入快捷方式名称。' })
      return
    }

    // 与后端校验上限（backend/internal/api/types.go）保持一致，避免登录后同步被 400 拒绝
    if ([...title].length > MAX_SHORTCUT_TITLE_LENGTH) {
      setDialogError({ field: 'title', message: `名称不能超过 ${MAX_SHORTCUT_TITLE_LENGTH} 个字符。` })
      return
    }

    if (!normalizedUrl) {
      setDialogError({ field: 'url', message: '请输入有效的网址（例如 https://example.com）。' })
      return
    }

    if ([...normalizedUrl].length > MAX_SHORTCUT_URL_LENGTH) {
      setDialogError({ field: 'url', message: `网址不能超过 ${MAX_SHORTCUT_URL_LENGTH} 个字符。` })
      return
    }

    if (dialogMode === 'add' && shortcuts.length >= MAX_SHORTCUTS_COUNT) {
      setDialogError({ field: 'general', message: `快捷方式数量已达上限（最多 ${MAX_SHORTCUTS_COUNT} 个）。` })
      return
    }

    const rawIcon = buildFaviconUrl(normalizedUrl)
    const icon = [...rawIcon].length <= MAX_SHORTCUT_ICON_LENGTH ? rawIcon : ''
    const payload = { title, url: normalizedUrl, icon }

    if (dialogMode === 'add') {
      addShortcut(payload)
    } else if (editingShortcutId) {
      editShortcut(editingShortcutId, payload)
    }

    setDialogError(null)
    setShowDialog(false)
  }

  if (!isMounted || ((status === 'idle' || status === 'loading') && shortcuts.length === 0)) {
    return (
      <div className="relative z-10 grid w-full max-w-[960px] grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] sm:gap-x-6 sm:gap-y-7">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="mx-auto flex w-[76px] flex-col items-center gap-2 sm:w-[88px]">
            <div
              className={cn(
                'h-16 w-16 rounded-[20px] opacity-40 animate-pulse sm:h-20 sm:w-20 sm:rounded-[24px]',
                inSurface ? 'surface-subtle' : 'cards border border-white/10 bg-white/5',
              )}
            />
            <div className="h-3 w-12 rounded-full bg-white/12 opacity-40 animate-pulse" />
          </div>
        ))}
      </div>
    )
  }

  return (
    <>
      <ShortcutsGrid
        shortcuts={shortcuts}
        showSuggestions={staticView ? false : searchUiState.showSuggestions}
        query={staticView ? '' : searchUiState.query}
        inSurface={inSurface}
        onOpenShortcut={openExternalLink}
        onEditShortcut={editShortcutItem}
        onDeleteShortcut={deleteShortcutItem}
        onCopyShortcutUrl={copyShortcutUrl}
        onMoveShortcutPrev={(id) => {
          moveShortcut(id, -1)
        }}
        onMoveShortcutNext={(id) => {
          moveShortcut(id, 1)
        }}
        onReorderShortcuts={reorderShortcuts}
        onAddShortcut={openAddDialog}
        getHostname={getHostname}
      />

      <ShortcutDialog
        showDialog={showDialog}
        dialogMode={dialogMode}
        dialogForm={dialogForm}
        dialogError={dialogError}
        onClose={() => {
          setShowDialog(false)
          setDialogError(null)
        }}
        onChangeTitle={(value) => {
          setDialogError(null)
          setDialogForm((prev) => ({ ...prev, title: value }))
        }}
        onChangeUrl={(value) => {
          setDialogError(null)
          setDialogForm((prev) => ({ ...prev, url: value }))
        }}
        onSave={saveShortcut}
      />
    </>
  )
}
