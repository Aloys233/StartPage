import {
  GUEST_SCOPE,
  SHORTCUTS_DATA_KEY_PREFIX,
  SHORTCUTS_GUEST_TOUCHED_KEY,
  SHORTCUTS_SYNC_KEY_PREFIX,
} from '../constants'
import type { ShortcutItem, ShortcutQueueOp, ShortcutSyncDoc } from '../types'

export const dataKeyForScope = (scope: string): string => `${SHORTCUTS_DATA_KEY_PREFIX}${scope}`
export const syncKeyForScope = (scope: string): string => `${SHORTCUTS_SYNC_KEY_PREFIX}${scope}`

const readJson = <T,>(key: string): T | null => {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

const writeJson = (key: string, value: unknown): void => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 隐私模式或配额不足时静默降级为纯内存态
  }
}

const removeStorageKey = (key: string): void => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

export interface LoadedScopeStorage {
  hasStoredData: boolean
  items: ShortcutItem[]
  revision: number
  pendingOps: ShortcutQueueOp[]
}

export const loadScopeStorage = (scope: string): LoadedScopeStorage => {
  const storedItems = readJson<ShortcutItem[]>(dataKeyForScope(scope))
  const hasStoredData = Array.isArray(storedItems)
  const items = hasStoredData ? storedItems : []

  if (scope === GUEST_SCOPE) {
    return {
      hasStoredData,
      items,
      revision: 0,
      pendingOps: [],
    }
  }

  const doc = readJson<ShortcutSyncDoc>(syncKeyForScope(scope))
  return {
    hasStoredData,
    items,
    revision: typeof doc?.revision === 'number' ? doc.revision : 0,
    pendingOps: Array.isArray(doc?.pendingOps) ? doc.pendingOps : [],
  }
}

export const saveScopeData = (scope: string, items: ShortcutItem[]): void => {
  writeJson(dataKeyForScope(scope), items)
}

export const saveScopeSyncDoc = (scope: string, doc: ShortcutSyncDoc): void => {
  if (scope === GUEST_SCOPE) {
    return
  }
  writeJson(syncKeyForScope(scope), doc)
}

export const readGuestData = (): ShortcutItem[] | null => {
  const stored = readJson<ShortcutItem[]>(dataKeyForScope(GUEST_SCOPE))
  return Array.isArray(stored) ? stored : null
}

export const isGuestTouched = (): boolean => readJson<boolean>(SHORTCUTS_GUEST_TOUCHED_KEY) === true

export const markGuestTouched = (): void => {
  writeJson(SHORTCUTS_GUEST_TOUCHED_KEY, true)
}

export const clearGuestData = (): void => {
  removeStorageKey(dataKeyForScope(GUEST_SCOPE))
  removeStorageKey(SHORTCUTS_GUEST_TOUCHED_KEY)
}

/** 清理历史遗留的冗余合并标记 key（重构后不再需要） */
export const cleanupLegacyMergedKeys = (): void => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    const legacyPrefix = 'startpage_shortcuts_guest_merged_v2_'
    const toRemove: string[] = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(legacyPrefix)) {
        toRemove.push(key)
      }
    }
    toRemove.forEach(removeStorageKey)
  } catch {
    // ignore
  }
}

/* ---------- 跨标签页互斥锁 ---------- */

interface LockLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>
}

export const withScopeSyncLock = async <T,>(scope: string, task: () => Promise<T>): Promise<T> => {
  const locks =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { locks?: LockLike }).locks
      : undefined

  if (!locks) {
    return task()
  }

  return locks.request(`startpage-shortcuts-sync:${scope}`, task)
}
