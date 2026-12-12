/**
 * 行为偏好开关的本机存储（设置页「常规 / 智能列表」里的那些开关）。
 *
 * 只存本机、不参与同步（与主题 / 语言同一待遇）；全部开关集中在一个
 * localStorage key 下，读取时与默认值浅合并——旧版本或别的设备少写的
 * 字段落回默认，向前兼容，不需要迁移。
 *
 * 纯逻辑不碰 DOM，node 环境可直接测试（Storage 用参数注入）。
 */

import { requestConfirm } from './confirm';

const KEY = 'tada.prefs';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

export interface Prefs {
  /** 删除任务 / 列表 / 分组前弹确认框 */
  confirmDelete: boolean;
  /** 新任务插到列表顶部（关闭后追加到尾部） */
  newTaskAtTop: boolean;
  /** 列表视图里星标任务置顶显示（显示层排序，不改 orderKey） */
  starredToTop: boolean;
  /** 勾选完成时播放提示音 */
  completionSound: boolean;
  /** 右键呼出自定义菜单；关闭时交给浏览器原生菜单，「⋯」按钮不受影响 */
  contextMenu: boolean;
  /** 侧栏显示「重要」智能列表 */
  smartImportant: boolean;
  /** 侧栏显示「计划内」智能列表 */
  smartPlanned: boolean;
  /** 侧栏显示「全部」智能列表 */
  smartAll: boolean;
  /** 侧栏显示「已完成」智能列表 */
  smartCompleted: boolean;
  /** 空的智能列表自动从侧栏隐藏（我的一天与内置「任务」不受影响） */
  hideEmptySmartLists: boolean;
}

export const DEFAULT_PREFS: Readonly<Prefs> = {
  confirmDelete: true,
  newTaskAtTop: true,
  starredToTop: true,
  completionSound: true,
  contextMenu: true,
  smartImportant: true,
  smartPlanned: true,
  smartAll: true,
  smartCompleted: true,
  hideEmptySmartLists: false,
};

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

/** 读取偏好：缺字段 / 类型不对 / 坏 JSON 的部分落回默认值。 */
export function readPrefs(storage: StorageLike | null = defaultStorage()): Prefs {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ...DEFAULT_PREFS };
    }
    const stored = parsed as Record<string, unknown>;
    const merged = { ...DEFAULT_PREFS };
    for (const key of Object.keys(merged) as (keyof Prefs)[]) {
      if (isBoolean(stored[key])) merged[key] = stored[key];
    }
    return merged;
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

// 模块级 store：设置页切换开关后，视图 / 侧栏 / 快捷操作即时跟随（照 myday 的订阅模式）
let current = readPrefs();
const listeners = new Set<() => void>();

/** useSyncExternalStore 的 getSnapshot：读模块缓存，保证同一次渲染内一致 */
export function getPrefs(): Readonly<Prefs> {
  return current;
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 写偏好并广播；写失败（隐私模式、配额满）不影响本次切换生效。 */
export function setPrefs(patch: Partial<Prefs>, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // 忽略：记不住只是下次回到默认，不应该打断当前操作
  }
  const next = { ...current, ...patch };
  const changed = (Object.keys(next) as (keyof Prefs)[]).some(
    (key) => next[key] !== current[key],
  );
  if (!changed) return;
  current = next;
  for (const listener of listeners) listener();
}

/**
 * 删除确认统一入口：开关关闭时不弹框直接放行。
 * message / title 由调用方按当前语言拼好；应用内确认框是异步的，所以返回 Promise。
 */
export async function confirmDelete(message: string, title: string): Promise<boolean> {
  if (!current.confirmDelete) return true;
  return requestConfirm({ title, message, tone: 'danger' });
}

/** 事件时读右键菜单开关（非响应式）：关闭时让浏览器原生菜单接管。 */
export function getContextMenuEnabled(): boolean {
  return current.contextMenu;
}
