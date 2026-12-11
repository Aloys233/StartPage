'use client'

import { useSyncExternalStore } from 'react'
import { ApiError, getSessionSnapshot, subscribeSession } from '@/api/client'
import {
  createMyShortcut,
  defaultShortcuts,
  deleteMyShortcut,
  getDefaultShortcuts,
  getMyShortcuts,
  reorderMyShortcuts,
  updateMyShortcut,
  type ShortcutPayload,
} from '@/api/shortcuts'
import {
  GUEST_SCOPE,
  SHORTCUTS_DATA_KEY_PREFIX,
  SHORTCUTS_GUEST_MERGED_KEY_PREFIX,
  SHORTCUTS_GUEST_TOUCHED_KEY,
  SHORTCUTS_SYNC_KEY_PREFIX,
} from '@/features/home/constants'
import type { ShortcutItem, ShortcutListResponse, ShortcutQueueOp, ShortcutSyncDoc } from '@/features/home/types'
import { migrateLegacyShortcutStorage } from '@/features/home/storage'
import { normalizeUrl } from '@/features/home/url'
import { createLocalId } from '@/lib/id'

/**
 * 快捷方式的唯一数据源。
 *
 * 设计要点（换掉旧实现的原因见交接说明）：
 * - 组件在首页与二级抽屉各挂载一次，状态必须共享，不能各自 useState
 * - 缓存按账号隔离（guest / userId），登出只切 key，绝不把登录态数据写进 guest
 * - 写操作先乐观更新 + 入队，再串行重放；网络失败退避重试，409 走对账而非覆盖
 * - 用 navigator.locks 保证跨标签页只有一个 flusher
 *   （storage 事件异步且不回发给写入方，光靠共享 localStorage 队列会重复发送）
 */

export type ShortcutSyncState = 'synced' | 'pending' | 'offline' | 'conflict'
export type ShortcutStatus = 'idle' | 'loading' | 'ready' | 'error'

export interface ShortcutsSnapshot {
  status: ShortcutStatus
  sync: ShortcutSyncState
  items: ShortcutItem[]
  revision: number
  message: string | null
  /** 本轮离线提示是否已被用户点掉（进入新的离线阶段时自动重置） */
  syncAcknowledged: boolean
  /** 冲突解决请求是否正在执行（供状态栏禁用按钮防连点） */
  resolvingConflict: boolean
}

const MAX_REBASE_ATTEMPTS = 3
const INITIAL_RETRY_DELAY_MS = 1000
const MAX_RETRY_DELAY_MS = 30_000

const EMPTY_SERVER_SNAPSHOT: ShortcutsSnapshot = {
  status: 'idle',
  sync: 'synced',
  items: [],
  revision: 0,
  message: null,
  syncAcknowledged: false,
  resolvingConflict: false,
}

/* ---------- 模块状态 ---------- */

let scope: string = GUEST_SCOPE
let status: ShortcutStatus = 'idle'
let sync: ShortcutSyncState = 'synced'
let items: ShortcutItem[] = []
let revision = 0
let pendingOps: ShortcutQueueOp[] = []
let message: string | null = null
let syncAcknowledged = false
let resolvingConflict = false

let initialized = false
let flushing = false
let pendingStorageReload = false
let hasStoredData = false
let rebaseAttempts = 0
let retryTimer: ReturnType<typeof setTimeout> | null = null
let retryDelay = INITIAL_RETRY_DELAY_MS

/**
 * 账号世代号。每次 setScope 切换账号都会自增。
 *
 * 所有跨 await 的异步流程（flush / 拉取 / 冲突解决）都必须先记住进入时的世代，
 * 在 await 之后比对：世代变了说明已经切号，必须整体丢弃结果，
 * 否则会把上一个账号的服务端状态写进新账号的缓存里。
 */
let scopeEpoch = 0

const listeners = new Set<() => void>()
let snapshot: ShortcutsSnapshot = EMPTY_SERVER_SNAPSHOT

const buildSnapshot = (): ShortcutsSnapshot => ({
  status,
  sync,
  items,
  revision,
  message,
  syncAcknowledged,
  resolvingConflict,
})

const notify = () => {
  snapshot = buildSnapshot()
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getSnapshot = () => snapshot
const getServerSnapshot = () => EMPTY_SERVER_SNAPSHOT

export function useShortcutsSnapshot(): ShortcutsSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/* ---------- 持久化 ---------- */

const dataKey = (targetScope: string) => `${SHORTCUTS_DATA_KEY_PREFIX}${targetScope}`
const syncKey = (targetScope: string) => `${SHORTCUTS_SYNC_KEY_PREFIX}${targetScope}`
const guestMergedKey = (targetScope: string) => `${SHORTCUTS_GUEST_MERGED_KEY_PREFIX}${targetScope}`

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

const writeJson = (key: string, value: unknown) => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Safari 隐私模式等场景会抛异常，忽略即可，内存态仍然可用
  }
}

const removeKey = (key: string) => {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

const persistData = () => {
  writeJson(dataKey(scope), items)
}

const persistSync = () => {
  if (scope === GUEST_SCOPE) {
    return
  }
  const doc: ShortcutSyncDoc = { revision, pendingOps }
  writeJson(syncKey(scope), doc)
}

const persistAll = () => {
  persistData()
  persistSync()
}

/** 从存储载入当前 scope 的 items / revision / 队列 */
const loadFromStorage = () => {
  const storedItems = readJson<ShortcutItem[]>(dataKey(scope))
  // 必须区分「没有存过」和「存的是一个空数组」：
  // 否则游客删光所有快捷方式后，下次载入会把默认值又塞回来
  hasStoredData = Array.isArray(storedItems)
  items = hasStoredData ? (storedItems as ShortcutItem[]) : []

  if (scope === GUEST_SCOPE) {
    revision = 0
    pendingOps = []
    return
  }

  const doc = readJson<ShortcutSyncDoc>(syncKey(scope))
  revision = typeof doc?.revision === 'number' ? doc.revision : 0
  pendingOps = Array.isArray(doc?.pendingOps) ? doc.pendingOps : []
}

/* ---------- 操作叠加（纯函数，乐观视图与 rebase 共用） ---------- */

const materializeCreate = (op: Extract<ShortcutQueueOp, { type: 'create' }>, sortOrder: number): ShortcutItem => {
  const now = new Date().toISOString()
  return {
    id: op.id,
    title: op.title,
    url: op.url,
    icon: op.icon,
    sortOrder,
    createdAt: now,
    updatedAt: now,
  }
}

const applyOp = (list: ShortcutItem[], op: ShortcutQueueOp): ShortcutItem[] => {
  switch (op.type) {
    case 'create': {
      const exists = list.some((item) => item.id === op.id)
      if (exists) {
        return list.map((item) =>
          item.id === op.id ? { ...item, title: op.title, url: op.url, icon: op.icon } : item,
        )
      }
      return [...list, materializeCreate(op, list.length)]
    }
    case 'delete':
      return list.filter((item) => item.id !== op.id)
    case 'update':
      return list.map((item) =>
        item.id === op.id ? { ...item, title: op.title, url: op.url, icon: op.icon } : item,
      )
    case 'reorder': {
      const byId = new Map(list.map((item) => [item.id, item]))
      const ordered = op.ids.map((id) => byId.get(id)).filter((item): item is ShortcutItem => Boolean(item))
      const rest = list.filter((item) => !op.ids.includes(item.id))
      return [...ordered, ...rest]
    }
    default:
      return list
  }
}

const applyOps = (list: ShortcutItem[], ops: ShortcutQueueOp[]): ShortcutItem[] =>
  ops.reduce(applyOp, list)

/**
 * 判断某条待发送操作的目标状态是否已在服务端达成。
 * 用于 409 对账：请求可能已经提交成功、只是响应在网络上丢了。
 */
const isOpSatisfied = (serverItems: ShortcutItem[], op: ShortcutQueueOp): boolean => {
  switch (op.type) {
    case 'create':
      return serverItems.some((item) => item.id === op.id)
    case 'delete':
      return !serverItems.some((item) => item.id === op.id)
    case 'update': {
      const found = serverItems.find((item) => item.id === op.id)
      // 目标已被删除时，这条更新永远不可能成功，视为已了结
      return !found || (found.title === op.title && found.url === op.url && found.icon === op.icon)
    }
    case 'reorder': {
      const ids = serverItems.map((item) => item.id)
      return ids.join(',') === op.ids.join(',')
    }
    default:
      return true
  }
}

/** 纯函数：剔除引用服务端已删除 ID 的待发送操作（不原地修改 op） */
const pruneDeletedOps = (ops: ShortcutQueueOp[], deleted: Set<string>): ShortcutQueueOp[] => {
  const result: ShortcutQueueOp[] = []
  for (const op of ops) {
    switch (op.type) {
      case 'create':
        result.push(op)
        break
      case 'update':
      case 'delete':
        if (!deleted.has(op.id)) {
          result.push(op)
        }
        break
      case 'reorder': {
        const nextIds = op.ids.filter((id) => !deleted.has(id))
        result.push({ type: 'reorder', ids: nextIds })
        break
      }
      default:
        result.push(op)
        break
    }
  }
  return result
}

/**
 * 把本地待发送队列按服务端权威列表做安全 rebase：
 * - 丢弃已在服务端达成的操作
 * - 对 reorder 按服务端当前列表补齐并发新增 ID、剔除已删 ID，
 *   确保提交给后端 PATCH /reorder 的 ids 始终与服务端现有集合等长同集。
 */
const rebaseOpsAgainstServer = (
  ops: ShortcutQueueOp[],
  serverItems: ShortcutItem[],
): ShortcutQueueOp[] => {
  const result: ShortcutQueueOp[] = []
  let simulated = serverItems

  for (const op of ops) {
    if (isOpSatisfied(simulated, op)) {
      continue
    }
    if (op.type === 'reorder') {
      const currentIds = simulated.map((item) => item.id)
      const currentSet = new Set(currentIds)
      const kept = op.ids.filter((id) => currentSet.has(id))
      const keptSet = new Set(kept)
      const appended = currentIds.filter((id) => !keptSet.has(id))
      const rebasedIds = [...kept, ...appended]

      if (rebasedIds.join(',') === currentIds.join(',')) {
        continue
      }
      const nextOp: ShortcutQueueOp = { type: 'reorder', ids: rebasedIds }
      result.push(nextOp)
      simulated = applyOp(simulated, nextOp)
      continue
    }

    result.push(op)
    simulated = applyOp(simulated, op)
  }

  return result
}

/* ---------- 状态迁移 ---------- */

const setSync = (next: ShortcutSyncState) => {
  // 进入新的离线阶段时重置「已读」标记，使状态条能再次出现；
  // 同一轮离线内重复设置 offline 不会重置，用户点掉的提示不会自己冒回来。
  if (next === 'offline' && sync !== 'offline') {
    syncAcknowledged = false
  }
  sync = next
}

const setMessage = (next: string | null) => {
  message = next
}

const clearRetry = () => {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
}

const scheduleRetry = () => {
  if (retryTimer) {
    return
  }
  retryTimer = setTimeout(() => {
    retryTimer = null
    retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY_MS)
    void flush()
  }, retryDelay)
}

const resetRetry = () => {
  clearRetry()
  retryDelay = INITIAL_RETRY_DELAY_MS
}

/* ---------- 跨标签页互斥 ---------- */

interface LockLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>
}

const withFlushLock = async <T,>(targetScope: string, task: () => Promise<T>): Promise<T> => {
  const locks =
    typeof navigator !== 'undefined'
      ? (navigator as unknown as { locks?: LockLike }).locks
      : undefined

  if (!locks) {
    // 不支持 Web Locks 的浏览器退化为「服务端幂等兜底」：
    // create 用客户端 UUID + upsert，重复发送不会产生重复数据
    return task()
  }

  return locks.request(`startpage-shortcuts-flush:${targetScope}`, task)
}

/* ---------- 队列重放 ---------- */

const sendOp = (op: ShortcutQueueOp): Promise<ShortcutListResponse> => {
  switch (op.type) {
    case 'create':
      return createMyShortcut({ id: op.id, title: op.title, url: op.url, icon: op.icon }, revision)
    case 'update':
      return updateMyShortcut(op.id, { title: op.title, url: op.url, icon: op.icon }, revision)
    case 'delete':
      return deleteMyShortcut(op.id, revision)
    case 'reorder':
      return reorderMyShortcuts({ ids: op.ids }, revision)
    default:
      return Promise.reject(new Error(`Unsupported op: ${JSON.stringify(op)}`))
  }
}

/** 采用服务端权威状态，并把尚未发送的本地改动重新叠加回去，避免 UI 回跳 */
const adoptServerState = (response: ShortcutListResponse, remainingOps: ShortcutQueueOp[]) => {
  revision = response.revision
  items = applyOps(response.items, remainingOps)
  persistAll()
  notify()
}

const shiftOp = () => {
  pendingOps = pendingOps.slice(1)
  persistSync()
}

/**
 * @param isStale 判断当前流程是否已因切号而失效
 * @returns true 表示可以继续消费队列，false 表示需要停止（冲突、离线或已切号）
 */
const handleOpFailure = async (
  error: unknown,
  op: ShortcutQueueOp,
  isStale: () => boolean,
): Promise<boolean> => {
  // 401 未授权（例如长驻标签页令牌过期且续期失败）：绝不丢弃用户操作，暂停同步等待重新认证
  if (error instanceof ApiError && error.status === 401) {
    setSync('offline')
    setMessage('登录会话已过期，请刷新页面或重新登录后继续同步')
    notify()
    return false
  }

  if (error instanceof ApiError && error.status === 409) {
    let server: ShortcutListResponse
    try {
      server = await getMyShortcuts()
    } catch {
      if (isStale()) {
        return false
      }
      setSync('offline')
      notify()
      scheduleRetry()
      return false
    }
    if (isStale()) {
      return false
    }
    if (isOpSatisfied(server.items, op)) {
      // 目标状态已达成：上次提交其实成功了，只是响应丢了
      revision = server.revision
      shiftOp()
      pendingOps = rebaseOpsAgainstServer(pendingOps, server.items)
      items = applyOps(server.items, pendingOps)
      persistAll()
      resetRetry()
      setSync(pendingOps.length > 0 ? 'pending' : 'synced')
      notify()
      return true
    }

    // 真的冲突：停下等用户决定，绝不继续消费后续 op（它们会带着错误的 revision）
    setSync('conflict')
    setMessage('快捷方式已在其它设备上被修改')
    notify()
    return false
  }

  if (error instanceof ApiError && error.status === 0) {
    setSync('offline')
    notify()
    scheduleRetry()
    return false
  }

  // 其它 4xx（非 401/409）是永久性业务错误（例如更新已被删除条目或超长），
  // 丢弃该 op 以免阻塞队列，但必须重新拉取服务端状态以对齐本地视图。
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    setMessage(error.message)
    let server: ShortcutListResponse
    try {
      server = await getMyShortcuts()
    } catch {
      if (isStale()) {
        return false
      }
      setSync('offline')
      notify()
      scheduleRetry()
      return false
    }
    if (isStale()) {
      return false
    }
    revision = server.revision
    shiftOp()
    pendingOps = rebaseOpsAgainstServer(pendingOps, server.items)
    items = applyOps(server.items, pendingOps)
    persistAll()
    setSync(pendingOps.length > 0 ? 'pending' : 'synced')
    notify()
    return true
  }

  // 5xx 等临时故障
  setSync('offline')
  notify()
  scheduleRetry()
  return false
}

export async function flush(): Promise<void> {
  if (scope === GUEST_SCOPE || flushing || sync === 'conflict' || pendingOps.length === 0) {
    return
  }

  const epoch = scopeEpoch
  const isStale = () => scopeEpoch !== epoch
  // 锁名用进入时的账号，避免等待锁期间切号导致锁错账号
  const targetScope = scope

  flushing = true
  try {
    await withFlushLock(targetScope, async () => {
      if (isStale()) {
        return
      }

      // 拿到锁后重新读一次：可能另一个标签页已经把这批 op 处理完了
      loadFromStorage()

      while (pendingOps.length > 0 && sync !== 'conflict' && !isStale()) {
        const op = pendingOps[0]
        try {
          const response = await sendOp(op)
          if (isStale()) {
            return
          }
          shiftOp()
          adoptServerState(response, pendingOps)
          resetRetry()
          setSync(pendingOps.length > 0 ? 'pending' : 'synced')
          notify()
        } catch (error) {
          if (isStale()) {
            return
          }
          const shouldContinue = await handleOpFailure(error, op, isStale)
          if (isStale() || !shouldContinue) {
            return
          }
        }
      }

      if (isStale()) {
        return
      }
      setSync(pendingOps.length > 0 ? 'pending' : 'synced')
      notify()
    })
  } finally {
    flushing = false
    if (pendingStorageReload && !isStale()) {
      pendingStorageReload = false
      loadFromStorage()
      notify()
      if (pendingOps.length > 0 && sync !== 'conflict') {
        void flush()
      }
    } else if (isStale()) {
      // 期间切过账号：新账号可能还压着待发送的 op，补触发一次
      pendingStorageReload = false
      void flush()
    }
  }
}

/* ---------- 变更入口 ---------- */

const enqueue = (op: ShortcutQueueOp) => {
  items = applyOp(items, op)
  persistData()

  if (scope === GUEST_SCOPE) {
    // 只有用户真正在游客态主动编辑过列表，才标记为可向账号合并的游客自定义数据
    writeJson(SHORTCUTS_GUEST_TOUCHED_KEY, true)
    notify()
    return
  }

  pendingOps = [...pendingOps, op]
  persistSync()
  setSync('pending')
  notify()
  void flush()
}

export const addShortcut = (payload: ShortcutPayload) =>
  enqueue({ type: 'create', id: createLocalId(), title: payload.title, url: payload.url, icon: payload.icon })

export const editShortcut = (id: string, payload: ShortcutPayload) =>
  enqueue({ type: 'update', id, title: payload.title, url: payload.url, icon: payload.icon })

export const removeShortcut = (id: string) => enqueue({ type: 'delete', id })

export const reorderShortcuts = (nextItems: ShortcutItem[]) =>
  enqueue({ type: 'reorder', ids: nextItems.map((item) => item.id) })

export const dismissMessage = () => {
  setMessage(null)
  notify()
}

/**
 * 关闭本轮离线提示。改用户可见状态需要走 store 而不是组件内部 state，
 * 这样「进入新的离线阶段就重置」的规则可以集中在一个地方表达。
 */
export const acknowledgeSync = () => {
  syncAcknowledged = true
  setMessage(null)
  notify()
}

/* ---------- 冲突解决 ---------- */

export async function resolveConflict(choice: 'server' | 'mine'): Promise<void> {
  if (scope === GUEST_SCOPE || resolvingConflict) {
    return
  }

  const epoch = scopeEpoch
  const isStale = () => scopeEpoch !== epoch
  const targetScope = scope

  resolvingConflict = true
  notify()

  let shouldFlushAfter = false

  try {
    await withFlushLock(targetScope, async () => {
      if (isStale()) {
        return
      }

      if (choice === 'mine' && rebaseAttempts < MAX_REBASE_ATTEMPTS) {
        rebaseAttempts += 1
        let server: ShortcutListResponse
        try {
          server = await getMyShortcuts()
        } catch {
          if (!isStale()) {
            setMessage('网络异常，暂时无法拉取云端版本，请稍后重试')
            notify()
          }
          return
        }
        if (isStale()) {
          return
        }
        revision = server.revision
        // 只重放尚未达成且按最新服务端状态修正后的操作，避免 reorder 因长度不等而 400
        pendingOps = rebaseOpsAgainstServer(pendingOps, server.items)
        items = applyOps(server.items, pendingOps)
        persistAll()
        setMessage(null)
        setSync(pendingOps.length > 0 ? 'pending' : 'synced')
        notify()
        shouldFlushAfter = pendingOps.length > 0
        return
      }

      if (choice === 'mine') {
        setMessage('多次重试仍然冲突，已改为采用云端版本')
      } else {
        setMessage(null)
      }

      let server: ShortcutListResponse
      try {
        server = await getMyShortcuts()
      } catch {
        if (!isStale()) {
          setMessage('网络异常，暂时无法拉取云端版本，请稍后重试')
          notify()
        }
        return
      }
      if (isStale()) {
        return
      }
      pendingOps = []
      revision = server.revision
      items = server.items
      rebaseAttempts = 0
      resetRetry()
      persistAll()
      setSync('synced')
      notify()
    })
  } finally {
    resolvingConflict = false
    notify()
    if (shouldFlushAfter && !isStale()) {
      void flush()
    }
  }
}

/* ---------- 作用域切换 ---------- */

const syncFromServer = async (): Promise<{ ok: boolean; deletedIds: Set<string> }> => {
  if (scope === GUEST_SCOPE) {
    return { ok: false, deletedIds: new Set() }
  }

  const epoch = scopeEpoch
  const isStale = () => scopeEpoch !== epoch

  status = 'loading'
  notify()

  try {
    const server = await getMyShortcuts(revision)
    if (isStale()) {
      return { ok: false, deletedIds: new Set() }
    }
    const deleted = new Set(server.deletedIds)
    if (deleted.size > 0) {
      // 服务端已删除的条目：丢弃引用它们的待发送操作，避免无意义的 404 与冲突
      pendingOps = pruneDeletedOps(pendingOps, deleted)
    }
    if (pendingOps.length > 0) {
      pendingOps = rebaseOpsAgainstServer(pendingOps, server.items)
    }
    adoptServerState(server, pendingOps)
    status = 'ready'
    setSync(pendingOps.length > 0 ? 'pending' : 'synced')
    notify()
    if (pendingOps.length > 0) {
      void flush()
    }
    return { ok: true, deletedIds: deleted }
  } catch (error) {
    if (isStale()) {
      return { ok: false, deletedIds: new Set() }
    }
    // 拉取失败时保留本地缓存继续可用，标记为离线
    status = 'ready'
    setSync('offline')
    notify()
    console.warn('拉取云端快捷方式失败，继续使用本地缓存', error)
    return { ok: false, deletedIds: new Set() }
  }
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const isUuid = (value: string) => UUID_REGEX.test(value)

/** 规范化内容键：统一 URL（消除末尾斜杠/大小写差异）与标题空白，避免同站点重复导入 */
const contentKey = (item: Pick<ShortcutItem, 'title' | 'url'>) => {
  const normalizedTitle = item.title.trim().toLowerCase()
  const normalizedUrl = (normalizeUrl(item.url) ?? item.url.trim()).toLowerCase()
  return `${normalizedTitle}\u0000${normalizedUrl}`
}

const DEFAULT_SEED_CONTENT_KEYS = new Set(defaultShortcuts.map((item) => contentKey(item)))

/**
 * 游客 → 首次登录：把用户在游客态真正自定义过的匿名快捷方式一次性并入账号。
 *
 * 防重复保障：
 * 1. 按账号持久化已合并标记（SHORTCUTS_GUEST_MERGED_KEY_PREFIX），后续刷新绝不重跑
 * 2. 若账号已有数据或已有变更历史（revision > 0），跳过系统内置默认种子项，避免多出一排默认项
 * 3. 对所有候选条目（无论 ID 是否为 UUID）同时按 ID + 规范化内容键（title+url）去重
 * 4. 合并完成后清理游客缓存，防止残留旧数据再次触发
 */
async function mergeGuestShortcutsIntoAccount(epoch: number, deletedIds: Set<string>): Promise<void> {
  if (scope === GUEST_SCOPE || scopeEpoch !== epoch) {
    return
  }

  // 本设备上的游客数据已经向该账号执行过一次性合并，后续刷新绝不再重跑
  if (readJson<string>(guestMergedKey(scope)) !== null) {
    return
  }

  const guestItems = readJson<ShortcutItem[]>(dataKey(GUEST_SCOPE))
  if (!Array.isArray(guestItems) || guestItems.length === 0) {
    writeJson(guestMergedKey(scope), new Date().toISOString())
    return
  }

  const accountHasHistory = items.length > 0 || revision > 0
  const guestWasTouched = readJson<boolean>(SHORTCUTS_GUEST_TOUCHED_KEY) === true

  // 账号已有云端数据/历史，且游客缓存从未被主动编辑过（只可能是旧版或初始化自动写入的默认项）：直接标记完成并清理
  if (accountHasHistory && !guestWasTouched) {
    const allAreDefaultSeeds = guestItems.every((item) => DEFAULT_SEED_CONTENT_KEYS.has(contentKey(item)))
    if (allAreDefaultSeeds) {
      removeKey(dataKey(GUEST_SCOPE))
      writeJson(guestMergedKey(scope), new Date().toISOString())
      return
    }
  }

  const knownIds = new Set(items.map((item) => item.id))
  const knownContentKeys = new Set(items.map((item) => contentKey(item)))
  const seenBatchContentKeys = new Set<string>()
  const ops: ShortcutQueueOp[] = []

  for (const item of guestItems) {
    const key = contentKey(item)

    // 账号已有数据时，绝不把系统内置默认种子项再次塞进用户账号
    if (accountHasHistory && DEFAULT_SEED_CONTENT_KEYS.has(key)) {
      continue
    }
    if (knownIds.has(item.id) || knownContentKeys.has(key) || seenBatchContentKeys.has(key) || deletedIds.has(item.id)) {
      continue
    }

    seenBatchContentKeys.add(key)
    ops.push({
      type: 'create',
      id: isUuid(item.id) ? item.id : createLocalId(),
      title: item.title,
      url: item.url,
      icon: item.icon,
    })
  }

  // 无论是否产生新增 op，立即写入已合并标记并清掉旧游客缓存：
  // 队列本身已持久化到账号专属 key，不会因刷新丢失，彻底杜绝重复导入与已删条目复活。
  writeJson(guestMergedKey(scope), new Date().toISOString())
  removeKey(dataKey(GUEST_SCOPE))
  removeKey(SHORTCUTS_GUEST_TOUCHED_KEY)

  if (ops.length === 0) {
    return
  }

  pendingOps = [...pendingOps, ...ops]
  items = applyOps(items, ops)
  persistAll()
  setSync('pending')
  notify()
  await flush()
}

export async function setScope(nextScope: string): Promise<void> {
  if (nextScope === scope && initialized) {
    return
  }

  // 先把旧 scope 落盘，再切换，避免跨账号串档
  // 注意：若旧 scope 是未存储过数据的 guest（仅内存展示了默认项），绝不把默认项落盘成“游客自定义数据”
  if (initialized && (scope !== GUEST_SCOPE || hasStoredData)) {
    persistAll()
  }

  scope = nextScope
  // 递增世代号：任何在途的异步流程（可能还带着上一个账号的 revision 与服务端响应）
  // 都会在下一个检查点自行放弃，不会污染新账号的缓存
  scopeEpoch += 1
  const epoch = scopeEpoch
  initialized = true
  rebaseAttempts = 0
  resolvingConflict = false
  pendingStorageReload = false
  resetRetry()
  loadFromStorage()
  status = 'ready'
  setSync(pendingOps.length > 0 ? 'pending' : 'synced')
  setMessage(null)
  syncAcknowledged = false
  notify()

  if (scope === GUEST_SCOPE) {
    if (!hasStoredData) {
      const defaults = await getDefaultShortcuts()
      if (scopeEpoch !== epoch) {
        return
      }
      // 仅在内存中展示内置默认项，不写 localStorage：
      // 避免已登录用户在 Logto 初始化前的短窗口内，把系统默认项误写为游客数据随后并入账号
      items = defaults
      notify()
    }
    return
  }

  const syncResult = await syncFromServer()
  if (scopeEpoch !== epoch || !syncResult.ok) {
    return
  }
  await mergeGuestShortcutsIntoAccount(epoch, syncResult.deletedIds)
}

/* ---------- 初始化 ---------- */

export function initShortcutsStore(): void {
  if (typeof window === 'undefined' || initialized) {
    return
  }

  const applySession = (user: { id: string } | null) => {
    void setScope(user?.id ?? GUEST_SCOPE)
  }

  // 旧版四键存储先做一次性迁移，再进入新流程
  migrateLegacyShortcutStorage()

  applySession(getSessionSnapshot().user)
  subscribeSession((session) => applySession(session.user))

  // 跨标签页：另一标签页改了缓存 / 队列时重新载入；正在 flush 时延后到本轮结束后重载避免覆盖内存队列
  window.addEventListener('storage', (event) => {
    if (!event.key) {
      return
    }
    if (event.key !== dataKey(scope) && event.key !== syncKey(scope)) {
      return
    }
    if (flushing) {
      pendingStorageReload = true
      return
    }
    loadFromStorage()
    notify()
    void flush()
  })

  // 重新联网时立刻重试一次
  window.addEventListener('online', () => {
    if (sync === 'offline') {
      resetRetry()
      void flush()
    }
  })
}
