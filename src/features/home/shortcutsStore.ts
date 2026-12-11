/**
 * 快捷方式状态存储门面（具体实现已拆分至 ./shortcuts/ 目录）：
 * - ./shortcuts/ops.ts         纯函数操作叠加、去重、墓碑裁剪与 Rebase
 * - ./shortcuts/persistence.ts 账号隔离持久化与跨标签页锁
 * - ./shortcuts/store.ts       状态机与串行同步引擎
 */
export {
  acknowledgeSync,
  addShortcut,
  dismissMessage,
  editShortcut,
  flush,
  initShortcutsStore,
  removeShortcut,
  reorderShortcuts,
  resolveConflict,
  restoreShortcut,
  setScope,
  useShortcutsSnapshot,
  type ShortcutsSnapshot,
  type ShortcutStatus,
  type ShortcutSyncState,
} from './shortcuts/store'
