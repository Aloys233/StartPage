'use client'

import { useSyncExternalStore } from 'react'
import { ApiError, getSessionSnapshot, subscribeSession, type SessionSnapshot } from '@/api/client'
import {
  createMyShortcut,
  deleteMyShortcut,
  getDefaultShortcuts,
  getMyShortcuts,
  reorderMyShortcuts,
  updateMyShortcut,
  type ShortcutPayload,
} from '@/api/shortcuts'
import { GUEST_SCOPE } from '@/features/home/constants'
import { migrateLegacyShortcutStorage } from '@/features/home/storage'
import type { ShortcutItem, ShortcutListResponse, ShortcutQueueOp } from '@/features/home/types'
import { createLocalId } from '@/lib/id'
import {
  applyOp,
  applyOps,
  buildInitialAccountImportOps,
  dedupeById,
  isOpSatisfied,
  pruneDeletedOps,
  rebaseOps,
} from './ops'
import {
  cleanupLegacyMergedKeys,
  clearGuestData,
  dataKeyForScope,
  isGuestTouched,
  loadScopeStorage,
  markGuestTouched,
  readGuestData,
  saveScopeData,
  saveScopeSyncDoc,
  syncKeyForScope,
  withScopeSyncLock,
} from './persistence'

export type ShortcutSyncState = 'synced' | 'pending' | 'offline' | 'conflict'
export type ShortcutStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface ShortcutsSnapshot {
  status: ShortcutStatus
  sync: ShortcutSyncState
  items: ShortcutItem[]
  revision: number
  message: string | null
  syncAcknowledged: boolean
  resolvingConflict: boolean
}

const MAX_REBASE_ATTEMPTS = 3
const INITIAL_RETRY_DELAY_MS = 1000
const MAX_RETRY_DELAY_MS = 30_000

const EMPTY_SNAPSHOT: ShortcutsSnapshot = {
  status: 'idle',
  sync: 'synced',
  items: [],
  revision: 0,
  message: null,
  syncAcknowledged: false,
  resolvingConflict: false,
}

/* ---------- 收口后的内部状态 ---------- */

interface InternalState {
  scope: string | null
  hasStoredData: boolean
  status: ShortcutStatus
  sync: ShortcutSyncState
  items: ShortcutItem[]
  revision: number
  pendingOps: ShortcutQueueOp[]
  message: string | null
  syncAcknowledged: boolean
  resolvingConflict: boolean
}

const state: InternalState = {
  scope: null,
  hasStoredData: false,
  status: 'idle',
  sync: 'synced',
  items: [],
  revision: 0,
  pendingOps: [],
  message: null,
  syncAcknowledged: false,
  resolvingConflict: false,
}

let storeInitialized = false
let scopeEpoch = 0
let flushing = false
let pendingStorageReload = false
let rebaseAttempts = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = INITIAL_RETRY_DELAY_MS

const listeners = new Set<() => void>()
let currentSnapshot: ShortcutsSnapshot = EMPTY_SNAPSHOT

const emit = () => {
  currentSnapshot = {
    status: state.status,
    sync: state.sync,
    items: state.items,
    revision: state.revision,
    message: state.message,
    syncAcknowledged: state.syncAcknowledged,
    resolvingConflict: state.resolvingConflict,
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => currentSnapshot
const getServerSnapshot = () => EMPTY_SNAPSHOT

export function useShortcutsSnapshot(): ShortcutsSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/* ---------- 内部工具 ---------- */

// 用函数读取避免 TypeScript 在 flush() 入口提前窄化 state.sync 后在循环/finally 报 TS2367
const isInConflict = (): boolean => state.sync === 'conflict'

const setSync = (next: ShortcutSyncState) => {
  if (next === 'offline' && state.sync !== 'offline') {
    state.syncAcknowledged = false
  }
  state.sync = next
}

const persistCurrentScope = () => {
  if (!state.scope) {
    return
  }
  if (state.scope === GUEST_SCOPE) {
    if (state.hasStoredData) {
      saveScopeData(GUEST_SCOPE, state.items)
    }
    return
  }
  saveScopeData(state.scope, state.items)
  saveScopeSyncDoc(state.scope, { revision: state.revision, pendingOps: state.pendingOps })
}

const reloadCurrentScopeFromStorage = () => {
  if (!state.scope) {
    return
  }
  const loaded = loadScopeStorage(state.scope)
  state.hasStoredData = loaded.hasStoredData
  state.items = dedupeById(loaded.items)
  state.revision = loaded.revision
  state.pendingOps = loaded.pendingOps
}

const clearRetry = () => {
  if (retryTimer !== null) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
}

const resetRetry = () => {
  clearRetry()
  retryDelay = INITIAL_RETRY_DELAY_MS
}

const scheduleRetry = () => {
  if (retryTimer !== null) {
    return
  }
  retryTimer = setTimeout(() => {
    retryTimer = null
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY_MS)
    void flush()
  }, retryDelay)
}

const sendOp = (op: ShortcutQueueOp, expectedRevision: number): Promise<ShortcutListResponse> => {
  switch (op.type) {
    case 'create':
      return createMyShortcut({ id: op.id, title: op.title, url: op.url, icon: op.icon }, expectedRevision)
    case 'update':
      return updateMyShortcut(op.id, { title: op.title, url: op.url, icon: op.icon }, expectedRevision)
    case 'delete':
      return deleteMyShortcut(op.id, expectedRevision)
    case 'reorder':
      return reorderMyShortcuts({ ids: op.ids }, expectedRevision)
    default:
      return Promise.reject(new Error(`Unsupported op: ${JSON.stringify(op)}`))
  }
}

const adoptServerState = (response: ShortcutListResponse, remainingOps: ShortcutQueueOp[]) => {
  state.revision = response.revision
  state.pendingOps = remainingOps
  state.items = applyOps(response.items, remainingOps)
  state.hasStoredData = true
  persistCurrentScope()
}

/* ---------- 队列重放 ---------- */

const handleFlushError = async (
  error: unknown,
  op: ShortcutQueueOp,
  isStale: () => boolean,
): Promise<boolean> => {
  // 401：绝不丢弃用户操作，暂挂同步等待续期/重登
  if (error instanceof ApiError && error.status === 401) {
    setSync('offline')
    state.message = '登录会话已过期，请刷新页面或重新登录后继续同步'
    emit()
    return false
  }

  // 409 乐观锁冲突：先拉取权威状态判断是否其实已成功（响应丢失）
  if (error instanceof ApiError && error.status === 409) {
    let server: ShortcutListResponse
    try {
      server = await getMyShortcuts()
    } catch {
      if (!isStale()) {
        setSync('offline')
        emit()
        scheduleRetry()
      }
      return false
    }
    if (isStale()) {
      return false
    }

    if (isOpSatisfied(server.items, op)) {
      const nextOps = rebaseOps(state.pendingOps.slice(1), server.items)
      adoptServerState(server, nextOps)
      resetRetry()
      setSync(nextOps.length > 0 ? 'pending' : 'synced')
      emit()
      return true
    }

    setSync('conflict')
    state.message = '快捷方式已在其它设备上被修改'
    emit()
    return false
  }

  // 网络断开 / 超时
  if (error instanceof ApiError && error.status === 0) {
    setSync('offline')
    emit()
    scheduleRetry()
    return false
  }

  // 其它 4xx 永久业务错误：丢弃该条非法 op 并重拉服务端状态对齐
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    state.message = error.message
    let server: ShortcutListResponse
    try {
      server = await getMyShortcuts()
    } catch {
      if (!isStale()) {
        setSync('offline')
        emit()
        scheduleRetry()
      }
      return false
    }
    if (isStale()) {
      return false
    }
    const nextOps = rebaseOps(state.pendingOps.slice(1), server.items)
    adoptServerState(server, nextOps)
    setSync(nextOps.length > 0 ? 'pending' : 'synced')
    emit()
    return true
  }

  // 5xx 临时故障
  setSync('offline')
  emit()
  scheduleRetry()
  return false
}

export async function flush(): Promise<void> {
  if (
    !state.scope ||
    state.scope === GUEST_SCOPE ||
    flushing ||
    isInConflict() ||
    state.pendingOps.length === 0
  ) {
    return
  }

  const epoch = scopeEpoch
  const targetScope = state.scope
  const isStale = () => scopeEpoch !== epoch

  flushing = true
  try {
    await withScopeSyncLock(targetScope, async () => {
      if (isStale()) {
        return
      }

      // 拿到跨标签页锁后先同步一次存储，避免重复发送另一标签页已消费的操作
      reloadCurrentScopeFromStorage()

      while (state.pendingOps.length > 0 && !isInConflict() && !isStale()) {
        const op = state.pendingOps[0]
        try {
          const response = await sendOp(op, state.revision)
          if (isStale()) {
            return
          }
          const remaining = state.pendingOps.slice(1)
          adoptServerState(response, remaining)
          resetRetry()
          setSync(remaining.length > 0 ? 'pending' : 'synced')
          emit()
        } catch (error) {
          if (isStale()) {
            return
          }
          const shouldContinue = await handleFlushError(error, op, isStale)
          if (isStale() || !shouldContinue) {
            return
          }
        }
      }

      if (!isStale()) {
        setSync(state.pendingOps.length > 0 ? 'pending' : 'synced')
        emit()
      }
    })
  } finally {
    flushing = false
    if (pendingStorageReload && !isStale()) {
      pendingStorageReload = false
      reloadCurrentScopeFromStorage()
      emit()
      if (state.pendingOps.length > 0 && !isInConflict()) {
        void flush()
      }
    } else if (isStale()) {
      pendingStorageReload = false
      void flush()
    }
  }
}

/* ---------- 冲突解决 ---------- */

export async function resolveConflict(choice: 'server' | 'mine'): Promise<void> {
  if (!state.scope || state.scope === GUEST_SCOPE || state.resolvingConflict) {
    return
  }

  const epoch = scopeEpoch
  const targetScope = state.scope
  const isStale = () => scopeEpoch !== epoch

  state.resolvingConflict = true
  emit()

  let shouldFlushAfter = false

  try {
    await withScopeSyncLock(targetScope, async () => {
      if (isStale()) {
        return
      }

      let server: ShortcutListResponse
      try {
        server = await getMyShortcuts()
      } catch {
        if (!isStale()) {
          state.message = '网络异常，暂时无法拉取云端版本，请稍后重试'
          emit()
        }
        return
      }
      if (isStale()) {
        return
      }

      if (choice === 'mine' && rebaseAttempts < MAX_REBASE_ATTEMPTS) {
        rebaseAttempts += 1
        const nextOps = rebaseOps(state.pendingOps, server.items)
        adoptServerState(server, nextOps)
        state.message = null
        setSync(nextOps.length > 0 ? 'pending' : 'synced')
        emit()
        shouldFlushAfter = nextOps.length > 0
        return
      }

      state.message = choice === 'mine' ? '多次重试仍然冲突，已改为采用云端版本' : null
      rebaseAttempts = 0
      resetRetry()
      adoptServerState(server, [])
      setSync('synced')
      emit()
    })
  } finally {
    state.resolvingConflict = false
    emit()
    if (shouldFlushAfter && !isStale()) {
      void flush()
    }
  }
}

/* ---------- 作用域切换与首次拉取 ---------- */

const pullFromServer = async (epoch: number): Promise<void> => {
  const isStale = () => scopeEpoch !== epoch

  if (!state.hasStoredData) {
    state.status = 'loading'
    emit()
  }

  try {
    const server = await getMyShortcuts(state.revision)
    if (isStale()) {
      return
    }

    // 单调版本守卫：拉取期间若有写操作已把本地 revision 推进到更新版本，忽略迟到的旧 GET 快照
    if (state.hasStoredData && server.revision < state.revision) {
      state.status = 'ready'
      emit()
      return
    }

    const deleted = new Set(server.deletedIds)
    let nextOps = rebaseOps(pruneDeletedOps(state.pendingOps, deleted), server.items)

    // 仅在全新空账号（无条目且 revision === 0）且游客确实主动编辑过时，一次性导入游客数据；
    // 已有数据的老账号永远直接以云端为准，绝不自动并入游客默认项，杜绝刷新多出一排。
    const guestItems = readGuestData()
    const guestTouched = isGuestTouched()
    const importOps =
      nextOps.length === 0
        ? buildInitialAccountImportOps({
            guestItems,
            guestWasTouched: guestTouched,
            serverItems: server.items,
            serverRevision: server.revision,
          })
        : []

    if (importOps.length > 0) {
      nextOps = importOps
      clearGuestData()
    } else if (!guestTouched && guestItems !== null) {
      // 顺手清理旧版本自动写入过的未编辑游客默认缓存，消除历史残留
      clearGuestData()
    }

    adoptServerState(server, nextOps)
    state.status = 'ready'
    setSync(nextOps.length > 0 ? 'pending' : 'synced')
    emit()

    if (nextOps.length > 0) {
      void flush()
    }
  } catch (error) {
    if (isStale()) {
      return
    }
    state.status = 'ready'
    setSync('offline')
    emit()
    console.warn('拉取云端快捷方式失败，继续使用本地缓存', error)
  }
}

export async function setScope(nextScope: string): Promise<void> {
  if (state.scope === nextScope) {
    return
  }

  if (state.scope !== null) {
    persistCurrentScope()
  }

  scopeEpoch += 1
  const epoch = scopeEpoch
  rebaseAttempts = 0
  pendingStorageReload = false
  resetRetry()

  const loaded = loadScopeStorage(nextScope)
  state.scope = nextScope
  state.hasStoredData = loaded.hasStoredData
  state.items = dedupeById(loaded.items)
  state.revision = loaded.revision
  state.pendingOps = loaded.pendingOps
  state.message = null
  state.syncAcknowledged = false
  state.resolvingConflict = false

  if (nextScope === GUEST_SCOPE) {
    state.status = 'ready'
    setSync('synced')
    if (!loaded.hasStoredData) {
      const defaults = await getDefaultShortcuts()
      if (scopeEpoch !== epoch) {
        return
      }
      // 仅在内存中展示默认项，不写 localStorage，避免误充当游客自定义数据
      state.items = defaults
    }
    emit()
    return
  }

  state.status = loaded.hasStoredData ? 'ready' : 'loading'
  setSync(loaded.pendingOps.length > 0 ? 'pending' : 'synced')
  emit()

  await pullFromServer(epoch)
}

/* ---------- 用户写操作入口 ---------- */

const enqueue = (op: ShortcutQueueOp) => {
  if (!state.scope) {
    return
  }

  state.items = dedupeById(applyOp(state.items, op))
  state.hasStoredData = true

  if (state.scope === GUEST_SCOPE) {
    saveScopeData(GUEST_SCOPE, state.items)
    markGuestTouched()
    emit()
    return
  }

  state.pendingOps = [...state.pendingOps, op]
  persistCurrentScope()
  setSync('pending')
  emit()
  void flush()
}

export const addShortcut = (payload: ShortcutPayload) =>
  enqueue({ type: 'create', id: createLocalId(), title: payload.title, url: payload.url, icon: payload.icon })

export const editShortcut = (id: string, payload: ShortcutPayload) =>
  enqueue({ type: 'update', id, title: payload.title, url: payload.url, icon: payload.icon })

export const removeShortcut = (id: string) => enqueue({ type: 'delete', id })

export const restoreShortcut = (payload: ShortcutPayload, targetIndex: number) => {
  const newId = createLocalId()
  enqueue({ type: 'create', id: newId, title: payload.title, url: payload.url, icon: payload.icon })

  const clampedIndex = Math.max(0, Math.min(targetIndex, state.items.length - 1))
  const currentIndex = state.items.findIndex((item) => item.id === newId)
  if (currentIndex >= 0 && currentIndex !== clampedIndex) {
    const nextItems = [...state.items]
    const [inserted] = nextItems.splice(currentIndex, 1)
    nextItems.splice(clampedIndex, 0, inserted)
    enqueue({ type: 'reorder', ids: nextItems.map((item) => item.id) })
  }
}

export const reorderShortcuts = (nextItems: ShortcutItem[]) =>
  enqueue({ type: 'reorder', ids: nextItems.map((item) => item.id) })

export const dismissMessage = () => {
  state.message = null
  emit()
}

export const acknowledgeSync = () => {
  state.syncAcknowledged = true
  state.message = null
  emit()
}

/* ---------- 初始化 ---------- */

const handleSessionChange = (session: SessionSnapshot) => {
  // Logto 会话恢复完成前不提前切到 guest，避免已登录用户刷新时闪烁默认图标
  if (!session.authReady) {
    if (state.status === 'idle') {
      state.status = 'loading'
      emit()
    }
    return
  }

  if (session.user) {
    void setScope(session.user.id)
    return
  }

  // 已认证但 /api/me 失败时，不要误切到游客数据覆盖用户心智
  if (session.profileStatus === 'error') {
    state.status = 'ready'
    setSync('offline')
    state.message = '无法获取账户信息，快捷方式同步已暂停'
    emit()
    return
  }

  void setScope(GUEST_SCOPE)
}

export function initShortcutsStore(): void {
  if (typeof window === 'undefined' || storeInitialized) {
    return
  }
  storeInitialized = true

  migrateLegacyShortcutStorage()
  cleanupLegacyMergedKeys()

  handleSessionChange(getSessionSnapshot())
  subscribeSession(handleSessionChange)

  window.addEventListener('storage', (event) => {
    if (!event.key || !state.scope) {
      return
    }
    if (event.key !== dataKeyForScope(state.scope) && event.key !== syncKeyForScope(state.scope)) {
      return
    }
    if (flushing) {
      pendingStorageReload = true
      return
    }
    reloadCurrentScopeFromStorage()
    emit()
    void flush()
  })

  window.addEventListener('online', () => {
    if (state.sync === 'offline') {
      resetRetry()
      void flush()
    }
  })
}
