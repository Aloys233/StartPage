"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, Image as ImageIcon, RefreshCw } from 'lucide-react'
import {
  markWallpaperPreferenceTouched,
  syncWallpaperPreference,
} from '@/features/home/settingsSync'
import {
  DEFAULT_WALLPAPER_SOURCE,
  getScreenOrientation,
  getStoredWallpaperSource,
  setStoredWallpaperSource,
  triggerWallpaperRefresh,
  WALLPAPER_SOURCES,
  type ScreenOrientation,
  type WallpaperSource,
} from '@/features/home/wallpaper'
import { cn } from '@/lib/utils'
import { useIsMounted } from '@/lib/useIsMounted'

const subscribeResize = (onStoreChange: () => void) => {
  window.addEventListener('resize', onStoreChange)
  return () => window.removeEventListener('resize', onStoreChange)
}

const getOrientationSnapshot = (): ScreenOrientation => getScreenOrientation()
const getOrientationServerSnapshot = (): ScreenOrientation => 'landscape'

export function WallpaperSettingsPage() {
  const isMounted = useIsMounted()
  const [currentSource, setCurrentSource] = useState<WallpaperSource>(() => getStoredWallpaperSource())
  const [isRefreshing, setIsRefreshing] = useState(false)
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const orientation = useSyncExternalStore(subscribeResize, getOrientationSnapshot, getOrientationServerSnapshot)

  const activeSource = isMounted ? currentSource : DEFAULT_WALLPAPER_SOURCE
  const activeOrientation = isMounted ? orientation : 'landscape'

  useEffect(() => {
    const clearSafetyTimer = () => {
      if (safetyTimerRef.current !== null) {
        clearTimeout(safetyTimerRef.current)
        safetyTimerRef.current = null
      }
    }

    const onSourceChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ source?: WallpaperSource }>
      if (customEvent.detail?.source) {
        setCurrentSource(customEvent.detail.source)
      }
    }

    const onLoadState = (event: Event) => {
      const customEvent = event as CustomEvent<{ loading?: boolean }>
      const loading = Boolean(customEvent.detail?.loading)
      setIsRefreshing(loading)
      clearSafetyTimer()
      if (loading) {
        safetyTimerRef.current = setTimeout(() => {
          safetyTimerRef.current = null
          setIsRefreshing(false)
        }, 10_000)
      }
    }

    window.addEventListener('wallpaper-source-change', onSourceChange)
    window.addEventListener('wallpaper-load-state', onLoadState)
    return () => {
      clearSafetyTimer()
      window.removeEventListener('wallpaper-source-change', onSourceChange)
      window.removeEventListener('wallpaper-load-state', onLoadState)
    }
  }, [])

  const handleSelectSource = (source: WallpaperSource) => {
    markWallpaperPreferenceTouched()
    setCurrentSource(source)
    setStoredWallpaperSource(source)
    syncWallpaperPreference(source)
  }

  const handleRefresh = () => {
    setIsRefreshing(true)
    triggerWallpaperRefresh()
  }

  return (
    <section
      data-deck-page="true"
      className="h-full w-full shrink-0 overflow-y-auto px-4 pt-4 pb-8 sm:px-6 sm:pt-5"
    >
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-white/80" />
            <h3 className="text-base font-medium tracking-wide text-white sm:text-lg">壁纸与外观</h3>
          </div>
          <p className="mt-0.5 text-xs text-white/60 sm:text-sm">
            选择喜欢的壁纸来源，背景会自动匹配当前屏幕比例并平滑切换。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-white/14 bg-white/[0.06] px-3 py-1 text-xs text-white/70">
            当前屏幕：{activeOrientation === 'landscape' ? '横屏' : '竖屏'}
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="surface-subtle focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white active:scale-95 disabled:cursor-wait disabled:opacity-60"
            title="切换一张新壁纸"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} />
            <span>{isRefreshing ? '切换中...' : '换一张壁纸'}</span>
          </button>
        </div>
      </header>

      <div className="grid gap-3.5 sm:grid-cols-3">
        {WALLPAPER_SOURCES.map((source) => {
          const isSelected = activeSource === source.id
          return (
            <button
              key={source.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectSource(source.id)}
              className={cn(
                'surface-subtle focus-ring group relative flex cursor-pointer flex-col justify-between rounded-2xl p-5 text-left active:scale-[0.99]',
                isSelected && 'border-white/55 bg-white/[0.14] shadow-[0_0_24px_rgba(255,255,255,0.08)]',
              )}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide',
                      source.badgeColor,
                    )}
                  >
                    {source.tag}
                  </span>
                  {isSelected && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-black">
                      <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                    </span>
                  )}
                </div>

                <h4 className="mt-3.5 text-base font-medium text-white/95 group-hover:text-white">
                  {source.name}
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-white/65">{source.desc}</p>
              </div>
            </button>
          )
        })}
      </div>

      <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5 text-xs leading-relaxed text-white/65">
        壁纸切换会在后台静默预加载下一张图片，刷新时无需等待；登录后所选壁纸源与翻页方向偏好将自动同步至云端。
      </div>
    </section>
  )
}
