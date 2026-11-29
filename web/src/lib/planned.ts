/**
 * 「计划内」视图的分组纯函数：只做纯计算，不碰 DOM / 数据库，node 环境可直接测试。
 * TaskRow 是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import type { TaskRow } from '../db/schema';
import { shiftIsoDate } from './dates';

export type PlannedGroupKey = 'overdue' | 'today' | 'tomorrow' | 'thisWeek' | 'later';

export interface PlannedGroup {
  key: PlannedGroupKey;
  tasks: TaskRow[];
}

/** 组间顺序固定：逾期 → 今天 → 明天 → 本周 → 以后 */
const GROUP_ORDER: PlannedGroupKey[] = ['overdue', 'today', 'tomorrow', 'thisWeek', 'later'];

/**
 * 本周日（一周以周一为起点）：今天 + ((7 - getDay()) % 7) 天。
 * 今天是周日时偏移为 0，本周日就是今天——明天下周一不在本周内，归入「以后」。
 */
function endOfWeekIso(today: string): string {
  const [year, month, day] = today.split('-').map(Number);
  const weekday = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1).getDay();
  return shiftIsoDate(today, (7 - weekday) % 7);
}

/** 组内排序：先按 dueAt 升序、再按 orderKey；比较语义与 repo.byOrderKey / sortTasksByDue 一致 */
function byDueThenOrder(a: TaskRow, b: TaskRow): number {
  const left = a.dueAt ?? '';
  const right = b.dueAt ?? '';
  if (left !== right) return left < right ? -1 : 1;
  if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
  return 0;
}

/**
 * 聚合计划内任务：
 * - 先过滤无关行：已删除 / 已完成 / 子任务 / 无截止日期；
 * - 按 逾期（< 今天）→ 今天 → 明天 → 本周（明天 < dueAt <= 本周日）→ 以后（> 本周日）分桶；
 * - 空组不出现，组内按 dueAt 升序、orderKey 次序排列（同键保持输入顺序）。
 */
export function groupPlannedTasks(tasks: TaskRow[], today: string): PlannedGroup[] {
  const tomorrow = shiftIsoDate(today, 1);
  const endOfWeek = endOfWeekIso(today);

  const buckets: Record<PlannedGroupKey, TaskRow[]> = {
    overdue: [],
    today: [],
    tomorrow: [],
    thisWeek: [],
    later: [],
  };

  for (const task of tasks) {
    const { dueAt } = task;
    if (task.deleted !== 0 || task.done !== 0 || task.parentId !== null || dueAt === null) {
      continue;
    }
    if (dueAt < today) buckets.overdue.push(task);
    else if (dueAt === today) buckets.today.push(task);
    // 今天是周日时本周日 = 今天，明天已在下周，不再单独成组，落进「以后」
    else if (dueAt === tomorrow && dueAt <= endOfWeek) buckets.tomorrow.push(task);
    else if (dueAt > tomorrow && dueAt <= endOfWeek) buckets.thisWeek.push(task);
    else buckets.later.push(task);
  }

  return GROUP_ORDER.filter((key) => buckets[key].length > 0).map((key) => ({
    key,
    tasks: buckets[key].sort(byDueThenOrder),
  }));
}
