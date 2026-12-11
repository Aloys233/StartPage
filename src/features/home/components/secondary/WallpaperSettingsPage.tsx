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

// 每个壁纸来源对应的艺术氛围微缩光影预览
const SOURCE_PREVIEW_ART: Record<WallpaperSource, string> = {
  bing:
    'radial-gradient(circle at 22% 76%, rgba(245, 158, 92, 0.52), transparent 52%), radial-gradient(circle at 80% 24%, rgba(76, 134, 218, 0.5), transparent 56%), linear-gradient(135deg, #0d1b34 0%, #1c2d4a 52%, #111827 100%)',
  acg:
    'radial-gradient(circle at 24% 26%, rgba(236, 122, 184, 0.48), transparent 54%), radial-gradient(circle at 78% 76%, rgba(129, 114, 245, 0.52), transparent 55%), linear-gradient(135deg, #1b1334 0%, #2c1e4a 54%, #151428 100%)',
  scenery:
    'radial-gradient(circle at 74% 22%, rgba(94, 212, 178, 0.46), transparent 52%), radial-gradient(circle at 22% 80%, rgba(56, 146, 188, 0.46), transparent 56%), linear-gradient(135deg, #0b2226 0%, #13313a 52%, #0c1722 100%)',
}

// 仅在横竖屏临界翻转时触发，替代高频 resize 事件监听
const subscribeOrientation = (onStoreChange: () => void) => {
  const mql = window.matchMedia('(orientation: landscape)')
  mql.addEventListener('change', onStoreChange)
  return () => mql.removeEventListener('change', onStoreChange)
}

const getOrientationSnapshot = (): ScreenOrientation => getScreenOrientation()
const getOrientationServerSnapshot = (): ScreenOrientation => 'landscape'

export function WallpaperSettingsPage() {
  const isMounted = useIsMounted()
  const [currentSource, setCurrentSource] = useState<WallpaperSource>(() => getStoredWallpaperSource())
  const [isRefreshing, setIsRefreshing] = useState(false)
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const orientation = useSyncExternalStore(
    subscribeOrientation,
    getOrientationSnapshot,
    getOrientationServerSnapshot,
  )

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
      className="h-full w-full shrink-0 overflow-y-auto overscroll-contain px-5 pt-5 pb-6 sm:px-7 sm:pt-6"
    >
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-white/80" aria-hidden="true" />
            <h3 className="text-base font-medium tracking-wide text-white sm:text-lg">壁纸与外观</h3>
          </div>
          <p className="mt-0.5 text-xs text-white/68 sm:text-sm">
            选择喜欢的壁纸来源，背景会自动匹配当前屏幕比例（当前：{activeOrientation === 'landscape' ? '横屏' : '竖屏'}）并平滑切换。
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="surface-subtle focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-white active:scale-95 disabled:cursor-wait disabled:opacity-60"
          title="切换一张新壁纸"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')} aria-hidden="true" />
          <span>{isRefreshing ? '切换中…' : '换一张壁纸'}</span>
        </button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {WALLPAPER_SOURCES.map((source) => {
          const isSelected = activeSource === source.id
          return (
            <button
              key={source.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleSelectSource(source.id)}
              className={cn(
                'surface-subtle focus-ring group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl p-3 text-left active:scale-[0.99]',
                isSelected &&
                  'border-white/50 bg-white/[0.12] shadow-[0_0_28px_rgba(255,255,255,0.1),inset_0_1px_0_rgba(255,255,255,0.22)]',
              )}
            >
              {/* 微缩氛围光影预览窗 */}
              <div
                aria-hidden="true"
                className="relative mb-3.5 h-24 w-full overflow-hidden rounded-xl border border-white/10"
                style={{ backgroundImage: SOURCE_PREVIEW_ART[source.id] }}
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-white/10" />
                {isSelected && (
                  <span className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#0b0e18] shadow-md">
                    <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                  </span>
                )}
              </div>

              <div className="px-1 pb-1">
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="text-[15px] font-medium text-white/95 group-hover:text-white">
                    {source.name}
                  </h4>
                  <span className="shrink-0 text-xs text-white/55">{source.tag}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-white/68">{source.desc}</p>
              </div>
            </button>
          )
        })}
      </div>

      <p className="mt-5 px-1 text-xs leading-relaxed text-white/58">
        壁纸切换会在后台静默预加载下一张图片，刷新时无需等待；登录后所选壁纸源与翻页方向偏好将自动同步至云端。
      </p>
    </section>
  )
}
