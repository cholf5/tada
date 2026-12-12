/**
 * 「我的一天」视图的过滤纯函数 + 「显示今天截止任务」开关的本机存储。
 *
 * 只做纯计算，不碰 DOM / 数据库，node 环境可直接测试。
 * ListRow / TaskRow 都是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import type { ListRow, TaskRow } from '../db/schema';

/** 计划区排序：myDayOrderKey 升序；无键的行（理论上不存在）垫底 */
function byMyDayOrderKey(a: TaskRow, b: TaskRow): number {
  const left = a.myDayOrderKey ?? '';
  const right = b.myDayOrderKey ?? '';
  if (left !== right) return left < right ? -1 : 1;
  return 0;
}

/**
 * 自动区排序：先按所属列表的侧栏顺序（orderKey），再按组内 orderKey。
 * 跨列表的 orderKey 没有可比语义，用列表顺序做第一排序让行内列表标签有序可循。
 */
function byListThenOrderKey(lists: ListRow[]): (a: TaskRow, b: TaskRow) => number {
  const rank = new Map(
    [...lists]
      .filter((list) => list.deleted === 0)
      .sort((a, b) => (a.orderKey < b.orderKey ? -1 : a.orderKey > b.orderKey ? 1 : 0))
      .map((list, index) => [list.id, index] as const),
  );
  return (a, b) => {
    const left = rank.get(a.listId) ?? Number.MAX_SAFE_INTEGER;
    const right = rank.get(b.listId) ?? Number.MAX_SAFE_INTEGER;
    if (left !== right) return left - right;
    if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
    return 0;
  };
}

/**
 * 计划区：今天被手动加入我的一天的未完成顶层任务，按加入 / 拖拽后的顺序排列。
 *
 * 成员判定是 `myDayAt === today`：跨午夜旧值天然失配，每日清零不需要任何重置写入；
 * 任务本体留在原列表，已完成的行交给 selectCompletedMyDayTasks，删除 / 所属列表已删的行不出现。
 */
export function selectMyDayTasks(
  tasks: TaskRow[],
  lists: ListRow[],
  today: string,
): TaskRow[] {
  const known = new Set(lists.filter((list) => list.deleted === 0).map((list) => list.id));
  return tasks
    .filter(
      (task) =>
        task.deleted === 0 &&
        task.done === 0 &&
        task.parentId === null &&
        task.myDayAt === today &&
        known.has(task.listId),
    )
    .sort(byMyDayOrderKey);
}

/**
 * 「今天截止」自动区：`dueAt === 今天` 的未完成顶层任务，排除已在计划区的。
 *
 * 纯粹按截止日期聚合，没有成员状态——不需要逐条「移除」，
 * 不想看到就改截止日期或关掉设置里的开关。
 */
export function selectDueTodayForMyDay(
  tasks: TaskRow[],
  lists: ListRow[],
  today: string,
  excludeIds: ReadonlySet<string>,
): TaskRow[] {
  const known = new Set(lists.filter((list) => list.deleted === 0).map((list) => list.id));
  return tasks
    .filter(
      (task) =>
        task.deleted === 0 &&
        task.done === 0 &&
        task.parentId === null &&
        task.dueAt === today &&
        known.has(task.listId) &&
        !excludeIds.has(task.id),
    )
    .sort(byListThenOrderKey(lists));
}

/**
 * 「已完成」区：今天被手动加入我的一天、且已完成（含当天完成）的顶层任务。
 *
 * 成员判定与计划区完全一致（`myDayAt === today`）：勾选完成不会清掉成员状态，
 * 所以当天的已完成任务留在这个区里；跨午夜旧值失配后，第二天的我的一天不再显示它。
 * 排序按完成时间倒序，与列表视图底部的已完成区同口径。
 */
export function selectCompletedMyDayTasks(
  tasks: TaskRow[],
  lists: ListRow[],
  today: string,
): TaskRow[] {
  const known = new Set(lists.filter((list) => list.deleted === 0).map((list) => list.id));
  return tasks
    .filter(
      (task) =>
        task.deleted === 0 &&
        task.done === 1 &&
        task.parentId === null &&
        task.myDayAt === today &&
        known.has(task.listId),
    )
    .sort((a, b) => (b.doneAt ?? b.updatedAt).localeCompare(a.doneAt ?? a.updatedAt));
}

/* ------------------------------------------------------------------ *
 * 「在我的一天中显示今天截止的任务」开关：只存本机，不参与同步
 * ------------------------------------------------------------------ */

const KEY = 'tada.myday.autoToday';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    // 部分浏览器的隐私模式会直接在访问 localStorage 时抛错
    return null;
  }
}

/** 读取开关；没有存储或读不到时缺省为开。 */
export function readAutoToday(storage: StorageLike | null = defaultStorage()): boolean {
  try {
    return storage?.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

// 模块级 store：设置页切换开关时，我的一天视图与侧栏计数即时跟随（照 useToday 的订阅模式）
let current = readAutoToday();
const listeners = new Set<() => void>();

/** useSyncExternalStore 的 getSnapshot：读模块缓存，保证同一次渲染内一致 */
export function getAutoToday(): boolean {
  return current;
}

export function subscribeAutoToday(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 写开关并广播；写失败（隐私模式、配额满）不影响本次切换生效。 */
export function setAutoToday(value: boolean, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(KEY, value ? '1' : '0');
  } catch {
    // 忽略：开关记不住只是下次回到默认开启，不应该打断当前操作
  }
  if (value === current) return;
  current = value;
  for (const listener of listeners) listener();
}
