import type { ShortcutItem, ShortcutQueueOp } from '../types'
import { normalizeUrl } from '../url'
import { createLocalId } from '../../../lib/id'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const isUuid = (value: string): boolean => UUID_REGEX.test(value)

/**
 * 规范化内容键：统一标题首尾空白/大小写与 URL 格式（消除末尾斜杠等差异）。
 * 用于识别语义相同的快捷方式，防止重复导入。
 */
export const normalizeContentKey = (item: Pick<ShortcutItem, 'title' | 'url'>): string => {
  const title = item.title.trim().toLowerCase()
  const url = (normalizeUrl(item.url) ?? item.url.trim()).toLowerCase()
  return `${title}\u0000${url}`
}

/** 视图兜底按 id 去重，确保渲染列表绝不会出现重复 key */
export const dedupeById = (list: ShortcutItem[]): ShortcutItem[] => {
  const seen = new Set<string>()
  const result: ShortcutItem[] = []
  for (const item of list) {
    if (seen.has(item.id)) {
      continue
    }
    seen.add(item.id)
    result.push(item)
  }
  return result
}

const materializeCreate = (
  op: Extract<ShortcutQueueOp, { type: 'create' }>,
  sortOrder: number,
): ShortcutItem => {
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

/** 纯函数、幂等地把单条操作叠加到列表上 */
export const applyOp = (list: ShortcutItem[], op: ShortcutQueueOp): ShortcutItem[] => {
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
      const ordered = op.ids
        .map((id) => byId.get(id))
        .filter((item): item is ShortcutItem => Boolean(item))
      const inOrder = new Set(ordered.map((item) => item.id))
      const rest = list.filter((item) => !inOrder.has(item.id))
      return [...ordered, ...rest]
    }
    default:
      return list
  }
}

export const applyOps = (list: ShortcutItem[], ops: ShortcutQueueOp[]): ShortcutItem[] =>
  dedupeById(ops.reduce(applyOp, list))

/** 判断单条待发送操作的目标结果是否已在服务端列表中达成 */
export const isOpSatisfied = (serverItems: ShortcutItem[], op: ShortcutQueueOp): boolean => {
  switch (op.type) {
    case 'create':
      return serverItems.some((item) => item.id === op.id)
    case 'delete':
      return !serverItems.some((item) => item.id === op.id)
    case 'update': {
      const found = serverItems.find((item) => item.id === op.id)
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

/** 纯函数：按服务端删除墓碑剔除已失效的待发送操作（绝不原地修改原 op） */
export const pruneDeletedOps = (ops: ShortcutQueueOp[], deleted: Set<string>): ShortcutQueueOp[] => {
  if (deleted.size === 0) {
    return ops
  }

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
      case 'reorder':
        result.push({ type: 'reorder', ids: op.ids.filter((id) => !deleted.has(id)) })
        break
      default:
        result.push(op)
        break
    }
  }
  return result
}

/**
 * 纯函数：把本地待发送操作队列对齐到最新服务端权威列表。
 *
 * - 丢弃目标状态已达成的操作
 * - 对 reorder 重新计算合法的完整 id 排列（保留本地相对顺序 + 追加服务端新增项），
 *   确保发给后端 PATCH /reorder 的 ids 与服务端现有集合完全等长同集
 */
export const rebaseOps = (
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

/**
 * 决定是否需要把游客数据一次性迁移到刚登录的云端账号：
 *
 * 严格约束（从根源杜绝「刷新一次多一排」和「删掉后复活」）：
 * 1. 仅当云端账号完全空白且无历史变更（serverItems.length === 0 && serverRevision === 0）时才考虑导入
 * 2. 仅当用户在游客态真正主动编辑过（guestWasTouched === true）时才导入
 * 3. 对导入项按规范化内容键（title + url）去重，并统一确保合法 UUID
 *
 * 已有数据的老账号永远直接以云端为唯一真相，绝不再把游客默认项灌进云端。
 */
export const buildInitialAccountImportOps = (params: {
  guestItems: ShortcutItem[] | null
  guestWasTouched: boolean
  serverItems: ShortcutItem[]
  serverRevision: number
}): ShortcutQueueOp[] => {
  const { guestItems, guestWasTouched, serverItems, serverRevision } = params

  if (!guestWasTouched || !Array.isArray(guestItems) || guestItems.length === 0) {
    return []
  }

  // 只要账号已有数据或曾经有过云端写入记录，绝不自动把游客数据并入账号
  if (serverItems.length > 0 || serverRevision > 0) {
    return []
  }

  const seenContentKeys = new Set<string>()
  const seenIds = new Set<string>()
  const ops: ShortcutQueueOp[] = []

  for (const item of guestItems) {
    const key = normalizeContentKey(item)
    if (seenContentKeys.has(key)) {
      continue
    }
    seenContentKeys.add(key)

    let id = isUuid(item.id) ? item.id : createLocalId()
    while (seenIds.has(id)) {
      id = createLocalId()
    }
    seenIds.add(id)

    ops.push({
      type: 'create',
      id,
      title: item.title,
      url: item.url,
      icon: item.icon,
    })
  }

  return ops
}
