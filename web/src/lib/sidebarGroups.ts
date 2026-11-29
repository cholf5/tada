/**
 * 侧栏分组的聚合纯函数：只做纯计算，不碰 DOM / 数据库，node 环境可直接测试。
 * ListRow / GroupRow 都是纯类型导入（编译后擦除），不会把 dexie 拉进测试环境。
 */
import type { GroupRow, ListRow } from '../db/schema';

export interface SidebarGroupSection {
  group: GroupRow;
  lists: ListRow[];
}

export interface SidebarSections {
  /** 未分组列表（含 groupId 悬空的），按 orderKey 排序 */
  ungrouped: ListRow[];
  /** 分组按 orderKey 排序；空组保留（可以接收拖入的列表）；组内列表按 orderKey 排序 */
  groups: SidebarGroupSection[];
}

/** 排序比较：语义与 repo.byOrderKey 一致，避免从 db 层 import dexie */
function byOrderKey<T extends { orderKey: string }>(a: T, b: T): number {
  if (a.orderKey !== b.orderKey) return a.orderKey < b.orderKey ? -1 : 1;
  return 0;
}

/**
 * 聚合侧栏分节：
 * - 未分组列表在上、分组在下（MS To Do 的布局）；
 * - groupId 指向不存在或已删除分组的列表，按未分组显示（悬空引用兜底）；
 * - 已删除的行（列表 / 分组）一律不出现。
 */
export function groupSidebarLists(lists: ListRow[], groups: GroupRow[]): SidebarSections {
  const alive = new Set(groups.filter((group) => group.deleted === 0).map((group) => group.id));
  const buckets = new Map<string, ListRow[]>();
  const ungrouped: ListRow[] = [];

  for (const list of lists) {
    if (list.deleted !== 0) continue;
    const groupId = list.groupId ?? null;
    if (groupId === null || !alive.has(groupId)) {
      ungrouped.push(list);
    } else {
      const bucket = buckets.get(groupId);
      if (bucket) bucket.push(list);
      else buckets.set(groupId, [list]);
    }
  }
  ungrouped.sort(byOrderKey);

  const sections = groups
    .filter((group) => group.deleted === 0)
    .sort(byOrderKey)
    .map((group) => ({
      group,
      lists: (buckets.get(group.id) ?? []).sort(byOrderKey),
    }));

  return { ungrouped, groups: sections };
}
