/**
 * 「将带有星标的任务移至顶部」的显示层排序：星标行在前、其余行在后，
 * 组内都按 orderKey。只影响渲染顺序，不改 orderKey——开关关闭立即恢复原序。
 *
 * 故意不 import db/repo 里的 byOrderKey：lib 纯函数要在 node 测试环境直接跑，
 * 不能把 dexie 拉进来（与 myday.ts 头注释同一约定）。
 */
import type { TaskRow } from '../db/schema';

type SortableRow = Pick<TaskRow, 'orderKey' | 'starred'>;

function byKey(a: SortableRow, b: SortableRow): number {
  if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
  return 0;
}

/** enabled 为 false 时按原顺序返回副本；旧行缺 starred 字段时按未星标处理。 */
export function sortStarredFirst<T extends SortableRow>(
  rows: readonly T[],
  enabled: boolean,
): T[] {
  if (!enabled) return [...rows];
  return [...rows].sort((a, b) => {
    const left = a.starred === 1 ? 0 : 1;
    const right = b.starred === 1 ? 0 : 1;
    if (left !== right) return left - right;
    return byKey(a, b);
  });
}
