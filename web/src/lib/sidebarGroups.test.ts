import { describe, expect, it } from 'vitest';
import { groupSidebarLists } from './sidebarGroups';
import type { GroupRow, ListRow } from '../db/schema';

const TS = '2026-01-01T00:00:00.000Z';
const HLC = '1760000000000-00000-dev1';

function list(id: string, orderKey: string, groupId?: string | null, deleted: 0 | 1 = 0): ListRow {
  return {
    id,
    name: `L-${id}`,
    color: null,
    ...(groupId === undefined ? {} : { groupId }),
    orderKey,
    hlc: HLC,
    createdAt: TS,
    updatedAt: TS,
    deleted,
    remote: 1,
  };
}

function group(id: string, orderKey: string, deleted: 0 | 1 = 0): GroupRow {
  return {
    id,
    name: `G-${id}`,
    orderKey,
    hlc: HLC,
    createdAt: TS,
    updatedAt: TS,
    deleted,
    remote: 1,
  };
}

const GROUP_A = 'group-a';
const GROUP_B = 'group-b';
const GHOST = 'group-ghost';

describe('groupSidebarLists', () => {
  it('未分组在上、分组按 orderKey 排序、组内列表按 orderKey 排序', () => {
    const sections = groupSidebarLists(
      [list('l1', 'a2', GROUP_A), list('l2', 'a1'), list('l3', 'a1', GROUP_A), list('l4', 'a0', GROUP_B)],
      [group(GROUP_B, 'g2'), group(GROUP_A, 'g1')],
    );

    expect(sections.ungrouped.map((row) => row.id)).toEqual(['l2']);
    expect(sections.groups.map((section) => section.group.id)).toEqual([GROUP_A, GROUP_B]);
    expect(sections.groups[0]!.lists.map((row) => row.id)).toEqual(['l3', 'l1']);
    expect(sections.groups[1]!.lists.map((row) => row.id)).toEqual(['l4']);
  });

  it('groupId 悬空（组不存在）的列表按未分组显示', () => {
    const sections = groupSidebarLists(
      [list('l1', 'a1', GHOST), list('l2', 'a0')],
      [group(GROUP_A, 'g1')],
    );

    expect(sections.ungrouped.map((row) => row.id)).toEqual(['l2', 'l1']);
    expect(sections.groups[0]!.lists).toEqual([]);
  });

  it('已删除的分组不出现，引用它的列表回退为未分组', () => {
    const sections = groupSidebarLists(
      [list('l1', 'a1', GROUP_A), list('l2', 'a0')],
      [group(GROUP_A, 'g1', 1)],
    );

    expect(sections.groups).toEqual([]);
    expect(sections.ungrouped.map((row) => row.id)).toEqual(['l2', 'l1']);
  });

  it('已删除的列表不出现；空输入返回空分节', () => {
    const sections = groupSidebarLists(
      [list('l1', 'a1', undefined, 1), list('l2', 'a0')],
      [],
    );

    expect(sections.ungrouped.map((row) => row.id)).toEqual(['l2']);
    expect(sections.groups).toEqual([]);

    expect(groupSidebarLists([], [])).toEqual({ ungrouped: [], groups: [] });
  });
});
