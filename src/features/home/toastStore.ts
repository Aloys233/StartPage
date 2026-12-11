'use client'

import { useSyncExternalStore } from 'react'

export interface ToastNotice {
  id: number
  message: string
  actionLabel?: string
  onAction?: () => void
}

let currentToast: ToastNotice | null = null
let nextToastId = 1
let dismissTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

const emit = () => {
  listeners.forEach((listener) => listener())
}

const clearDismissTimer = () => {
  if (dismissTimer !== null) {
    clearTimeout(dismissTimer)
    dismissTimer = null
  }
}

export function showToast(options: {
  message: string
  actionLabel?: string
  onAction?: () => void
  durationMs?: number
}): void {
  clearDismissTimer()
  const id = nextToastId++
  currentToast = {
    id,
    message: options.message,
    actionLabel: options.actionLabel,
    onAction: options.onAction,
  }
  emit()

  const duration = options.durationMs ?? (options.onAction ? 5500 : 2800)
  dismissTimer = setTimeout(() => {
    if (currentToast?.id === id) {
      currentToast = null
      dismissTimer = null
      emit()
    }
  }, duration)
}

export function dismissToast(): void {
  clearDismissTimer()
  if (currentToast !== null) {
    currentToast = null
    emit()
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => currentToast
const getServerSnapshot = () => null

export function useToastNotice(): ToastNotice | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
