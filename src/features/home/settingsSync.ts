import { getSessionSnapshot } from '@/api/client'
import { updateMySettings } from '@/api/settings'
import type { DeckSwipeDirection, UserPreferences } from './types'
import {
  getStoredWallpaperSource,
  setStoredWallpaperSource,
  type WallpaperSource,
} from './wallpaper'

const SWIPE_DIRECTION_KEY = 'startpage_deck_swipe_direction'

let wallpaperTouched = false
let swipeDirectionTouched = false

const isWallpaperSource = (value: unknown): value is WallpaperSource =>
  value === 'bing' || value === 'acg' || value === 'scenery'

const isSwipeDirection = (value: unknown): value is DeckSwipeDirection =>
  value === 'horizontal' || value === 'vertical'

export const getStoredSwipeDirection = (): DeckSwipeDirection => {
  if (typeof window === 'undefined') {
    return 'horizontal'
  }
  try {
    const val = window.localStorage.getItem(SWIPE_DIRECTION_KEY)
    if (isSwipeDirection(val)) {
      return val
    }
  } catch {
    // ignore storage error
  }
  return 'horizontal'
}

export const setStoredSwipeDirection = (direction: DeckSwipeDirection): void => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(SWIPE_DIRECTION_KEY, direction)
    window.dispatchEvent(new CustomEvent('deck-swipe-direction-change', { detail: { direction } }))
  } catch {
    // ignore storage error
  }
}

export const markWallpaperPreferenceTouched = (): void => {
  wallpaperTouched = true
}

export const markSwipeDirectionTouched = (): void => {
  swipeDirectionTouched = true
}

export const resetPreferenceTouchFlags = (): void => {
  wallpaperTouched = false
  swipeDirectionTouched = false
}

/** 将云端拉回的 preferences 应用到本地外观状态（若用户在响应返回前尚未手动更改） */
export const applyRemotePreferences = (prefs?: UserPreferences): void => {
  if (!prefs || typeof prefs !== 'object') {
    return
  }

  if (!wallpaperTouched && isWallpaperSource(prefs.wallpaperSource)) {
    if (getStoredWallpaperSource() !== prefs.wallpaperSource) {
      setStoredWallpaperSource(prefs.wallpaperSource)
    }
  }

  if (!swipeDirectionTouched && isSwipeDirection(prefs.swipeDirection)) {
    if (getStoredSwipeDirection() !== prefs.swipeDirection) {
      setStoredSwipeDirection(prefs.swipeDirection)
    }
  }
}

export const syncWallpaperPreference = (source: WallpaperSource): void => {
  if (!getSessionSnapshot().isAuthenticated) {
    return
  }
  void updateMySettings({ preferences: { wallpaperSource: source } }).catch(() => {
    // 兼容尚未升级的旧后端或离线场景：静默降级为本地生效
  })
}

export const syncSwipeDirectionPreference = (direction: DeckSwipeDirection): void => {
  if (!getSessionSnapshot().isAuthenticated) {
    return
  }
  void updateMySettings({ preferences: { swipeDirection: direction } }).catch(() => {
    // 兼容尚未升级的旧后端或离线场景：静默降级为本地生效
  })
}
