"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getStoredSwipeDirection,
  markSwipeDirectionTouched,
  setStoredSwipeDirection,
  syncSwipeDirectionPreference,
} from '@/features/home/settingsSync'
import type { DeckSwipeDirection } from '@/features/home/types'
import { isTypingTarget } from '@/features/home/shortcuts'

const SWIPE_THRESHOLD = 56
const WHEEL_COOLDOWN_MS = 320

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function useDeckNavigation(totalPages: number) {
  const maxPageIndex = Math.max(0, totalPages - 1)
  const [activePage, setActivePage] = useState(0)
  const [direction, setDirection] = useState<DeckSwipeDirection>(() => getStoredSwipeDirection())

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const wheelTsRef = useRef(0)
  const swipeAreaRef = useRef<HTMLDivElement | null>(null)
  const directionRef = useRef(direction)

  useEffect(() => {
    directionRef.current = direction
  }, [direction])

  useEffect(() => {
    const onDirectionChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ direction?: DeckSwipeDirection }>
      if (customEvent.detail?.direction) {
        setDirection(customEvent.detail.direction)
      }
    }
    window.addEventListener('deck-swipe-direction-change', onDirectionChange)
    return () => {
      window.removeEventListener('deck-swipe-direction-change', onDirectionChange)
    }
  }, [])

  const goToPage = useCallback(
    (nextPage: number) => {
      setActivePage(clamp(nextPage, 0, maxPageIndex))
    },
    [maxPageIndex],
  )

  const goPrev = useCallback(() => {
    setActivePage((prev) => clamp(prev - 1, 0, maxPageIndex))
  }, [maxPageIndex])

  const goNext = useCallback(() => {
    setActivePage((prev) => clamp(prev + 1, 0, maxPageIndex))
  }, [maxPageIndex])

  const toggleDirection = useCallback(() => {
    markSwipeDirectionTouched()
    const next: DeckSwipeDirection = directionRef.current === 'horizontal' ? 'vertical' : 'horizontal'
    directionRef.current = next
    setDirection(next)
    setStoredSwipeDirection(next)
    syncSwipeDirectionPreference(next)
  }, [])

  const onPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
  }, [])

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = pointerStartRef.current
      pointerStartRef.current = null
      if (!start) {
        return
      }

      const deltaX = event.clientX - start.x
      const deltaY = event.clientY - start.y

      if (direction === 'horizontal') {
        if (Math.abs(deltaX) < SWIPE_THRESHOLD || Math.abs(deltaX) < Math.abs(deltaY)) {
          return
        }
        if (deltaX > 0) {
          goPrev()
        } else {
          goNext()
        }
        return
      }

      if (Math.abs(deltaY) < SWIPE_THRESHOLD || Math.abs(deltaY) < Math.abs(deltaX)) {
        return
      }
      if (deltaY > 0) {
        goPrev()
      } else {
        goNext()
      }
    },
    [direction, goNext, goPrev],
  )

  const onPointerCancel = useCallback(() => {
    pointerStartRef.current = null
  }, [])

  // 原生非 passive 滚轮监听：内部可滚动区域未触底/触顶时优先放行内容滚动
  useEffect(() => {
    const node = swipeAreaRef.current
    if (!node) {
      return
    }

    const onWheel = (event: WheelEvent) => {
      const isHorizontalScroll = direction === 'horizontal' && Math.abs(event.deltaX) > Math.abs(event.deltaY)

      if (!isHorizontalScroll && event.target instanceof HTMLElement) {
        const scrollSection = event.target.closest('section[data-deck-page="true"]')
        if (scrollSection && scrollSection.scrollHeight > scrollSection.clientHeight + 2) {
          const atTop = scrollSection.scrollTop <= 1
          const atBottom =
            scrollSection.scrollTop + scrollSection.clientHeight >= scrollSection.scrollHeight - 1
          if ((event.deltaY < 0 && !atTop) || (event.deltaY > 0 && !atBottom)) {
            return
          }
        }
      }

      const now = Date.now()
      if (now - wheelTsRef.current < WHEEL_COOLDOWN_MS) {
        return
      }

      const dominantDelta =
        direction === 'horizontal'
          ? Math.abs(event.deltaX) > Math.abs(event.deltaY)
            ? event.deltaX
            : event.deltaY
          : event.deltaY

      if (Math.abs(dominantDelta) < 26) {
        return
      }

      event.preventDefault()
      wheelTsRef.current = now
      setActivePage((prev) => clamp(prev + (dominantDelta > 0 ? 1 : -1), 0, maxPageIndex))
    }

    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener('wheel', onWheel)
    }
  }, [direction, maxPageIndex])

  // 支持使用键盘方向键切换分页（内部无弹窗或输入焦点时）
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return
      }
      if (document.querySelector('[role="dialog"][data-state="open"], [role="menu"][data-state="open"]')) {
        return
      }
      if (event.key === 'PageDown' || (direction === 'horizontal' && event.key === 'ArrowRight')) {
        event.preventDefault()
        goNext()
      } else if (event.key === 'PageUp' || (direction === 'horizontal' && event.key === 'ArrowLeft')) {
        event.preventDefault()
        goPrev()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [direction, goNext, goPrev])

  return {
    activePage,
    direction,
    maxPageIndex,
    canPrev: activePage > 0,
    canNext: activePage < maxPageIndex,
    swipeAreaRef,
    goToPage,
    goPrev,
    goNext,
    toggleDirection,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
  }
}
