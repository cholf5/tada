/**
 * 「重要」视图的过滤纯函数：只做纯计算，不碰 DOM / 数据库，node 环境可直接测试。
 * ListRow / TaskRow 都是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import type { ListRow, TaskRow } from '../db/schema';

export interface ImportantGroup {
  list: ListRow;
  tasks: TaskRow[];
}

/** 组内排序：按 orderKey 升序；比较语义与 repo.byOrderKey 一致，避免从 db 层 import dexie */
function byOrderKey(a: TaskRow, b: TaskRow): number {
  if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
  return 0;
}

/**
 * 聚合重要任务：
 * - 只留 `deleted === 0 && done === 0 && parentId === null && starred === 1`
 *   且所属列表已知的行（列表同时要求未删除）；
 * - 组序 = lists 的 orderKey 序；空组不出现；组内按 orderKey。
 *
 * 旧版本写入的行没有 starred 字段（undefined !== 1），天然视为未标星。
 */
export function groupImportantTasks(tasks: TaskRow[], lists: ListRow[]): ImportantGroup[] {
  const starred = new Map<string, TaskRow[]>();
  for (const task of tasks) {
    if (
      task.deleted !== 0 ||
      task.done !== 0 ||
      task.parentId !== null ||
      task.starred !== 1
    ) {
      continue;
    }
    const bucket = starred.get(task.listId);
    if (bucket) bucket.push(task);
    else starred.set(task.listId, [task]);
  }

  return [...lists]
    .filter((list) => list.deleted === 0 && (starred.get(list.id)?.length ?? 0) > 0)
    .sort((a, b) => (a.orderKey < b.orderKey ? -1 : a.orderKey > b.orderKey ? 1 : 0))
    .map((list) => ({
      list,
      tasks: starred.get(list.id)!.sort(byOrderKey),
    }));
}
