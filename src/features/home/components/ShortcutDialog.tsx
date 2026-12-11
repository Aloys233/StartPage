"use client"

import { useEffect, useId, useRef } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ShortcutIcon } from '@/features/home/components/ShortcutIcon'
import { buildFaviconUrl, getHostname, normalizeUrl } from '@/features/home/url'

export interface ShortcutFormError {
  field: 'title' | 'url' | 'general'
  message: string
}

interface ShortcutDialogProps {
  showDialog: boolean
  dialogMode: 'add' | 'edit'
  dialogForm: { title: string; url: string }
  dialogError: ShortcutFormError | null
  onClose: () => void
  onChangeTitle: (value: string) => void
  onChangeUrl: (value: string) => void
  onSave: () => ShortcutFormError | null
}

export function ShortcutDialog({
  showDialog,
  dialogMode,
  dialogForm,
  dialogError,
  onClose,
  onChangeTitle,
  onChangeUrl,
  onSave,
}: ShortcutDialogProps) {
  const titleId = useId()
  const urlId = useId()
  const titleErrorId = useId()
  const urlErrorId = useId()
  const titleInputRef = useRef<HTMLInputElement>(null)
  const urlInputRef = useRef<HTMLInputElement>(null)

  const normalizedPreviewUrl = normalizeUrl(dialogForm.url)
  const previewIcon = normalizedPreviewUrl ? buildFaviconUrl(normalizedPreviewUrl) : ''
  const previewTitle = dialogForm.title.trim() || (normalizedPreviewUrl ? getHostname(normalizedPreviewUrl) : '快捷方式')

  // 仅在桌面精细指针设备自动聚焦，避免移动端弹窗弹出软键盘遮挡预览区
  useEffect(() => {
    if (!showDialog || typeof window === 'undefined') {
      return
    }
    if (!window.matchMedia('(pointer: fine)').matches) {
      return
    }
    const raf = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(raf)
  }, [showDialog])

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const error = onSave()
    if (error?.field === 'title') {
      titleInputRef.current?.focus()
    } else if (error?.field === 'url') {
      urlInputRef.current?.focus()
    }
  }

  return (
    <Dialog open={showDialog} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="text-white">
        <DialogHeader>
          <DialogTitle>{dialogMode === 'add' ? '添加快捷方式' : '编辑快捷方式'}</DialogTitle>
          <DialogDescription>
            {dialogMode === 'add'
              ? '输入站点名称与网址，即可快速直达。'
              : '修改站点名称或目标网址后保存。'}
          </DialogDescription>
        </DialogHeader>

        {/* 实时图标预览 */}
        <div className="mt-5 flex items-center gap-3.5 rounded-2xl border border-white/8 bg-white/[0.04] px-4 py-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.05]">
            <ShortcutIcon
              title={previewTitle}
              url={normalizedPreviewUrl ?? undefined}
              icon={previewIcon}
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white/95">{previewTitle}</p>
            <p className="mt-0.5 truncate text-xs text-white/60">
              {normalizedPreviewUrl ? getHostname(normalizedPreviewUrl) : '等待输入有效网址'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="grid gap-5 py-5">
            <div className="space-y-2">
              <label htmlFor={titleId} className="block text-xs font-medium tracking-wide text-white/75">
                名称
              </label>
              <Input
                ref={titleInputRef}
                id={titleId}
                name="title"
                autoComplete="off"
                value={dialogForm.title}
                onChange={(event) => onChangeTitle(event.target.value)}
                placeholder="例如：GitHub…"
                aria-invalid={dialogError?.field === 'title' ? 'true' : 'false'}
                aria-describedby={dialogError?.field === 'title' ? titleErrorId : undefined}
              />
              {dialogError?.field === 'title' && (
                <p id={titleErrorId} role="alert" className="text-xs text-red-300">
                  {dialogError.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor={urlId} className="block text-xs font-medium tracking-wide text-white/75">
                网址
              </label>
              <Input
                ref={urlInputRef}
                id={urlId}
                name="url"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                value={dialogForm.url}
                onChange={(event) => onChangeUrl(event.target.value)}
                placeholder="https://example.com…"
                aria-invalid={dialogError?.field === 'url' ? 'true' : 'false'}
                aria-describedby={dialogError?.field === 'url' ? urlErrorId : undefined}
              />
              {dialogError?.field === 'url' && (
                <p id={urlErrorId} role="alert" className="text-xs text-red-300">
                  {dialogError.message}
                </p>
              )}
            </div>

            {dialogError?.field === 'general' && (
              <p role="alert" className="text-xs text-red-300">
                {dialogError.message}
              </p>
            )}
          </div>

          <DialogFooter className="w-full pt-1">
            <Button type="submit" className="h-11 w-full rounded-xl text-sm font-medium">
              {dialogMode === 'add' ? '确认添加' : '保存修改'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 w-full rounded-xl text-xs"
              onClick={onClose}
            >
              取消
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
