"use client"

import type React from 'react'
import { useEffect, useRef, useState } from 'react'
import { WALLPAPER_FALLBACK } from '@/features/home/constants'
import {
  DEFAULT_WALLPAPER_SOURCE,
  fetchWallpaperUrl,
  getStoredWallpaperSource,
  type WallpaperSource,
} from '@/features/home/wallpaper'

// 自然轻快的淡入过渡时长（毫秒）
const FADE_TRANSITION_MS = 500

export function Background() {
  // 当前稳定显示的壁纸底图
  const [currentBg, setCurrentBg] = useState<string | null>(null)
  // 正在加载或淡入的新壁纸
  const [nextBg, setNextBg] = useState<string | null>(null)
  // 新壁纸是否已就绪并触发淡入
  const [isNextReady, setIsNextReady] = useState<boolean>(false)

  const currentBgRef = useRef(currentBg)
  const nextBgRef = useRef(nextBg)
  const isMountedRef = useRef(true)
  const loadSeqRef = useRef(0)
  const fallbackTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    currentBgRef.current = currentBg
  }, [currentBg])

  useEffect(() => {
    nextBgRef.current = nextBg
  }, [nextBg])

  const emitLoadState = (loading: boolean) => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new CustomEvent('wallpaper-load-state', { detail: { loading } }))
  }

  useEffect(() => {
    isMountedRef.current = true

    const loadWallpaper = async (source: WallpaperSource) => {
      const seq = ++loadSeqRef.current
      emitLoadState(true)
      try {
        const url = await fetchWallpaperUrl(source, currentBgRef.current)
        if (!isMountedRef.current || seq !== loadSeqRef.current) return
        if (!url) {
          emitLoadState(false)
          return
        }

        // 若与当前或正在准备中的壁纸一致，跳过
        if (url === currentBgRef.current || url === nextBgRef.current) {
          emitLoadState(false)
          return
        }

        if (fallbackTimeoutRef.current) {
          clearTimeout(fallbackTimeoutRef.current)
          fallbackTimeoutRef.current = null
        }

        // 放入过渡图层，初始保持 opacity-0，等待图片在浏览器中完全加载就绪后立即淡入
        setIsNextReady(false)
        setNextBg(url)
      } catch (e) {
        if (seq === loadSeqRef.current) {
          emitLoadState(false)
        }
        console.warn(`获取壁纸失败 (${source})，保持渐变兜底背景:`, e)
      }
    }

    // 初始加载当前源的壁纸
    const initialSource = getStoredWallpaperSource()
    void loadWallpaper(initialSource)

    // 监听壁纸源变更与刷新通知
    const onSourceChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ source?: WallpaperSource }>
      const newSource = customEvent.detail?.source || DEFAULT_WALLPAPER_SOURCE
      void loadWallpaper(newSource)
    }

    const onRefresh = () => {
      const current = getStoredWallpaperSource()
      void loadWallpaper(current)
    }

    window.addEventListener('wallpaper-source-change', onSourceChange)
    window.addEventListener('wallpaper-refresh', onRefresh)

    return () => {
      isMountedRef.current = false
      loadSeqRef.current += 1
      if (fallbackTimeoutRef.current) {
        clearTimeout(fallbackTimeoutRef.current)
        fallbackTimeoutRef.current = null
      }
      window.removeEventListener('wallpaper-source-change', onSourceChange)
      window.removeEventListener('wallpaper-refresh', onRefresh)
    }
  }, [])

  // 新壁纸在浏览器中完成下载与解码（加载完毕）时，立即激活平滑淡入
  const handleNextImageLoad = (loadedUrl: string) => {
    // 双 rAF 确保初始 opacity-0 上帧后无缝激活过渡动画
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!isMountedRef.current || nextBgRef.current !== loadedUrl) {
          return
        }
        setIsNextReady(true)
        emitLoadState(false)

        // 兜底定时器（动画结束原生 onTransitionEnd 会正常清理，若处于后台标签页则由此兜底）
        if (fallbackTimeoutRef.current) {
          clearTimeout(fallbackTimeoutRef.current)
        }
        fallbackTimeoutRef.current = setTimeout(() => {
          fallbackTimeoutRef.current = null
          if (isMountedRef.current && nextBgRef.current === loadedUrl) {
            setCurrentBg(loadedUrl)
            setNextBg(null)
            setIsNextReady(false)
          }
        }, FADE_TRANSITION_MS + 60)
      })
    })
  }

  // 加载异常安全清理
  const handleNextImageError = (failedUrl: string) => {
    if (nextBgRef.current !== failedUrl) return
    if (fallbackTimeoutRef.current) {
      clearTimeout(fallbackTimeoutRef.current)
      fallbackTimeoutRef.current = null
    }
    setNextBg(null)
    setIsNextReady(false)
    emitLoadState(false)
  }

  // CSS 过渡动画自然结束事件响应
  const handleNextTransitionEnd = (e: React.TransitionEvent<HTMLImageElement>) => {
    if (e.propertyName !== 'opacity') return
    if (nextBg && isNextReady) {
      if (fallbackTimeoutRef.current) {
        clearTimeout(fallbackTimeoutRef.current)
        fallbackTimeoutRef.current = null
      }
      setCurrentBg(nextBg)
      setNextBg(null)
      setIsNextReady(false)
    }
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 h-full w-full pointer-events-none overflow-hidden select-none z-0"
    >
      {/* 壁纸未就绪或拉取失败时的渐变兜底，避免整页呈现纯黑 */}
      <div className="absolute inset-0 w-full h-full" style={{ backgroundImage: WALLPAPER_FALLBACK }} />

      {/* 基础底图图层（稳定显示层） */}
      {currentBg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={currentBg}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover select-none will-change-[opacity]"
        />
      )}

      {/* 准备就绪即淡入的过渡新图层：图片加载完毕触发 onLoad 立即淡入，动画结束无缝替换底图 */}
      {nextBg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={nextBg}
          src={nextBg}
          alt=""
          decoding="async"
          onLoad={() => handleNextImageLoad(nextBg)}
          onError={() => handleNextImageError(nextBg)}
          onTransitionEnd={handleNextTransitionEnd}
          style={{ transitionDuration: `${FADE_TRANSITION_MS}ms` }}
          className={`absolute inset-0 w-full h-full object-cover select-none will-change-[opacity] transition-opacity ease-out ${
            isNextReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {/* 柔和保护遮罩：兼顾暗角质感与亮色壁纸下文字/时钟的高可读性 */}
      <div
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(180deg, rgba(5, 8, 18, 0.30) 0%, rgba(5, 8, 18, 0.20) 46%, rgba(5, 8, 18, 0.44) 100%), radial-gradient(rgba(5, 8, 18, 0) 20%, rgba(5, 8, 18, 0.48) 100%)',
        }}
      />
    </div>
  )
}
