'use client'

import { AlertTriangle, CheckCircle2, CloudOff, Undo2 } from 'lucide-react'
import {
  acknowledgeSync,
  dismissMessage,
  resolveConflict,
  useShortcutsSnapshot,
} from '@/features/home/shortcutsStore'
import { dismissToast, useToastNotice } from '@/features/home/toastStore'

/**
 * 底部统一提示条：按优先级承载冲突解决、离线提示、同步错误及瞬态操作反馈（如撤销删除、复制链接）。
 */
export function SyncStatusBar() {
  const { sync, message, syncAcknowledged, resolvingConflict } = useShortcutsSnapshot()
  const toast = useToastNotice()

  // 冲突必须处理，不提供「知道了」；离线提示被点掉后本轮不再出现
  const isConflict = sync === 'conflict'
  const isOffline = sync === 'offline' && !syncAcknowledged
  const hasMessage = Boolean(message)

  if (!isConflict && !isOffline && !hasMessage && !toast) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4 sm:px-20"
    >
      <div className="glass-popover pointer-events-auto flex w-full max-w-[560px] flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm text-white animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
        {isConflict ? (
          <>
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span className="min-w-[10rem] flex-1 text-white/90">
              {message ?? '快捷方式已在其它设备上修改'}
            </span>
            <button
              type="button"
              disabled={resolvingConflict}
              className="focus-ring cursor-pointer rounded-full border border-white/25 px-3.5 py-1.5 text-xs font-medium text-white/90 transition-[background-color,border-color,color] duration-150 hover:border-white/50 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => {
                void resolveConflict('mine')
              }}
            >
              保留本地
            </button>
            <button
              type="button"
              disabled={resolvingConflict}
              className="focus-ring cursor-pointer rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-medium text-white transition-[background-color,border-color] duration-150 hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => {
                void resolveConflict('server')
              }}
            >
              以云端为准
            </button>
          </>
        ) : toast ? (
          <>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-white/75" aria-hidden="true" />
            <span className="min-w-[8rem] flex-1 truncate text-white/90">{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                className="focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-medium text-white transition-colors duration-150 hover:bg-white/25"
                onClick={() => {
                  const action = toast.onAction
                  dismissToast()
                  action?.()
                }}
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              className="focus-ring cursor-pointer rounded-full px-2.5 py-1 text-xs text-white/65 transition-colors duration-150 hover:bg-white/10 hover:text-white"
              onClick={dismissToast}
            >
              关闭
            </button>
          </>
        ) : isOffline ? (
          <>
            <CloudOff className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
            <span className="min-w-[10rem] flex-1 text-white/85">
              {message ?? '当前离线，修改已保存在本地，恢复网络后将自动同步'}
            </span>
            <button
              type="button"
              className="focus-ring cursor-pointer rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors duration-150 hover:bg-white/12"
              onClick={acknowledgeSync}
            >
              知道了
            </button>
          </>
        ) : (
          <>
            <span className="min-w-[10rem] flex-1 text-white/90">{message}</span>
            <button
              type="button"
              className="focus-ring cursor-pointer rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors duration-150 hover:bg-white/12"
              onClick={dismissMessage}
            >
              知道了
            </button>
          </>
        )}
      </div>
    </div>
  )
}
