'use client'

import { useSyncExternalStore } from 'react'

/**
 * 派生布尔状态：搜索建议浮层是否激活并遮挡下方快捷方式交互。
 * 仅在布尔值翻转时通知订阅者，彻底避免每次按键引发快捷方式网格重渲染。
 */
let isSearchOverlayActive = false
const listeners = new Set<() => void>()

export const setSearchOverlayActive = (active: boolean) => {
  if (isSearchOverlayActive === active) {
    return
  }
  isSearchOverlayActive = active
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => isSearchOverlayActive
const getServerSnapshot = () => false

export function useSearchOverlayActive(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
